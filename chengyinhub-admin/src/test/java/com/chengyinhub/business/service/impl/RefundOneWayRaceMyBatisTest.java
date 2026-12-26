package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.ActivityCancelManualRefundCase;
import com.chengyinhub.business.domain.RefundApplication;
import com.chengyinhub.business.domain.dto.ActivityCancelManualRefundAssessmentRequest;
import com.chengyinhub.business.domain.dto.RefundReviewDTO;
import com.chengyinhub.business.domain.dto.WechatVerifiedPaymentFact;
import com.chengyinhub.business.service.support.RegistrationPaymentConsumptionReadService;
import org.springframework.transaction.support.TransactionTemplate;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.*;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * #987 一单一退在并发下的两种交错（合成数据，真 MySQL 8 + 真 Spring 事务 + 仓库 DDL；网关与非现金后效为替身）。
 * 装配与 RefundRetryAndRemainderMySqlIT 相同（逐行沿用），库用 MybatisItDatabase 的一类一库，不需要资金闸门变量，
 * 随普通 mvn test 在 backend job 的 MySQL 上跑。
 * 已有用例覆盖「工单先在、再并发」；这里补「工单正在被建、同时后台批准」与「玩家自助取消与后台批准同时到达」：
 * 不论谁先拿到报名行锁，钱只能从一条路退出去，且退出去的现金不超过实付。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class RefundOneWayRaceMyBatisTest {
    private static final String SUITE = "refund_one_way_race";
    private JdbcTemplate db;
    private IRefundService service;
    private RefundServiceImpl refundTarget;
    private DataSourceTransactionManager transactions;
    private IRefundPayoutService payouts;
    private RefundApplicationMapper refunds;
    private IWechatPayService wechat;
    private SettlementDetailMapper settlements;
    private WechatVerifiedPaymentFactService factsReader;
    private CmsRegistrationPaymentFactMapper consumptionMapper;
    private DriverManagerDataSource dataSource;
    private Path schemaRoot;
    private ActivityCancelManualRefundCaseServiceImpl manualCases;
    private TeamGroupServiceImpl playerCancels;
    private OmsTicketMapper tickets;
    private static final String CASE_OWNS_REFUND = "该订单已转人工退款工单处理，不能再通过其他方式退款，请在人工退款工单中处理";
    private static final String ALREADY_REFUNDED = "该订单已通过其他方式退款，人工退款工单不能再记录退款，请按不退款结案";

    @BeforeAll
    void setup() throws Exception {
        dataSource = new DriverManagerDataSource(com.chengyinhub.business.it.MybatisItDatabase.url(SUITE),
                com.chengyinhub.business.it.MybatisItDatabase.user(), com.chengyinhub.business.it.MybatisItDatabase.password());
        db = new JdbcTemplate(dataSource);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(db.queryForObject("select version()", String.class)));
        assertEquals(com.chengyinhub.business.it.MybatisItDatabase.databaseName(SUITE),
                db.queryForObject("select database()", String.class));
        Path root = Files.exists(Paths.get("sql/base_schema_20260818.sql")) ? Paths.get("") : Paths.get("..");
        String snapshot = new String(Files.readAllBytes(root.resolve("sql/base_schema_20260818.sql")), StandardCharsets.UTF_8);
        for (String table : new String[] {"cms_registration", "cms_topic", "cms_activity", "refund_application"}) {
            String start = "CREATE TABLE `" + table + "` (";
            int from = snapshot.indexOf(start);
            int closing = snapshot.indexOf("\n) ENGINE", from);
            int to = snapshot.indexOf(';', closing);
            assertTrue(from >= 0 && closing > from && to > closing, "missing source DDL: " + table);
            db.execute(snapshot.substring(from, to + 1));
        }
        schemaRoot = root;
        new ResourceDatabasePopulator(
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_20260821_topic_team_config.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_20260919_cms_registration_selfplay_ticket_columns_nullable.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_20261023_wx_pay_order_intent.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_20260930_registration_first_successful_scan.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_merchant_aftercare_timeout_20260917.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_wx_payment_callback_inbox_outbox_20260725.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_20261024_wx_verified_payment_fact.sql").toFile())).execute(dataSource);
        // 一单一退：人工退款工单表用仓库原文迁移(场次工单、主题工单、按章工单三步)。
        new ResourceDatabasePopulator(
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_event_cancel_manual_refund_case_20260826.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_manual_refund_case_topic_20260918.sql").toFile()),
                new FileSystemResource(root.resolve("chengyinhub-admin/sql/migration_partial_chapter_aftercare_20261002.sql").toFile())).execute(dataSource);
        // 主题行锁读当前主题投影：只给本类 scratch 库补冻结基线之后新增的列。
        db.execute("ALTER TABLE cms_topic ADD COLUMN beta_flag TINYINT NOT NULL DEFAULT 0,"
                + " ADD COLUMN circle_theme_code VARCHAR(24), ADD COLUMN source_template_topic_id BIGINT,"
                + " ADD COLUMN city_code VARCHAR(32), ADD COLUMN content_contract_json JSON,"
                + " ADD COLUMN complete_rule_json JSON, ADD COLUMN route_mode VARCHAR(20) DEFAULT 'LINEAR',"
                + " ADD COLUMN route_graph_json JSON, ADD COLUMN config_version BIGINT DEFAULT 1,"
                + " ADD COLUMN published_route_graph_json JSON, ADD COLUMN published_config_version BIGINT DEFAULT 0,"
                + " ADD COLUMN game_module_config_json JSON, ADD COLUMN journey_rules_json JSON, ADD COLUMN journey_story_json JSON,"
                + " ADD COLUMN theme_runtime_config_json MEDIUMTEXT, ADD COLUMN published_theme_runtime_config_json MEDIUMTEXT,"
                + " ADD COLUMN club_coop_open TINYINT NOT NULL DEFAULT 1, ADD COLUMN club_pinned TINYINT NOT NULL DEFAULT 0,"
                + " ADD COLUMN club_member_only TINYINT NOT NULL DEFAULT 0");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/CmsRegistrationMapper.xml"),
                new ClassPathResource("mapper/business/CmsRegistrationPaymentFactMapper.xml"),
                new ClassPathResource("mapper/business/RefundApplicationMapper.xml"),
                new ClassPathResource("mapper/business/WxPaymentCallbackInboxMapper.xml"),
                new ClassPathResource("mapper/business/CmsActivityMapper.xml"),
                new ClassPathResource("mapper/business/CmsTopicMapper.xml"),
                new ClassPathResource("mapper/business/ActivityCancelManualRefundCaseMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        refunds = sql.getMapper(RefundApplicationMapper.class);
        factsReader = WechatVerifiedFactTestSupport.realFacts(dataSource);
        DataSourceTransactionManager manager = new DataSourceTransactionManager(dataSource);
        transactions = manager;
        consumptionMapper = sql.getMapper(CmsRegistrationPaymentFactMapper.class);
        settlements = mock(SettlementDetailMapper.class);
        RefundServiceImpl target = new RefundServiceImpl();
        refundTarget = target;
        ReflectionTestUtils.setField(target, "refundApplicationMapper", refunds);
        ReflectionTestUtils.setField(target, "cmsRegistrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(target, "settlementDetailMapper", settlements);
        ReflectionTestUtils.setField(target, "cmsActivityMapper", sql.getMapper(CmsActivityMapper.class));
        ReflectionTestUtils.setField(target, "cmsTopicMapper", sql.getMapper(CmsTopicMapper.class));
        ReflectionTestUtils.setField(target, "verifiedPaymentFacts", factsReader);
        var originalOwner = mock(ICoopSettlementClaimService.class);
        when(originalOwner.hasFrozenOriginalRefundComponents(anyLong())).thenReturn(false);
        ReflectionTestUtils.setField(target, "coopSettlementClaimService", originalOwner);
        ReflectionTestUtils.setField(target, "perkLedgerService", mock(IPerkLedgerService.class));
        ReflectionTestUtils.setField(target, "firstReviewPointsClawback", mock(FirstReviewPointsClawbackService.class));
        ReflectionTestUtils.setField(target, "merchantReferralBountyService", mock(MerchantReferralBountyService.class));
        ReflectionTestUtils.setField(target, "notifyService", mock(INotifyService.class));
        ReflectionTestUtils.setField(target, "alarmService", mock(AlarmService.class));
        WxPaymentCallbackInboxServiceImpl inbox = new WxPaymentCallbackInboxServiceImpl();
        ReflectionTestUtils.setField(inbox, "mapper", sql.getMapper(WxPaymentCallbackInboxMapper.class));
        ReflectionTestUtils.setField(inbox, "verifiedFacts", factsReader);
        ReflectionTestUtils.setField(inbox, "alarmService", mock(AlarmService.class));
        WxPaymentCallbackClaimService claims = new WxPaymentCallbackClaimService();
        ReflectionTestUtils.setField(claims, "mapper", sql.getMapper(WxPaymentCallbackInboxMapper.class));
        ReflectionTestUtils.setField(inbox, "claimService", transactional(claims, manager));
        WxPaymentCallbackMutationService mutations = new WxPaymentCallbackMutationService();
        ReflectionTestUtils.setField(mutations, "mapper", sql.getMapper(WxPaymentCallbackInboxMapper.class));
        ReflectionTestUtils.setField(mutations, "registrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(mutations, "activityMapper", sql.getMapper(CmsActivityMapper.class));
        ReflectionTestUtils.setField(mutations, "topicMapper", sql.getMapper(CmsTopicMapper.class));
        ReflectionTestUtils.setField(mutations, "refundMapper", refunds);
        ReflectionTestUtils.setField(inbox, "mutationService", transactional(mutations, manager));
        ReflectionTestUtils.setField(target, "wxPaymentCallbackInboxService", transactional(inbox, manager));
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setInterfaces(IRefundService.class);
        proxy.addAdvice(new TransactionInterceptor(manager, new AnnotationTransactionAttributeSource()));
        service = (IRefundService) proxy.getProxy();
        wechat = mock(IWechatPayService.class);
        RefundPayoutServiceImpl payout = new RefundPayoutServiceImpl();
        ReflectionTestUtils.setField(payout, "refundApplicationMapper", refunds);
        ReflectionTestUtils.setField(payout, "cmsRegistrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(payout, "refundService", service);
        ReflectionTestUtils.setField(payout, "wechatPayService", wechat);
        ReflectionTestUtils.setField(payout, "payoutTransactions", manager);
        ReflectionTestUtils.setField(payout, "paymentConsumption", transactional(new RegistrationPaymentConsumptionReadService(consumptionMapper), manager));
        payouts = payout;

        // 人工退款工单走真 Mapper/真库；评估不写审计，回放查询为空即可。
        ActivityCancelManualRefundCaseServiceImpl caseTarget = new ActivityCancelManualRefundCaseServiceImpl();
        ReflectionTestUtils.setField(caseTarget, "mapper", sql.getMapper(ActivityCancelManualRefundCaseMapper.class));
        ReflectionTestUtils.setField(caseTarget, "auditMapper", mock(BusinessAuditEventMapper.class));
        ReflectionTestUtils.setField(caseTarget, "evidenceStore", mock(IActivityCancelManualRefundEvidenceStore.class));
        ReflectionTestUtils.setField(caseTarget, "refundService", service);
        manualCases = transactional(caseTarget, manager);

        // 玩家自助取消：真取消编排 + 真退款核心 + 提交后派发到假网关；库存、积分、通知不在本类断言范围。
        tickets = mock(OmsTicketMapper.class);
        TeamGroupServiceImpl teamTarget = new TeamGroupServiceImpl();
        ReflectionTestUtils.setField(teamTarget, "cmsRegistrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(teamTarget, "cmsActivityMapper", sql.getMapper(CmsActivityMapper.class));
        ReflectionTestUtils.setField(teamTarget, "cmsTopicMapper", sql.getMapper(CmsTopicMapper.class));
        ReflectionTestUtils.setField(teamTarget, "omsTicketMapper", tickets);
        ReflectionTestUtils.setField(teamTarget, "refundService", service);
        ReflectionTestUtils.setField(teamTarget, "refundPayoutService", payouts);
        ReflectionTestUtils.setField(teamTarget, "cancellationTransactions", manager);
        ReflectionTestUtils.setField(teamTarget, "verifiedPaymentFacts", factsReader);
        ReflectionTestUtils.setField(teamTarget, "manualRefundCaseService", manualCases);
        ReflectionTestUtils.setField(teamTarget, "perkLedgerService", mock(IPerkLedgerService.class));
        ReflectionTestUtils.setField(teamTarget, "firstReviewPointsClawback", mock(FirstReviewPointsClawbackService.class));
        ReflectionTestUtils.setField(teamTarget, "umsMemberMapper", mock(UmsMemberMapper.class));
        ReflectionTestUtils.setField(teamTarget, "notifyService", mock(INotifyService.class));
        ReflectionTestUtils.setField(teamTarget, "imService", mock(IImService.class));
        ReflectionTestUtils.setField(teamTarget, "alarmService", mock(AlarmService.class));
        playerCancels = transactional(teamTarget, manager);
    }

    @BeforeEach
    void clear() {
        // Only this class-owned scratch schema: reset the append-only receipt by canonical DDL, never disable its triggers.
        db.execute("DROP TABLE IF EXISTS cms_registration_payment_fact");
        new ResourceDatabasePopulator(new FileSystemResource(schemaRoot.resolve(
                "chengyinhub-admin/sql/migration_20261024_registration_payment_fact.sql").toFile())).execute(dataSource);
        db.update("delete from wx_payment_callback_fact_link");
        db.update("delete from wx_payment_callback_inbox");
        db.update("delete from wx_verified_payment_fact_rejection"); db.update("delete from wx_verified_payment_fact");
        db.update("delete from refund_application");
        db.update("delete from activity_cancel_manual_refund_case");
        db.update("delete from cms_registration"); db.update("delete from cms_activity"); db.update("delete from cms_topic");
        db.update("insert into cms_activity(id,member_id,topic_id,is_settlement,del_flag) values(20,3,NULL,0,0)");
        db.update("insert into cms_topic(id,member_id) values(30,3)");
        reset(wechat, settlements, tickets);
        when(tickets.restoreInventory(anyLong(), anyLong())).thenReturn(1);
        when(settlements.selectSettledDetails(anyString(), anyLong())).thenReturn(Collections.emptyList());
        when(wechat.submitRefund(any(com.chengyinhub.business.domain.dto.WechatVerifiedPaymentFact.Reference.class), anyString(), anyString(), any(), any(), any())).thenReturn(RefundRequestResult.ACCEPTED);
    }

    @AfterAll
    void cleanup() {
        if (db != null) db.execute("drop database if exists `" + com.chengyinhub.business.it.MybatisItDatabase.databaseName(SUITE) + "`");
    }

    /**
     * 后台已有一张待批申请、还没有工单；同一时刻一边批准，一边建人工退款工单并判为人工退款。
     * 两边都在同一把报名行锁后当前读对方：谁先提交谁赢，另一边被拒，钱只退一次。多轮以覆盖两种先后。
     */
    @Test
    void manualCaseCreatedWhileStaffApprovesGivesMoneyBackOnceWhicheverCommitsFirst() throws Exception {
        int staffWins = 0, caseWins = 0;
        for (int round = 0; round < 6; round++) {
            long registrationId = 300L + round;
            clear();
            topicPass(registrationId);
            RefundApplication staff = request("68.00");
            staff.setSourceId(registrationId);
            assertEquals(1, service.saveBackOfficeRefund(staff));
            ExecutorService workers = Executors.newFixedThreadPool(2);
            CountDownLatch start = new CountDownLatch(1);
            boolean staffApproved, caseRefunds;
            long[] caseId = new long[1];
            try {
                Future<Boolean> approved = workers.submit(() -> approveAfter(start, staff.getId(), 7L));
                Future<Boolean> assessed = workers.submit(() -> {
                    start.await();
                    caseId[0] = topicCase(registrationId, ActivityCancelManualRefundCase.STATUS_PENDING_ASSESSMENT);
                    try {
                        manualCases.assess(5L, assessment(caseId[0], ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED,
                                3400L, "assess-race-" + registrationId));
                        return true;
                    } catch (ServiceException rejected) {
                        assertEquals(ALREADY_REFUNDED, rejected.getMessage());
                        return false;
                    }
                });
                start.countDown();
                staffApproved = approved.get(30, TimeUnit.SECONDS);
                caseRefunds = assessed.get(30, TimeUnit.SECONDS);
            } finally { workers.shutdownNow(); }
            if (staffApproved) payouts.payoutAfterReview(staff.getId());
            String caseStatus = db.queryForObject("select status from activity_cancel_manual_refund_case where id=?", String.class, caseId[0]);
            int moneyWays = providerCalls() + (ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED.equals(caseStatus) ? 1 : 0);
            String trace = "round=" + round + " staff=" + staffApproved + " case=" + caseRefunds + " status=" + caseStatus;
            assertEquals(1, moneyWays, trace);
            assertTrue(staffApproved ^ caseRefunds, trace);
            if (staffApproved) {
                staffWins++;
                assertEquals(1, refunds.selectRefundApplicationById(staff.getId()).getStatus(), trace);
                assertEquals(ActivityCancelManualRefundCase.STATUS_PENDING_ASSESSMENT, caseStatus, trace);
            } else {
                caseWins++;
                assertEquals(0, refunds.selectRefundApplicationById(staff.getId()).getStatus(), trace);
                assertEquals(2, db.queryForObject("select payment_status from cms_registration where id=?", Integer.class, registrationId), trace);
            }
        }
        assertEquals(6, staffWins + caseWins);
    }

    /**
     * 场次已支付订单：后台待批申请被批准的同一刻，玩家自己点了取消退款。
     * 不论哪边先拿到行锁，退出去的现金合计不超过实付 68.00，报名只有一条已批准的退款事实。
     */
    @Test
    void playerCancelAndStaffApprovalOfTheSameOrderNeverRefundMoreThanPaid() throws Exception {
        for (int round = 0; round < 4; round++) {
            clear();   // 每轮回到 @BeforeEach 的干净库与替身
            paid(99L, null, "68.00");
            assertEquals(1, db.update("update cms_activity set start_date=date_add(now(),interval 3 day) where id=20"));
            RefundApplication staff = save("68.00");
            ExecutorService workers = Executors.newFixedThreadPool(2);
            CountDownLatch start = new CountDownLatch(1);
            boolean staffApproved, playerRefunded;
            try {
                Future<Boolean> approved = workers.submit(() -> approveAfter(start, staff.getId(), 7L));
                Future<Boolean> cancelled = workers.submit(() -> cancelAfter(start));
                start.countDown();
                staffApproved = approved.get(30, TimeUnit.SECONDS);
                playerRefunded = cancelled.get(30, TimeUnit.SECONDS);
            } finally { workers.shutdownNow(); }
            if (staffApproved) {
                try { payouts.payoutAfterReview(staff.getId()); }
                catch (RuntimeException superseded) { /* 已被系统全额退款接管时不再打款；下面按事实判 */ }
            }
            String trace = "round=" + round + " staff=" + staffApproved + " player=" + playerRefunded;
            BigDecimal dispatched = BigDecimal.ZERO;
            for (var call : org.mockito.Mockito.mockingDetails(wechat).getInvocations()) {
                if ("submitRefund".equals(call.getMethod().getName())) dispatched = dispatched.add((BigDecimal) call.getArgument(3));
            }
            assertTrue(dispatched.compareTo(new BigDecimal("68.00")) <= 0, "dispatched " + dispatched + " " + trace);
            assertEquals(1, providerCalls(), trace);
            assertEquals(1, db.queryForObject("select count(*) from refund_application where source_id=99 and status=1", Integer.class), trace);
            assertEquals(0, new BigDecimal("68.00").compareTo(db.queryForObject(
                    "select sum(refund_amount) from refund_application where source_id=99 and status=1", BigDecimal.class)), trace);
        }
    }

    private int providerCalls() {
        return (int) org.mockito.Mockito.mockingDetails(wechat).getInvocations().stream()
                .filter(call -> "submitRefund".equals(call.getMethod().getName())).count();
    }

    private boolean cancelAfter(CountDownLatch start) throws InterruptedException {
        start.await();
        try { return playerCancels.cancelPaidRegistration(99L, 9L) == ITeamGroupService.CANCEL_REFUNDED; }
        catch (RuntimeException expectedLoser) { return false; }
    }

    /** 主题级多章通行证(③)，首章已核销；报名、支付事实沿用 paid() 原样落库。 */
    private void topicPass(Long id) {
        paid(id, null, "68.00");
        assertEquals(1, db.update("update cms_registration set owner_type=1,owner_id=30,topic_id=30,purchase_kind=3,verification_status=1 where id=?", id));
    }

    /** 主题按章人工退款工单，按状态逐步补齐表上 CHECK 要求的评估、凭证与复核字段。 */
    private long topicCase(Long registrationId, String status) {
        db.update("insert into activity_cancel_manual_refund_case(topic_id,owner_member_id,actor_member_id,parent_order_no,"
                + "payer_registration_id,payer_member_id,paid_cash_amount_fen,verified_registration_ids_json,"
                + "unverified_registration_ids_json,case_type,chapter_snapshot_json)"
                + " values(30,3,9,?,?,9,6800,JSON_ARRAY(?),JSON_ARRAY(),'PARTIAL_CHAPTERS',"
                + "JSON_ARRAY(JSON_OBJECT('registrationId',?,'chapterId',1,'status',1),JSON_OBJECT('registrationId',?,'chapterId',2,'status',0)))",
                "REG:" + registrationId, registrationId, registrationId, registrationId, registrationId);
        long caseId = db.queryForObject("select id from activity_cancel_manual_refund_case where payer_registration_id=?", Long.class, registrationId);
        if (ActivityCancelManualRefundCase.STATUS_PENDING_ASSESSMENT.equals(status)) return caseId;
        boolean noRefund = ActivityCancelManualRefundCase.STATUS_NO_REFUND.equals(status);
        assertEquals(1, db.update("update activity_cancel_manual_refund_case set status=?,version=1,assessed_refund_amount_fen=?,"
                + "assessment_note='fixture assessment',assessed_by_user_id=5,assessment_request_id=?,assessed_at=now(3) where id=?",
                noRefund ? ActivityCancelManualRefundCase.STATUS_NO_REFUND : ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED,
                noRefund ? 0L : 3400L, "assess-" + caseId, caseId));
        if (noRefund || ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED.equals(status)) return caseId;
        assertEquals(1, db.update("update activity_cancel_manual_refund_case set status='MANUAL_REFUND_RECORDED',version=2,"
                + "actual_refund_amount_fen=3400,manual_channel='offline_transfer',evidence_object_key=?,evidence_sha256=unhex(repeat('ab',32)),"
                + "handle_note='fixture handle',handled_by_user_id=6,handle_request_id=?,handled_at=now(3) where id=?",
                "evidence/" + caseId, "handle-" + caseId, caseId));
        if (ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_RECORDED.equals(status)) return caseId;
        assertEquals(1, db.update("update activity_cancel_manual_refund_case set status='MANUAL_REFUND_EVIDENCE_VERIFIED',version=3,"
                + "verification_note='fixture verify',verified_by_user_id=7,verify_request_id=?,verified_at=now(3) where id=?",
                "verify-" + caseId, caseId));
        assertEquals(status, db.queryForObject("select status from activity_cancel_manual_refund_case where id=?", String.class, caseId));
        return caseId;
    }

    private ActivityCancelManualRefundAssessmentRequest assessment(long caseId, String decision, long amountFen, String requestId) {
        ActivityCancelManualRefundAssessmentRequest request = new ActivityCancelManualRefundAssessmentRequest();
        request.setCaseId(caseId); request.setExpectedVersion(0L); request.setDecision(decision);
        request.setAssessedRefundAmountFen(amountFen); request.setNote("fixture assessment"); request.setRequestId(requestId);
        return request;
    }

    private Map<String, String> facts(RefundApplication refund) {
        return ARefundFactFixture.bindSuccess(factsReader,
                Map.of("outRefundNo", refund.getRefundNo(), "outTradeNo", "REG99", "status", "SUCCESS",
                    "refund", Long.toString(refund.getRefundAmount().movePointRight(2).longValueExact()),
                    "total", "6800", "currency", "CNY"), "TX99");
    }

    private boolean approveAfter(CountDownLatch start, Long id, Long operator) throws InterruptedException {
        start.await();
        try { return service.reviewRefund(review(id, 1), operator) == 1; }
        catch (ServiceException | IllegalArgumentException | IllegalStateException expectedBusinessRejection) { return false; }
    }

    private RefundApplication legacyPending(String key) {
        RefundApplication request = request("80.00");
        request.setStatus(0); request.setDelFlag(0); request.setPaidAmount(new BigDecimal("100.00"));
        request.setPayoutStatus(RefundApplication.PAYOUT_DISPATCH_PENDING);
        request.setIdempotencyKey(key); request.setRefundNo("RF99-" + (key.endsWith("a") ? "9001" : "9002"));
        assertEquals(1, refunds.insertRefundApplication(request));
        return request;
    }

    private RefundApplication save(String amount) {
        RefundApplication request = request(amount);
        assertEquals(1, service.saveBackOfficeRefund(request));
        assertNotNull(request.getId());
        return request;
    }

    private RefundApplication request(String amount) {
        RefundApplication request = new RefundApplication();
        request.setSourceType("registration"); request.setSourceId(99L);
        request.setRefundAmount(new BigDecimal(amount)); request.setReason("fixture refund");
        return request;
    }

    private RefundReviewDTO review(Long id, int status) {
        RefundReviewDTO review = new RefundReviewDTO();
        review.setId(id); review.setStatus(status); review.setReviewReason("fixture review");
        return review;
    }

    private void paid(Long id, String parent, String cash) {
        db.update("insert into cms_registration(id,registration_no,parent_order_no,owner_type,owner_id,ticket_id,ticket_price,member_id,original_amount,total_amount,payable_amount,wechat_payment_amount,payment_status,registration_status,verification_status,pay_expire_time) values(?,?,?,2,20,1,?,9,?,?,?, ?,1,1,0,date_add(now(),interval 1 day))", id, "REG" + id, parent, cash, cash, cash, cash, cash);
        String transactionId = "TX" + id;
        long total = new BigDecimal(cash).movePointRight(2).longValueExact();
        if (total == 0) {
            // A zero-cash sibling has no separate WeChat payment; retain the actual parent's transaction.
            assertNotNull(parent);
            var payers = db.queryForList("select id from cms_registration where parent_order_no=? and owner_type=2 and owner_id=20 and wechat_payment_amount>0", parent);
            assertEquals(1, payers.size());
            long payerId = ((Number)payers.get(0).get("id")).longValue();
            var consumed = consumptionMapper.selectByRegistration(payerId);
            assertNotNull(consumed);
            new TransactionTemplate(transactions).executeWithoutResult(status ->
                    db.update("update cms_registration set payment_status=2,registration_status=2,transaction_id=? where id=?", consumed.transactionId(), id));
            assertNull(consumptionMapper.selectByRegistration(id), "Only the actual cash payer consumes the provider fact");
            return;
        }
        var original = factsReader.recordVerified(new WechatVerifiedPaymentFact(WechatVerifiedPaymentFact.Kind.PAYMENT,
                "merchant","wx-original","REG"+id,"REG"+id,"REG"+id,transactionId,transactionId,"JSAPI","CNY",total,total,
                java.time.Instant.parse(WechatVerifiedFactTestSupport.SUCCESS_TIME),null,"SUCCESS"));
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            db.update("update cms_registration set payment_status=2,registration_status=2,transaction_id=? where id=?", transactionId,id);
            assertEquals(1,consumptionMapper.insertConsumed(id,original.id(),original.hash()));
        });
        assertEquals(original,consumptionMapper.selectByRegistration(id).reference());
    }

    private <T> T transactional(T target, DataSourceTransactionManager manager) {
        ProxyFactory proxy = new ProxyFactory(target); proxy.setProxyTargetClass(true);
        proxy.addAdvice(new TransactionInterceptor(manager, new AnnotationTransactionAttributeSource()));
        @SuppressWarnings("unchecked") T result = (T) proxy.getProxy(); return result;
    }

}
