package com.chengyinhub.business.it;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * be-platform B06:migration_20261219_platform_metrics.sql 的视图在真 MySQL 8 上的口径。
 *
 * <p>真迁移 + 生产基线 DDL(base_schema_20260818.sql)+ 路线局迁移;夹具时间相对库当天(CURDATE)。
 * 覆盖:测试/内部账号排除(含事后补标)、一单多席只算一单、全额退款单不算有效、免单定价、
 * 二报/二次完赛 7/28/56 天成熟队列(未成熟 cohort 不出行)、真实开局需有推进回执、迁移重复执行幂等。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PlatformMetricsViewsMySqlIT {
    private JdbcTemplate db;
    private LocalDate today;

    @BeforeAll
    void schema() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertNotNull(host, "必须由已批准测试环境显式配置 MySQL host");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host), "只允许隔离的回环测试实例");
        DriverManagerDataSource source = new DriverManagerDataSource(MybatisItDatabase.url("platform_metrics_views"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        Path root = Files.exists(Paths.get("sql/base_schema_20260818.sql")) ? Paths.get("") : Paths.get("..");
        String base = Files.readString(root.resolve("sql/base_schema_20260818.sql"));
        for (String table : List.of("ums_member", "cms_registration", "refund_application", "biz_event_log", "sys_config")) {
            db.execute(ddl(base, "CREATE TABLE `" + table + "` ("));
        }
        db.execute("CREATE TABLE cms_topic(id BIGINT PRIMARY KEY, complete_rule_json JSON NULL)");
        try (Connection connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_20260823_topic_route_graph.sql",
                    "sql/migration_20261219_platform_metrics.sql");
        }
        // 重复执行必须幂等:列/索引不重复、视图被替换、配置行不重复。
        try (Connection connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_20261219_platform_metrics.sql");
        }
        today = db.queryForObject("SELECT CURDATE()", java.sql.Date.class).toLocalDate();
        fixtures();
    }

    private static String ddl(String script, String head) {
        int from = script.indexOf(head);
        int close = script.indexOf("\n) ENGINE", from);
        int end = script.indexOf(';', close);
        assertTrue(from >= 0 && close > from && end > close, "DDL not found: " + head);
        return script.substring(from, end);
    }

    private String at(int daysAgo, String time) {
        return today.minusDays(daysAgo) + " " + time;
    }

    private void member(long id, int testType) {
        db.update("INSERT INTO ums_member(id, test_account_type) VALUES(?, ?)", id, testType);
    }

    private void registration(long id, long member, String parent, String paidAt, String amount, int paymentStatus) {
        db.update("INSERT INTO cms_registration(id, registration_no, parent_order_no, owner_type, owner_id, ticket_id,"
                + " ticket_price, member_id, original_amount, total_amount, payable_amount, payment_status,"
                + " payment_time, registration_status, pay_expire_time, create_time)"
                + " VALUES(?, ?, ?, 1, 300, 1, ?, ?, ?, ?, ?, ?, ?, 2, ?, ?)",
                id, "R" + id, parent, amount, member, amount, amount, amount, paymentStatus, paidAt, paidAt, paidAt);
    }

    private void refund(long id, long registration, long member, String amount, int status, int payout, String at) {
        db.update("INSERT INTO refund_application(id, source_type, source_id, member_id, refund_amount, status,"
                + " payout_status, reviewed_at, create_time, del_flag) VALUES(?, 'registration', ?, ?, ?, ?, ?, ?, ?, 0)",
                id, registration, member, amount, status, payout, at, at);
    }

    private void session(long id, long member, long topic, String instance, int status, String completedAt) {
        db.update("INSERT INTO topic_route_session(id, activity_id, topic_id, member_id, play_instance_id, config_version,"
                + " config_snapshot_json, state_json, status, seed, version, completed_at, create_time, update_time)"
                + " VALUES(?, 0, ?, ?, ?, 1, JSON_OBJECT(), JSON_OBJECT(), ?, 1, 0, ?, ?, ?)",
                id, topic, member, instance, status, completedAt, at(120, "09:00:00"), at(120, "09:00:00"));
    }

    private void action(long id, long session, long member, String createdAt) {
        db.update("INSERT INTO topic_route_action(id, session_id, member_id, node_id, action_id, receipt_id, outcome_code,"
                + " response_json, create_time) VALUES(?, ?, ?, 1, ?, ?, 'OK', JSON_OBJECT(), ?)",
                id, session, member, "a" + id, "r" + id, createdAt);
    }

    private void fixtures() {
        member(1, 0); member(2, 1); member(3, 0); member(4, 0); member(5, 0); member(6, 0); member(7, 0);
        // m1:D100 首单,D95 二单(7 天内),D60 三单
        registration(101, 1, null, at(100, "10:00:00"), "10.00", 2);
        registration(102, 1, null, at(95, "10:00:00"), "10.00", 2);
        registration(103, 1, null, at(60, "10:00:00"), "10.00", 2);
        // m2 测试账号:同样形状,必须整体排除
        registration(201, 2, null, at(100, "10:00:00"), "10.00", 2);
        registration(202, 2, null, at(99, "10:00:00"), "10.00", 2);
        // m3:D100 一单两席(同 parent),D70 二单(30 天后:只进 56 天窗口)
        registration(301, 3, "P3", at(100, "11:00:00"), "10.00", 2);
        registration(302, 3, "P3", at(100, "11:00:00"), "10.00", 2);
        registration(303, 3, null, at(70, "11:00:00"), "10.00", 2);
        // m4:D100 单已全额退款到账 ⇒ 无效;D90 单成为首笔有效
        registration(401, 4, null, at(100, "12:00:00"), "10.00", 2);
        refund(1, 401, 4, "10.00", 1, 1, at(99, "12:00:00"));
        registration(402, 4, null, at(90, "12:00:00"), "10.00", 2);
        // m5:3 天前首单 ⇒ 任何窗口都未成熟,不出 cohort 行
        registration(501, 5, null, at(3, "10:00:00"), "10.00", 2);
        // m6:D100 免单
        registration(601, 6, null, at(100, "13:00:00"), "0.00", 2);
        // m7:已退款状态(payment_status=4)与驳回的退款申请
        registration(701, 7, null, at(100, "14:00:00"), "10.00", 4);
        refund(2, 701, 7, "10.00", 2, 0, at(99, "14:00:00"));
        refund(3, 201, 2, "10.00", 1, 1, at(99, "14:00:00"));

        // 路线局:m1 D100 完成、D98 重玩完成、一局进行中;m2 测试两局完成;m3 D100 完成 + 一局无回执
        session(1, 1, 300, "default", 1, at(100, "15:00:00"));
        session(2, 1, 300, "replay:1", 1, at(98, "15:00:00"));
        session(3, 1, 301, "default", 0, null);
        session(4, 2, 300, "default", 1, at(100, "15:00:00"));
        session(5, 2, 301, "default", 1, at(99, "15:00:00"));
        session(6, 3, 300, "default", 1, at(100, "16:00:00"));
        session(7, 3, 301, "default", 0, null);
        action(1, 1, 1, at(100, "14:10:00"));
        action(2, 1, 1, at(100, "14:00:00"));
        action(3, 4, 2, at(100, "14:00:00"));
        action(4, 6, 3, at(100, "15:30:00"));

        // 客户端事件:真实账号 / 测试包快照 / 事后补标的测试账号
        db.update("INSERT INTO biz_event_log(id, event_name, member_id, occurred_at, create_time, platform, region,"
                + " is_test_account) VALUES (1, 'content_view', 1, NOW(), NOW(), 'ios', 'US', 0),"
                + " (2, 'content_view', 1, NOW(), NOW(), 'ios', 'US', 1),"
                + " (3, 'content_view', 2, NOW(), NOW(), 'android', 'CN', 0)");
    }

    @Test
    void migrationIsIdempotentAndFlagDefaultsOff() {
        assertEquals(6, db.queryForObject("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()"
                + " AND table_name = 'biz_event_log' AND column_name IN ('platform','app_version','region','revision_no',"
                + "'entry_channel','is_test_account')", Integer.class).intValue());
        assertEquals(1, db.queryForObject("SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics"
                + " WHERE table_schema = DATABASE() AND table_name = 'biz_event_log'"
                + " AND index_name = 'idx_biz_event_test_name_time'", Integer.class).intValue());
        assertEquals(List.of("false"), db.queryForList("SELECT config_value FROM sys_config"
                + " WHERE config_key = 'feature.flag.platformMetrics'", String.class));
        assertEquals(9, db.queryForObject("SELECT COUNT(*) FROM information_schema.views WHERE table_schema = DATABASE()"
                + " AND table_name LIKE 'v\\_qm\\_%'", Integer.class).intValue());
    }

    @Test
    void validSignupsDedupeSeatsDropRefundedAndTestAndRankPerMember() {
        List<Map<String, Object>> rows = db.queryForList("SELECT member_id, order_key, pricing, signup_rank"
                + " FROM v_qm_valid_signup ORDER BY member_id, signup_rank");
        assertEquals(List.of("1:registration:101:PAID:1", "1:registration:102:PAID:2", "1:registration:103:PAID:3",
                        "3:P3:PAID:1", "3:registration:303:PAID:2", "4:registration:402:PAID:1",
                        "5:registration:501:PAID:1", "6:registration:601:FREE:1"),
                rows.stream().map(r -> r.get("member_id") + ":" + r.get("order_key") + ":" + r.get("pricing")
                        + ":" + r.get("signup_rank")).toList());
        assertEquals(List.of(1L, 3L), db.queryForList("SELECT member_id FROM v_qm_second_signup ORDER BY member_id",
                Long.class));
    }

    @Test
    void secondSignupCohortsOnlyMatureRowsWithWindowedNumerators() {
        List<String> rows = db.queryForList("SELECT DATEDIFF(CURDATE(), cohort_date) AS age, window_days, first_pricing,"
                        + " denominator, numerator FROM v_qm_second_signup_cohort ORDER BY age DESC, first_pricing, window_days")
                .stream().map(r -> r.get("age") + "d/" + r.get("window_days") + "/" + r.get("first_pricing") + ":"
                        + r.get("numerator") + "/" + r.get("denominator")).toList();
        assertEquals(List.of(
                "100d/7/FREE:0/1", "100d/28/FREE:0/1", "100d/56/FREE:0/1",
                "100d/7/PAID:1/2", "100d/28/PAID:1/2", "100d/56/PAID:2/2",
                "90d/7/PAID:0/1", "90d/28/PAID:0/1", "90d/56/PAID:0/1"), rows,
                "测试账号不进分母;m3 的 30 天后二单只进 56 天窗口;3 天前的 cohort 未成熟不出行");
    }

    @Test
    void completionRealStartAndSecondCompletionExcludeTestAccounts() {
        assertEquals(List.of(1L, 2L, 6L), db.queryForList("SELECT session_id FROM v_qm_completion ORDER BY session_id",
                Long.class));
        List<Map<String, Object>> starts = db.queryForList("SELECT session_id, real_started_at FROM v_qm_real_start"
                + " ORDER BY session_id");
        assertEquals(List.of(1L, 6L), starts.stream().map(r -> ((Number) r.get("session_id")).longValue()).toList(),
                "无推进回执的局不算真实开局;测试账号的局排除");
        assertTrue(String.valueOf(starts.get(0).get("real_started_at")).contains("14:00"), "取最早一条回执");
        assertEquals(List.of("1:1:2:1"), db.queryForList("SELECT member_id, first_session_id, second_session_id,"
                        + " second_same_topic FROM v_qm_second_completion").stream()
                .map(r -> r.get("member_id") + ":" + r.get("first_session_id") + ":" + r.get("second_session_id")
                        + ":" + r.get("second_same_topic")).toList());
        assertEquals(List.of("7:1/2", "28:1/2", "56:1/2"), db.queryForList("SELECT window_days, denominator, numerator"
                        + " FROM v_qm_second_completion_cohort WHERE DATEDIFF(CURDATE(), cohort_date) = 100"
                        + " ORDER BY window_days").stream()
                .map(r -> r.get("window_days") + ":" + r.get("numerator") + "/" + r.get("denominator")).toList());
    }

    @Test
    void refundsAndClientEventsExcludeTestAccountsIncludingRetroactiveMarks() {
        assertEquals(List.of("1:4:1"), db.queryForList("SELECT refund_id, member_id, settled FROM v_qm_refund").stream()
                .map(r -> r.get("refund_id") + ":" + r.get("member_id") + ":" + r.get("settled")).toList(),
                "驳回的退款与测试账号的退款都不进视图");
        assertEquals(List.of(1L), db.queryForList("SELECT event_id FROM v_qm_client_event ORDER BY event_id", Long.class),
                "测试包快照与事后补标的测试账号都被排除");
    }
}
