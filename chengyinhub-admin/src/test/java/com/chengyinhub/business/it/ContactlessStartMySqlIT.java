package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.dto.MerchantCrmCustomerQuery;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.domain.vo.ClubCustomerVO;
import com.chengyinhub.business.domain.vo.MerchantCrmCustomerRowVO;
import com.chengyinhub.business.domain.vo.MerchantCrmExportRowVO;
import com.chengyinhub.business.mapper.ClubCrmMapper;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsRegistrationScanMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.MerchantCrmAppMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.platformpass.PlatformPassProperties;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.platformpass.mapper.PlatformPassMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.ICapabilityService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsPointsSettingService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IMarketingRevenuePostingService;
import com.chengyinhub.business.service.IMerchantBusinessStatusService;
import com.chengyinhub.business.service.ISettlementEntryService;
import com.chengyinhub.business.service.ISystemNotificationIntentService;
import com.chengyinhub.business.service.IWechatPayService;
import com.chengyinhub.business.service.RegistrationCheckoutException;
import com.chengyinhub.business.service.RegistrationCheckoutResult;
import com.chengyinhub.business.service.impl.CmsRegistrationServiceImpl;
import com.chengyinhub.business.service.impl.MerchantCrmExportServiceImpl;
import com.chengyinhub.business.service.impl.RegistrationCheckoutServiceImpl;
import com.chengyinhub.business.service.impl.RegistrationOrderCreateGateImpl;
import com.chengyinhub.business.service.impl.RegistrationOrderServiceImpl;
import com.chengyinhub.business.service.support.CommercialTopicPolicy;
import com.chengyinhub.business.service.support.CommittedBusinessNotice;
import com.chengyinhub.business.service.support.CurrentPlayRegistration;
import com.chengyinhub.common.config.ComplianceProperties;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 不留姓名和电话的自玩开局真库(docs/api/contactless-start.md):真门禁、真下单与结算编排、真通行证规则、真 Mapper、真事务。
 * 结算、积分、通知等下游为 mock;不联网。免费主题的完整判定另由 FreeSelfPlayCreateRealDbIT 在生产 DDL 上覆盖。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MARKETING_DB_IT_APPROVED", matches = "1")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ContactlessStartMySqlIT {
    private static final long HOST = 9001L, CLUB = 9002L, PASS_TOPIC = 9201L, FREE_TOPIC = 9202L, CLUB_TOPIC = 9203L;
    private static final long DAY = 86_400_000L;
    private static final AtomicLong IDS = new AtomicLong(30_000);
    private static final String ACCOUNT_PHONE = "13800000001";

    private final String suite = "contactless_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    private final PlatformPassProperties passProps = new PlatformPassProperties();
    private final IWechatPayService payment = mock(IWechatPayService.class);
    private final IConsentRecordService consent = mock(IConsentRecordService.class);
    private JdbcTemplate db;
    private SqlSessionTemplate sql;
    private CmsRegistrationMapper registrations;
    private PlatformPassService passes;
    private RegistrationOrderCreateGateImpl gate;
    private RegistrationCheckoutServiceImpl checkout;
    private PiiCryptoService previousCrypto;
    private long member;

    @BeforeAll
    void wire() throws Exception {
        assertTrue(List.of("127.0.0.1", "localhost").contains(MybatisItDatabase.host()));
        previousCrypto = PiiCryptoService.getInstance();
        new PiiCryptoService(Base64.getEncoder().encodeToString(new byte[32]), "contactless-it").register();
        DriverManagerDataSource source = P0AcceptanceSchema.dataSource(suite);
        db = new JdbcTemplate(source);
        DataSourceTransactionManager manager = new DataSourceTransactionManager(source);
        P0AcceptanceSchema.baseTables(db, "cms_topic", "cms_activity", "cms_registration", "ums_member", "club", "sys_job",
                "coop_invite", "cms_registration_merchant", "merchant_chapter_application", "mms_merchant",
                "merchant_customer_profile", "merchant_customer_tag", "registration_entitlement", "consent_record");
        // 冻结快照之后 CmsTopicMapper 投影新增的列,与 RegistrationTopicFenceMySqlIT 同一做法
        db.execute("ALTER TABLE cms_topic ADD COLUMN beta_flag TINYINT NOT NULL DEFAULT 0, ADD COLUMN city_code VARCHAR(16),"
                + " ADD COLUMN content_contract_json JSON,"
                + " ADD COLUMN circle_theme_code VARCHAR(24), ADD COLUMN source_template_topic_id BIGINT,"
                + " ADD COLUMN complete_rule_json JSON, ADD COLUMN route_mode VARCHAR(20) DEFAULT 'LINEAR',"
                + " ADD COLUMN route_graph_json JSON, ADD COLUMN config_version BIGINT DEFAULT 1,"
                + " ADD COLUMN published_route_graph_json JSON, ADD COLUMN published_config_version BIGINT DEFAULT 0,"
                + " ADD COLUMN game_module_config_json JSON, ADD COLUMN journey_rules_json JSON, ADD COLUMN journey_story_json JSON,"
                + " ADD COLUMN theme_runtime_config_json MEDIUMTEXT, ADD COLUMN published_theme_runtime_config_json MEDIUMTEXT,"
                + " ADD COLUMN team_mode TINYINT NOT NULL DEFAULT 0, ADD COLUMN team_max_members INT NOT NULL DEFAULT 4,"
                + " ADD COLUMN club_coop_open TINYINT NOT NULL DEFAULT 1, ADD COLUMN club_pinned TINYINT NOT NULL DEFAULT 0,"
                + " ADD COLUMN club_member_only TINYINT NOT NULL DEFAULT 0");
        P0AcceptanceSchema.migrations(source, "migration_app_open_id.sql", "migration_club_open_settings_20260909.sql",
                "migration_merchant_onsite_consent_scope_20260815.sql", "migration_20261217_member_hero_bg.sql",
                "migration_20260919_cms_registration_selfplay_ticket_columns_nullable.sql",
                "migration_20260930_registration_first_successful_scan.sql",
                "migration_20261110_platform_pass.sql", "migration_20261113_platform_pass_hardening.sql",
                "migration_20261222_apple_pass.sql", "migration_club_customer_profile_20260902.sql",
                "migration_merchant_operator_crm_followup_20260823.sql", "migration_merchant_review_20260823.sql",
                "migration_20260820_play_team_core.sql", "migration_player_activity_role_20260820.sql");
        sql = P0AcceptanceSchema.sql(source, "CmsTopicMapper", "CmsActivityMapper", "CmsRegistrationMapper", "UmsMemberMapper",
                "PlatformPassMapper", "PublicContentCatalogMapper", "ClubCrmMapper", "ClubMapper", "MerchantCrmAppMapper");
        registrations = sql.getMapper(CmsRegistrationMapper.class);
        passes = new PlatformPassService(sql.getMapper(PlatformPassMapper.class), passProps, manager);

        CommercialTopicPolicy free = mock(CommercialTopicPolicy.class);
        when(free.isFreeTopic(argThat(t -> t != null && FREE_TOPIC == t.getId()))).thenReturn(true);
        CmsRegistrationServiceImpl target = new CmsRegistrationServiceImpl();
        set(target, "cmsRegistrationMapper", registrations);
        set(target, "cmsTopicMapper", sql.getMapper(CmsTopicMapper.class));
        set(target, "cmsActivityMapper", sql.getMapper(CmsActivityMapper.class));
        set(target, "umsMemberMapper", sql.getMapper(UmsMemberMapper.class));
        set(target, "clubMapper", sql.getMapper(com.chengyinhub.business.mapper.ClubMapper.class));
        set(target, "clubMemberMapper", mock(com.chengyinhub.business.mapper.ClubMemberMapper.class));
        set(target, "commercialTopicPolicy", free);
        set(target, "platformPassService", passes);
        set(target, "settlementEntryService", mock(ISettlementEntryService.class));
        set(target, "marketingRevenuePostingService", mock(IMarketingRevenuePostingService.class));
        set(target, "cmsPointsSettingService", mock(ICmsPointsSettingService.class));
        set(target, "cmsRegistrationScanMapper", mock(CmsRegistrationScanMapper.class));
        ISystemNotificationIntentService intents = mock(ISystemNotificationIntentService.class);
        when(intents.enqueue(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(1L);
        when(intents.findIntentId(anyString())).thenReturn(null);
        set(target, "systemNotificationIntents", intents);
        set(target, "committedBusinessNotice", mock(CommittedBusinessNotice.class));
        set(target, "imService", mock(IImService.class));
        ProxyFactory proxies = new ProxyFactory(target);
        proxies.setProxyTargetClass(true);
        proxies.addAdvice(new TransactionInterceptor(manager, new AnnotationTransactionAttributeSource()));
        Object service = proxies.getProxy();

        ICmsTopicService topics = mock(ICmsTopicService.class);
        when(topics.selectCmsTopicById(anyLong())).thenAnswer(i -> sql.getMapper(CmsTopicMapper.class).selectCmsTopicById(i.getArgument(0)));
        gate = new RegistrationOrderCreateGateImpl();
        set(gate, "registrationService", service);
        set(gate, "topicService", topics);
        set(gate, "wechatPayService", payment);
        set(gate, "merchantBusinessStatusService", mock(IMerchantBusinessStatusService.class));
        set(gate, "activityService", mock(ICmsActivityService.class));
        set(gate, "capabilityService", mock(ICapabilityService.class));
        set(gate, "umsMemberMapper", sql.getMapper(UmsMemberMapper.class));
        set(gate, "umsMemberAddressMapper", mock(com.chengyinhub.business.mapper.UmsMemberAddressMapper.class));
        RegistrationOrderServiceImpl orders = new RegistrationOrderServiceImpl();
        set(orders, "registrationService", service);
        set(orders, "registrationCreationTransaction", service);
        set(orders, "registrationOrderCreateGate", gate);
        checkout = new RegistrationCheckoutServiceImpl();
        set(checkout, "registrationService", service);
        set(checkout, "registrationOrderService", orders);
        set(checkout, "registrationOrderCreateGate", gate);
        set(checkout, "wechatPayService", payment);

        db.update("INSERT INTO club(id,member_id,name,status,del_flag) VALUES (?,?,'俱乐部',1,0)", CLUB, HOST);
        topic(PASS_TOPIC, "100", 3, null);
        topic(FREE_TOPIC, "0", 0, null);
        topic(CLUB_TOPIC, "100", 3, CLUB);
        passProps.getApple().setBundleId("com.example.pass");
        passProps.getApple().setAppAppleId(1L);
        passProps.getApple().setRootCertificatePaths(List.of("/unused/root.cer"));
    }

    @AfterAll
    void drop() {
        ReflectionTestUtils.setField(PiiCryptoService.class, "instance", previousCrypto);
        if (db != null) P0AcceptanceSchema.drop(db, suite);
    }

    @BeforeEach
    void fresh() {
        set(gate, "contactlessEnabled", true);
        passProps.setEnabled(true);
        db.update("UPDATE cms_topic SET self_play_quota=NULL");
        member = newMember(ACCOUNT_PHONE);
    }

    // ------------------------------------------------------------------ 帮手

    private static void set(Object target, String field, Object value) { ReflectionTestUtils.setField(target, field, value); }

    private void topic(long id, String price, int lifecycle, Long club) {
        db.update("INSERT INTO cms_topic(id,member_id,name,self_play,self_play_price,lifecycle,product_type,status,user_status,"
                        + "del_flag,is_template,club_id,selling_started_at,sale_end_at,fee_platform_rate)"
                        + " VALUES (?,?,'主题',1,?,?,1,1,1,0,0,?,?,?,0.1)", id, HOST, new BigDecimal(price), lifecycle, club,
                new Timestamp(1_600_000_000_000L), new Timestamp(4_102_444_800_000L));
    }

    private long newMember(String phone) {
        long id = IDS.incrementAndGet();
        db.update("INSERT INTO ums_member(id,user_type,role,nickname,phone,status,del_flag,point) VALUES (?,1,'player',?,?,1,0,0)",
                id, "玩家" + id, phone);
        return id;
    }

    /** 已付通行证的一段;APPLE 与微信(XPAY)各按本渠道的约束落行。 */
    private long pass(long who, String channel, long fromMs, long toMs) {
        long id = IDS.incrementAndGet();
        boolean apple = "APPLE".equals(channel);
        db.update("INSERT INTO platform_pass_order(id,order_no,member_id,request_id,request_fingerprint,plan_id,plan_code,price_fen,"
                        + "valid_days,channel,status,apple_transaction_id,apple_product_id,apple_environment)"
                        + " VALUES (?,?,?,?,?,1,'MONTH',?,30,?,1,?,?,?)", id, "PPO" + id, who, "r" + id, "a".repeat(64),
                apple ? 0 : 1, channel, apple ? "tx" + id : null, apple ? "p" : null, apple ? "Production" : null);
        db.update("INSERT INTO platform_pass_membership(id,member_id,order_id,valid_from,valid_to,status) VALUES (?,?,?,?,?,1)",
                id, who, id, new Timestamp(fromMs), new Timestamp(toMs));
        return id;
    }

    private long pass(long who, String channel) {
        long now = System.currentTimeMillis();
        return pass(who, channel, now - DAY, now + 10 * DAY);
    }

    private static RegistrationRequest request(long topic, String requestId) {
        RegistrationRequest r = new RegistrationRequest();
        r.setOwnerType(1); r.setOwnerId(topic); r.setPayChannel("APP"); r.setContactless(true); r.setRequestId(requestId);
        return r;
    }

    private long start(long who, long topic, String requestId) {
        RegistrationCheckoutResult result = checkout.createOrReplay(who, request(topic, requestId));
        return (Long) result.getData().get("registrationId");
    }

    private String refused(long topic) {
        return assertThrows(RegistrationCheckoutException.class, () -> start(member, topic, "r-" + IDS.incrementAndGet())).getErrorCode();
    }

    private int orders(long who) {
        return db.queryForObject("SELECT COUNT(*) FROM cms_registration WHERE member_id=?", Integer.class, who);
    }

    private int claims(long who) {
        return db.queryForObject("SELECT COUNT(*) FROM platform_pass_claim WHERE member_id=?", Integer.class, who);
    }

    /** 可用 = 已付 + 报名成功,联系方式全空,且真的能过游玩资格判定。 */
    private void assertPlayableWithoutContact(long who, long topic, long registration) {
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM cms_registration WHERE id=? AND member_id=? AND payment_status=2"
                + " AND registration_status=2 AND payable_amount=0 AND purchase_kind=2 AND real_name IS NULL AND phone IS NULL"
                + " AND phone_hash IS NULL AND email IS NULL AND address IS NULL AND address_id IS NULL", Integer.class, registration, who));
        CmsRegistration playable = new TransactionTemplate(new DataSourceTransactionManager(db.getDataSource())).execute(s ->
                CurrentPlayRegistration.require(sql.getMapper(CmsActivityMapper.class), registrations, who, 1L, topic, null,
                        new Date(), true, null));
        assertEquals(registration, playable.getId());
        assertTrue(registrations.hasActiveTopicStoryAccess(topic, who), "全部章节可读");
    }

    private List<Object> together(int n, java.util.function.IntFunction<Object> action) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(n);
        CyclicBarrier at = new CyclicBarrier(n);
        try {
            List<Future<Object>> futures = new ArrayList<>();
            for (int i = 0; i < n; i++) {
                int index = i;
                futures.add(pool.submit(() -> {
                    at.await();
                    try { return action.apply(index); } catch (RuntimeException refused) { return refused; }
                }));
            }
            List<Object> out = new ArrayList<>();
            for (Future<Object> f : futures) out.add(f.get(30, TimeUnit.SECONDS));
            return out;
        } finally { pool.shutdownNow(); }
    }

    // ------------------------------------------------------------------ 开局

    @Test
    void aFreeRouteStartsForAMemberWithoutAPhone() {
        long guestLike = newMember(null);
        long id = start(guestLike, FREE_TOPIC, "free");
        assertPlayableWithoutContact(guestLike, FREE_TOPIC, id);
        assertEquals(0, claims(guestLike));
        verifyNoInteractions(payment, consent);
    }

    @Test
    void aWechatPassAndAnApplePassOpenTheRoute() {
        for (String channel : List.of("XPAY", "APPLE")) {
            passProps.setEnabled(!"APPLE".equals(channel));
            long who = newMember(null);
            pass(who, channel);
            long id = start(who, PASS_TOPIC, "pass-" + channel);
            assertPlayableWithoutContact(who, PASS_TOPIC, id);
            assertEquals(1, claims(who), channel);
        }
    }

    @Test
    void sentContactDetailsAreNotStored() {
        pass(member, "XPAY");
        RegistrationRequest r = request(PASS_TOPIC, "sent");
        r.setRealName("张三"); r.setPhone("13900000009"); r.setEmail("a@example.com"); r.setAddress("somewhere"); r.setAddressId(3L);
        long id = (Long) checkout.createOrReplay(member, r).getData().get("registrationId");
        assertPlayableWithoutContact(member, PASS_TOPIC, id);
    }

    @Test
    void notCoveredEndedOrRevokedMeansNotFreeAndNoOrder() {
        assertEquals("SELF_PLAY_NOT_FREE", refused(PASS_TOPIC));
        long now = System.currentTimeMillis();
        long ended = pass(member, "APPLE", now - 30 * DAY, now - 1000);
        assertEquals("SELF_PLAY_NOT_FREE", refused(PASS_TOPIC), "一秒前刚到期");
        db.update("UPDATE platform_pass_membership SET valid_to=?, status=3 WHERE id=?", new Timestamp(now + DAY), ended);
        assertEquals("SELF_PLAY_NOT_FREE", refused(PASS_TOPIC), "已退款");
        assertEquals(0, orders(member));
        assertEquals(0, claims(member));
    }

    /** 取价时还有效、写领取时已失效:整笔回滚,仍是 SELF_PLAY_NOT_FREE。 */
    @Test
    void aPassThatEndsBetweenPriceAndClaimLeavesNoOrder() {
        long segment = pass(member, "XPAY");
        PlatformPassService racing = org.mockito.Mockito.spy(passes);
        org.mockito.Mockito.doAnswer(call -> {
            Object coverage = call.callRealMethod();
            db.update("UPDATE platform_pass_membership SET valid_to=NOW(3) - INTERVAL 1 SECOND WHERE id=?", segment);
            return coverage;
        }).when(racing).coverage(anyLong(), anyLong(), any());
        Object service = ReflectionTestUtils.getField(checkout, "registrationService");
        Object target = org.springframework.test.util.AopTestUtils.getTargetObject(service);
        set(target, "platformPassService", racing);
        try {
            assertEquals("SELF_PLAY_NOT_FREE", refused(PASS_TOPIC));
        } finally { set(target, "platformPassService", passes); }
        assertEquals(0, orders(member));
        assertEquals(0, claims(member));
    }

    @Test
    void switchOffRefusesEverythingButAFinishedOrderIsStillReturned() {
        pass(member, "XPAY");
        long id = start(member, PASS_TOPIC, "before-off");
        set(gate, "contactlessEnabled", false);
        assertEquals("SELF_PLAY_CONTACTLESS_DISABLED", refused(FREE_TOPIC));
        assertEquals(id, start(member, PASS_TOPIC, "before-off"));
        assertEquals(1, orders(member));
    }

    @Test
    void theSameRequestTwiceAndAtOnceIsOneOrder() throws Exception {
        long id = start(member, FREE_TOPIC, "twice");
        assertEquals(id, start(member, FREE_TOPIC, "twice"));
        for (int round = 0; round < 5; round++) {
            long who = newMember(null);
            pass(who, "APPLE");
            List<Object> results = together(4, i -> start(who, PASS_TOPIC, "at-once"));
            assertEquals(1, results.stream().distinct().count(), results.toString());
            assertPlayableWithoutContact(who, PASS_TOPIC, (Long) results.get(0));
            assertEquals(1, orders(who));
            assertEquals(1, claims(who));
        }
    }

    @Test
    void differentRequestsAtOnceStillGiveOneOrder() throws Exception {
        List<Object> results = together(4, i -> start(member, FREE_TOPIC, "different-" + i));
        assertEquals(1, results.stream().filter(Long.class::isInstance).count(), results.toString());
        assertEquals(1, orders(member));
    }

    @Test
    void theQuotaHoldsAlsoAtOnce() throws Exception {
        quotaHoldsAtOnce(who -> start(who, FREE_TOPIC, "quota"));
    }

    /** 留姓名和电话的普通开局共用同一个名额,也不能超卖。 */
    @Test
    void theQuotaHoldsAlsoAtOnceForTheNormalWay() throws Exception {
        when(payment.isReady()).thenReturn(true);
        var addresses = mock(com.chengyinhub.business.mapper.UmsMemberAddressMapper.class);
        when(addresses.selectOwnedAddressList(anyLong())).thenAnswer(call -> {
            var participant = new com.chengyinhub.business.domain.UmsMemberAddress();
            participant.setMemberId(call.getArgument(0)); participant.setDelFlag(0); participant.setFullName("张三");
            return List.of(participant);
        });
        set(gate, "umsMemberAddressMapper", addresses);
        try {
            quotaHoldsAtOnce(who -> {
                RegistrationRequest r = request(FREE_TOPIC, "quota-normal");
                r.setContactless(null); r.setRealName("张三"); r.setPhone(ACCOUNT_PHONE);
                return checkout.createOrReplay(who, r).getData().get("registrationId");
            });
        } finally {
            org.mockito.Mockito.reset(payment);
            set(gate, "umsMemberAddressMapper", mock(com.chengyinhub.business.mapper.UmsMemberAddressMapper.class));
        }
    }

    private void quotaHoldsAtOnce(java.util.function.LongFunction<Object> begin) throws Exception {
        int used = registrations.countActiveSelfPlayPasses(FREE_TOPIC);
        db.update("UPDATE cms_topic SET self_play_quota=? WHERE id=?", used + 2, FREE_TOPIC);
        List<Long> players = new ArrayList<>();
        for (int i = 0; i < 5; i++) players.add(newMember("1390000000" + i));
        List<Object> results = together(5, i -> begin.apply(players.get(i)));
        assertEquals(2, results.stream().filter(Long.class::isInstance).count(), results.toString());
        assertEquals(3, results.stream().filter(r -> r instanceof RuntimeException e && "自玩票已售罄".equals(e.getMessage())).count());
        assertEquals(used + 2, registrations.countActiveSelfPlayPasses(FREE_TOPIC));
    }

    @Test
    void withoutTheFlagTheOldRulesStay() {
        pass(member, "XPAY");
        RegistrationRequest r = request(PASS_TOPIC, "old-way");
        r.setContactless(null); r.setRealName("张三"); r.setPhone(ACCOUNT_PHONE);
        when(payment.isReady()).thenReturn(true);
        try {
            assertEquals("请先补全参与人姓名，再购买",
                    assertThrows(RegistrationCheckoutException.class, () -> checkout.createOrReplay(member, r)).getMessage());
            var participant = new com.chengyinhub.business.domain.UmsMemberAddress();
            participant.setMemberId(member); participant.setDelFlag(0); participant.setFullName("张三");
            var addresses = mock(com.chengyinhub.business.mapper.UmsMemberAddressMapper.class);
            when(addresses.selectOwnedAddressList(member)).thenReturn(List.of(participant));
            set(gate, "umsMemberAddressMapper", addresses);
            long id = (Long) checkout.createOrReplay(member, r).getData().get("registrationId");
            CmsRegistration stored = registrations.selectCmsRegistrationById(id);
            assertEquals("张三", stored.getRealName());
            assertEquals(ACCOUNT_PHONE, stored.getPhone());
        } finally { org.mockito.Mockito.reset(payment); }
    }

    // ------------------------------------------------------------------ 主题详情

    @Test
    void theDetailRuleAgreesWithTheRealCoverageCheck() {
        long now = System.currentTimeMillis();
        long apple = newMember(null), wechat = newMember(null), ended = newMember(null);
        pass(apple, "APPLE"); pass(wechat, "XPAY"); pass(ended, "XPAY", now - 30 * DAY, now - 1000);
        topic(9301L, "100", 3, null); db.update("UPDATE cms_topic SET is_template=1 WHERE id=9301");
        topic(9302L, "100", 6, null);
        topic(9303L, "100", 3, null); db.update("UPDATE cms_topic SET status=0 WHERE id=9303");
        topic(9304L, "100", 3, null); db.update("UPDATE cms_topic SET self_play=0 WHERE id=9304");
        for (boolean enabled : new boolean[]{true, false}) {
            passProps.setEnabled(enabled);
            for (long id : new long[]{PASS_TOPIC, FREE_TOPIC, CLUB_TOPIC, 9301L, 9302L, 9303L, 9304L}) {
                CmsTopic topic = sql.getMapper(CmsTopicMapper.class).selectCmsTopicById(id);
                boolean open = id == PASS_TOPIC || id == FREE_TOPIC || id == CLUB_TOPIC;
                for (long who : new long[]{0L, apple, wechat, ended}) {
                    PlatformPassService.RouteAccess access = passes.routeAccess(who, topic, new Date());
                    assertEquals(passes.coverage(who, id, new Date()) != null, access.covered(), id + "/" + who + "/" + enabled);
                    assertEquals(open, access.included(), id + "/" + who);
                }
            }
        }
    }

    // ------------------------------------------------------------------ 读姓名和电话的地方

    @Test
    void theClubSeesThePlayerWithoutTheAccountPhone() {
        pass(member, "XPAY");
        long id = start(member, CLUB_TOPIC, "club");
        long named = newMember("13800000002");
        db.update("INSERT INTO cms_registration(registration_no,owner_type,owner_id,topic_id,member_id,real_name,original_amount,payable_amount,"
                + "total_amount,payment_status,registration_status,pay_expire_time,purchase_kind,create_time)"
                + " VALUES (?,1,?,?,?,'v1:x',0,0,0,2,2,NOW(),2,NOW())", "N" + named, CLUB_TOPIC, CLUB_TOPIC, named);
        long legacy = newMember("13800000003");
        db.update("INSERT INTO cms_registration(registration_no,owner_type,owner_id,member_id,original_amount,payable_amount,total_amount,"
                + "payment_status,registration_status,pay_expire_time,create_time) VALUES (?,1,?,?,0,0,0,2,2,NOW(),NOW())",
                "L" + legacy, CLUB_TOPIC, legacy);
        ClubCrmMapper crm = sql.getMapper(ClubCrmMapper.class);
        ClubCustomerVO.RawCustomer listed = crm.selectClubCustomers(CLUB, null, null, 0, 50).stream()
                .filter(c -> c.getMemberId() == member).findFirst().orElseThrow();
        assertEquals("玩家" + member, listed.getDisplayName());
        assertNull(listed.getPhone());
        assertNull(listed.getParticipantName());
        assertNull(crm.selectClubCustomerSummary(CLUB, member).getPhone());
        assertNull(crm.selectCheckinDetail(CLUB, id).getPhone());
        List<ClubCustomerVO.RawTopicRow> rows = crm.selectTopicCustomers(CLUB, CLUB_TOPIC);
        assertNull(rows.stream().filter(r -> r.getMemberId() == member).findFirst().orElseThrow().getPhone());
        assertEquals("13800000002", rows.stream().filter(r -> r.getMemberId() == named).findFirst().orElseThrow().getPhone(),
                "留过姓名的报名照旧");
        assertEquals("13800000003", rows.stream().filter(r -> r.getMemberId() == legacy).findFirst().orElseThrow().getPhone(),
                "没有 purchase_kind 的存量行照旧");
    }

    /** 玩家以前同意过信息提供、账号也有手机号:这一单没有给联系方式,商家名单和导出都不能拿账号手机号顶上。 */
    @Test
    void theMerchantListAndExportShowNoPhone() {
        long id = start(member, FREE_TOPIC, "merchant");
        when(consent.hasCurrentAgreement(any(), any(), any(), any())).thenReturn(true);
        MerchantCrmAppMapper crm = sql.getMapper(MerchantCrmAppMapper.class);
        MerchantCrmCustomerQuery query = new MerchantCrmCustomerQuery();
        query.setMerchantId(1L);
        List<MerchantCrmCustomerRowVO> rows = crm.selectOwnedCustomerPage(HOST, query, 0, 200);
        MerchantCrmCustomerRowVO row = rows.stream().filter(r -> r.getMemberId() == member).findFirst().orElseThrow();
        assertNull(row.getPhone());
        assertEquals("玩家" + member, row.getName());
        assertEquals(Boolean.TRUE, row.getMerchantResponsibleForContact());
        assertNull(crm.selectOwnedCustomerContact(HOST, member).getPhone(), "获取联系号码 → 客户未留电话");

        MerchantCrmExportServiceImpl export = new MerchantCrmExportServiceImpl();
        ComplianceProperties compliance = new ComplianceProperties();
        compliance.setDocVersions(new java.util.HashMap<>(Map.of("activity_host_data_sharing", "v1")));
        set(export, "consentRecordService", consent);
        set(export, "complianceProperties", compliance);
        List<MerchantCrmExportRowVO> exported = ReflectionTestUtils.invokeMethod(export, "exportRows", List.of(row), true);
        assertNotNull(exported);
        assertNull(exported.get(0).getMaskedPhone());
        assertEquals("玩家" + member, exported.get(0).getCustomerName());
        org.mockito.Mockito.reset(consent);

        CmsRegistration detail = registrations.selectCmsRegistrationById(id);
        com.chengyinhub.business.security.AdminPiiProtector.maskInPlace(detail);
        assertNull(detail.getPhone());
        assertNull(detail.getRealName());
        assertFalse(registrations.selectLegacyPiiIds(500).contains(id), "PII 回填不碰没有电话的单");
    }
}
