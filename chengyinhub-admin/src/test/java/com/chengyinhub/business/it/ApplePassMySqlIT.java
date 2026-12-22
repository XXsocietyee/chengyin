package com.chengyinhub.business.it;

import com.chengyinhub.business.appleiap.AppleNotificationRouter;
import com.chengyinhub.business.appleiap.WorkshopAppleIapService;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.platformpass.ApplePassService;
import com.chengyinhub.business.platformpass.AppleTestSigner;
import com.chengyinhub.business.platformpass.PlatformPassException;
import com.chengyinhub.business.platformpass.PlatformPassProperties;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.platformpass.mapper.PlatformPassMapper;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static com.chengyinhub.business.platformpass.AppleTestSigner.MONTH;
import static com.chengyinhub.business.platformpass.AppleTestSigner.YEAR;
import static com.chengyinhub.business.platformpass.AppleTestSigner.purchase;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

/**
 * Apple 内购通行证真库：迁移原文 + 真 Mapper + 真事务 + 官方库验签（测试证书链）。不联网，不触达 Apple。
 * 小程序总开关全程关闭，Apple 开关打开。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MARKETING_DB_IT_APPROVED", matches = "1")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ApplePassMySqlIT {
    private static final long TOPIC = 9101L, DAY = 86_400_000L;
    private static final AtomicLong IDS = new AtomicLong(7000);
    private final String suite = "apass_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    private AppleTestSigner signer;
    private DriverManagerDataSource source;
    private DataSourceTransactionManager manager;
    private JdbcTemplate db;
    private SqlSessionTemplate sql;
    private PlatformPassProperties props;
    private PlatformPassService passes;
    private ApplePassService apple;
    private AppleNotificationRouter router;
    private long member;

    @BeforeAll
    void schema() throws Exception {
        assertTrue(List.of("127.0.0.1", "localhost").contains(MybatisItDatabase.host()));
        source = P0AcceptanceSchema.dataSource(suite);
        db = new JdbcTemplate(source);
        manager = new DataSourceTransactionManager(source);
        P0AcceptanceSchema.baseTables(db, "ums_member", "cms_topic", "cms_registration", "sys_job");
        // 从一个没有合入的旧版本留下的同名表出发（列不同，有一行）：旧行必须保留，新消息必须写得进去
        db.execute("CREATE TABLE platform_pass_apple_notification (notification_uuid char(36) NOT NULL PRIMARY KEY,"
                + "payload_hash char(64) NOT NULL, state varchar(16) NOT NULL)");
        db.update("INSERT INTO platform_pass_apple_notification VALUES ('old','hash','RECEIVED')");
        P0AcceptanceSchema.migrations(source, "migration_20261110_platform_pass.sql",
                "migration_20261113_platform_pass_hardening.sql", "migration_20261222_apple_pass.sql",
                "migration_20261222_apple_pass_notification_shape.sql", "migration_20261222_apple_pass.sql",
                "migration_20261222_apple_pass_notification_shape.sql"); // 第二遍：可重复执行
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM platform_pass_apple_notification_r6a", Integer.class));
        assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM platform_pass_apple_notification", Integer.class));
        sql = P0AcceptanceSchema.sql(source, "PlatformPassMapper", "CmsRegistrationMapper", "CmsTopicMapper",
                "PublicContentCatalogMapper", "AccountDeregistrationMapper");
        db.update("INSERT INTO cms_topic(id,name,self_play,self_play_price,lifecycle,product_type,status,user_status,del_flag,"
                + "is_template,selling_started_at,sale_end_at) VALUES (?,'主题',1,100,3,1,1,1,0,0,?,?)", TOPIC,
                new Timestamp(1_600_000_000_000L), new Timestamp(4_102_444_800_000L));
        signer = new AppleTestSigner();
        PlatformPassMapper mapper = sql.getMapper(PlatformPassMapper.class);
        props = signer.configure(new PlatformPassProperties());
        passes = new PlatformPassService(mapper, props, manager);
        ReflectionTestUtils.setField(passes, "registrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        apple = new ApplePassService(passes, mapper, props, signer.verifier(props), manager);
        router = new AppleNotificationRouter(apple, mock(WorkshopAppleIapService.class));
    }

    @AfterAll
    void drop() { if (db != null) P0AcceptanceSchema.drop(db, suite); }

    @BeforeEach
    void freshMember() {
        member = newMember();
        props.getApple().setEnabled(true);
        props.getApple().setOpen(true);
        ReflectionTestUtils.setField(apple, "contactlessStartEnabled", true);
        props.getApple().setSandboxMemberIds(Set.of());
    }

    // ------------------------------------------------------------------ 帮手

    private static String tx() { return String.valueOf(2_000_000_000L + IDS.incrementAndGet()); }
    /** 只有在用的会员才发码。 */
    private long newMember() {
        long id = IDS.incrementAndGet();
        db.update("INSERT INTO ums_member(id,del_flag) VALUES (?,0)", id);
        return id;
    }

    private String code(long who) { return (String) apple.offer(who, "USA").get("appAccountToken"); }
    private Map<String, Object> bought(String tx, String product) { return purchase(tx, product, code(member), System.currentTimeMillis() - 5000); }
    private Map<String, Object> deliver(Map<String, Object> transaction) { return apple.deliver(member, signer.sign(transaction)); }

    private String refused(long who, Map<String, Object> transaction) {
        return assertThrows(PlatformPassException.class, () -> apple.deliver(who, signer.sign(transaction))).getReasonCode();
    }

    private String message(String type, Map<String, Object> transaction) {
        return (String) router.route(signer.notification(type, UUID.randomUUID().toString(), transaction)).get("state");
    }

    private static Map<String, Object> refunded(Map<String, Object> transaction) {
        Map<String, Object> t = signedLater(transaction, 2000);
        t.put("revocationDate", t.get("signedDate"));
        t.put("revocationReason", 0);
        return t;
    }

    private static Map<String, Object> signedLater(Map<String, Object> transaction, long ms) {
        Map<String, Object> t = new java.util.LinkedHashMap<>(transaction);
        t.put("signedDate", (Long) t.get("signedDate") + ms);
        return t;
    }

    private Map<String, Object> order(String tx) { return db.queryForMap("SELECT * FROM platform_pass_order WHERE apple_transaction_id=?", tx); }
    private int count(String table, long who) { return db.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE member_id=?", Integer.class, who); }
    private boolean covered() { return passes.coverage(member, TOPIC, new Date()) != null; }
    private static long ms(Object date) { return ((Date) date).getTime(); }

    /** 真实领取：¥0 报名行 + recordClaim 同事务。 */
    private long claim() {
        PlatformPassService.Coverage coverage = passes.coverage(member, TOPIC, new Date());
        assertNotNull(coverage);
        long registration = IDS.incrementAndGet();
        new TransactionTemplate(manager).executeWithoutResult(s -> {
            db.update("INSERT INTO cms_registration(id,registration_no,owner_type,owner_id,member_id,payment_type,payment_status,"
                    + "registration_status,ticket_id,ticket_price,original_amount,total_amount,payable_amount,pay_expire_time,"
                    + "expires_at,create_time) VALUES (?,?,1,?,?,0,1,2,0,0,100,0,0,NOW(),?,NOW())",
                    registration, "T" + registration, TOPIC, member, new Timestamp(coverage.validTo().getTime()));
            passes.recordClaim(coverage, member, TOPIC, registration);
        });
        return registration;
    }

    private Date ticketEnd(long registration) {
        return db.queryForObject("SELECT expires_at FROM cms_registration WHERE id=?", Timestamp.class, registration);
    }

    private <T> List<Object> together(List<Callable<T>> actions) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(actions.size());
        CyclicBarrier start = new CyclicBarrier(actions.size());
        try {
            List<Future<T>> futures = new ArrayList<>();
            for (Callable<T> action : actions) futures.add(pool.submit(() -> { start.await(); return action.call(); }));
            List<Object> results = new ArrayList<>();
            for (Future<T> f : futures) {
                try { results.add(f.get(30, TimeUnit.SECONDS)); }
                catch (java.util.concurrent.ExecutionException e) { results.add(e.getCause()); }
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }

    // ------------------------------------------------------------------ 交付

    @Test
    void firstDeliveryGivesThePassAndTheSameOneAgainChangesNothing() {
        String tx = tx();
        Map<String, Object> transaction = bought(tx, MONTH);
        Map<String, Object> first = deliver(transaction);
        assertEquals("ACTIVE", first.get("state"));
        assertEquals("MONTH", first.get("planCode"));
        assertEquals(30 * DAY, ms(first.get("validTo")) - ms(first.get("validFrom")));
        assertEquals((long) transaction.get("purchaseDate"), ms(first.get("validFrom")), "从 Apple 的付款时刻起算");
        assertEquals(true, ((Map<?, ?>) first.get("holding")).get("active"));

        Map<String, Object> again = deliver(signedLater(transaction, 60_000));
        assertEquals(first.get("orderNo"), again.get("orderNo"));
        assertEquals(first.get("validTo"), again.get("validTo"));
        assertEquals(1, count("platform_pass_order", member));
        assertEquals(1, count("platform_pass_membership", member));
    }

    @Test
    void moneyIsStoredApartFromYuanAndTheTableRefusesAnythingElse() {
        String tx = tx();
        deliver(bought(tx, YEAR));
        Map<String, Object> row = order(tx);
        assertEquals(0, ((Number) row.get("price_fen")).intValue());
        assertEquals(1990L, row.get("apple_price_milliunits"));
        assertEquals("USD", row.get("apple_currency"));
        assertEquals("USA", row.get("apple_storefront"));
        assertEquals("Production", row.get("apple_environment"));
        assertEquals("APPLE", row.get("channel"));
        assertEquals(0, db.queryForObject("SELECT COALESCE(SUM(price_fen),0) FROM platform_pass_order WHERE member_id=?", Integer.class, member));
        assertThrows(DataAccessException.class, () -> db.update("UPDATE platform_pass_order SET price_fen=1990 WHERE apple_transaction_id=?", tx));
        assertNull(passes.order(member, (String) row.get("order_no")).get("priceFen"), "不显示人民币价格");
        Map<String, Object> admin = passes.adminOrders(null, null, 200).stream()
                .filter(o -> row.get("order_no").equals(o.get("orderNo"))).findFirst().orElseThrow();
        assertNull(admin.get("priceFen"));
        assertEquals("USD", ((Map<?, ?>) admin.get("apple")).get("currency"));
        assertEquals(false, admin.get("test"));
    }

    @Test
    void aMissingOrChangedPriceNeverRefusesAPaidTransaction() {
        Map<String, Object> transaction = bought(tx(), MONTH);
        transaction.remove("price"); transaction.remove("currency"); transaction.put("storefront", "CAN");
        assertEquals("ACTIVE", deliver(transaction).get("state"));
    }

    @Test
    void twoCallsAtOnceGiveOnePass() throws Exception {
        for (int round = 0; round < 5; round++) {
            member = newMember();
            Map<String, Object> transaction = bought(tx(), MONTH);
            String jws = signer.sign(transaction);
            List<Callable<Object>> calls = new ArrayList<>();
            for (int i = 0; i < 4; i++) calls.add(() -> apple.deliver(member, jws).get("orderNo"));
            for (int i = 0; i < 2; i++) calls.add(() -> { message("ONE_TIME_CHARGE", transaction); return order((String) transaction.get("transactionId")).get("order_no"); });
            List<Object> results = together(calls);
            assertEquals(1, Set.copyOf(results).size(), results.toString());
            assertEquals(1, count("platform_pass_order", member));
            assertEquals(1, count("platform_pass_membership", member));
        }
    }

    @Test
    void differentPurchasesAtOnceNeitherDeadlockNorOverlap() throws Exception {
        // 同一会员三笔 + 五名新会员首购，同时到达
        List<Callable<Object>> calls = new ArrayList<>();
        for (int i = 0; i < 3; i++) { String jws = signer.sign(bought(tx(), MONTH)); calls.add(() -> apple.deliver(member, jws).get("state")); }
        for (int i = 0; i < 5; i++) {
            long other = newMember();
            String jws = signer.sign(purchase(tx(), YEAR, code(other), System.currentTimeMillis() - 1000));
            calls.add(() -> apple.deliver(other, jws).get("state"));
        }
        assertEquals(Set.of("ACTIVE"), Set.copyOf(together(calls)));
        List<Map<String, Object>> segments = db.queryForList("SELECT valid_from,valid_to FROM platform_pass_membership WHERE member_id=? ORDER BY valid_from", member);
        assertEquals(3, segments.size());
        assertEquals(segments.get(0).get("valid_to"), segments.get(1).get("valid_from"));
        assertEquals(segments.get(1).get("valid_to"), segments.get(2).get("valid_from"));
    }

    @Test
    void secondPurchaseStartsWhenTheCurrentPeriodEnds() {
        Map<String, Object> first = deliver(bought(tx(), MONTH));
        Map<String, Object> second = deliver(bought(tx(), YEAR));
        assertEquals(first.get("validTo"), second.get("validFrom"));
        assertEquals(365 * DAY, ms(second.get("validTo")) - ms(second.get("validFrom")));
        assertEquals("ACTIVE", second.get("state"));
    }

    @Test
    void anotherMembersPurchaseStaysTheirs() {
        Map<String, Object> transaction = bought(tx(), MONTH);
        long other = IDS.incrementAndGet();
        assertEquals("APPLE_PASS_OTHER_ACCOUNT", refused(other, transaction), "还没交付也只认账号码");
        deliver(transaction);
        assertEquals("APPLE_PASS_OTHER_ACCOUNT", refused(other, transaction));
        assertEquals(0, count("platform_pass_order", other));
    }

    @Test
    void purchaseWithoutACodeBelongsToTheFirstSignedInMember() {
        String tx = tx();
        Map<String, Object> transaction = purchase(tx, MONTH, null, System.currentTimeMillis() - 5000);
        assertEquals("UNMATCHED", message("ONE_TIME_CHARGE", transaction), "消息认不出是谁");
        assertEquals("ACTIVE", deliver(transaction).get("state"));
        assertEquals("APPLE_PASS_OTHER_ACCOUNT", refused(IDS.incrementAndGet(), transaction));
        assertEquals("ACTIVE", deliver(transaction).get("state"));
    }

    @Test
    void anExpiredPassIsReportedAsExpired() {
        Map<String, Object> transaction = purchase(tx(), MONTH, code(member), System.currentTimeMillis() - 40 * DAY);
        assertEquals("EXPIRED", deliver(transaction).get("state"));
        assertFalse(covered());
    }

    @Test
    void codeIsFixedPerMemberAndFollowsAJoinedAccount() {
        String code = code(member);
        assertEquals(code, code(member));
        long kept = newMember();
        assertNotEquals(code, code(kept));
        assertNull(apple.offer(IDS.incrementAndGet(), "CHN").get("appAccountToken"), "不能买的地区不发码");
        assertEquals(code, apple.offer(member, "CHN").get("appAccountToken"), "已有的码照给，恢复购买要用");
        // 账号合并后：停用账号的码指向保留账号；AccountLinkMySqlIT 验证合并时确实这样写
        db.update("UPDATE platform_pass_apple_account SET joined_member_id=? WHERE member_id=?", kept, member);
        Map<String, Object> transaction = purchase(tx(), MONTH, code, System.currentTimeMillis() - 5000);
        assertEquals("APPLE_PASS_OTHER_ACCOUNT", refused(member, transaction));
        assertEquals("ACTIVE", apple.deliver(kept, signer.sign(transaction)).get("state"));
    }

    @Test
    void signedPurchasesMessagesAndRefundsDoNotDependOnSalesBeingOpen() {
        Map<String, Object> first = bought(tx(), MONTH), second = bought(tx(), MONTH);
        props.getApple().setOpen(false);
        assertEquals("APPLE_PASS_NOT_OPEN", apple.offer(member, "USA").get("reasonCode"));
        assertEquals("ACTIVE", deliver(first).get("state"));
        assertEquals("GRANTED", message("ONE_TIME_CHARGE", second));
        assertTrue(covered());
        assertEquals("REVOKED", message("REFUND", refunded(first)));
        assertEquals("RESTORED", message("REFUND_REVERSED", signedLater(first, 4000)));
        assertEquals(true, passes.holding(member, new Date()).get("active"));
    }

    @Test
    void aPaidTransactionIsDeliveredRestoredAndRefundedWhileContactlessStartIsOff() {
        Map<String, Object> first = bought(tx(), MONTH), second = bought(tx(), MONTH);
        ReflectionTestUtils.setField(apple, "contactlessStartEnabled", false);
        assertEquals("APPLE_PASS_NOT_OPEN", apple.offer(member, "USA").get("reasonCode"));
        Map<String, Object> delivered = deliver(first);
        assertEquals("ACTIVE", delivered.get("state"));
        assertEquals(delivered.get("orderNo"), deliver(first).get("orderNo"), "恢复购买");
        assertEquals("GRANTED", message("ONE_TIME_CHARGE", second));
        assertTrue(covered());
        assertEquals("REVOKED", message("REFUND", refunded(first)));
        assertTrue(covered(), "第二段前移，照常可用");
        assertEquals(true, passes.holding(member, new Date()).get("active"));
    }

    // ------------------------------------------------------------------ 环境

    @Test
    void sandboxWorksForListedMembersOnlyAndIsMarkedAsATest() {
        String tx = tx();
        Map<String, Object> transaction = bought(tx, MONTH);
        transaction.put("environment", "Sandbox");
        assertEquals("APPLE_SANDBOX_NOT_ALLOWED", refused(member, transaction));
        assertEquals("SANDBOX_REFUSED", message("ONE_TIME_CHARGE", transaction));
        assertEquals(0, count("platform_pass_order", member));

        props.getApple().setSandboxMemberIds(Set.of(member));
        assertEquals("ACTIVE", deliver(transaction).get("state"));
        assertTrue(covered(), "审核员要能真的用");
        assertEquals("Sandbox", order(tx).get("apple_environment"));
        assertEquals(1, ((Number) order(tx).get("is_test")).intValue());
        assertEquals("REVOKED", message("REFUND", refunded(transaction)));
    }

    // ------------------------------------------------------------------ 持有与领取（小程序总开关关闭）

    @Test
    void applePassOpensRoutesWhileTheGeneralSwitchIsOffAndAfterAppleSalesStop() {
        assertFalse(props.isEnabled());
        assertFalse(covered());
        deliver(bought(tx(), MONTH));
        assertEquals(TOPIC, passes.coveredTopics(member, List.of(TOPIC), new Date()).iterator().next());
        long registration = claim();
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM platform_pass_claim WHERE registration_id=?", Integer.class, registration));
        Map<String, Object> overview = passes.overview(member);
        assertEquals(false, overview.get("enabled"));
        assertFalse(overview.containsKey("plans"));
        assertEquals("MONTH", ((Map<?, ?>) overview.get("holding")).get("planCode"));

        props.getApple().setEnabled(false);
        assertTrue(covered(), "停售不收回已买的");
        assertEquals(true, passes.holding(member, new Date()).get("active"));
        assertEquals("APPLE_PASS_DISABLED", refused(member, bought(tx(), MONTH)));
    }

    @Test
    void generalSwitchStillGovernsWechatPasses() {
        db.update("INSERT INTO platform_pass_order(order_no,member_id,request_id,request_fingerprint,plan_id,plan_code,price_fen,"
                + "valid_days,channel,status) VALUES (?,?,'wx-request',REPEAT('a',64),2,'MONTH',3900,30,'XPAY',1)", "PPO" + member, member);
        long orderId = db.queryForObject("SELECT id FROM platform_pass_order WHERE member_id=?", Long.class, member);
        db.update("INSERT INTO platform_pass_membership(member_id,order_id,valid_from,valid_to) VALUES (?,?,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 9 DAY)", member, orderId);
        assertFalse(covered(), "打开 Apple 不会让小程序的通行证在总开关关闭时生效");
        assertEquals(true, passes.holding(member, new Date()).get("active"), "谁卖的都看得到");
    }

    // ------------------------------------------------------------------ Apple 的消息

    @Test
    void chargeMessageGivesThePassEvenIfTheAppNeverCalls() {
        String tx = tx();
        Map<String, Object> transaction = bought(tx, MONTH);
        assertEquals("GRANTED", message("ONE_TIME_CHARGE", transaction));
        assertTrue(covered());
        assertEquals(order(tx).get("order_no"), deliver(transaction).get("orderNo"));
        assertEquals(1, count("platform_pass_membership", member));
    }

    @Test
    void refundAfterAClaimTakesThePassBackAtOnceAndLaterPeriodsMoveForward() {
        Map<String, Object> first = bought(tx(), MONTH);
        deliver(first);
        long registration = claim();
        assertTrue(ticketEnd(registration).after(new Date()));
        Map<String, Object> second = deliver(bought(tx(), MONTH));
        String uuid = UUID.randomUUID().toString();
        String raw = signer.notification("REFUND", uuid, refunded(first));
        assertEquals("REVOKED", router.route(raw).get("state"));

        assertFalse(ticketEnd(registration).after(new Date(System.currentTimeMillis() + 1500)), "领取的票立即停用");
        assertEquals("REVOKED", deliver(first).get("state"));
        assertTrue(covered(), "后一段接上");
        long movedTo = ms(passes.holding(member, new Date()).get("validTo"));
        assertTrue(ms(second.get("validTo")) - movedTo > 29 * DAY, "后一段前移约一个月");

        assertEquals("DUPLICATE", router.route(raw).get("state"));
        assertEquals(movedTo, ms(passes.holding(member, new Date()).get("validTo")), "同一消息第二次什么都不变");
        assertEquals("REVOKED", message("REVOKE", refunded(first)), "另一条同义消息也不重复扣");
        assertEquals(movedTo, ms(passes.holding(member, new Date()).get("validTo")));
        assertNull(order((String) first.get("transactionId")).get("refund_amount_fen"), "退款金额也不写成人民币");
    }

    @Test
    void refundReversedGivesTheRemainingTimeAndClaimedRoutesBack() {
        Map<String, Object> transaction = bought(tx(), MONTH);
        Map<String, Object> given = deliver(transaction);
        long registration = claim();
        message("REFUND", refunded(transaction));
        assertFalse(covered());
        assertEquals("RESTORED", message("REFUND_REVERSED", signedLater(transaction, 4000)));
        assertTrue(covered());
        Map<String, Object> back = deliver(transaction);
        assertEquals("ACTIVE", back.get("state"));
        assertEquals(given.get("orderNo"), back.get("orderNo"));
        assertTrue(Math.abs(ms(back.get("validTo")) - ms(given.get("validTo"))) < 10_000, "剩余时长还回");
        assertTrue(Math.abs(ticketEnd(registration).getTime() - ms(back.get("validTo"))) < 5000, "领取的票恢复");
        assertEquals("RESTORED", message("REFUND_REVERSED", signedLater(transaction, 5000)));
        assertEquals(back.get("validTo"), deliver(transaction).get("validTo"));
        // 迟到的旧退款不推翻更新的撤回
        assertEquals("RESTORED", message("REFUND", refunded(transaction)));
        assertTrue(covered());
        // 之后真的又退了一次
        assertEquals("REVOKED", message("REFUND", refunded(signedLater(transaction, 9000))));
        assertFalse(covered());
    }

    @Test
    void reversedRefundIsAppendedAfterAnyLaterPeriod() {
        Map<String, Object> first = bought(tx(), MONTH);
        deliver(first);
        deliver(bought(tx(), YEAR));
        message("REFUND", refunded(first));
        message("REFUND_REVERSED", signedLater(first, 4000));
        List<Map<String, Object>> segments = db.queryForList(
                "SELECT valid_from,valid_to FROM platform_pass_membership WHERE member_id=? AND status=1 ORDER BY valid_from", member);
        assertEquals(2, segments.size());
        assertEquals(segments.get(0).get("valid_to"), segments.get(1).get("valid_from"), "不重叠、无空档");
        long end = ms(passes.holding(member, new Date()).get("coverageEnd"));
        assertTrue(Math.abs(end - (System.currentTimeMillis() + 395 * DAY)) < 60_000, "总时长不变");
    }

    @Test
    void refundThatArrivesBeforeThePurchaseStillWins() {
        Map<String, Object> transaction = bought(tx(), MONTH);
        assertEquals("RECORDED", message("REFUND", refunded(transaction)));
        assertEquals("REVOKED", deliver(transaction).get("state"));
        assertFalse(covered());
        assertEquals(false, passes.holding(member, new Date()).get("active"));
    }

    @Test
    void refundsAreAppliedAfterSalesStop() {
        Map<String, Object> transaction = bought(tx(), MONTH);
        deliver(transaction);
        props.getApple().setEnabled(false);
        assertEquals("REVOKED", message("REFUND", refunded(transaction)));
        assertFalse(covered());
    }

    @Test
    void aFailedMessageLeavesNoTraceSoTheRetryIsApplied() {
        Map<String, Object> transaction = bought(tx(), MONTH);
        String raw = signer.notification("ONE_TIME_CHARGE", UUID.randomUUID().toString(), transaction);
        db.execute("RENAME TABLE platform_pass_membership TO platform_pass_membership_away");
        try {
            assertThrows(RuntimeException.class, () -> router.route(raw));
        } finally {
            db.execute("RENAME TABLE platform_pass_membership_away TO platform_pass_membership");
        }
        assertEquals(0, count("platform_pass_order", member));
        assertEquals("GRANTED", router.route(raw).get("state"));
    }

    @Test
    void refundAndDeliveryAtOnceAlwaysEndRevoked() throws Exception {
        for (int round = 0; round < 5; round++) {
            member = newMember();
            Map<String, Object> transaction = bought(tx(), MONTH);
            String jws = signer.sign(transaction);
            Map<String, Object> refund = refunded(transaction);
            for (Object result : together(List.<Callable<Object>>of(() -> apple.deliver(member, jws).get("state"),
                    () -> message("REFUND", refund), () -> apple.deliver(member, jws).get("state")))) {
                assertFalse(result instanceof Throwable, String.valueOf(result));
            }
            assertEquals("REVOKED", deliver(transaction).get("state"));
            assertFalse(covered());
        }
    }

    @Test
    void aClosedAccountNeverGetsANewCode() {
        db.update("UPDATE ums_member SET del_flag=2 WHERE id=?", member);
        assertNull(apple.offer(member, "USA").get("appAccountToken"));
        assertEquals(0, count("platform_pass_apple_account", member));
    }

    // ------------------------------------------------------------------ 注销

    @Test
    void closingTheAccountForgetsTheCodeButKeepsTheReceipt() {
        String tx = tx();
        Map<String, Object> transaction = bought(tx, MONTH);
        deliver(transaction);
        Map<String, Object> unfinished = bought(tx(), MONTH);
        AccountDeregistrationMapper deregistration = sql.getMapper(AccountDeregistrationMapper.class);
        assertEquals(0, deregistration.countBlockingPlatformPassOrders(member), "已完成的 Apple 单不挡注销");
        assertEquals(1, deregistration.deleteAppleAccountCodes(member));
        assertEquals("UNMATCHED", message("ONE_TIME_CHARGE", unfinished));
        assertEquals("APPLE_PASS_OTHER_ACCOUNT", refused(IDS.incrementAndGet(), unfinished), "不会落到别的账号");
        assertNotNull(order(tx));
        assertEquals("REVOKED", message("REFUND", refunded(transaction)), "注销后的退款仍能入账");
    }
}
