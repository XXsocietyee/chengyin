package com.chengyinhub.business.accountlink;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 对账建表语句：每个像是指向会员、但列名不以 member_id 结尾的 BIGINT 列，要么由 AccountDataInspector 查，
 * 要么在这里写明为什么不算数据。漏掉一列，合并账号时那部分数据就会跟着停用账号一起消失。
 */
class AccountDataInspectorCoverageTest {
    private static final Path REPO = Files.isDirectory(Path.of("chengyinhub-admin/sql")) ? Path.of("") : Path.of("..");
    private static final Pattern TABLE = Pattern.compile(
            "create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?`?(\\w+)`?\\s*\\((.*?)\\n\\s*\\)[^,;\\n]*;",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Pattern BIGINT = Pattern.compile("^\\s*`?(\\w+)`?\\s+bigint\\b(.*)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern MEMBER_NAME = Pattern.compile("(owner|user|author|creator|buyer|seller|payer|sender"
            + "|receiver|recipient|actor|operator|from|to|submitter)_id|recipient|sender_account|\\w+_by");
    private static final Pattern MEMBER_COMMENT = Pattern.compile("comment\\s+'.*(member_?id|ums_member|会员\\s*id)",
            Pattern.CASE_INSENSITIVE);

    /** 看过代码、确认不算会员数据的列。新增一项要写清属于哪一类。 */
    private static final Map<String, List<String>> NOT_MEMBER_DATA = Map.of(
            "主题、活动、帖子、队伍、俱乐部或门店的编号", List.of(
                    "cms_registration.owner_id", "cms_registration_seat_invitation.owner_id",
                    "coop_settlement_cash_contribution.owner_id", "ecom_combine_order.seller_id",
                    "ecom_order_seller.seller_id", "ecom_sub_merchant.owner_id", "game_story_state.owner_id",
                    "marketing_offer.owner_id", "marketing_revenue_allocation.owner_id", "marketing_tier.owner_id",
                    "merchant_crm_delivery_guard.recipient_id", "merchant_redemption_anchor.merchant_id",
                    "oms_ticket.owner_id", "play_team.owner_id", "refund_application.owner_id", "ums_comment.owner_id"),
            "后台操作人（sys_user）", List.of(
                    "audit_appeal.handled_by", "club_corporate_payee_profile.created_by",
                    "club_corporate_payee_profile.verified_by", "club_edition_hours_correction.previous_confirmed_by",
                    "club_edition_hours_correction.reopened_by", "club_extra_hours_approval.approved_by",
                    "club_payable.created_by", "club_payable_batch.confirmed_by", "club_payable_batch.paid_by",
                    "club_quality_decision.confirmed_by", "marketing_channel_voucher.issued_by",
                    "marketing_channel_voucher_account.create_by", "marketing_revenue_rule.create_by",
                    "merchant_claim_batch_command.actor_id", "official_event_audit_log.operator_id",
                    "official_event_operator_authorization.granted_by",
                    "official_event_operator_authorization.revoked_by", "official_event_party.status_by",
                    "orient_score_ledger.operator_id", "player_withdrawal_cooldown_config_audit.changed_by",
                    "topic_edition_finalization.finalized_by", "ums_member_withdrawal.audit_by",
                    "ums_member_withdrawal.handle_by", "user_invoice_processing_audit.actor_id"),
            "被动收到的消息", List.of(
                    "committed_official_notice_wx.recipient", "im_message.receiver_id", "im_notification_intent.recipient"),
            "同一行另有 member_id 列会被查到", List.of(
                    "coop_invite_request_receipt.from_id", "coop_invite_request_receipt.to_id",
                    "member_capability.granted_by", "member_cash_withdraw.audit_by",
                    "member_cash_withdraw.pending_member_key"),
            "头像送审也写这里，不能一概算数据；本人内容由 audit_task.submitter_id 判断", List.of(
                    "audit_record.operator_id"));

    @Test
    void everyMemberReferenceIsCheckedOrExplained() throws IOException {
        Set<String> checked = AccountDataInspector.OTHER_COLUMNS.stream().map(MemberColumn::key).collect(Collectors.toSet());
        Set<String> explained = NOT_MEMBER_DATA.values().stream().flatMap(List::stream).collect(Collectors.toSet());
        Map<String, String> candidates = candidates();
        assertTrue(candidates.size() > 100, "建表语句没有被正确解析：" + candidates.size());

        Set<String> unclassified = new TreeSet<>(candidates.keySet());
        unclassified.removeAll(checked);
        unclassified.removeAll(explained);
        assertEquals(Set.of(), unclassified, () -> "这些列可能指向会员：存会员号就登记到 AccountDataInspector.OTHER_COLUMNS，"
                + "否则在 NOT_MEMBER_DATA 写明原因。来源：" + unclassified.stream().map(key -> key + "@" + candidates.get(key)).toList());

        Set<String> both = new HashSet<>(checked);
        both.retainAll(explained);
        assertEquals(Set.of(), both, "同一列不能既查又豁免");
    }

    /** 查询会把登记原样拼进 SQL；表名、列名或类型列写错会让每次合并都失败。 */
    @Test
    void everyRegisteredColumnExistsInTheSchema() throws IOException {
        Map<String, Set<String>> tables = new TreeMap<>();
        for (Path file : schemaFiles()) {
            Matcher table = TABLE.matcher(Files.readString(file, StandardCharsets.UTF_8));
            while (table.find()) {
                Set<String> columns = tables.computeIfAbsent(table.group(1).toLowerCase(Locale.ROOT), key -> new HashSet<>());
                for (String line : table.group(2).split("\n")) {
                    Matcher name = Pattern.compile("^\\s*`?(\\w+)`?\\s").matcher(line);
                    if (name.find()) columns.add(name.group(1).toLowerCase(Locale.ROOT));
                }
            }
        }
        for (MemberColumn column : AccountDataInspector.OTHER_COLUMNS) {
            Set<String> columns = tables.getOrDefault(column.getTableName(), Set.of());
            assertTrue(columns.contains(column.getColumnName()), column.key());
            assertTrue(column.getTypeColumn() == null || columns.contains(column.getTypeColumn()),
                    column.getTableName() + "." + column.getTypeColumn());
        }
    }

    private static Map<String, String> candidates() throws IOException {
        Map<String, String> found = new TreeMap<>();
        for (Path file : schemaFiles()) {
            Matcher table = TABLE.matcher(Files.readString(file, StandardCharsets.UTF_8));
            while (table.find()) {
                String name = table.group(1).toLowerCase(Locale.ROOT);
                if (name.contains("_bak") || name.startsWith("sys_")) continue;
                for (String line : table.group(2).split("\n")) {
                    Matcher column = BIGINT.matcher(line);
                    if (!column.matches()) continue;
                    String key = column.group(1).toLowerCase(Locale.ROOT);
                    if (!key.endsWith("member_id") && (MEMBER_NAME.matcher(key).matches()
                            || MEMBER_COMMENT.matcher(column.group(2)).find())) {
                        found.putIfAbsent(name + "." + key, file.getFileName().toString());
                    }
                }
            }
        }
        return found;
    }

    /** 建表与加列语句里所有以 member_id 结尾的列，格式「表.列」；备份表除外。 */
    static Set<String> memberIdColumns() throws IOException {
        Pattern statement = Pattern.compile("(create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?|alter\\s+table\\s+)`?(\\w+)`?",
                Pattern.CASE_INSENSITIVE);
        Pattern column = Pattern.compile("(?:^|[(,]|\\bcolumn|\\badd)\\s*`?(\\w*member_id)`?\\s+(?:bigint|int|varchar)\\b",
                Pattern.CASE_INSENSITIVE);
        Set<String> found = new TreeSet<>();
        for (Path file : schemaFiles()) {
            String sql = Files.readString(file, StandardCharsets.UTF_8).replaceAll("(?m)--.*$", "")
                    .replaceAll("(?i)comment\\s*=?\\s*'[^']*'", "");
            Matcher start = statement.matcher(sql);
            while (start.find()) {
                String name = start.group(2).toLowerCase(Locale.ROOT);
                if (name.startsWith("_bak") || name.contains("_bak_") || name.endsWith("_bak")) continue;
                // 注释已去掉，语句体到分号为止
                int end = sql.indexOf(';', start.end());
                Matcher match = column.matcher(sql.substring(start.end(), end < 0 ? sql.length() : end));
                while (match.find()) found.add(name + "." + match.group(1).toLowerCase(Locale.ROOT));
            }
        }
        return found;
    }

    private static List<Path> schemaFiles() throws IOException {
        List<Path> files = new ArrayList<>(List.of(REPO.resolve("sql/base_schema_20260818.sql")));
        try (var migrations = Files.list(REPO.resolve("chengyinhub-admin/sql"))) {
            migrations.filter(file -> file.getFileName().toString().matches("migration_.*\\.sql")).sorted().forEach(files::add);
        }
        return files;
    }
}
