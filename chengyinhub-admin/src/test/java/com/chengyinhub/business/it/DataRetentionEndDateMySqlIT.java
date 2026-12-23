package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.CmsSupportTicketMapper;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.mapper.MemberCashWithdrawMapper;
import com.chengyinhub.business.service.impl.CmsSupportTicketServiceImpl;
import com.chengyinhub.business.service.impl.DataRetentionEndDateService;
import com.chengyinhub.business.task.DataRetentionEndDateTask;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.mapping.ParameterMapping;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 留存到期清理(dataRetentionEndDateTask)在真 MySQL 8 + 真 mapper XML 上:提现收款 openid、同意记录 IP、
 * 客服工单联系方式。表结构取自仓库:base_schema 的 member_cash_withdraw / consent_record / account_deregistration,
 * 资金事实与同意范围迁移、cms_support_ticket 建表迁移,最后叠加本 PR 的迁移(含两次执行)。
 * 一类一库 data_retention_end_date,结束 DROP 并回读确认。
 */
@Timeout(180)
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT", matches = "1")
class DataRetentionEndDateMySqlIT {

    private static final String SUITE = "data_retention_end_date";
    private static final String MIGRATION = "sql/migration_20261222_data_retention_end_dates.sql";
    private static final long DAY = 24L * 60 * 60 * 1000;

    private static DriverManagerDataSource dataSource;
    private static JdbcTemplate db;
    private static SqlSessionTemplate sql;
    private static String database;
    /** 迁移前插入的已完结工单:回填后的完结时间与 update_time。 */
    private static Timestamp legacyClosedTime;
    private static Timestamp legacyUpdateTime;
    private static Timestamp legacyUpdateTimeBefore;
    private static long migrationStartedAt;

    @BeforeAll
    static void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = new DriverManagerDataSource(MybatisItDatabase.url(SUITE),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        database = MybatisItDatabase.databaseName(SUITE);
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8."), "必须使用 MySQL 8,实际 " + version);
        String base = repoFile("sql/base_schema_20260818.sql");
        try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
            st.execute("SET FOREIGN_KEY_CHECKS=0");
            for (String table : Arrays.asList("member_cash_withdraw_fund_fact", "member_cash_withdraw",
                    "consent_record", "account_deregistration")) {
                st.execute("DROP TABLE IF EXISTS `" + table + "`");
            }
            st.execute("SET FOREIGN_KEY_CHECKS=1");
            for (String table : Arrays.asList("member_cash_withdraw", "consent_record", "account_deregistration")) {
                st.execute(createTable(base, table));
            }
            ItSchema.applyMigrations(c, "sql/migration_20261023_wx_pay_order_intent.sql",
                    "sql/migration_20261023_cash_withdraw_fund_fact.sql",
                    "sql/migration_20261025_cash_withdraw_fund_request_compat.sql",
                    "sql/migration_merchant_onsite_consent_scope_20260815.sql",
                    "sql/migration_20261203_support_ticket.sql");
        }
        // 迁移前就已完结的工单:回填按「迁移日与 update_time 取较晚」,且 update_time 不变。
        legacyUpdateTimeBefore = new Timestamp((System.currentTimeMillis() - 400 * DAY) / 1000 * 1000);
        db.update("insert into cms_support_ticket(ticket_no, member_id, ticket_type, contact, content, status, source_ip,"
                + " create_time, update_time) values('LEGACY-1', 5, 'consult', 'legacy-contact', 'q', 2, 'ip', ?, ?)",
                legacyUpdateTimeBefore, legacyUpdateTimeBefore);
        migrationStartedAt = System.currentTimeMillis() / 1000 * 1000;
        try (Connection c = dataSource.getConnection()) {
            runMigrationFile(c);
            runMigrationFile(c); // 可重复执行
        }
        legacyClosedTime = db.queryForObject("select closed_time from cms_support_ticket where ticket_no='LEGACY-1'", Timestamp.class);
        legacyUpdateTime = db.queryForObject("select update_time from cms_support_ticket where ticket_no='LEGACY-1'", Timestamp.class);

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/ConsentRecordMapper.xml"),
                new ClassPathResource("mapper/business/MemberCashWithdrawMapper.xml"),
                new ClassPathResource("mapper/business/CmsSupportTicketMapper.xml"));
        sql = new SqlSessionTemplate(factory.getObject());
    }

    @AfterAll
    static void cleanup() {
        if (database == null) return;
        assertTrue(database.matches("chengyin_mybatis_data_retention_end_date[a-z0-9_]*"), "只许 DROP 本套 scratch");
        JdbcTemplate admin = new JdbcTemplate(new DriverManagerDataSource("jdbc:mysql://127.0.0.1:"
                + MybatisItDatabase.port() + "/?useSSL=false&allowPublicKeyRetrieval=true",
                MybatisItDatabase.user(), MybatisItDatabase.password()));
        admin.execute("DROP DATABASE `" + database + "`");
        assertEquals(0, admin.queryForObject("select count(*) from information_schema.schemata where schema_name=?",
                Integer.class, database), "scratch 清理必须回读确认");
    }

    @BeforeEach
    void wipe() {
        db.execute((ConnectionCallback<Void>) c -> {
            try (Statement st = c.createStatement()) {
                // 资金事实表有禁删触发器;TRUNCATE 不触发触发器,外键检查在本连接内暂关。
                st.execute("SET FOREIGN_KEY_CHECKS=0");
                for (String table : Arrays.asList("member_cash_withdraw_fund_fact", "member_cash_withdraw",
                        "consent_record", "account_deregistration", "wx_pay_order_intent")) {
                    st.execute("TRUNCATE TABLE `" + table + "`");
                }
                st.execute("DELETE FROM cms_support_ticket WHERE ticket_no <> 'LEGACY-1'");
                st.execute("SET FOREIGN_KEY_CHECKS=1");
            }
            return null;
        });
    }

    // ==================== 迁移 ====================

    @Test
    void migrationBackfillsClosedTicketsFromTheMigrationDayAndKeepsUpdateTime() {
        assertNotNull(legacyClosedTime);
        assertTrue(legacyClosedTime.getTime() >= migrationStartedAt - 2000, "完结时间应取迁移当天(晚于 update_time)");
        assertEquals(legacyUpdateTimeBefore, legacyUpdateTime, "回填不得改 update_time");
        assertEquals(1, db.queryForObject("select count(*) from information_schema.statistics where table_schema=database()"
                + " and table_name='cms_support_ticket' and index_name='idx_support_ticket_closed' and seq_in_index=2", Integer.class));
    }

    // ==================== 开关 ====================

    @Test
    void everythingOffChangesNothing() {
        seedEverything();
        String before = snapshot();
        task().run();
        assertEquals(before, snapshot());
    }

    @Test
    void countOnlyChangesNothing() {
        seedEverything();
        String before = snapshot();
        DataRetentionEndDateTask task = task();
        enableAll(task, true);
        task.run();
        assertEquals(before, snapshot());
    }

    // ==================== (a2) 向个人出款:提现收款 openid ====================

    @Test
    void paymentOpenidIsClearedOnlyAfterTheFullPeriodFromTheLastEvent() {
        long now = System.currentTimeMillis();
        long dayAfter = withdrawal(1, 1, now - 1097 * DAY);   // 期满后一天
        long dayBefore = withdrawal(2, 1, now - 1095 * DAY);  // 期满前一天
        long lateQuery = withdrawal(3, 1, now - 1200 * DAY);
        db.update("update member_cash_withdraw set last_query_time=? where id=?", ts(now - 1000 * DAY), lateQuery);
        long refunded = withdrawal(4, 2, now - 1200 * DAY);
        db.update("update member_cash_withdraw set balance_deduct_id=11, balance_refund_id=12 where id=?", refunded);

        runPayment(false);

        assertNull(openid(dayAfter));
        assertEquals("openid-2", openid(dayBefore));
        assertEquals("openid-3", openid(lateQuery), "最后事件(查单)晚于期限起点,不清");
        assertNull(openid(refunded));
        Map<String, Object> row = db.queryForMap("select amount, out_batch_no, transfer_batch_id, wechat_detail_id, finish_time,"
                + " status from member_cash_withdraw where id=?", dayAfter);
        assertEquals("CW" + dayAfter, row.get("out_batch_no"));
        assertEquals("TB" + dayAfter, row.get("transfer_batch_id"));
        assertEquals("WD" + dayAfter, row.get("wechat_detail_id"));
        assertEquals(0, new java.math.BigDecimal("12.34").compareTo((java.math.BigDecimal) row.get("amount")));
    }

    @Test
    void paymentOpenItemsAreNeverFinished() {
        long old = System.currentTimeMillis() - 1500 * DAY;
        long processing = withdrawal(1, 0, old);
        db.update("update member_cash_withdraw set finish_time=null where id=?", processing);
        long manual = withdrawal(2, 3, old);
        long review = withdrawal(3, 4, old);
        long frozen = withdrawal(4, 1, old);
        db.update("update member_cash_withdraw set frozen=1, frozen_at=? where id=?", ts(old), frozen);
        long noBatch = withdrawal(5, 1, old);
        db.update("update member_cash_withdraw set transfer_batch_id=null where id=?", noBatch);
        long failedNotRefunded = withdrawal(6, 2, old);
        db.update("update member_cash_withdraw set balance_deduct_id=21, balance_refund_id=null where id=?", failedNotRefunded);
        long unknown = withdrawal(7, 1, old);
        fact(unknown, "UNKNOWN", old);
        long laterRefund = withdrawal(8, 2, old);
        fact(laterRefund, "DEBIT", old);
        fact(laterRefund, "REFUND", System.currentTimeMillis() - 10 * DAY);
        long debitNoRefund = withdrawal(9, 2, old);
        fact(debitNoRefund, "DEBIT", old);
        long resolvedUnknown = withdrawal(10, 1, old);
        fact(resolvedUnknown, "UNKNOWN", old);
        fact(resolvedUnknown, "SUCCESS", old + DAY);

        DataRetentionEndDateService.StepReport report = runPayment(false);

        for (long id : new long[]{processing, manual, review, frozen, noBatch, failedNotRefunded, unknown, laterRefund, debitNoRefund}) {
            assertNotNull(openid(id), "未完结或有未了事项的单不清 id=" + id);
        }
        assertNull(openid(resolvedUnknown), "未决结果已有终局事实的,按完结处理");
        assertEquals(1, report.changed);
        assertTrue(report.skipped.get("not_finished_or_open_items") >= 9);
    }

    // ==================== 玩家付款与向个人出款两步互不影响 ====================

    @Test
    void onlyThePlayerPaymentStepOnLeavesEveryPayoutRowUnchanged() {
        seedEverything();
        String payouts = db.queryForList(PAYOUT_ROWS).toString();
        DataRetentionEndDateTask task = task();
        ReflectionTestUtils.setField(task, "playerPaymentEnabled", true);
        ReflectionTestUtils.setField(task, "playerPaymentCountOnly", false);
        task.run();
        assertEquals(payouts, db.queryForList(PAYOUT_ROWS).toString());
    }

    @Test
    void onlyThePayoutStepOnLeavesEveryPaymentRowUnchanged() {
        seedEverything();
        String payments = db.queryForList(PAYMENT_ROWS).toString();
        DataRetentionEndDateTask task = task();
        ReflectionTestUtils.setField(task, "payoutEnabled", true);
        ReflectionTestUtils.setField(task, "payoutCountOnly", false);
        task.run();
        assertEquals(payments, db.queryForList(PAYMENT_ROWS).toString());
        assertEquals(0, db.queryForObject("select count(*) from member_cash_withdraw where status = 1 and openid is not null",
                Integer.class), "出款步确实跑了");
    }

    // ==================== (b) 同意记录 IP ====================

    @Test
    void consentStillValidIsUntouchedAndWithdrawnChainsLoseOnlyTheIp() {
        long now = System.currentTimeMillis();
        long valid = consent(1, "privacy_policy", "app_launch", "AGREE", now - 2000 * DAY);
        long agreed = consent(2, "privacy_policy", "app_launch", "AGREE", now - 1500 * DAY);
        long revoked = consent(2, "privacy_policy", "app_launch", "REVOKE", now - 1097 * DAY);
        long recentAgree = consent(3, "privacy_policy", "app_launch", "AGREE", now - 1500 * DAY);
        long recentRevoke = consent(3, "privacy_policy", "app_launch", "REVOKE", now - 1095 * DAY);
        long otherScene = consent(2, "privacy_policy", "roam_location", "AGREE", now - 1500 * DAY);
        // 撤回后又同意:旧同意与撤回清 IP,新同意不动。
        long first = consent(4, "privacy_policy", "app_launch", "AGREE", now - 1600 * DAY);
        long withdrawal = consent(4, "privacy_policy", "app_launch", "REVOKE", now - 1500 * DAY);
        long again = consent(4, "privacy_policy", "app_launch", "AGREE", now - 1400 * DAY);

        runConsent(false);

        assertEquals("ip-" + valid, ip(valid));
        assertNull(ip(agreed));
        assertNull(ip(revoked));
        assertEquals("ip-" + recentAgree, ip(recentAgree), "撤回不满三年");
        assertEquals("ip-" + recentRevoke, ip(recentRevoke));
        assertEquals("ip-" + otherScene, ip(otherScene), "别的同意链不受影响");
        assertNull(ip(first));
        assertNull(ip(withdrawal));
        assertEquals("ip-" + again, ip(again), "撤回后再次同意,新同意仍有效");
        assertEquals(9, db.queryForObject("select count(*) from consent_record", Integer.class), "行一行不少");
    }

    @Test
    void deletedAccountsLoseConsentIpsAndUsageDataRowsAfterThreeYears() {
        long now = System.currentTimeMillis();
        long gone = 11;
        long a = consent(gone, "privacy_policy", "app_launch", "AGREE", now - 1500 * DAY);
        long usage = consent(gone, "usage_data", "app_launch", "AGREE", now - 1500 * DAY);
        deregistered(gone, now - 1097 * DAY);
        long recent = 12;
        long b = consent(recent, "privacy_policy", "app_launch", "AGREE", now - 1500 * DAY);
        long recentUsage = consent(recent, "usage_data", "app_launch", "AGREE", now - 1500 * DAY);
        deregistered(recent, now - 1095 * DAY);
        long living = 13;
        long livingUsage = consent(living, "usage_data", "app_launch", "AGREE", now - 1500 * DAY);

        runConsent(false);

        assertNull(ip(a));
        assertEquals(0, db.queryForObject("select count(*) from consent_record where id=?", Integer.class, usage));
        assertEquals("ip-" + b, ip(b));
        assertEquals(1, db.queryForObject("select count(*) from consent_record where id=?", Integer.class, recentUsage));
        assertEquals(1, db.queryForObject("select count(*) from consent_record where id=?", Integer.class, livingUsage));
        assertEquals(1, db.queryForObject("select count(*) from consent_record where id=?", Integer.class, a), "非 usage_data 行保留");
    }

    // ==================== (c) 客服工单 ====================

    @Test
    void ticketsClosedLongEnoughLoseContactAndIpButOpenTicketsAreNeverClosed() {
        long now = System.currentTimeMillis();
        long dayAfter = ticket("T1", 7, "consult", 2, now - 181 * DAY, now - 181 * DAY);
        long dayBefore = ticket("T2", 7, "consult", 2, now - 179 * DAY, now - 179 * DAY);
        long guest = ticket("T3", 0, "consult", 2, now - 300 * DAY, now - 300 * DAY);
        long waiting = ticket("T4", 8, "consult", 0, null, now - 120 * DAY);
        long refundWaiting = ticket("T5", 8, "refund", 1, null, now - 120 * DAY);
        long closedNoTime = ticket("T6", 9, "complaint", 2, null, now - 400 * DAY);
        Timestamp dayAfterUpdate = updateTime(dayAfter);

        DataRetentionEndDateService.StepReport report = runTicket(false);

        assertEquals("", contact(dayAfter));
        assertNull(db.queryForObject("select source_ip from cms_support_ticket where id=?", String.class, dayAfter));
        assertEquals(dayAfterUpdate, updateTime(dayAfter), "清理不冒充一次工单处理");
        assertEquals("contact-T2", contact(dayBefore));
        assertEquals("", contact(guest), "游客工单同样到期清理");
        assertEquals(0, status(waiting), "等待答复的工单不会被作业关闭");
        assertEquals(1, status(refundWaiting));
        assertEquals("contact-T4", contact(waiting));
        assertEquals(2, report.skipped.get("open_inactive_not_closed_by_job"));
        assertEquals(1, report.detail.get("open_inactive_refund_complaint_report"));
        assertNotNull(db.queryForObject("select closed_time from cms_support_ticket where id=?", Timestamp.class, closedNoTime),
                "已完结无完结时间的单记上首次发现时间");
        assertEquals("contact-T6", contact(closedNoTime), "从记上完结时间起才开始计期");
    }

    // ==================== 重复、批次上限、并发 ====================

    @Test
    void repeatingTheRunIsHarmless() {
        seedEverything();
        DataRetentionEndDateTask task = task();
        enableAll(task, false);
        task.run();
        String after = snapshot();
        task.run();
        assertEquals(after, snapshot());
        assertEquals(0, runPayment(false).changed);
        assertEquals(0, runConsent(false).changed);
        assertEquals(0, runTicket(false).changed);
    }

    @Test
    void batchLimitLeavesTheRestForTheNextRun() {
        long old = System.currentTimeMillis() - 1500 * DAY;
        for (int i = 1; i <= 5; i++) withdrawal(i, 1, old);
        DataRetentionEndDateService service = service();
        Date cutoff = new Date(System.currentTimeMillis() - 1096 * DAY);
        DataRetentionEndDateService.StepReport first = service.clearPayoutOpenids(cutoff, false, 2, 2);
        assertEquals(4, first.changed);
        assertEquals(1, first.skipped.get("batch_limit_next_run"));
        assertEquals(1, db.queryForObject("select count(*) from member_cash_withdraw where openid is not null", Integer.class));
        assertEquals(1, service.clearPayoutOpenids(cutoff, false, 2, 2).changed);
    }

    @Test
    void twoServersAtTheSameTimeChangeEachRowOnce() throws Exception {
        long now = System.currentTimeMillis();
        for (int i = 1; i <= 40; i++) {
            withdrawal(i, 1, now - 1500 * DAY);
            consent(100 + i, "privacy_policy", "app_launch", "AGREE", now - 1600 * DAY);
            consent(100 + i, "privacy_policy", "app_launch", "REVOKE", now - 1500 * DAY);
            ticket("C" + i, i, "consult", 2, now - 300 * DAY, now - 300 * DAY);
        }
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<?>> runs = new ArrayList<>();
        for (int k = 0; k < 2; k++) {
            DataRetentionEndDateTask task = task();
            enableAll(task, false);
            ReflectionTestUtils.setField(task, "batchSize", 3);
            runs.add(pool.submit(() -> { go.await(); task.run(); return null; }));
        }
        go.countDown();
        for (Future<?> run : runs) run.get(120, TimeUnit.SECONDS);
        pool.shutdown();
        assertEquals(0, db.queryForObject("select count(*) from member_cash_withdraw where openid is not null", Integer.class));
        assertEquals(0, db.queryForObject("select count(*) from consent_record where ip_address is not null", Integer.class));
        assertEquals(0, db.queryForObject("select count(*) from cms_support_ticket where ticket_no like 'C%' and contact <> ''", Integer.class));
        assertEquals(80, db.queryForObject("select count(*) from consent_record", Integer.class));
    }

    // ==================== 索引 ====================

    @Test
    void everyCandidateQueryUsesAnIndexOnManyRows() {
        bulk(20000);
        for (String table : Arrays.asList("member_cash_withdraw", "member_cash_withdraw_fund_fact", "consent_record",
                "account_deregistration", "cms_support_ticket")) {
            db.execute("ANALYZE TABLE " + table);
        }
        Date cutoff = new Date(System.currentTimeMillis() - 1096 * DAY);
        Date ticketCutoff = new Date(System.currentTimeMillis() - 180 * DAY);
        Date inactive = new Date(System.currentTimeMillis() - 90 * DAY);
        String ns = "com.chengyinhub.business.mapper.";
        Map<String, Map<String, Object>> statements = new java.util.LinkedHashMap<>();
        statements.put(ns + "MemberCashWithdrawMapper.countOpenidRetentionCandidates", params("cutoff", cutoff, "cap", 1000));
        statements.put(ns + "MemberCashWithdrawMapper.countOpenidRetentionNotFinished", params("cutoff", cutoff, "cap", 1000));
        statements.put(ns + "MemberCashWithdrawMapper.clearFinishedOpenid", params("cutoff", cutoff, "limit", 500));
        statements.put(ns + "ConsentRecordMapper.selectWithdrawnIpCandidateIds", params("cutoff", cutoff, "afterId", 0L, "limit", 500));
        statements.put(ns + "ConsentRecordMapper.selectDeletedAccountIpCandidateIds", params("cutoff", cutoff, "afterId", 0L, "limit", 500));
        statements.put(ns + "ConsentRecordMapper.selectDeletedAccountUsageDataIds", params("cutoff", cutoff, "afterId", 0L, "limit", 500));
        statements.put(ns + "CmsSupportTicketMapper.countClosedContactCandidates", params("cutoff", ticketCutoff, "cap", 1000));
        statements.put(ns + "CmsSupportTicketMapper.clearClosedContact", params("cutoff", ticketCutoff, "limit", 500));
        statements.put(ns + "CmsSupportTicketMapper.stampRetentionClosedTime", params("now", new Date(), "limit", 500));
        statements.put(ns + "CmsSupportTicketMapper.countClosedWithoutTime", params("cap", 1000));
        statements.put(ns + "CmsSupportTicketMapper.countOpenInactive", params("cutoff", inactive, "onlyTypes", null, "cap", 1000));
        for (Map.Entry<String, Map<String, Object>> e : statements.entrySet()) {
            List<Map<String, Object>> plan = explain(e.getKey(), e.getValue());
            System.out.println("EXPLAIN " + e.getKey());
            for (Map<String, Object> row : plan) {
                System.out.println("  table=" + row.get("table") + " type=" + row.get("type") + " key=" + row.get("key")
                        + " rows=" + row.get("rows") + " extra=" + row.get("Extra"));
                String table = String.valueOf(row.get("table"));
                if (table.startsWith("<") || "null".equals(table)) continue;
                assertNotEquals("ALL", row.get("type"), e.getKey() + " 全表扫描 " + table);
                assertNotNull(row.get("key"), e.getKey() + " 没用索引 " + table);
            }
        }
    }

    // ==================== fixture ====================

    private static DataRetentionEndDateService service() {
        CmsSupportTicketServiceImpl tickets = new CmsSupportTicketServiceImpl();
        ReflectionTestUtils.setField(tickets, "ticketMapper", sql.getMapper(CmsSupportTicketMapper.class));
        DataRetentionEndDateService service = new DataRetentionEndDateService();
        ReflectionTestUtils.setField(service, "memberCashWithdrawMapper", sql.getMapper(MemberCashWithdrawMapper.class));
        ReflectionTestUtils.setField(service, "consentRecordMapper", sql.getMapper(ConsentRecordMapper.class));
        ReflectionTestUtils.setField(service, "supportTicketService", tickets);
        return service;
    }

    private static DataRetentionEndDateTask task() {
        DataRetentionEndDateTask task = new DataRetentionEndDateTask();
        ReflectionTestUtils.setField(task, "service", service());
        return task;
    }

    private static void enableAll(DataRetentionEndDateTask task, boolean countOnly) {
        for (String step : Arrays.asList("playerPayment", "payout", "consent", "ticket")) {
            ReflectionTestUtils.setField(task, step + "Enabled", true);
            ReflectionTestUtils.setField(task, step + "CountOnly", countOnly);
        }
    }

    private static DataRetentionEndDateService.StepReport runPayment(boolean countOnly) {
        return service().clearPayoutOpenids(new Date(System.currentTimeMillis() - 1096 * DAY), countOnly, 500, 200);
    }

    private static DataRetentionEndDateService.StepReport runConsent(boolean countOnly) {
        return service().clearConsentIps(new Date(System.currentTimeMillis() - 1096 * DAY), countOnly, 500, 200);
    }

    private static DataRetentionEndDateService.StepReport runTicket(boolean countOnly) {
        long now = System.currentTimeMillis();
        return service().clearSupportTicketContacts(new Date(now), new Date(now - 180 * DAY), new Date(now - 90 * DAY),
                countOnly, 500, 200);
    }

    /** 每类都有满期候选,外加不该动的行。 */
    private static void seedEverything() {
        long now = System.currentTimeMillis();
        paymentIntent("OLD1", now - 1500 * DAY, now - 1500 * DAY);
        paymentIntent("OLD2", now - 1500 * DAY, null);
        withdrawal(1, 1, now - 1500 * DAY);
        withdrawal(2, 0, now - 1500 * DAY);
        consent(1, "privacy_policy", "app_launch", "AGREE", now - 1600 * DAY);
        consent(1, "privacy_policy", "app_launch", "REVOKE", now - 1500 * DAY);
        consent(2, "privacy_policy", "app_launch", "AGREE", now - 1600 * DAY);
        consent(3, "usage_data", "app_launch", "AGREE", now - 1600 * DAY);
        deregistered(3, now - 1200 * DAY);
        ticket("S1", 1, "consult", 2, now - 300 * DAY, now - 300 * DAY);
        ticket("S2", 1, "consult", 2, null, now - 300 * DAY);
        ticket("S3", 2, "refund", 0, null, now - 300 * DAY);
    }

    private static final String PAYOUT_ROWS =
            "select id, member_id, openid, amount, status, out_batch_no, finish_time from member_cash_withdraw order by id";
    private static final String PAYMENT_ROWS =
            "select mchid, out_trade_no, payer_openid, request_hash, total_fen, created_at, closed_confirmed_at"
                    + " from wx_pay_order_intent order by out_trade_no";

    private static String snapshot() {
        StringBuilder out = new StringBuilder();
        for (String q : Arrays.asList(PAYOUT_ROWS, PAYMENT_ROWS,
                "select id, member_id, doc_type, event_type, ip_address, occurred_at from consent_record order by id",
                "select id, ticket_no, contact, source_ip, status, closed_time, update_time from cms_support_ticket order by id")) {
            out.append(db.queryForList(q)).append('\n');
        }
        return out.toString();
    }

    private static long withdrawal(long member, int status, long finishedAt) {
        Timestamp at = ts(finishedAt);
        long id = insert("insert into member_cash_withdraw(member_id, openid, amount, status, create_time, finish_time, submit_time)"
                + " values(?, ?, 12.34, ?, ?, ?, ?)", member, "openid-" + member, status, at, at, at);
        db.update("update member_cash_withdraw set out_batch_no=?, out_detail_no=?, transfer_batch_id=?, wechat_detail_id=? where id=?",
                "CW" + id, "CD" + id, "TB" + id, "WD" + id, id);
        return id;
    }

    /** 玩家付款意图:四年前下单(可选已确认关闭)。 */
    private static void paymentIntent(String outTradeNo, long createdAt, Long closedAt) {
        db.update("insert into wx_pay_order_intent(mchid, out_trade_no, business_out_trade_no, biz_type, biz_id, attempt_no,"
                + " appid, trade_type, currency, total_fen, payer_openid, request_description, notify_url, request_hash,"
                + " created_at, closed_confirmed_at) values('M1', ?, ?, 'REG', ?, 1, 'APP1', 'JSAPI', 'CNY', 1234, ?, 'd', 'n',"
                + " repeat('a', 64), ?, ?)", outTradeNo, outTradeNo, (long) outTradeNo.hashCode(), "payer-" + outTradeNo,
                ts(createdAt), closedAt == null ? null : ts(closedAt));
    }

    private static long insert(String statement, Object... args) {
        org.springframework.jdbc.support.GeneratedKeyHolder keys = new org.springframework.jdbc.support.GeneratedKeyHolder();
        db.update(c -> {
            PreparedStatement ps = c.prepareStatement(statement, Statement.RETURN_GENERATED_KEYS);
            for (int i = 0; i < args.length; i++) ps.setObject(i + 1, args[i]);
            return ps;
        }, keys);
        return keys.getKey().longValue();
    }

    private static void fact(long withdrawal, String kind, long at) {
        db.update("insert into member_cash_withdraw_fund_fact(withdrawal_id, member_id, amount, out_batch_no, out_detail_no, kind,"
                + " balance_before, balance_after, channel_detail_status, create_time)"
                + " select id, member_id, amount, out_batch_no, out_detail_no, ?, ?, ?, ?, ? from member_cash_withdraw where id=?",
                kind, "DEBIT".equals(kind) ? new java.math.BigDecimal("100.00") : null,
                "DEBIT".equals(kind) ? new java.math.BigDecimal("87.66") : null,
                "FINAL_FAIL".equals(kind) ? "FAIL" : null, ts(at), withdrawal);
    }

    private static long consent(long member, String docType, String scene, String event, long at) {
        long id = insert("insert into consent_record(member_id, doc_type, doc_version, scene, event_type, occurred_at, request_id,"
                + " ip_address, create_time) values(?, ?, 'v1', ?, ?, ?, uuid(), 'pending', ?)",
                member, docType, scene, event, ts(at), ts(at));
        db.update("update consent_record set ip_address=? where id=?", "ip-" + id, id);
        return id;
    }

    private static void deregistered(long member, long completedAt) {
        Timestamp at = ts(completedAt);
        db.update("insert into account_deregistration(member_id, status, apply_time, execute_after, complete_time, create_time)"
                + " values(?, 'COMPLETED', ?, ?, ?, ?)", member, at, at, at, at);
    }

    private static long ticket(String no, long member, String type, int status, Long closedAt, long updatedAt) {
        db.update("insert into cms_support_ticket(ticket_no, member_id, ticket_type, contact, content, status, source_ip,"
                + " closed_time, create_time, update_time) values(?, ?, ?, ?, 'q', ?, ?, ?, ?, ?)",
                no, member, type, "contact-" + no, status, "ip-" + no, closedAt == null ? null : ts(closedAt),
                ts(updatedAt), ts(updatedAt));
        return db.queryForObject("select id from cms_support_ticket where ticket_no=?", Long.class, no);
    }

    private static void bulk(int n) {
        long now = System.currentTimeMillis();
        db.execute((ConnectionCallback<Void>) c -> {
            try (Statement st = c.createStatement()) {
                st.execute("SET SESSION cte_max_recursion_depth = " + (n + 10));
                // 大多数行都在期内:候选只占很小一部分,和线上一样。
                st.execute("insert into member_cash_withdraw(member_id, openid, amount, status, create_time, finish_time,"
                        + " out_batch_no, transfer_batch_id) with recursive seq(k) as (select 1 union all select k + 1 from seq where k < " + n + ")"
                        + " select 100000 + k, concat('bulk-', k), 1.00, if(k % 50 = 0, 2, 1), now() - interval (k % 900) day,"
                        + " now() - interval (k % 900) day, concat('BULK', k), concat('TB', k) from seq");
                st.execute("insert into member_cash_withdraw_fund_fact(withdrawal_id, member_id, amount, out_batch_no, out_detail_no, kind,"
                        + " create_time) select id, member_id, amount, out_batch_no, out_batch_no, 'SUCCESS', finish_time"
                        + " from member_cash_withdraw where id % 3 = 0");
                st.execute("insert into consent_record(member_id, doc_type, doc_version, scene, event_type, occurred_at, request_id,"
                        + " ip_address, create_time) with recursive seq(k) as (select 1 union all select k + 1 from seq where k < " + n + ")"
                        + " select 200000 + k, if(k % 7 = 0, 'usage_data', 'privacy_policy'), 'v1', 'app_launch',"
                        + " if(k % 40 = 0, 'REVOKE', 'AGREE'), now() - interval (k % 900) day, concat('bulk-', k), 'ip',"
                        + " now() - interval (k % 900) day from seq");
                st.execute("insert into account_deregistration(member_id, status, apply_time, execute_after, complete_time, create_time)"
                        + " with recursive seq(k) as (select 1 union all select k + 1 from seq where k < " + (n / 4) + ")"
                        + " select 200000 + k, if(k % 10 = 0, 'COMPLETED', 'CANCELLED'), now(), now(),"
                        + " if(k % 10 = 0, now() - interval (k % 900) day, null), now() from seq");
                st.execute("insert into cms_support_ticket(ticket_no, member_id, ticket_type, contact, content, status, source_ip,"
                        + " closed_time, create_time, update_time) with recursive seq(k) as (select 1 union all select k + 1 from seq where k < " + n + ")"
                        + " select concat('BULK-', k), k, 'consult', 'c', 'q', k % 3, 'ip', if(k % 3 = 2, now() - interval (k % 170) day, null),"
                        + " now() - interval (k % 80) day, now() - interval (k % 80) day from seq");
            }
            return null;
        });
        // 少量满期候选
        withdrawal(1, 1, now - 1500 * DAY);
        consent(1, "privacy_policy", "app_launch", "REVOKE", now - 1500 * DAY);
        ticket("OLD-1", 1, "consult", 2, now - 300 * DAY, now - 300 * DAY);
    }

    private static List<Map<String, Object>> explain(String statementId, Map<String, Object> parameters) {
        MappedStatement ms = sql.getConfiguration().getMappedStatement(statementId);
        BoundSql bound = ms.getBoundSql(parameters);
        return db.execute((ConnectionCallback<List<Map<String, Object>>>) c -> {
            try (PreparedStatement ps = c.prepareStatement("EXPLAIN " + bound.getSql())) {
                int i = 1;
                for (ParameterMapping mapping : bound.getParameterMappings()) {
                    String name = mapping.getProperty();
                    Object value = bound.hasAdditionalParameter(name) ? bound.getAdditionalParameter(name) : parameters.get(name);
                    ps.setObject(i++, value instanceof Date ? new Timestamp(((Date) value).getTime()) : value);
                }
                List<Map<String, Object>> rows = new ArrayList<>();
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        Map<String, Object> row = new HashMap<>();
                        for (int col = 1; col <= rs.getMetaData().getColumnCount(); col++) {
                            row.put(rs.getMetaData().getColumnLabel(col), rs.getObject(col));
                        }
                        rows.add(row);
                    }
                }
                return rows;
            }
        });
    }

    private static Map<String, Object> params(Object... kv) {
        Map<String, Object> map = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) map.put((String) kv[i], kv[i + 1]);
        return map;
    }

    private static Timestamp ts(long millis) {
        return new Timestamp(millis / 1000 * 1000);
    }

    private static String openid(long id) {
        return db.queryForObject("select openid from member_cash_withdraw where id=?", String.class, id);
    }

    private static String ip(long id) {
        return db.queryForObject("select ip_address from consent_record where id=?", String.class, id);
    }

    private static String contact(long id) {
        return db.queryForObject("select contact from cms_support_ticket where id=?", String.class, id);
    }

    private static int status(long id) {
        return db.queryForObject("select status from cms_support_ticket where id=?", Integer.class, id);
    }

    private static Timestamp updateTime(long id) {
        return db.queryForObject("select update_time from cms_support_ticket where id=?", Timestamp.class, id);
    }

    private static void runMigrationFile(Connection c) throws Exception {
        String text = new String(Files.readAllBytes(Paths.get(MIGRATION)), StandardCharsets.UTF_8);
        StringBuilder stripped = new StringBuilder();
        for (String line : text.split("\n")) {
            if (line.trim().startsWith("--")) continue;
            stripped.append(line).append('\n');
        }
        try (Statement st = c.createStatement()) {
            for (String statement : ItSchema.splitStatements(stripped.toString())) {
                if (st.execute(statement)) {
                    try (ResultSet rs = st.getResultSet()) {
                        if (rs.next() && rs.getMetaData().getColumnLabel(1).equals("assertion_ok")) {
                            assertEquals(1, rs.getInt(1), "迁移断言失败");
                        }
                    }
                }
            }
        }
    }

    /** 从仓库 DDL 文件里逐字摘出一张表的 CREATE TABLE(与 ConsentVersionPerClientMySqlIT 同法)。 */
    private static String createTable(String text, String table) {
        StringBuilder stripped = new StringBuilder();
        for (String line : text.split("\n")) {
            String trimmed = line.trim();
            if (trimmed.startsWith("--") || trimmed.startsWith("#")) continue;
            stripped.append(line).append('\n');
        }
        java.util.regex.Pattern head = java.util.regex.Pattern.compile(
                "(?is)^CREATE TABLE (IF NOT EXISTS )?`?" + table + "`?\\s*\\(.*");
        for (String statement : ItSchema.splitStatements(stripped.toString())) {
            if (head.matcher(statement).matches()) return statement;
        }
        throw new IllegalStateException("DDL 里找不到表 " + table);
    }

    private static String repoFile(String relativeToRepoRoot) throws Exception {
        Path path = Paths.get("..").resolve(relativeToRepoRoot);
        if (!Files.exists(path)) path = Paths.get(relativeToRepoRoot);
        return new String(Files.readAllBytes(path), StandardCharsets.UTF_8);
    }
}
