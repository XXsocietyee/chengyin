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
import java.util.stream.Collectors;

/**
 * 用查询证明一个会员「没有任何数据」。
 *
 * <p>默认拦截：当前库里每个以 member_id 结尾的基表列都要查一遍，有行就算有数据；只有下面逐项列明的表例外。
 * 新增业务表因此自动受保护，漏登记只会多转人工，不会丢数据。</p>
 */
@Component
public class AccountDataInspector {
    static final String LOGIN_PASSWORD_TABLE = "member_login_password";

    /** 不代表用户数据、且只要登录或浏览就会自动产生的表；增删都要评审。 */
    private static final Set<String> IGNORED_TABLES = Set.of(
            "account_link_audit",
            // 登录凭证，不是数据；合并时停用账号的那一行由 AccountLinkService 删除
            LOGIN_PASSWORD_TABLE,
            // 单独用 pending_member 判断待注销；已撤销/失败的历史申请不算数据
            "account_deregistration",
            // 单独判断：只有注册赠送流水才算空
            "ums_member_points_detail",
            // 协议同意、埋点、浏览与推荐画像
            "consent_record", "biz_event_log", "tms_browse_record",
            "recommendation_score_daily", "member_interest_profile", "ai_merchant_match_snapshot",
            // 使用数据开关：本人的选择，不是数据；合并时由 AccountLinkService 经 IAnalyticsPreferenceService.moveChoice 带到保留账号
            "member_analytics_preference",
            // 系统消息投递与通知偏好；本人发出的私信由 im_message.sender_id 判断
            "im_conversation_member", "official_broadcast_log",
            "community_notification_preference", "member_spoiler_preference",
            // 打开通行证页面就会发的 Apple 账号码；合并时改指保留账号，买过的通行证由 platform_pass_order 判断
            "platform_pass_apple_account",
            // Apple 登录换得的令牌（加密）；合并时原行不动，保留账号仍用这个 Apple id 时不撤销，注销后由注销作业撤销
            "ums_member_apple_token",
            // 头像等资料附件及其审核；作品、帖子、打卡各有自己的业务表
            "app_media_asset", "content_safety_recheck", "ums_member_profile_version");

    /** 收件方只是被动收到通知；同表的 actor 列仍会判断。 */
    private static final Set<String> IGNORED_COLUMNS = Set.of(
            "community_notification.recipient_member_id",
            "community_notification_actor.recipient_member_id",
            // 一起玩邀请:别人邀请了我,10 分钟有效、48 小时后删;接受后进队由 play_team_member 判断
            "play_invite.receiver_member_id",
            // 俱乐部徽章原操作凭证:主理人颁给我徽章时记下的收件人;拿到的徽章本身由 player_badge.member_id 判断
            "club_badge_request_receipt.receiver_member_id");

    /** 指向会员但列名不以 member_id 结尾的列；漏一列就可能丢数据，AccountDataInspectorCoverageTest 逐列对账。 */
    static final List<MemberColumn> OTHER_COLUMNS = List.of(
            new MemberColumn("account_deregistration", "pending_member"),
            // 头像送审也在这张表，不算数据；其余送审都是本人的内容或举报
            MemberColumn.unless("audit_task", "submitter_id", "biz_type", "MEDIA_ASSET"),
            new MemberColumn("club_customer_profile", "updated_by"),
            new MemberColumn("community_post", "author_id"),
            new MemberColumn("community_post_comment", "author_id"),
            new MemberColumn("content_landing_metadata", "update_by"),
            new MemberColumn("content_landing_translation", "update_by"),
            new MemberColumn("creator_income_detail", "creator_id"),
            new MemberColumn("creator_metric_daily", "creator_id"),
            new MemberColumn("explore_bundle_reservation", "merchant_id"),
            new MemberColumn("fe_reference_settlement", "merchant_id"),
            new MemberColumn("fe_reference_settlement", "payer_id"),
            new MemberColumn("fe_reference_settlement", "settled_by"),
            // 单人关卡进度归会员；owner_type=2 时同一列是 play_team.id
            MemberColumn.when("game_runtime_session", "owner_id", "owner_type", "1"),
            // 主持、裁判、俱乐部带队等操作人
            new MemberColumn("club_edition_hours", "confirmed_by"),
            new MemberColumn("club_edition_hours", "reported_by"),
            new MemberColumn("game_session", "finished_by"),
            new MemberColumn("game_session", "leaderboard_updated_by"),
            new MemberColumn("game_session", "prepared_by"),
            new MemberColumn("game_session", "started_by"),
            new MemberColumn("game_task_submission", "decided_by"),
            new MemberColumn("game_team_role_assignment", "assigned_by"),
            new MemberColumn("game_team_role_assignment", "superseded_by"),
            new MemberColumn("im_poll", "closed_by"),
            new MemberColumn("im_message", "sender_id"),
            // 注销清空聊天消息时留证的原文:发送者是已注销账号,不会再并入别人
            new MemberColumn("im_message_erasure_hold", "sender_id"),
            // 私信消息请求:发起人;收件人接受/拒绝时 decided_by 是本人(自动放行时为 0,不会命中会员)
            new MemberColumn("im_dm_request", "requester_id"),
            new MemberColumn("im_dm_request", "decided_by"),
            // 群置顶与群设置(慢速模式)的操作人
            new MemberColumn("im_message_pin", "pinned_by"),
            new MemberColumn("im_group_setting", "update_by"),
            new MemberColumn("merchant_chapter_application", "merchant_id"),
            new MemberColumn("merchant_chapter_offer", "merchant_id"),
            new MemberColumn("merchant_crm_marketing_consent", "merchant_id"),
            new MemberColumn("merchant_customer_note", "deleted_by"),
            new MemberColumn("merchant_redemption_anchor", "updated_by"),
            new MemberColumn("merchant_subscription", "merchant_id"),
            new MemberColumn("minor_guardian_authorization", "revoked_by"),
            new MemberColumn("npc_asr_intent", "user_id"),
            new MemberColumn("npc_chat_log", "user_id"),
            new MemberColumn("npc_chat_request", "user_id"),
            new MemberColumn("coop_invite", "from_id"),
            MemberColumn.when("coop_invite", "to_id", "to_type", "merchant"),
            new MemberColumn("coop_order", "from_id"),
            MemberColumn.when("coop_order", "to_id", "to_type", "merchant"),
            new MemberColumn("coop_perk", "merchant_id"),
            new MemberColumn("coop_perk_template", "merchant_id"),
            new MemberColumn("coop_review", "from_id"),
            new MemberColumn("coop_review", "to_id"),
            new MemberColumn("coop_settlement", "merchant_id"),
            new MemberColumn("official_broadcast", "sender_account"),
            new MemberColumn("official_event", "paused_by"),
            new MemberColumn("official_event", "sender_account"),
            new MemberColumn("official_event_mission_evidence", "operated_by"),
            new MemberColumn("official_event_party", "invited_by"),
            MemberColumn.when("official_event_party", "party_id", "party_type", "OFFICIAL"),
            new MemberColumn("pms_sku_booking_rule", "updated_by"),
            MemberColumn.unless("product_role", "entity_id", "entity_type", "CLUB"),
            new MemberColumn("orient_safety_rule", "update_by"),
            new MemberColumn("orient_task_alternative", "create_by"),
            new MemberColumn("orient_task_attempt", "review_by"),
            new MemberColumn("play_predict_result", "settled_by"),
            new MemberColumn("redemption", "merchant_id"),
            new MemberColumn("redemption", "operator_id"),
            MemberColumn.when("settlement_detail", "receiver_id", "receiver_type", "merchant"),
            new MemberColumn("team_event_command_receipt", "actor_id"),
            new MemberColumn("topic_sale_canonical_draft", "updated_by"),
            new MemberColumn("workshop_draft_lineage", "buyer_id"),
            new MemberColumn("workshop_install", "buyer_id"),
            new MemberColumn("workshop_order", "buyer_id"),
            new MemberColumn("workshop_version", "seller_id"));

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
        // 只取库里确有的列；类型条件以上面的登记为准，information_schema 不带
        Set<String> existing = mapper.selectExistingColumns(OTHER_COLUMNS).stream()
                .map(MemberColumn::key).collect(Collectors.toSet());
        OTHER_COLUMNS.stream().filter(column -> existing.contains(column.key())).forEach(columns::add);
        for (MemberColumn column : columns) {
            if (!IDENTIFIER.matcher(column.getTableName()).matches()
                    || !IDENTIFIER.matcher(column.getColumnName()).matches()
                    || column.getTypeColumn() != null && !IDENTIFIER.matcher(column.getTypeColumn()).matches()) {
                throw new ServiceException("账号数据核对不可用");
            }
        }
        return columns;
    }
}
