package com.chengyinhub.business.accountlink;

import com.chengyinhub.business.accountlink.mapper.AccountLinkMapper;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 用查询证明一个会员「没有任何数据」。
 *
 * <p>默认拦截：当前库里每个以 member_id 结尾的基表列都要查一遍，有行就算有数据；只有下面逐项列明的表例外。
 * 新增业务表因此自动受保护，漏登记只会多转人工，不会丢数据。</p>
 */
@Component
public class AccountDataInspector {
    /** 不代表用户数据、且只要登录或浏览就会自动产生的表；增删都要评审。 */
    private static final Set<String> IGNORED_TABLES = Set.of(
            "account_link_audit",
            // 单独用 pending_member 判断待注销；已撤销/失败的历史申请不算数据
            "account_deregistration",
            // 单独判断：只有注册赠送流水才算空
            "ums_member_points_detail",
            // 协议同意、埋点、浏览与推荐画像
            "consent_record", "biz_event_log", "tms_browse_record",
            "recommendation_score_daily", "member_interest_profile", "ai_merchant_match_snapshot",
            // 系统消息投递与通知偏好；本人发出的私信由 im_message.sender_id 判断
            "im_conversation_member", "official_broadcast_log",
            "community_notification_preference", "member_spoiler_preference",
            // 头像等资料附件及其审核；作品、帖子、打卡各有自己的业务表
            "app_media_asset", "content_safety_recheck", "ums_member_profile_version");

    /** 收件方只是被动收到通知；同表的 actor 列仍会判断。 */
    private static final Set<String> IGNORED_COLUMNS = Set.of(
            "community_notification.recipient_member_id",
            "community_notification_actor.recipient_member_id");

    /** 指向会员但列名不以 member_id 结尾的列。 */
    private static final List<MemberColumn> OTHER_COLUMNS = List.of(
            new MemberColumn("account_deregistration", "pending_member"),
            new MemberColumn("community_post", "author_id"),
            new MemberColumn("community_post_comment", "author_id"),
            new MemberColumn("creator_income_detail", "creator_id"),
            new MemberColumn("creator_metric_daily", "creator_id"),
            new MemberColumn("im_message", "sender_id"),
            new MemberColumn("npc_asr_intent", "user_id"),
            new MemberColumn("npc_chat_log", "user_id"),
            new MemberColumn("npc_chat_request", "user_id"),
            new MemberColumn("coop_invite", "from_id"),
            new MemberColumn("coop_order", "from_id"),
            new MemberColumn("coop_review", "from_id"),
            new MemberColumn("coop_review", "to_id"),
            new MemberColumn("redemption", "operator_id"),
            new MemberColumn("team_event_command_receipt", "actor_id"),
            new MemberColumn("workshop_draft_lineage", "buyer_id"),
            new MemberColumn("workshop_install", "buyer_id"),
            new MemberColumn("workshop_order", "buyer_id"));

    private static final Pattern BACKUP_TABLE = Pattern.compile("^_bak.*|.*_bak(_.*)?$");
    private static final Pattern IDENTIFIER = Pattern.compile("[A-Za-z0-9_]+");
    private static final int BATCH = 40;

    private final AccountLinkMapper mapper;

    public AccountDataInspector(AccountLinkMapper mapper) {
        this.mapper = mapper;
    }

    /** 返回命中的「表.列」或会员字段名；空列表表示已证明没有数据。查询失败直接抛出，不能当成空。 */
    List<String> findData(AccountLinkMember member) {
        List<String> found = new ArrayList<>();
        if (!"player".equals(member.getRole()) || !Long.valueOf(1L).equals(member.getUserType())) {
            found.add("ums_member.role");
        }
        if (member.getBalance() != null && member.getBalance().compareTo(BigDecimal.ZERO) != 0) {
            found.add("ums_member.balance");
        }
        long point = member.getPoint() == null ? 0L : member.getPoint();
        if (mapper.countNonWelcomePointRows(member.getId()) > 0
                || point != mapper.sumWelcomePoints(member.getId())) {
            found.add("ums_member_points_detail.member_id");
        }
        if (mapper.countInvitees(String.valueOf(member.getId())) > 0) {
            found.add("ums_member.invite_user_id");
        }
        List<MemberColumn> columns = columnsToCheck();
        for (int from = 0; from < columns.size(); from += BATCH) {
            found.addAll(mapper.selectColumnsWithData(
                    columns.subList(from, Math.min(from + BATCH, columns.size())), member.getId()));
        }
        return Collections.unmodifiableList(found);
    }

    private List<MemberColumn> columnsToCheck() {
        List<MemberColumn> columns = new ArrayList<>();
        for (MemberColumn column : mapper.selectMemberColumns()) {
            if (!IGNORED_TABLES.contains(column.getTableName()) && !IGNORED_COLUMNS.contains(column.key())
                    && !BACKUP_TABLE.matcher(column.getTableName()).matches()) {
                columns.add(column);
            }
        }
        if (columns.isEmpty()) {
            throw new ServiceException("账号数据核对不可用");
        }
        columns.addAll(mapper.selectExistingColumns(OTHER_COLUMNS));
        for (MemberColumn column : columns) {
            if (!IDENTIFIER.matcher(column.getTableName()).matches()
                    || !IDENTIFIER.matcher(column.getColumnName()).matches()) {
                throw new ServiceException("账号数据核对不可用");
            }
        }
        return columns;
    }
}
