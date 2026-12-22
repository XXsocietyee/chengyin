package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * 同一个人在小程序和 App 各有一个账号时,凭验证过的手机号认回同一个账号。
 *
 * <p>只自动合并「其中一个还是空账号」的情况:把空账号的登录身份挪到有内容的那个,空账号注销。
 * 两边都有票或进度时不动任何数据。调用方必须已经验证过手机号(短信验证码或微信手机号授权)。
 */
@Service
public class MemberLinkService {

    private static final Logger log = LoggerFactory.getLogger(MemberLinkService.class);

    /** 登录、浏览就会写的记录,不算账号里有内容;不在这里的表一律算有内容(新表默认不合并)。 */
    private static final Set<String> TRACE_TABLES = Set.of("biz_event_log", "consent_record", "tms_browse_record",
            "recommendation_score_daily", "member_interest_profile", "member_growth", "player_growth",
            "ums_member_profile_version", "community_guideline_ack", "community_notification_preference");

    public enum Outcome { BOUND, SWITCH_AVAILABLE, BOTH_IN_USE, CONFLICT }

    public record Result(Outcome outcome, Long otherMemberId, String otherNickname) { }

    private final UmsMemberMapper members;
    private final IUmsMemberService memberService;
    private final IAppSessionRegistryService sessions;
    private final JdbcTemplate jdbc;

    public MemberLinkService(UmsMemberMapper members, IUmsMemberService memberService,
                             IAppSessionRegistryService sessions, JdbcTemplate jdbc) {
        this.members = members;
        this.memberService = memberService;
        this.sessions = sessions;
        this.jdbc = jdbc;
    }

    /** 把验证过的手机号绑到当前账号;号码属于另一个空账号时顺带并过来。 */
    @Transactional(rollbackFor = Exception.class, isolation = Isolation.READ_COMMITTED)
    public Result bindVerifiedPhone(Long memberId, String phone) {
        List<UmsMember> others = otherHolders(memberId, phone);
        if (others.isEmpty()) {
            setPhone(memberId, phone);
            return new Result(Outcome.BOUND, null, null);
        }
        UmsMember other = others.get(0);
        lockBoth(memberId, other.getId());
        UmsMember current = members.selectUmsMemberById(memberId);
        if (others.size() > 1 || !linkable(current, other)) {
            return new Result(Outcome.CONFLICT, null, null);
        }
        if (isUnused(other)) {
            absorb(other.getId(), memberId);
            setPhone(memberId, phone);
            return new Result(Outcome.BOUND, null, null);
        }
        return new Result(isUnused(current) ? Outcome.SWITCH_AVAILABLE : Outcome.BOTH_IN_USE,
                other.getId(), other.getNickname());
    }

    /** 用户确认后:当前空账号并入手机号所属的原账号。确认期间任何一边变了都拒绝。 */
    @Transactional(rollbackFor = Exception.class, isolation = Isolation.READ_COMMITTED)
    public void switchTo(Long memberId, Long targetId, String phone) {
        List<UmsMember> others = otherHolders(memberId, phone);
        if (others.size() != 1 || !others.get(0).getId().equals(targetId)) {
            throw new ServiceException("账号信息已变化，请重新验证手机号");
        }
        absorb(memberId, targetId);
    }

    private List<UmsMember> otherHolders(Long memberId, String phone) {
        if (memberId == null || StringUtils.isBlank(phone)) {
            throw new ServiceException("手机号无效");
        }
        UmsMember query = new UmsMember();
        query.setPhone(phone);
        return members.selectUmsMemberList(query).stream()
                .filter(m -> !m.getId().equals(memberId) && !Integer.valueOf(2).equals(m.getDelFlag())).toList();
    }

    private void setPhone(Long memberId, String phone) {
        UmsMember update = new UmsMember();
        update.setId(memberId);
        update.setPhone(phone);
        memberService.updateUmsMember(update);
    }

    private void absorb(Long fromId, Long toId) {
        lockBoth(fromId, toId);
        UmsMember from = members.selectUmsMemberById(fromId);
        UmsMember to = members.selectUmsMemberById(toId);
        if (!linkable(from, to) || !isUnused(from)) {
            throw new ServiceException("账号信息已变化，请重新验证手机号");
        }
        String mutation = sessions.beginMemberMutation(fromId);
        // 先腾出唯一键,再写到目标账号。
        if (jdbc.update("update ums_member set phone=null, password=null, wx_open_id=null, app_open_id=null,"
                + " union_id=null, apple_id=null, del_flag=2, mark=?, update_time=now() where id=? and del_flag<>2",
                "已并入会员 " + toId, fromId) != 1
                || jdbc.update("update ums_member set wx_open_id=coalesce(nullif(wx_open_id,''),?),"
                + " app_open_id=coalesce(nullif(app_open_id,''),?), union_id=coalesce(nullif(union_id,''),?),"
                + " apple_id=coalesce(nullif(apple_id,''),?), update_time=now() where id=?",
                from.getWxOpenId(), from.getAppOpenId(), from.getUnionId(), from.getAppleId(), toId) != 1) {
            throw new ServiceException("账号合并失败，请重试");
        }
        sessions.revokeAll(fromId);
        sessions.finishMemberMutationAfterTransaction(fromId, mutation);
        log.info("[account-link] unused member {} merged into {}", fromId, toId);
    }

    private void lockBoth(Long a, Long b) {
        members.lockMemberById(Math.min(a, b));
        members.lockMemberById(Math.max(a, b));
    }

    /** 两个账号都是正常的普通会员,且没有两套互相冲突的登录身份。 */
    private static boolean linkable(UmsMember a, UmsMember b) {
        return usable(a) && usable(b)
                && compatible(a.getWxOpenId(), b.getWxOpenId()) && compatible(a.getAppOpenId(), b.getAppOpenId())
                && compatible(a.getUnionId(), b.getUnionId()) && compatible(a.getAppleId(), b.getAppleId());
    }

    private static boolean usable(UmsMember member) {
        return member != null && !Long.valueOf(2L).equals(member.getStatus())
                && !Integer.valueOf(2).equals(member.getDelFlag());
    }

    private static boolean compatible(String a, String b) {
        return StringUtils.isEmpty(a) || StringUtils.isEmpty(b) || Objects.equals(a, b);
    }

    /** 没有票、订单、进度、内容、余额,也不是商家/俱乐部账号。 */
    private boolean isUnused(UmsMember member) {
        if (!Long.valueOf(1L).equals(member.getUserType())
                || member.getBalance() != null && member.getBalance().signum() != 0) {
            return false;
        }
        Long id = member.getId();
        // 注册赠送(event_type=1)是建号时系统写的,其余积分流水都算用过。
        if (exists("select 1 from ums_member_points_detail where member_id=? and (event_type is null or event_type<>1) limit 1", id)
                || exists("select 1 from game_runtime_session where owner_type=1 and owner_id=? limit 1", id)) {
            return false;
        }
        List<String[]> columns = jdbc.query("select c.table_name, c.column_name from information_schema.columns c"
                + " join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name"
                + " where c.table_schema=database() and t.table_type='BASE TABLE' and (c.column_name like '%member\\_id'"
                + " or c.column_name in ('user_id','creator_id','author_id','buyer_id','recipient_id'))",
                (rs, row) -> new String[]{rs.getString(1), rs.getString(2)});
        for (String[] column : columns) {
            String table = column[0];
            // sys_* 的 user_id 是后台账号,与会员不是同一套编号
            if (table.startsWith("sys_") || TRACE_TABLES.contains(table) || "ums_member_points_detail".equals(table) || table.contains("_bak_")) {
                continue;
            }
            if (exists("select 1 from `" + table + "` where `" + column[1] + "`=? limit 1", id)) {
                return false;
            }
        }
        return true;
    }

    private boolean exists(String sql, Long memberId) {
        return !jdbc.queryForList(sql, Integer.class, memberId).isEmpty();
    }
}
