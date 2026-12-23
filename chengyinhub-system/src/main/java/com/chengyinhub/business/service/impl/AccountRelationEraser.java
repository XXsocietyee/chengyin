package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.CapsuleMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.business.mapper.CommunityTrustMapper;
import com.chengyinhub.business.mapper.UmsMemberFollowMapper;
import com.chengyinhub.business.mapper.UmsMemberPointsDetailMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * 注销时清理会员与别人之间的关系:关注(两向)、俱乐部成员行、积分流水、本人提的已结案举报、时光胶囊。
 * 由 {@link AccountDeregistrationServiceImpl} 在单账号注销事务内、{@link AccountFootprintEraser} 之后调用(会员行锁已取得)。
 *
 * <p>开关 {@value #ENABLED}(默认 false):关着时什么也不读、什么也不写,注销与今天完全相同。
 * 开着且 {@value #COUNT_ONLY}(默认 true)时只数不改,打一行日志。两个都放开才真正删改。
 *
 * <ul>
 *   <li>关注:两向整行删除;关注数、粉丝数都是读时 count,别人的数字自然对。</li>
 *   <li>俱乐部:逐个先锁俱乐部再删成员行(与审批、退出同一锁序);删掉的是正式成员时成员数减一;本人在该俱乐部的
 *       有效角色委派改为已撤销。本人仍是未关闭俱乐部(club.del_flag=0)的主理人时,该俱乐部什么也不动,
 *       记入待续表并告警(只有俱乐部编号与计数),等有新主理人或俱乐部关闭后由 {@link #followUp} 补完。</li>
 *   <li>积分流水:整行删除。退款按报名行 point_used / points_returned 返还,结算只认现金,周榜只算未注销会员,冲回找不到行时不扣:
 *       没有读者在注销后还需要这些行。</li>
 *   <li>举报(本人是举报人):未结案的不动,记入待续表;已结案(CLOSED)的举报人编号置 0、说明清空,本人提的申诉同样处理。
 *       举报单、阶段、结论和被举报方都留下。</li>
 *   <li>时光胶囊:照片地址先经 {@link AccountMediaErasureService} 排进删除队列,再整行删除;没有队列表时胶囊保持原样。</li>
 * </ul>
 * 表不存在 = 没有数据,跳过该步。每一步可重复执行。
 */
@Component
public class AccountRelationEraser {
    private static final Logger log = LoggerFactory.getLogger(AccountRelationEraser.class);
    static final String ENABLED = "chengyin.deregistration.erase-relations.enabled";
    static final String COUNT_ONLY = "chengyin.deregistration.erase-relations.count-only";
    static final String FOLLOWUP = "account_relation_erasure_followup";
    static final int FOLLOWUP_BATCH = 100;
    private static final int ID_BATCH = 500;
    private static final String REVOKE_REASON = "ACCOUNT_DEREGISTERED";
    private static final String REVOKE_BY = "ACCESS_END:deregistration";
    private static final List<String> TABLES = List.of("ums_member_follow", "club_member", "club", "club_role_assignment",
            "ums_member_points_detail", "community_report_case", "community_report_appeal", "member_time_capsule", FOLLOWUP);

    @Value("${" + ENABLED + ":false}")
    private boolean enabled;
    @Value("${" + COUNT_ONLY + ":true}")
    private boolean countOnly = true;

    @Autowired private AccountDeregistrationMapper deregistrationMapper;
    @Autowired private UmsMemberFollowMapper followMapper;
    @Autowired private ClubMemberMapper clubMemberMapper;
    @Autowired private ClubMapper clubMapper;
    @Autowired private ClubRoleAssignmentMapper roleAssignmentMapper;
    @Autowired private UmsMemberPointsDetailMapper pointsMapper;
    @Autowired private CommunityTrustMapper trustMapper;
    @Autowired private CapsuleMapper capsuleMapper;
    @Autowired private AccountMediaErasureService mediaErasure;
    @Autowired private AlarmService alarmService;

    public boolean enabled() {
        return enabled;
    }

    /** 注销事务内调用。开关关着返回 null,什么也不做。 */
    public Result erase(Long memberId) {
        return erase(memberId, false);
    }

    /**
     * 待续表里已注销账号的一批编号(开关关着、只报数或没有待续表时为空)。调用方逐个开事务、锁会员行后调 {@link #finish}。
     */
    public List<Long> followUpCandidates() {
        if (!enabled || countOnly || !existing().contains(FOLLOWUP)) return List.of();
        return deregistrationMapper.selectRelationFollowupMembers(FOLLOWUP_BATCH);
    }

    /** 补完一个已注销账号;调用方已开事务并锁住会员行。不重复告警。 */
    public Result finish(Long memberId) {
        return erase(memberId, true);
    }

    private Result erase(Long memberId, boolean followUp) {
        if (!enabled) return null;
        Set<String> tables = existing();
        Result r = new Result(countOnly);
        Date now = new Date();
        if (tables.contains("ums_member_follow")) follows(memberId, r);
        if (tables.contains("club_member") && tables.contains("club")) clubs(memberId, r, tables.contains("club_role_assignment"), now);
        if (tables.contains("ums_member_points_detail")) {
            r.points = countOnly ? pointsMapper.countByMember(memberId) : pointsMapper.eraseByMember(memberId);
        }
        if (tables.contains("community_report_case")) reports(memberId, r, tables.contains("community_report_appeal"));
        if (tables.contains("member_time_capsule")) capsules(memberId, r);
        if (!countOnly) {
            if (tables.contains(FOLLOWUP)) {
                if (r.pending()) {
                    deregistrationMapper.upsertRelationFollowup(memberId, r.ownerClubs.size(), r.openReports, now);
                } else {
                    deregistrationMapper.deleteRelationFollowup(memberId);
                }
            } else if (r.pending()) {
                log.warn("注销关系清理:当前库没有待续表,剩余部分不会自动补完 table={}", FOLLOWUP);
            }
        }
        log.info("注销关系清理 member={} countOnly={} followUp={} follows={} clubRows={} ownerClubs={} points={}"
                        + " closedReports={} openReports={} capsules={} capsulesKept={}",
                memberId, countOnly, followUp, r.follows, r.clubRows, r.ownerClubs, r.points,
                r.closedReports, r.openReports, r.capsules, r.capsulesKept);
        if (!countOnly && !followUp && !r.ownerClubs.isEmpty()) {
            alarmService.alarm("注销:俱乐部待指定新主理人", "已注销账号仍是这些俱乐部的主理人,成员行已保留,"
                    + "指定新主理人或关闭俱乐部后自动补完 clubs=" + r.ownerClubs);
        }
        return r;
    }

    private void follows(Long memberId, Result r) {
        List<Long> ids = followMapper.selectRelationIdsByMember(memberId);
        r.follows = ids.size();
        if (countOnly) return;
        for (int from = 0; from < ids.size(); from += ID_BATCH) {
            followMapper.eraseRelationsByIds(memberId, ids.subList(from, Math.min(from + ID_BATCH, ids.size())));
        }
    }

    private void clubs(Long memberId, Result r, boolean roles, Date now) {
        for (Long clubId : clubMemberMapper.selectAllClubIdsByMember(memberId)) {
            // 先锁俱乐部再动成员行,与审批入会、退出同一顺序;已删除的俱乐部查不到,不用锁也不改计数
            Club club = countOnly ? clubMapper.selectClubById(clubId) : clubMapper.selectClubByIdForUpdate(clubId);
            if (club != null && memberId.equals(club.getMemberId())) {
                r.ownerClubs.add(clubId); // 主理人:保留今天的样子
                continue;
            }
            r.clubRows++;
            if (countOnly) continue;
            if (clubMemberMapper.eraseActiveMembership(clubId, memberId) > 0 && club != null) {
                clubMapper.updateMemberCount(clubId, -1);
            }
            clubMemberMapper.deleteByClubAndMember(clubId, memberId);
            if (roles) {
                roleAssignmentMapper.revokeAllActiveByMember(clubId, memberId, memberId, REVOKE_REASON, now, REVOKE_BY);
            }
        }
        // 主理人但不在成员表里的俱乐部(主理人通常不占成员行)
        for (Club owned : clubMapper.selectClubsByMemberId(memberId)) {
            r.ownerClubs.add(owned.getId());
        }
    }

    private void reports(Long memberId, Result r, boolean appeals) {
        Map<String, Object> counts = trustMapper.countReportsByReporter(memberId);
        r.closedReports = number(counts, "closed_count");
        r.openReports = number(counts, "open_count");
        if (countOnly || r.closedReports == 0) return;
        if (appeals) trustMapper.eraseClosedReportAppealsByReporter(memberId); // 要先于下一句:靠举报人编号认出本人的申诉
        trustMapper.eraseClosedReportsByReporter(memberId);
    }

    private void capsules(Long memberId, Result r) {
        r.capsules = capsuleMapper.countByMember(memberId);
        if (countOnly || r.capsules == 0) return;
        List<String> photos = capsuleMapper.selectPhotoKeysByMember(memberId);
        if (!photos.isEmpty() && !mediaErasure.collectAddresses(memberId, "member_time_capsule.photo_key", photos)) {
            r.capsulesKept = true; // 照片地址排不进队就不能删行,否则文件再也找不到
            return;
        }
        capsuleMapper.eraseByMember(memberId);
    }

    private Set<String> existing() {
        Set<String> found = new HashSet<>();
        for (String table : deregistrationMapper.selectExistingTables(TABLES)) {
            found.add(table.toLowerCase(Locale.ROOT));
        }
        return found;
    }

    private static int number(Map<String, Object> row, String key) {
        if (row == null) return 0;
        for (Map.Entry<String, Object> entry : row.entrySet()) {
            if (key.equalsIgnoreCase(entry.getKey()) && entry.getValue() instanceof Number n) return n.intValue();
        }
        return 0;
    }

    /** 一个账号这一次清理(或只数)的结果;只有计数与俱乐部编号,没有名字。 */
    public static final class Result {
        public final boolean countOnly;
        public int follows;
        public int clubRows;
        public final Set<Long> ownerClubs = new TreeSet<>();
        public int points;
        public int closedReports;
        public int openReports;
        public int capsules;
        public boolean capsulesKept;

        Result(boolean countOnly) {
            this.countOnly = countOnly;
        }

        /** 还有当场做不完、要等后续补完的部分。 */
        public boolean pending() {
            return !ownerClubs.isEmpty() || openReports > 0;
        }
    }
}
