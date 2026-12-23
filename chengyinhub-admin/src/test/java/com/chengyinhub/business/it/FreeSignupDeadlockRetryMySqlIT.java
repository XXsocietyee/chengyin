package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsRegistrationScanMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.ICmsPointsSettingService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IMarketingRevenuePostingService;
import com.chengyinhub.business.service.ISettlementEntryService;
import com.chengyinhub.business.service.ISystemNotificationIntentService;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.impl.CmsRegistrationServiceImpl;
import com.chengyinhub.business.service.impl.WechatVerifiedPaymentFactService;
import com.chengyinhub.business.service.support.CommittedBusinessNotice;
import com.chengyinhub.framework.config.DeadlockRetryConfig;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 两个玩家同时免费报名(不同路线)的真 MySQL 1213 死锁。
 *
 * <p>成因:{@code CmsRegistrationScanMapper.insertMissingScansForTopic} 先查「这一单还没有站点记录」,再插入。
 * 两笔新报名都查到表尾、各自拿到同一段间隙的共享锁,随后互相等对方放锁才能插入。
 *
 * <p>真实的部分:{@link CmsRegistrationServiceImpl#completeZeroAmountPayment} 与 completeZeroAmountPaymentForRetry、报名与站点记录的 mapper XML、
 * 仓库 DDL、Spring 事务、{@link DeadlockRetryConfig} 的切面。积分、结算、通知是替身。
 * 触发器只让插入前停一秒,保证两笔都已查完,死锁每次都出现;它不改变加锁顺序。
 *
 * <p>由 {@code ci/backend-test.sh} 的 MYBATIS_ITS 点名执行。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(120)
class FreeSignupDeadlockRetryMySqlIT {
    private static final String SUITE = "free_signup_deadlock";

    private JdbcTemplate db;
    private DataSourceTransactionManager manager;
    private CmsRegistrationMapper registrations;
    private CmsRegistrationScanMapper realScans;
    private ExecutorService pool;
    private CountDownLatch bothReachedScans;
    private AtomicInteger scanInserts;

    @BeforeAll
    void database() throws Exception {
        DriverManagerDataSource source = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(source);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(db.queryForObject("select version()", String.class)));
        manager = new DataSourceTransactionManager(source);
        P0AcceptanceSchema.baseTables(db, "cms_registration", "cms_registration_scan", "cms_topic_node", "cms_member_template");
        db.execute("ALTER TABLE cms_registration ADD COLUMN first_successful_scan_at DATETIME(3)");
        P0AcceptanceSchema.migrations(source, "migration_20260919_cms_registration_selfplay_ticket_columns_nullable.sql");
        // migration_20261222_read_path_indexes.sql 里同名同列的索引
        db.execute("ALTER TABLE cms_registration_scan ADD INDEX idx_registration_scan_registration (registration_id)");
        db.execute("CREATE TRIGGER it_scan_pause BEFORE INSERT ON cms_registration_scan FOR EACH ROW DO SLEEP(1)");
        SqlSessionTemplate sql = P0AcceptanceSchema.sql(source, "CmsRegistrationMapper", "CmsRegistrationScanMapper");
        registrations = sql.getMapper(CmsRegistrationMapper.class);
        realScans = sql.getMapper(CmsRegistrationScanMapper.class);
        db.update("INSERT INTO cms_member_template(id,member_id,title,validation_method) VALUES(30,70,'到站',1)");
        db.update("INSERT INTO cms_topic_node(id,topic_id,name,template_id) VALUES(1,7,'甲站',30),(2,8,'乙站',30)");
        pool = Executors.newFixedThreadPool(2);
    }

    @BeforeEach
    void twoUnpaidFreeSignups() {
        db.update("DELETE FROM cms_registration_scan");
        db.update("DELETE FROM cms_registration");
        for (long id = 1; id <= 2; id++) {
            db.update("INSERT INTO cms_registration(id,registration_no,owner_type,owner_id,member_id,ticket_id,ticket_price,"
                    + "original_amount,total_amount,payable_amount,wechat_payment_amount,pay_expire_time,registration_status,payment_status)"
                    + " VALUES(?,?,1,?,?,1,0,0,0,0,0,DATE_ADD(NOW(),INTERVAL 1 HOUR),1,0)", id, "FREE" + id, 6 + id, 10 + id);
        }
        bothReachedScans = new CountDownLatch(2);
        scanInserts = new AtomicInteger();
    }

    @AfterAll
    void cleanup() throws Exception {
        if (pool != null) {
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(10, TimeUnit.SECONDS));
        }
        if (db != null) P0AcceptanceSchema.drop(db, SUITE);
    }

    /** 报名时的确认,和之后从订单页重试,是两个入口、同一段落库。 */
    enum Entry {
        SIGN_UP {
            @Override Object call(CmsRegistrationServiceImpl service, long id) {
                return service.completeZeroAmountPayment("FREE" + id);
            }
        },
        RETRY_FROM_ORDER_PAGE {
            @Override Object call(CmsRegistrationServiceImpl service, long id) {
                return service.completeZeroAmountPaymentForRetry(id, 10 + id).size() == 1 ? "SUCCESS" : "INCOMPLETE";
            }
        };

        abstract Object call(CmsRegistrationServiceImpl service, long id);
    }

    @ParameterizedTest
    @EnumSource(Entry.class)
    void twoParallelFreeSignupsBothSucceedAfterOneRetry(Entry entry) throws Exception {
        List<Object> results = signUpInParallel(entry, service(true));

        assertEquals(List.of("SUCCESS", "SUCCESS"), results);
        assertEquals(3, scanInserts.get(), "两笔各一次,加上死锁牺牲者重来的一次");
        assertEquals(2, count("SELECT COUNT(*) FROM cms_registration WHERE payment_status=2 AND registration_status=2"));
        assertEquals(1, count("SELECT COUNT(*) FROM cms_registration_scan WHERE registration_id=1"));
        assertEquals(1, count("SELECT COUNT(*) FROM cms_registration_scan WHERE registration_id=2"));
    }

    /** 负控:同一段代码、同样的交错,去掉重试切面就必有一位玩家报名失败。 */
    @ParameterizedTest
    @EnumSource(Entry.class)
    void withoutTheRetryAdviceOnePlayerLosesTheSignup(Entry entry) throws Exception {
        List<Object> results = signUpInParallel(entry, service(false));

        assertEquals(1, results.stream().filter("SUCCESS"::equals).count(), results.toString());
        Object failure = results.stream().filter(result -> !"SUCCESS".equals(result)).findFirst().orElseThrow();
        assertInstanceOf(PessimisticLockingFailureException.class, failure);
        assertEquals(1, count("SELECT COUNT(*) FROM cms_registration WHERE payment_status=2"));
        assertEquals(1, count("SELECT COUNT(*) FROM cms_registration_scan"));
    }

    private List<Object> signUpInParallel(Entry entry, CmsRegistrationServiceImpl service) throws Exception {
        List<Future<Object>> calls = new ArrayList<>();
        for (long id : new long[]{1, 2}) calls.add(pool.submit(() -> entry.call(service, id)));
        List<Object> results = new ArrayList<>();
        for (Future<Object> call : calls) {
            try {
                results.add(call.get(60, TimeUnit.SECONDS));
            } catch (ExecutionException failed) {
                results.add(failed.getCause());
            }
        }
        return results;
    }

    private int count(String sql) {
        return db.queryForObject(sql, Integer.class);
    }

    private CmsRegistrationServiceImpl service(boolean withRetry) {
        CmsRegistrationServiceImpl target = new CmsRegistrationServiceImpl();
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectCmsTopicByIdForUpdate(anyLong())).thenAnswer(call -> {
            CmsTopic topic = new CmsTopic();
            topic.setId(call.getArgument(0));
            return topic;
        });
        CmsRegistrationScanMapper scans = mock(CmsRegistrationScanMapper.class, delegatesTo(realScans));
        doAnswer(call -> {
            scanInserts.incrementAndGet();
            bothReachedScans.countDown();
            assertTrue(bothReachedScans.await(20, TimeUnit.SECONDS), "两笔报名都要走到补站点记录");
            return realScans.insertMissingScansForTopic(call.getArgument(0), call.getArgument(1), call.getArgument(2));
        }).when(scans).insertMissingScansForTopic(anyLong(), anyLong(), any());
        UmsMemberMapper members = mock(UmsMemberMapper.class);
        when(members.selectUmsMemberById(anyLong())).thenAnswer(call -> {
            UmsMember member = new UmsMember();
            member.setId(call.getArgument(0));
            return member;
        });
        ISystemNotificationIntentService intents = mock(ISystemNotificationIntentService.class);
        when(intents.findIntentId(anyString())).thenReturn(null);
        when(intents.enqueue(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(1L);
        ReflectionTestUtils.setField(target, "cmsRegistrationMapper", registrations);
        ReflectionTestUtils.setField(target, "cmsActivityMapper", mock(CmsActivityMapper.class));
        ReflectionTestUtils.setField(target, "cmsTopicMapper", topics);
        ReflectionTestUtils.setField(target, "cmsRegistrationScanMapper", scans);
        ReflectionTestUtils.setField(target, "umsMemberMapper", members);
        ReflectionTestUtils.setField(target, "verifiedPaymentFacts", mock(WechatVerifiedPaymentFactService.class));
        ReflectionTestUtils.setField(target, "settlementEntryService", mock(ISettlementEntryService.class));
        ReflectionTestUtils.setField(target, "marketingRevenuePostingService", mock(IMarketingRevenuePostingService.class));
        ReflectionTestUtils.setField(target, "cmsPointsSettingService", mock(ICmsPointsSettingService.class));
        ReflectionTestUtils.setField(target, "systemNotificationIntents", intents);
        ReflectionTestUtils.setField(target, "committedBusinessNotice", mock(CommittedBusinessNotice.class));
        ReflectionTestUtils.setField(target, "imService", mock(IImService.class));
        ProxyFactory factory = new ProxyFactory(target);
        factory.setProxyTargetClass(true);
        // 与生产同序:重试在事务外层;切面只认方法上的 @DeadlockRetry,摘掉注解第一个用例就红。
        if (withRetry) factory.addAdvisor(DeadlockRetryConfig.deadlockRetryAdvisor());
        factory.addAdvice(new TransactionInterceptor(manager, new AnnotationTransactionAttributeSource()));
        return (CmsRegistrationServiceImpl) factory.getProxy();
    }
}
