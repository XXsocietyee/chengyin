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
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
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

/** Real MySQL/Spring transactions and current repository DDL; WeChat and non-cash after-effects are isolated. */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_FUNDS_MYSQL_IT", matches = "1")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class RefundRetryAndRemainderMySqlIT {
    private final MysqlIntegrationTestConfig mysql = MysqlIntegrationTestConfig.fromEnvironment("refund_retry_remainder_it");
    private JdbcTemplate admin;
    private JdbcTemplate db;
    private boolean schemaCreated;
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
        admin = new JdbcTemplate(source(mysql.adminUrl()));
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(admin.queryForObject("select version()", String.class)));
        admin.execute("create database " + mysql.databaseName() + " character set utf8mb4");
        schemaCreated = true;
        dataSource = source(mysql.databaseUrl());
        db = new JdbcTemplate(dataSource);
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
        assertEquals("1", System.getenv("B_PAYMENT_FACT_DDL_APPROVED"));
        assertEquals("1", System.getenv("A_REGISTRATION_PAYMENT_FACT_DDL_APPROVED"));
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
        if (admin != null && schemaCreated) {
            admin.execute("drop database if exists " + mysql.databaseName());
            assertEquals(0, admin.queryForObject("select count(*) from information_schema.schemata where schema_name=?", Integer.class, mysql.databaseName()));
        }
    }

    @Test
    void zeroInsertReceiptRollsBackRealRefundRowAndOuterTransaction() {
        assertLostInsertReceiptRollsBack(false);
    }

    @Test
    void missingGeneratedKeyRollsBackRealRefundRowAndOuterTransaction() {
        assertLostInsertReceiptRollsBack(true);
    }

    /** Delegate the INSERT to real MyBatis/MySQL, then lose only its caller-visible receipt. */
    private void assertLostInsertReceiptRollsBack(boolean loseKey) {
        paid(99L, null, "68.00");
        RefundApplicationMapper lostReceipt = (RefundApplicationMapper) java.lang.reflect.Proxy.newProxyInstance(
                RefundApplicationMapper.class.getClassLoader(), new Class<?>[] {RefundApplicationMapper.class},
                (proxy, method, args) -> {
                    Object result;
                    try {
                        result = method.invoke(refunds, args);
                    } catch (java.lang.reflect.InvocationTargetException failure) {
                        throw failure.getCause();
                    }
                    if ("insertRefundApplication".equals(method.getName())) {
                        assertEquals(1, result);
                        RefundApplication inserted = (RefundApplication) args[0];
                        assertNotNull(inserted.getId(), "real useGeneratedKeys must execute before fault injection");
                        assertTrue(inserted.getId() > 0);
                        assertEquals(1, db.queryForObject("select count(*) from refund_application", Integer.class));
                        if (loseKey) inserted.setId(null);
                        else return 0;
                    }
                    return result;
                });
        ReflectionTestUtils.setField(refundTarget, "refundApplicationMapper", lostReceipt);
        java.util.concurrent.atomic.AtomicBoolean downstreamReached = new java.util.concurrent.atomic.AtomicBoolean();
        try {
            IllegalStateException failure = assertThrows(IllegalStateException.class,
                    () -> new org.springframework.transaction.support.TransactionTemplate(transactions).execute(status -> {
                        // A preceding cancellation write must roll back together with the actual refund INSERT.
                        assertEquals(1, db.update("update cms_registration set registration_status=3 where id=99"));
                        RefundApplication request = request("20.00");
                        service.saveBackOfficeRefund(request);
                        downstreamReached.set(true);
                        service.reviewRefund(review(request.getId(), 1), 7L);
                        return null;
                    }));
            assertTrue(failure.getMessage().contains("写入回执异常"));
        } finally {
            ReflectionTestUtils.setField(refundTarget, "refundApplicationMapper", refunds);
        }
        assertFalse(downstreamReached.get(), "approval and dispatch must not follow an invalid receipt");
        assertEquals(0, db.queryForObject("select count(*) from refund_application", Integer.class));
        assertEquals(2, db.queryForObject("select registration_status from cms_registration where id=99", Integer.class));
        assertEquals(2, db.queryForObject("select payment_status from cms_registration where id=99", Integer.class));
        verify(settlements, never()).voidPendingBySource(anyString(), anyLong());
        verify(wechat, never()).submitRefund(anyString(), anyString(), any(), any(), any());
        verify(wechat, never()).submitRefund(any(WechatVerifiedPaymentFact.Reference.class), anyString(), anyString(), any(), any(), any());
        // Retrying only after the failed transaction rolled back creates one valid original intent.
        RefundApplication retry = save("20.00");
        assertTrue(retry.getId() > 0);
        assertEquals("RF99", retry.getRefundNo());
        assertEquals("registration:99", retry.getIdempotencyKey());
        assertEquals(1, db.queryForObject("select count(*) from refund_application", Integer.class));
        assertEquals(0, refunds.selectRefundApplicationById(retry.getId()).getStatus());
        assertEquals(RefundApplication.PAYOUT_DISPATCH_PENDING,
                refunds.selectRefundApplicationById(retry.getId()).getPayoutStatus());
    }

    @Test
    void lockedHistoryKeepsApprovedRefundFactAfterProviderFailureWithoutChangingFunds() {
        paid(99L, null, "68.00");
        RefundApplication request = save("20.00");
        assertTrue(lockedFacts(99L).hasPendingOrApproved());
        assertEquals(0, lockedFacts(99L).refunds().get(0).reviewStatus());
        assertEquals(1, service.reviewRefund(review(request.getId(), 1), 7L));
        when(wechat.submitRefund(any(WechatVerifiedPaymentFact.Reference.class), anyString(), anyString(), any(), any(), any()))
                .thenReturn(RefundRequestResult.DEFINITIVE_FAILED);
        payouts.payoutAfterReview(request.getId());
        for (int repeat = 0; repeat < 2; repeat++) {
            var facts = lockedFacts(99L);
            assertTrue(facts.hasPendingOrApproved());
            assertFalse(facts.unknownHistory());
            assertEquals(1, facts.refunds().get(0).reviewStatus());
            assertEquals(RefundApplication.PAYOUT_PENDING_MANUAL, facts.refunds().get(0).payoutStatus());
            assertEquals(new BigDecimal("20.00"), facts.refunds().get(0).refundAmount());
        }
        assertEquals(1, db.queryForObject("select count(*) from refund_application", Integer.class));
        assertEquals(4, db.queryForObject("select payment_status from cms_registration where id=99", Integer.class));
        verify(wechat, times(1)).submitRefund(eq(consumptionMapper.selectByRegistration(99L).reference()), eq("REG99"), eq(request.getRefundNo()),
                eq(new BigDecimal("20.00")), eq(new BigDecimal("68.00")), any());
    }

    private com.chengyinhub.business.service.support.RegistrationRefundFacts lockedFacts(Long registrationId) {
        return new org.springframework.transaction.support.TransactionTemplate(
                new DataSourceTransactionManager(db.getDataSource())).execute(status -> {
            assertEquals(registrationId, db.queryForObject(
                    "select id from cms_registration where id=? for update", Long.class, registrationId));
            return com.chengyinhub.business.service.support.RegistrationRefundFacts.fromHistory(
                    registrationId, service.selectRegistrationHistoryForUpdate(registrationId));
        });
    }

    @Test
    void forgedRefundIdentityIsPersistedAsOriginalBuyerAndScopeThroughPayoutReadback() {
        // Keep the real activity/order scope, but explicitly exercise an absent server merchant fact.
        assertEquals(1, db.update("update cms_activity set member_id=NULL where id=20"));
        assertNull(db.queryForObject("select member_id from cms_activity where id=20", Long.class));
        paid(99L, null, "68.00");
        RefundApplication request = request("20.00");
        request.setMemberId(72L);
        request.setOwnerType(3L);
        request.setOwnerId(9007199254740993L);
        request.setMerchantId(999L);
        assertEquals(1, service.saveBackOfficeRefund(request));
        RefundApplication persisted = refunds.selectRefundApplicationById(request.getId());
        assertEquals(9L, persisted.getMemberId());
        assertEquals(2L, persisted.getOwnerType());
        assertEquals(20L, persisted.getOwnerId());
        assertNull(persisted.getMerchantId(), "missing authoritative merchant is not caller-provided merchant");
        RefundApplication buyer = new RefundApplication();
        buyer.setSourceType("registration");
        buyer.setSourceId(99L);
        buyer.setMemberId(9L);
        assertEquals(1, service.selectRefundList(buyer).size());
        buyer.setMemberId(72L);
        assertTrue(service.selectRefundList(buyer).isEmpty());
        assertEquals(1, service.reviewRefund(review(request.getId(), 1), 7L));
        payouts.payoutAfterReview(request.getId());
        verify(wechat).submitRefund(eq(consumptionMapper.selectByRegistration(99L).reference()), eq("REG99"), eq(request.getRefundNo()),
                eq(new BigDecimal("20.00")), eq(new BigDecimal("68.00")), any());
        assertTrue(service.handleRefundNotify(facts(request)));
        assertEquals(RefundApplication.PAYOUT_SUCCESS,
                refunds.selectRefundApplicationById(request.getId()).getPayoutStatus());
        assertEquals(9L, refunds.selectRefundApplicationById(request.getId()).getMemberId());
    }

    @Test
    void rejectionThenTwentyAndFortyEightUseDistinctRefundNumbersAndCallbacks() {
        paid(99L, null, "68.00");
        RefundApplication rejected = save("20.00");
        assertEquals(1, service.reviewRefund(review(rejected.getId(), 2), 7L));
        RefundApplication first = save("20.00");
        assertEquals("RF99-" + rejected.getId(), first.getRefundNo());
        assertEquals(1, service.reviewRefund(review(first.getId(), 1), 7L));
        payouts.payoutAfterReview(first.getId());
        RefundApplication second = save("48.00");
        assertEquals("RF99-" + first.getId(), second.getRefundNo());
        assertNotEquals(first.getRefundNo(), second.getRefundNo());
        assertEquals(1, service.reviewRefund(review(second.getId(), 1), 8L));
        payouts.payoutAfterReview(second.getId());
        verify(wechat).submitRefund(eq(consumptionMapper.selectByRegistration(99L).reference()), eq("REG99"), eq(first.getRefundNo()), eq(new BigDecimal("20.00")), eq(new BigDecimal("68.00")), any());
        verify(wechat).submitRefund(eq(consumptionMapper.selectByRegistration(99L).reference()), eq("REG99"), eq(second.getRefundNo()), eq(new BigDecimal("48.00")), eq(new BigDecimal("68.00")), any());
        assertTrue(service.handleRefundNotify(facts(first)));
        assertEquals(RefundApplication.PAYOUT_SUCCESS, refunds.selectRefundApplicationById(first.getId()).getPayoutStatus());
        assertEquals(RefundApplication.PAYOUT_PROCESSING, refunds.selectRefundApplicationById(second.getId()).getPayoutStatus());
        assertTrue(service.handleRefundNotify(facts(second)));
        assertTrue(service.handleRefundNotify(facts(first)));
        assertEquals(2, db.queryForObject("select count(distinct biz_id) from wx_payment_callback_inbox where biz_type=2", Integer.class));
        assertEquals(new BigDecimal("68.00"), db.queryForObject("select sum(refund_amount) from refund_application where status=1", BigDecimal.class));
        assertEquals(0, service.reviewRefund(review(first.getId(), 1), 7L));
        assertEquals(0, service.reviewRefund(review(second.getId(), 1), 8L));
        assertThrows(RuntimeException.class, () -> save("0.01"));
        assertEquals(3, db.queryForObject("select count(*) from refund_application", Integer.class));
    }

    /** F-L4-02:玩家/后台待审核申请不能挡住主办方取消的全额退款;取代后新退款单真实落库、可批准,且旧单为驳回。 */
    @Test
    void pendingApplicationIsSupersededBySystemFullRefundInsteadOfBlockingCancellation() {
        paid(99L, null, "68.00");
        RefundApplication pending = save("20.00");
        assertThrows(RuntimeException.class, () -> service.saveRefund(request("68.00")));
        assertEquals(1, service.supersedePendingRegistrationRefunds(99L, "主办方取消活动,全额退款"));
        RefundApplication full = request("68.00");
        assertEquals(1, service.saveRefund(full));
        assertEquals("RF99-" + pending.getId(), full.getRefundNo());
        assertEquals(1, service.reviewRefund(review(full.getId(), 1), 0L));
        assertEquals(Integer.valueOf(2), refunds.selectRefundApplicationById(pending.getId()).getStatus());
        assertEquals(Integer.valueOf(1), refunds.selectRefundApplicationById(full.getId()).getStatus());
        assertEquals(0, service.supersedePendingRegistrationRefunds(99L, "again"));
        assertEquals(new BigDecimal("68.00"), db.queryForObject("select sum(refund_amount) from refund_application where status=1", BigDecimal.class));
    }

    @Test
    void twoLegacyPendingEightyRefundsOnOneParentCanApproveOnlyOne() throws Exception {
        paid(99L, "P99", "100.00");
        paid(100L, "P99", "0.00");
        RefundApplication a = legacyPending("legacy-a");
        RefundApplication b = legacyPending("legacy-b");
        ExecutorService workers = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<Boolean> first = workers.submit(() -> approveAfter(start, a.getId(), 7L));
            Future<Boolean> second = workers.submit(() -> approveAfter(start, b.getId(), 8L));
            start.countDown();
            int approved = (first.get(15, TimeUnit.SECONDS) ? 1 : 0) + (second.get(15, TimeUnit.SECONDS) ? 1 : 0);
            assertEquals(1, approved);
            assertEquals(new BigDecimal("80.00"), db.queryForObject("select sum(refund_amount) from refund_application where status=1", BigDecimal.class));
            assertEquals(1, db.queryForObject("select count(*) from refund_application where status=0", Integer.class));
        } finally { workers.shutdownNow(); }
    }

    @Test
    void parentRemainingCashSubtractsBothPayerAndSiblingApprovedHistory() {
        paid(99L, "P99", "100.00");
        paid(100L, "P99", "0.00");
        for (long id : new long[] {99L, 100L}) {
            db.update("update cms_registration set payment_status=4, registration_status=3 where id=?", id);
            RefundApplication history = request(id == 99L ? "40.00" : "30.00");
            history.setSourceId(id); history.setStatus(1); history.setDelFlag(0);
            history.setPayoutStatus(RefundApplication.PAYOUT_SUCCESS);
            history.setIdempotencyKey("historical-approved-" + id); history.setRefundNo("RF" + id);
            assertEquals(1, refunds.insertRefundApplication(history));
        }
        assertThrows(ServiceException.class, () -> save("30.01"));
        RefundApplication remainder = save("30.00");
        assertEquals(1, service.reviewRefund(review(remainder.getId(), 1), 7L));
        assertEquals(new BigDecimal("100.00"), db.queryForObject("select sum(refund_amount) from refund_application where status=1", BigDecimal.class));
    }

    @Test
    void failedApprovalRollsBackApplicationAndRegistrationTogether() {
        paid(99L, null, "68.00");
        RefundApplication request = save("20.00");
        doThrow(new IllegalStateException("fixture after-write failure")).when(settlements).voidPendingBySource("registration", 99L);
        assertThrows(IllegalStateException.class, () -> service.reviewRefund(review(request.getId(), 1), 7L));
        assertEquals(0, refunds.selectRefundApplicationById(request.getId()).getStatus());
        assertEquals(2, db.queryForObject("select payment_status from cms_registration where id=99", Integer.class));
        assertEquals(2, db.queryForObject("select registration_status from cms_registration where id=99", Integer.class));
    }

    @Test
    void unknownSubmitRecoversOnlySameOriginalVerifiedRefundWithoutSecondCreate() {
        paid(99L, null, "68.00");
        RefundApplication refund = save("20.00");
        assertEquals(1,service.reviewRefund(review(refund.getId(),1),7L));
        when(wechat.submitRefund(any(WechatVerifiedPaymentFact.Reference.class),anyString(),anyString(),any(),any(),any()))
                .thenReturn(RefundRequestResult.UNKNOWN);
        payouts.payoutAfterReview(refund.getId());
        assertEquals(RefundApplication.PAYOUT_DISPATCHING,refunds.selectRefundApplicationById(refund.getId()).getPayoutStatus());
        var original=consumptionMapper.selectByRegistration(99L).reference();
        when(wechat.queryRefundFacts(original,refund.getRefundNo())).thenReturn(Map.of("status","NOT_FOUND"));
        db.update("update refund_application set update_time=date_sub(now(),interval 31 minute) where id=?",refund.getId());
        payouts.payoutAfterReview(refund.getId());
        assertEquals(RefundApplication.PAYOUT_DISPATCHING,refunds.selectRefundApplicationById(refund.getId()).getPayoutStatus());
        Map<String,String> verifiedRefund=facts(refund);
        when(wechat.queryRefundFacts(original,refund.getRefundNo())).thenReturn(verifiedRefund);
        db.update("update refund_application set update_time=date_sub(now(),interval 31 minute) where id=?",refund.getId());
        payouts.payoutAfterReview(refund.getId());
        assertEquals(RefundApplication.PAYOUT_SUCCESS,refunds.selectRefundApplicationById(refund.getId()).getPayoutStatus());
        payouts.payoutAfterReview(refund.getId());
        verify(wechat,times(1)).submitRefund(eq(original),eq("REG99"),eq(refund.getRefundNo()),
                eq(new BigDecimal("20.00")),eq(new BigDecimal("68.00")),any());
        assertEquals(1,db.queryForObject("select count(*) from wx_payment_callback_inbox where biz_type=2 and state=2",Integer.class));
        assertEquals(original,consumptionMapper.selectByRegistration(99L).reference());
    }

    /** 主题多章通行证工单复核完毕后报名仍是已支付；后台再建单必须在建单处就被拒，网关零调用。 */
    @Test
    void finishedManualCaseOnTopicPassRefusesStaffRefundBeforeProvider() {
        topicPass(99L);
        topicCase(99L, ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_EVIDENCE_VERIFIED);
        assertEquals(2, db.queryForObject("select payment_status from cms_registration where id=99", Integer.class));
        ServiceException refused = assertThrows(ServiceException.class, () -> service.saveBackOfficeRefund(request("68.00")));
        assertEquals(CASE_OWNS_REFUND, refused.getMessage());
        assertEquals(0, db.queryForObject("select count(*) from refund_application", Integer.class));
        assertEquals(2, db.queryForObject("select payment_status from cms_registration where id=99", Integer.class));
        verify(wechat, never()).submitRefund(any(WechatVerifiedPaymentFact.Reference.class), anyString(), anyString(), any(), any(), any());
    }

    /** 工单每个状态：未结案或已记人工退款都拦后台建单、自动/自助建单和批准；只有判为不退款结案后才放行一次正常退款。 */
    @Test
    void openOrRefundedManualCaseBlocksEveryOtherRefundButNoRefundClosureDoesNot() {
        String[] states = {ActivityCancelManualRefundCase.STATUS_PENDING_ASSESSMENT,
                ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED,
                ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_RECORDED,
                ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_EVIDENCE_VERIFIED,
                ActivityCancelManualRefundCase.STATUS_NO_REFUND};
        long id = 200L;
        for (String state : states) {
            long registrationId = ++id;
            topicPass(registrationId);
            RefundApplication earlier = request("68.00");
            earlier.setSourceId(registrationId);
            assertEquals(1, service.saveBackOfficeRefund(earlier), "工单出现前的后台申请");
            topicCase(registrationId, state);
            if (ActivityCancelManualRefundCase.STATUS_NO_REFUND.equals(state)) {
                assertEquals(1, service.reviewRefund(review(earlier.getId(), 1), 7L), state);
                payouts.payoutAfterReview(earlier.getId());
                assertEquals(4, db.queryForObject("select payment_status from cms_registration where id=?", Integer.class, registrationId));
                continue;
            }
            assertEquals(CASE_OWNS_REFUND, assertThrows(ServiceException.class,
                    () -> service.reviewRefund(review(earlier.getId(), 1), 7L), state).getMessage());
            assertEquals(0, refunds.selectRefundApplicationById(earlier.getId()).getStatus(), state);
            RefundApplication staff = request("1.00");
            staff.setSourceId(registrationId);
            assertEquals(CASE_OWNS_REFUND, assertThrows(ServiceException.class,
                    () -> service.saveBackOfficeRefund(staff), state).getMessage());
            RefundApplication automatic = request("68.00");
            automatic.setSourceId(registrationId);
            automatic.setRefundNo("RF" + registrationId);
            assertEquals(CASE_OWNS_REFUND, assertThrows(ServiceException.class,
                    () -> service.saveRefund(automatic), state).getMessage());
            assertEquals(1, db.queryForObject("select count(*) from refund_application where source_id=?", Integer.class, registrationId), state);
            assertEquals(2, db.queryForObject("select payment_status from cms_registration where id=?", Integer.class, registrationId), state);
        }
        assertEquals(1, db.queryForObject("select count(*) from refund_application where status=1", Integer.class));
        verify(wechat, times(1)).submitRefund(any(WechatVerifiedPaymentFact.Reference.class), anyString(), anyString(), any(), any(), any());
        verify(wechat).submitRefund(any(WechatVerifiedPaymentFact.Reference.class), eq("REG205"), anyString(),
                eq(new BigDecimal("68.00")), eq(new BigDecimal("68.00")), any());
    }

    /** 同一已支付订单两次玩家取消同时到达：一条退款单、一次网关调用。 */
    @Test
    void twoSimultaneousPlayerCancelsOfOnePaidOrderMakeOneRefundAndOneProviderCall() throws Exception {
        paid(99L, null, "68.00");
        assertEquals(1, db.update("update cms_activity set start_date=date_add(now(),interval 3 day) where id=20"));
        ExecutorService workers = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<Boolean> first = workers.submit(() -> cancelAfter(start));
            Future<Boolean> second = workers.submit(() -> cancelAfter(start));
            start.countDown();
            int refunded = (first.get(15, TimeUnit.SECONDS) ? 1 : 0) + (second.get(15, TimeUnit.SECONDS) ? 1 : 0);
            assertEquals(1, refunded);
        } finally { workers.shutdownNow(); }
        assertEquals(1, db.queryForObject("select count(*) from refund_application where source_id=99", Integer.class));
        assertEquals("RF99", db.queryForObject("select refund_no from refund_application where source_id=99", String.class));
        assertEquals(4, db.queryForObject("select payment_status from cms_registration where id=99", Integer.class));
        verify(wechat, times(1)).submitRefund(any(WechatVerifiedPaymentFact.Reference.class), anyString(), anyString(), any(), any(), any());
        verify(wechat).submitRefund(eq(consumptionMapper.selectByRegistration(99L).reference()), eq("REG99"), eq("RF99"),
                eq(new BigDecimal("68.00")), eq(new BigDecimal("68.00")), any());
    }

    /** 人工工单判为人工退款与后台批准正常退款同时发生：只有一条路退钱。 */
    @Test
    void manualCaseAssessmentAndStaffApprovalAtTheSameMomentGiveMoneyBackOnce() throws Exception {
        topicPass(99L);
        RefundApplication staff = save("68.00");
        long caseId = topicCase(99L, ActivityCancelManualRefundCase.STATUS_PENDING_ASSESSMENT);
        ExecutorService workers = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        boolean staffApproved, caseRefunds;
        try {
            Future<Boolean> approved = workers.submit(() -> approveAfter(start, staff.getId(), 7L));
            Future<Boolean> assessed = workers.submit(() -> {
                start.await();
                try {
                    manualCases.assess(5L, assessment(caseId, ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED, 3400L, "assess-race"));
                    return true;
                } catch (ServiceException rejected) { return false; }
            });
            start.countDown();
            staffApproved = approved.get(15, TimeUnit.SECONDS);
            caseRefunds = assessed.get(15, TimeUnit.SECONDS);
        } finally { workers.shutdownNow(); }
        if (staffApproved) payouts.payoutAfterReview(staff.getId());
        int providerCalls = (int) org.mockito.Mockito.mockingDetails(wechat).getInvocations().stream()
                .filter(call -> "submitRefund".equals(call.getMethod().getName())).count();
        String caseStatus = db.queryForObject("select status from activity_cancel_manual_refund_case where id=?", String.class, caseId);
        int moneyWays = providerCalls + (ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED.equals(caseStatus) ? 1 : 0);
        assertEquals(1, moneyWays, "staff=" + staffApproved + " case=" + caseRefunds + " status=" + caseStatus);
        // 工单在批准前已存在(待评估也算未结案)，后台批准无论先后都会被拒。
        assertFalse(staffApproved);
        assertTrue(caseRefunds);
        assertEquals(0, refunds.selectRefundApplicationById(staff.getId()).getStatus());
        assertEquals(2, db.queryForObject("select payment_status from cms_registration where id=99", Integer.class));
    }

    /** 反方向：订单已经通过其他方式退过，人工工单不能再判人工退款；判不退款结案照常可以。 */
    @Test
    void manualCaseCannotRecordRefundAfterOrderWasRefundedAnotherWay() {
        topicPass(99L);
        RefundApplication staff = save("68.00");
        assertEquals(1, service.reviewRefund(review(staff.getId(), 1), 7L));
        payouts.payoutAfterReview(staff.getId());
        long caseId = topicCase(99L, ActivityCancelManualRefundCase.STATUS_PENDING_ASSESSMENT);
        ServiceException refused = assertThrows(ServiceException.class, () -> manualCases.assess(5L,
                assessment(caseId, ActivityCancelManualRefundCase.STATUS_MANUAL_REFUND_REQUIRED, 3400L, "assess-after-refund")));
        assertEquals(ALREADY_REFUNDED, refused.getMessage());
        assertEquals(ActivityCancelManualRefundCase.STATUS_PENDING_ASSESSMENT,
                db.queryForObject("select status from activity_cancel_manual_refund_case where id=?", String.class, caseId));
        assertEquals(ActivityCancelManualRefundCase.STATUS_NO_REFUND, manualCases.assess(5L,
                assessment(caseId, ActivityCancelManualRefundCase.STATUS_NO_REFUND, 0L, "assess-no-refund")).getStatus());
        verify(wechat, times(1)).submitRefund(any(WechatVerifiedPaymentFact.Reference.class), anyString(), anyString(), any(), any(), any());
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

    private DriverManagerDataSource source(String url) {
        return new DriverManagerDataSource(url, mysql.user(), mysql.password());
    }
}
