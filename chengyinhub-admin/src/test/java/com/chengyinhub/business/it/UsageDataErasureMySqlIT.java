package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.BizEventLog;
import com.chengyinhub.business.mapper.BizEventLogMapper;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.mapper.MemberInterestProfileMapper;
import com.chengyinhub.business.mapper.RecommendationScoreDailyMapper;
import com.chengyinhub.business.mapper.TmsBrowseRecordMapper;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.business.service.impl.AnalyticsPreferenceServiceImpl;
import com.chengyinhub.business.service.impl.ConsentRecordServiceImpl;
import com.chengyinhub.business.service.impl.UsageDataErasureService;
import com.chengyinhub.business.support.UsageDataReadGuard;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 关掉使用数据时一并清除已存记录（chengyin.analytics.erase-events-on-opt-out.enabled）与选择历史，在真 MySQL 8 + 真 mapper XML
 * + 与生产相同的 @Transactional 代理上：开关关着什么都不删；关掉只删本人两张表里关闭之前的行、分批；重复无害；
 * 提交后删到一半中断，定时步骤续删、期间报表与浏览数不读旧行；中途又打开，只删关闭之前的；选择历史一次真实改动一条、注销后保留。
 * 表结构：base schema 原样表 + 本功能用到的 migration 原文（usage_data_erase 执行两次，验证可重复）。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class UsageDataErasureMySqlIT {
    private static final String SUITE = "usage_data_erase";
    private static final long ME = 5301L;
    private static final long OTHER = 5302L;
    private static final long NEVER_CHOSE = 5303L;

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private DataSourceTransactionManager transactions;
    private MemberAnalyticsPreferenceMapper preferences;
    private BizEventLogMapper events;
    private TmsBrowseRecordMapper browses;
    private SqlSessionTemplate sql;
    private ConsentRecordServiceImpl consents;

    @BeforeAll
    void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8.0."), "必须使用 MySQL 8.0,实际 " + version);
        P0AcceptanceSchema.baseTables(db, "biz_event_log", "tms_browse_record", "member_interest_profile",
                "recommendation_score_daily", "consent_record");
        db.execute("ALTER TABLE biz_event_log ADD COLUMN actor_scope VARCHAR(96) NOT NULL DEFAULT 'ANONYMOUS' AFTER idempotency_key");
        P0AcceptanceSchema.migrations(dataSource, "migration_merchant_onsite_consent_scope_20260815.sql",
                "migration_20261222_analytics_opt_out.sql", "migration_20261222_usage_data_erase.sql",
                "migration_20261222_usage_data_erase.sql");
        sql = P0AcceptanceSchema.sql(dataSource, "BizEventLogMapper", "MemberAnalyticsPreferenceMapper",
                "MemberInterestProfileMapper", "TmsBrowseRecordMapper", "RecommendationScoreDailyMapper",
                "ContentSearchMapper", "CmsTopicMapper", "CmsActivityMapper", "ConsentRecordMapper");
        preferences = sql.getMapper(MemberAnalyticsPreferenceMapper.class);
        events = sql.getMapper(BizEventLogMapper.class);
        browses = sql.getMapper(TmsBrowseRecordMapper.class);
        transactions = new DataSourceTransactionManager(dataSource);
        consents = new ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(consents, "consentRecordMapper", sql.getMapper(ConsentRecordMapper.class));
    }

    @AfterAll
    void stop() {
        UsageDataReadGuard.configure(false);
        P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void wipe() {
        for (String table : List.of("biz_event_log", "tms_browse_record", "member_analytics_preference",
                "member_interest_profile", "recommendation_score_daily", "consent_record")) {
            db.execute("delete from " + table);
        }
    }

    @AfterEach
    void guardOff() {
        UsageDataReadGuard.configure(false);
    }

    /** 生产接线：真 mapper + 与 Spring 相同的 @Transactional 代理（READ COMMITTED、提交后回调）。 */
    private IAnalyticsPreferenceService service(UsageDataErasureService erasure) {
        AnalyticsPreferenceServiceImpl target = new AnalyticsPreferenceServiceImpl(preferences, false, true);
        ReflectionTestUtils.setField(target, "interestProfileMapper", sql.getMapper(MemberInterestProfileMapper.class));
        ReflectionTestUtils.setField(target, "recommendationScoreDailyMapper", sql.getMapper(RecommendationScoreDailyMapper.class));
        ReflectionTestUtils.setField(target, "consentRecordService", consents);
        ReflectionTestUtils.setField(target, "usageDataErasure", erasure);
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.addInterface(IAnalyticsPreferenceService.class);
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        return (IAnalyticsPreferenceService) proxy.getProxy();
    }

    private UsageDataErasureService erasure(boolean enabled) {
        return new UsageDataErasureService(enabled, preferences, events, browses, transactions);
    }

    /** 本人在关掉之前已存的记录：n 条事件 + n 条浏览，时间在一小时前。 */
    private void stored(long member, int n, String age) {
        for (int i = 0; i < n; i++) {
            db.update("insert into biz_event_log(event_name,member_id,idempotency_key,actor_scope,occurred_at,create_time)"
                    + " values('content_view',?,?,?,now() - interval " + age + ",now() - interval " + age + ")",
                    member, "seed-" + age.replace(' ', '-') + "-" + i, "MEMBER:" + member);
            db.update("insert into tms_browse_record(member_id,browse_type,target_id,browse_time) values(?,2,77,now() - interval "
                    + age + ")", member);
        }
    }

    private int events(long member) {
        return db.queryForObject("select count(*) from biz_event_log where member_id=?", Integer.class, member);
    }

    private int views(long member) {
        return db.queryForObject("select count(*) from tms_browse_record where member_id=?", Integer.class, member);
    }

    private Object pending(long member) {
        List<Object> rows = db.queryForList("select erase_events_before from member_analytics_preference where member_id=?",
                Object.class, member);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private List<Map<String, Object>> history(long member) {
        return db.queryForList("select event_type, scene, doc_version, ip_address, request_id from consent_record"
                + " where member_id=? and doc_type='usage_data' order by id", member);
    }

    /** 读者口径：活动浏览数与事件列表（与报表同一段过滤）。 */
    private long viewCount() {
        long total = 0;
        for (Map<String, Object> row : browses.countBrowseByTypeAndTargets(2, List.of(77L))) {
            total += ((Number) row.get("browse_count")).longValue();
        }
        return total;
    }

    private int eventList(long member) {
        BizEventLog filter = new BizEventLog();
        filter.setMemberId(member);
        return events.selectBizEventLogList(filter).size();
    }

    @Test
    void withTheErasureSwitchOffNothingIsDeletedAndReadersAreUnchanged() {
        IAnalyticsPreferenceService prefs = service(erasure(false));
        stored(ME, 3, "1 hour");
        stored(OTHER, 2, "1 hour");

        assertFalse(prefs.set(ME, false).enabled());

        assertEquals(3, events(ME));
        assertEquals(3, views(ME));
        assertNull(pending(ME), "开关关着不写待删");
        assertFalse(UsageDataReadGuard.active());
        assertEquals(5, viewCount(), "读者与今天一样");
        assertEquals(1, history(ME).size(), "选择历史与清除开关无关");
    }

    @Test
    void switchingOffDeletesOnlyThisPersonsRowsInBothTablesInBatches() {
        IAnalyticsPreferenceService prefs = service(erasure(true));
        // 超过一批（500）：分批删完
        stored(ME, 1203, "2 hour");
        stored(OTHER, 4, "2 hour");
        stored(NEVER_CHOSE, 2, "2 hour");
        db.update("insert into member_interest_profile(member_id) values (?)", ME);

        assertFalse(prefs.set(ME, false).enabled());

        assertEquals(0, events(ME));
        assertEquals(0, views(ME));
        assertEquals(4, events(OTHER), "别人的事件不动");
        assertEquals(4, views(OTHER), "别人的浏览不动");
        assertEquals(2, events(NEVER_CHOSE), "没选过的人什么都不删");
        assertNull(pending(ME), "删完清掉待删");
        assertEquals(0, db.queryForObject("select count(*) from member_interest_profile where member_id=?", Integer.class, ME));
        assertEquals(6, viewCount());
    }

    @Test
    void callingOffAgainIsHarmless() {
        IAnalyticsPreferenceService prefs = service(erasure(true));
        stored(ME, 2, "1 hour");
        prefs.set(ME, false);
        stored(OTHER, 2, "1 hour");

        IAnalyticsPreferenceService.State again = prefs.set(ME, false);

        assertFalse(again.enabled());
        assertNull(pending(ME), "同值不是真实改动:不再记待删");
        assertEquals(1, history(ME).size(), "同值不再写历史");
        assertEquals(2, events(OTHER));
        assertEquals(0, events(ME));
    }

    @Test
    void anInterruptionAfterSavingIsFinishedLaterAndNothingReadsTheOldRowsMeanwhile() {
        UsageDataErasureService erasure = erasure(true);
        IAnalyticsPreferenceService prefs = service(erasure);
        stored(ME, 700, "1 hour");
        stored(OTHER, 3, "1 hour");
        // 提交后的删除做到一半出错（浏览表暂时不可用），开关本身已保存。
        db.execute("RENAME TABLE tms_browse_record TO tms_browse_record_away");
        try {
            assertFalse(prefs.set(ME, false).enabled());
        } finally {
            db.execute("RENAME TABLE tms_browse_record_away TO tms_browse_record");
        }
        assertFalse(prefs.state(ME, null).enabled(), "开关已保存");
        assertNotNull(pending(ME), "待删留在库里");
        assertEquals(200, events(ME), "第一批事件已删，其余还在");
        assertEquals(700, views(ME));

        assertEquals(3, viewCount(), "未删完期间浏览数不读本人旧行");
        assertEquals(0, eventList(ME), "未删完期间事件列表不读本人旧行");
        assertEquals(3, eventList(OTHER));

        assertEquals(1, erasure.drainPending(), "定时步骤续删");
        assertEquals(0, events(ME));
        assertEquals(0, views(ME));
        assertNull(pending(ME));
        assertEquals(3, events(OTHER));
        assertEquals(0, erasure.drainPending(), "再跑一次无害");
    }

    @Test
    void switchingOnAgainBeforeTheDeletionFinishedKeepsEverythingFromAfterTheSwitchOff() {
        UsageDataErasureService erasure = erasure(true);
        IAnalyticsPreferenceService prefs = service(erasure);
        stored(ME, 3, "1 hour");
        db.execute("RENAME TABLE tms_browse_record TO tms_browse_record_away");
        try {
            prefs.set(ME, false);
        } finally {
            db.execute("RENAME TABLE tms_browse_record_away TO tms_browse_record");
        }
        Object before = pending(ME);
        assertNotNull(before);
        assertEquals(3, views(ME), "浏览还没删");

        assertTrue(prefs.set(ME, true).enabled());
        assertEquals(before, pending(ME), "打开不改待删时刻");
        // 打开之后的新记录
        db.update("insert into biz_event_log(event_name,member_id,idempotency_key,actor_scope,occurred_at,create_time)"
                + " values('content_view',?,'after-on',?,now() + interval 2 second,now() + interval 2 second)", ME, "MEMBER:" + ME);
        db.update("insert into tms_browse_record(member_id,browse_type,target_id,browse_time) values(?,2,77,now() + interval 2 second)", ME);
        assertEquals(1, viewCount(), "未删完期间:只读打开之后的");

        erasure.drainPending();

        assertEquals(1, events(ME), "打开之后的事件保留");
        assertEquals(1, views(ME), "打开之后的浏览保留");
        assertEquals("after-on", db.queryForObject("select idempotency_key from biz_event_log where member_id=?", String.class, ME));
        assertNull(pending(ME));
        assertEquals(List.of("REVOKE", "AGREE"), history(ME).stream().map(r -> (String) r.get("event_type")).toList());
    }

    @Test
    void historyHasOneRowPerRealChangeWithoutIpAndSurvivesAccountDeletion() {
        IAnalyticsPreferenceService prefs = service(erasure(true));
        consents.record(ME, "privacy_policy", "v2.1", "app_launch", "AGREE", "launch-" + ME, "127.0.0.1");

        prefs.set(ME, true);   // 第一次选择
        prefs.set(ME, true);   // 同值
        prefs.set(ME, false);  // 真实改动
        prefs.set(ME, false);  // 同值
        prefs.set(ME, true);   // 真实改动

        List<Map<String, Object>> rows = history(ME);
        assertEquals(List.of("AGREE", "REVOKE", "AGREE"), rows.stream().map(r -> (String) r.get("event_type")).toList());
        for (Map<String, Object> row : rows) {
            assertNull(row.get("ip_address"), "选择历史不写 IP");
            assertEquals("privacy_settings", row.get("scene"));
            assertTrue(((String) row.get("request_id")).startsWith("usage-data-"));
        }
        assertEquals(3, rows.stream().map(r -> r.get("request_id")).distinct().count());
        // 其他读者不受影响：最新同意记录与 iOS 同意记录页
        assertEquals("privacy_policy", consents.latest(ME, "privacy_policy", "app_launch").getDocType());
        assertNull(consents.latest(ME, "privacy_policy", "privacy_settings"));
        Map<String, Object> page = consents.usageRecordPage(ME, 0);
        assertEquals(1, ((List<?>) page.get("items")).size(), "同意记录页只列 app_launch 协议记录");

        // 注销清理本人足迹的这几步（AccountFootprintEraser 用的同一批 mapper 方法）不碰 consent_record。
        stored(ME, 2, "1 hour");
        events.eraseByMember(ME);
        browses.eraseByMember(ME);
        preferences.deleteByMemberId(ME);
        assertEquals(3, history(ME).size(), "选择历史在注销后保留");
    }

    @Test
    void theMigrationCanBeRepeatedAndUndone() {
        db.execute("ALTER TABLE member_analytics_preference DROP INDEX idx_map_erase_events_before, DROP COLUMN erase_events_before");
        assertEquals(0, db.queryForObject("select count(*) from information_schema.columns where table_schema=database()"
                + " and table_name='member_analytics_preference' and column_name='erase_events_before'", Integer.class));
        P0AcceptanceSchema.migrations(dataSource, "migration_20261222_usage_data_erase.sql");
        Map<String, Object> column = new HashMap<>(db.queryForMap("select is_nullable, column_type from information_schema.columns"
                + " where table_schema=database() and table_name='member_analytics_preference' and column_name='erase_events_before'"));
        assertEquals("YES", column.get("IS_NULLABLE") == null ? column.get("is_nullable") : column.get("IS_NULLABLE"));
        assertEquals(1, db.queryForObject("select count(*) from information_schema.statistics where table_schema=database()"
                + " and table_name='member_analytics_preference' and index_name='idx_map_erase_events_before'", Integer.class));
    }
}
