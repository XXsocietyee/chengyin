package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.RegistrationQuoteResult;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.IProductRoleService;
import com.chengyinhub.business.service.RegistrationCheckoutException;
import com.chengyinhub.business.service.support.SecondRouteOffer;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * r17 R3B 6:第二条路线 8 折,一次通关最多占一张「待支付或已付」的折扣单。
 * 真 mapper XML + 真事务;本类跑 H2,同一组用例在 {@code SecondRouteOrderMyBatisTest} 里跑真 MySQL 8(可重复读)。
 */
public class R17R3BSecondRouteOrderTest {

    protected static final long MEMBER = 7L, FINISHED = 100L, A = 200L, B = 300L, C = 400L;
    private static final BigDecimal FULL = new BigDecimal("29.00"), CUT = new BigDecimal("23.20");

    private Object previousPii;
    private JdbcTemplate jdbc;
    private TransactionTemplate tx;
    private CmsRegistrationServiceImpl service;
    private final ISysConfigService config = mock(ISysConfigService.class);

    protected DataSource dataSource() throws Exception {
        org.h2.jdbcx.JdbcDataSource source = new org.h2.jdbcx.JdbcDataSource();
        source.setURL("jdbc:h2:mem:second_route_" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000");
        return source;
    }

    @BeforeEach
    void setUp() throws Exception {
        previousPii = ReflectionTestUtils.getField(PiiCryptoService.class, "instance");
        new PiiCryptoService(java.util.Base64.getEncoder().encodeToString(new byte[32]), "r3b-it").register();
        DataSource source = dataSource();
        jdbc = new JdbcTemplate(source);
        jdbc.execute("DROP TABLE IF EXISTS cms_registration");
        jdbc.execute("DROP TABLE IF EXISTS player_badge");
        jdbc.execute("DROP TABLE IF EXISTS ums_member");
        jdbc.execute("CREATE TABLE cms_registration (id BIGINT AUTO_INCREMENT PRIMARY KEY, registration_no VARCHAR(32), parent_order_no VARCHAR(32),"
                + " request_id VARCHAR(64), request_fingerprint VARCHAR(64), owner_type INT, owner_id BIGINT, activity_title VARCHAR(128), ticket_id BIGINT,"
                + " ticket_name VARCHAR(64), ticket_price DECIMAL(10,2), member_id BIGINT NOT NULL, real_name VARCHAR(255), phone VARCHAR(255), phone_hash VARCHAR(128),"
                + " email VARCHAR(255), address VARCHAR(255), address_id BIGINT, participate_date VARCHAR(32), order_num INT, original_amount DECIMAL(10,2),"
                + " discount_amount DECIMAL(10,2), total_amount DECIMAL(10,2), point_used BIGINT, point_deduct_amount DECIMAL(10,2), point_deduct_rate DECIMAL(10,4),"
                + " max_point_deduct DECIMAL(10,2), payable_amount DECIMAL(10,2), payment_status INT, payment_type INT, payment_time DATETIME, transaction_id VARCHAR(64),"
                + " point_payment_amount DECIMAL(10,2), wechat_payment_amount DECIMAL(10,2), fee_platform_rate DECIMAL(10,4), registration_status INT, pay_expire_time DATETIME,"
                + " topic_id BIGINT, purchase_kind INT, source_club_id BIGINT, source_channel_code VARCHAR(64), refund_policy_code VARCHAR(64), refund_policy_version INT,"
                + " refund_deadline DATETIME, expires_at DATETIME, create_by VARCHAR(64), create_time DATETIME, update_by VARCHAR(64), update_time DATETIME,"
                + " verification_code VARCHAR(64), qrcode_url VARCHAR(255), verification_status INT, verification_time DATETIME, first_successful_scan_at DATETIME,"
                + " verifier_id BIGINT, points_returned INT, KEY idx_r3b_member (member_id))");
        jdbc.execute("CREATE TABLE player_badge (id BIGINT AUTO_INCREMENT PRIMARY KEY, member_id BIGINT NOT NULL, badge_code VARCHAR(64), badge_name VARCHAR(128),"
                + " icon_url VARCHAR(255), source_type INT, source_id BIGINT, obtain_time DATETIME, del_flag INT, create_time DATETIME)");
        jdbc.execute("CREATE TABLE ums_member (id BIGINT PRIMARY KEY, point BIGINT)");
        jdbc.update("INSERT INTO ums_member VALUES (?, 0)", MEMBER);
        finish(FINISHED, 3 * 3600);

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/CmsRegistrationMapper.xml"),
                new ClassPathResource("mapper/business/PlayerBadgeMapper.xml"), new ClassPathResource("mapper/business/UmsMemberMapper.xml"));
        SqlSessionTemplate sessions = new SqlSessionTemplate(factory.getObject());
        CmsRegistrationMapper registrations = sessions.getMapper(CmsRegistrationMapper.class);
        UmsMemberMapper realMembers = sessions.getMapper(UmsMemberMapper.class);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));

        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        IProductRoleService roles = mock(IProductRoleService.class);
        for (long id : new long[] {A, B, C}) {
            CmsTopic topic = topic(id);
            when(topics.selectCmsTopicByIdForUpdate(id)).thenReturn(topic);
            when(topics.selectCmsTopicById(id)).thenReturn(topic);
            when(roles.isPlatformOwned(id)).thenReturn(true);
        }
        UmsMember member = new UmsMember();
        member.setId(MEMBER);
        member.setStatus(1L);
        member.setDelFlag(0);
        member.setPoint(0L);
        UmsMemberMapper members = mock(UmsMemberMapper.class);
        when(members.selectUmsMemberById(MEMBER)).thenReturn(member);
        when(members.selectPointsForUpdate(anyLong())).thenAnswer(i -> realMembers.selectPointsForUpdate(i.getArgument(0)));

        when(config.selectConfigByKey(SecondRouteOffer.CONFIG_PERCENT)).thenReturn("20");
        SecondRouteOffer offer = new SecondRouteOffer();
        ReflectionTestUtils.setField(offer, "configService", config);
        ReflectionTestUtils.setField(offer, "playerBadgeMapper", sessions.getMapper(PlayerBadgeMapper.class));
        ReflectionTestUtils.setField(offer, "registrationMapper", registrations);
        service = new CmsRegistrationServiceImpl();
        ReflectionTestUtils.setField(service, "cmsRegistrationMapper", registrations);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", topics);
        ReflectionTestUtils.setField(service, "umsMemberMapper", members);
        ReflectionTestUtils.setField(service, "productRoleService", roles);
        ReflectionTestUtils.setField(service, "secondRouteOffer", offer);
    }

    @AfterEach
    void tearDown() {
        ReflectionTestUtils.setField(PiiCryptoService.class, "instance", previousPii);
    }

    private static CmsTopic topic(long id) {
        CmsTopic topic = new CmsTopic();
        topic.setId(id);
        topic.setName("路线" + id);
        topic.setStatus(1);
        topic.setUserStatus(1);
        topic.setDelFlag(0);
        topic.setLifecycle(3);
        topic.setSellingStartedAt(new Date(System.currentTimeMillis() - 60_000L));
        topic.setSaleEndAt(new Date(System.currentTimeMillis() + 86_400_000L));
        topic.setSelfPlay(1);
        topic.setSelfPlayPrice(FULL);
        topic.setFeePlatformRate(new BigDecimal("0.1000"));
        return topic;
    }

    private void finish(long topicId, long secondsAgo) {
        jdbc.update("INSERT INTO player_badge(member_id,badge_code,badge_name,source_id,obtain_time,del_flag) VALUES (?,?,?,?,?,0)",
                MEMBER, "TOPIC_FINISH_" + topicId, "通关", topicId, new Date(System.currentTimeMillis() - secondsAgo * 1000L));
    }

    private static RegistrationRequest request(long topicId, String quoteSign) {
        RegistrationRequest request = new RegistrationRequest();
        request.setOwnerType(1);
        request.setOwnerId(topicId);
        request.setRealName("张三");
        request.setPhone("18800000000");
        request.setQuoteSign(quoteSign);
        return request;
    }

    private RegistrationQuoteResult quote(long topicId) {
        return service.quoteRegistration(MEMBER, request(topicId, null));
    }

    private CmsRegistration create(long topicId, String quoteSign) {
        String requestId = UUID.randomUUID().toString();
        return tx.execute(s -> service.create(MEMBER, request(topicId, quoteSign), requestId, "f".repeat(64))).get(0);
    }

    private void set(CmsRegistration order, int registrationStatus, int paymentStatus) {
        assertEquals(1, jdbc.update("UPDATE cms_registration SET registration_status=?, payment_status=? WHERE id=?",
                registrationStatus, paymentStatus, order.getId()));
    }

    private void expire(CmsRegistration order) {
        jdbc.update("UPDATE cms_registration SET pay_expire_time=? WHERE id=?",
                new Date(System.currentTimeMillis() - 2 * 86_400_000L), order.getId());
    }

    private int discounted() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM cms_registration WHERE discount_amount > 0", Integer.class);
    }

    @Test
    void onlyOnePendingOrderPerCompletionGetsTheDiscount() {
        assertEquals(CUT, quote(A).getPayAmount());
        assertEquals(CUT, create(A, quote(A).getQuoteSign()).getPayableAmount());
        // 自己这张待付单重新报价仍是折后价(下单会回到同一张);别的路线恢复原价,报价与下单一致
        assertEquals(CUT, quote(A).getPayAmount());
        RegistrationQuoteResult other = quote(B);
        assertEquals(FULL, other.getPayAmount());
        assertNull(other.getSecondRouteOffer());
        assertEquals(FULL, create(B, other.getQuoteSign()).getPayableAmount());
        assertEquals(1, discounted());
    }

    /** 两台手机同时下两条路线的单:都拿着折后报价,先提交的占住,另一张回「价格已更新」,不会悄悄按原价建单。 */
    @Test
    void twoConcurrentOrdersOnDifferentRoutesShareOneDiscount() throws Exception {
        String signA = quote(A).getQuoteSign(), signB = quote(B).getQuoteSign();
        CountDownLatch inserted = new CountDownLatch(1), commit = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<CmsRegistration> first = pool.submit(() -> tx.execute(s -> {
                CmsRegistration row = service.create(MEMBER, request(A, signA), "req-a", "a".repeat(64)).get(0);
                inserted.countDown();
                try { commit.await(8, TimeUnit.SECONDS); } catch (InterruptedException e) { throw new IllegalStateException(e); }
                return row;
            }));
            assertTrue(inserted.await(8, TimeUnit.SECONDS));
            Future<CmsRegistration> second = pool.submit(() -> tx.execute(s ->
                    service.create(MEMBER, request(B, signB), "req-b", "b".repeat(64)).get(0)));
            assertThrows(TimeoutException.class, () -> second.get(500, TimeUnit.MILLISECONDS), "第一单未提交前,第二单必须等在会员锁上");
            commit.countDown();
            assertEquals(CUT, first.get(8, TimeUnit.SECONDS).getPayableAmount());
            Throwable refused = assertThrows(java.util.concurrent.ExecutionException.class, () -> second.get(8, TimeUnit.SECONDS)).getCause();
            RegistrationCheckoutException stale = (RegistrationCheckoutException) refused;
            assertEquals(409, stale.getCode());
            assertEquals("价格已更新，请重新确认", stale.getMessage());
        } finally {
            commit.countDown();
            pool.shutdownNow();
        }
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM cms_registration", Integer.class));
        assertEquals(1, discounted());
        assertEquals(FULL, quote(B).getPayAmount(), "重新报价就是原价");
    }

    /** 不经 create() 的旧入口也要先锁会员再判。 */
    @Test
    void legacyEntryIsSerialisedByTheMemberRowToo() throws Exception {
        CountDownLatch inserted = new CountDownLatch(1), commit = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> first = pool.submit(() -> tx.executeWithoutResult(s -> {
                service.createSelfPlayPass(MEMBER, A, "张三", "18800000000");
                inserted.countDown();
                try { commit.await(8, TimeUnit.SECONDS); } catch (InterruptedException e) { throw new IllegalStateException(e); }
            }));
            assertTrue(inserted.await(8, TimeUnit.SECONDS));
            Future<CmsRegistration> second = pool.submit(() -> tx.execute(s -> service.createSelfPlayPass(MEMBER, B, "张三", "18800000000")));
            assertThrows(TimeoutException.class, () -> second.get(500, TimeUnit.MILLISECONDS));
            commit.countDown();
            first.get(8, TimeUnit.SECONDS);
            assertEquals(FULL, second.get(8, TimeUnit.SECONDS).getPayableAmount());
        } finally {
            commit.countDown();
            pool.shutdownNow();
        }
        assertEquals(1, discounted());
    }

    @Test
    void cancelThenReorderGetsTheDiscountBack() {
        CmsRegistration first = create(A, quote(A).getQuoteSign());
        assertEquals(FULL, quote(B).getPayAmount());
        set(first, 3, 3);
        assertEquals(CUT, quote(B).getPayAmount());
        assertEquals(CUT, create(B, quote(B).getQuoteSign()).getPayableAmount());
        assertEquals(FULL, quote(A).getPayAmount());
    }

    /** 没点支付就过期的单立刻释放;点过支付的(支付中)过期后还可能到账,等关单任务确认关闭才释放。 */
    @Test
    void abandonedOrderReleasesButAPayingOneHoldsUntilItIsClosed() {
        CmsRegistration first = create(A, quote(A).getQuoteSign());
        expire(first);
        assertEquals(CUT, quote(B).getPayAmount());
        set(first, 1, 1);
        assertEquals(FULL, quote(B).getPayAmount());
        assertEquals(FULL, quote(A).getPayAmount(), "同一条路线也不能再占一份:旧单可能还会到账");
        String signA = quote(A).getQuoteSign();
        assertThrows(com.chengyinhub.business.service.RegistrationPendingOrderException.class, () -> create(A, signA));
        set(first, 4, 3);
        assertEquals(CUT, quote(B).getPayAmount());
    }

    @Test
    void paidOrderHoldsAndARefundReleases() {
        CmsRegistration first = create(A, quote(A).getQuoteSign());
        set(first, 2, 2);
        assertEquals(FULL, quote(B).getPayAmount());
        assertEquals(FULL, create(B, quote(B).getQuoteSign()).getPayableAmount());
        set(first, 3, 4);
        assertEquals(CUT, quote(C).getPayAmount(), "退款后这次通关没有占着折扣的单");
        assertEquals(CUT, create(C, quote(C).getQuoteSign()).getPayableAmount());
        assertEquals(FULL, quote(A).getPayAmount());
    }

    @Test
    void aNewCompletionBringsItsOwnDiscount() {
        CmsRegistration first = create(A, quote(A).getQuoteSign());
        jdbc.update("UPDATE cms_registration SET create_time=? WHERE id=?", new Date(System.currentTimeMillis() - 7200_000L), first.getId());
        assertEquals(FULL, quote(B).getPayAmount());
        finish(101L, 3600);
        assertNotNull(quote(B).getSecondRouteOffer());
        assertEquals(CUT, quote(B).getPayAmount());
    }

    @Test
    void offMeansFullPriceAndNoQuoteCheck() {
        when(config.selectConfigByKey(any())).thenReturn(null);
        assertEquals(FULL, quote(A).getPayAmount());
        assertEquals(FULL, create(A, "any-old-sign").getPayableAmount(), "关闭时建单链路与原来一致");
    }
}
