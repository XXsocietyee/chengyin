package com.chengyinhub.business.it;

import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.business.domain.dto.AnalyticsBatchDTO;
import com.chengyinhub.business.domain.dto.AnalyticsEventDTO;
import com.chengyinhub.business.mapper.BizEventLogMapper;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.business.service.IRecommendationService;
import com.chengyinhub.business.service.impl.AnalyticsEventServiceImpl;
import com.chengyinhub.business.service.impl.AnalyticsPreferenceServiceImpl;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.fail;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/**
 * 使用数据开关在真 MySQL 8 + 真 mapper XML 上:关掉的会员一条都不落 biz_event_log、照常确认 accepted;
 * 重新打开后，打开之前发生的事件不收；开关表读不到时整批丢弃；另一会员不受影响。
 * 表结构:base schema 原样 biz_event_log + community_post_platform 的 actor_scope 列 + 本次 migration 原文。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AnalyticsOptOutMySqlIT {
    private static final String SUITE = "analytics_opt_out";
    private static final long OFF = 5101L;
    private static final long ON = 5102L;

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private MemberAnalyticsPreferenceMapper preferenceMapper;
    private BizEventLogMapper eventMapper;
    private IRecommendationService recommendation;
    private com.chengyinhub.business.mapper.MemberInterestProfileMapper interestMapper;
    private com.chengyinhub.business.mapper.TmsBrowseRecordMapper browseMapper;
    private com.chengyinhub.business.mapper.RecommendationScoreDailyMapper scoreMapper;
    private com.chengyinhub.business.service.impl.ConsentRecordServiceImpl consents;

    @BeforeAll
    void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8.0."), "必须使用 MySQL 8.0,实际 " + version);
        P0AcceptanceSchema.baseTables(db, "biz_event_log", "member_interest_profile", "tms_browse_record",
                "recommendation_score_daily", "cms_topic", "consent_record");
        // selectCandidateItems 读 cms_topic.club_member_only(该列由这条 migration 加)。
        P0AcceptanceSchema.migrations(dataSource, "migration_club_topic_display_settings_20260906.sql",
                // 选择历史写 consent_record(含 scope 两列)
                "migration_merchant_onsite_consent_scope_20260815.sql");
        // 与 migration_community_post_platform_20260909.sql 中的列定义同文(该文件其余部分依赖社区全套表)。
        db.execute("ALTER TABLE biz_event_log ADD COLUMN actor_scope VARCHAR(96) NOT NULL DEFAULT 'ANONYMOUS' AFTER idempotency_key");
        P0AcceptanceSchema.migrations(dataSource, "migration_20261222_analytics_opt_out.sql");
        // 迁移可重复执行。
        P0AcceptanceSchema.migrations(dataSource, "migration_20261222_analytics_opt_out.sql");
        SqlSessionTemplate sql = P0AcceptanceSchema.sql(dataSource, "BizEventLogMapper", "MemberAnalyticsPreferenceMapper",
                "MemberInterestProfileMapper", "TmsBrowseRecordMapper", "RecommendationScoreDailyMapper",
                // 推荐分 mapper 引用了这三份里的公开门槛片段
                "ContentSearchMapper", "CmsTopicMapper", "CmsActivityMapper", "ConsentRecordMapper");
        preferenceMapper = sql.getMapper(MemberAnalyticsPreferenceMapper.class);
        eventMapper = sql.getMapper(BizEventLogMapper.class);
        interestMapper = sql.getMapper(com.chengyinhub.business.mapper.MemberInterestProfileMapper.class);
        browseMapper = sql.getMapper(com.chengyinhub.business.mapper.TmsBrowseRecordMapper.class);
        scoreMapper = sql.getMapper(com.chengyinhub.business.mapper.RecommendationScoreDailyMapper.class);
        consents = new com.chengyinhub.business.service.impl.ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(consents, "consentRecordMapper",
                sql.getMapper(com.chengyinhub.business.mapper.ConsentRecordMapper.class));
    }

    @AfterAll
    void stop() {
        P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void wipe() {
        db.execute("delete from biz_event_log");
        db.execute("delete from member_analytics_preference");
        db.execute("delete from member_interest_profile");
        db.execute("delete from tms_browse_record");
        db.execute("delete from recommendation_score_daily");
        db.execute("delete from cms_topic");
        db.execute("delete from consent_record");
        recommendation = mock(IRecommendationService.class);
    }

    /** 生产接线:开关 mapper + 关掉时要清的画像与推荐分 mapper。 */
    private AnalyticsPreferenceServiceImpl wired(boolean defaultApp, boolean defaultMini) {
        AnalyticsPreferenceServiceImpl prefs = new AnalyticsPreferenceServiceImpl(preferenceMapper, defaultApp, defaultMini);
        ReflectionTestUtils.setField(prefs, "interestProfileMapper", interestMapper);
        ReflectionTestUtils.setField(prefs, "recommendationScoreDailyMapper", scoreMapper);
        ReflectionTestUtils.setField(prefs, "consentRecordService", consents);
        return prefs;
    }

    private AnalyticsPreferenceServiceImpl preferences(boolean defaultEnabled) {
        return wired(false, defaultEnabled);
    }

    private AnalyticsEventServiceImpl events(IAnalyticsPreferenceService preferences) {
        AnalyticsEventServiceImpl service = new AnalyticsEventServiceImpl();
        ReflectionTestUtils.setField(service, "bizEventLogMapper", eventMapper);
        ReflectionTestUtils.setField(service, "recommendationService", recommendation);
        ReflectionTestUtils.setField(service, "analyticsPreferenceService", preferences);
        return service;
    }

    @Test
    void switchedOffMemberWritesNothingButIsAcknowledgedAndOtherMemberIsUnaffected() {
        AnalyticsPreferenceServiceImpl prefs = preferences(true);
        AnalyticsEventServiceImpl service = events(prefs);
        assertEquals(Boolean.FALSE, prefs.set(OFF, false).enabled());

        assertEquals(3, service.recordBatch(OFF, batch("off", 3, null), LoginAppUser.CHANNEL_MINI_PROGRAM), "丢弃的事件照常计入 accepted");
        assertEquals(2, service.recordBatch(ON, batch("on", 2, null), LoginAppUser.CHANNEL_MINI_PROGRAM));

        assertEquals(0, count(OFF), "关掉的会员一条都不能落库");
        assertEquals(2, count(ON), "没关的会员照常落库");
        verify(recommendation, never()).updateProfileFromEvent(org.mockito.ArgumentMatchers.argThat(
                event -> event != null && Long.valueOf(OFF).equals(event.getMemberId())));
    }

    @Test
    void eventsFromBeforeSwitchingBackOnAreDroppedAndNewOnesKept() {
        db.update("insert into member_analytics_preference(member_id,enabled,changed_at) values (?,1,now(3) - interval 1 hour)", OFF);
        AnalyticsEventServiceImpl service = events(preferences(true));
        long now = System.currentTimeMillis();
        AnalyticsBatchDTO request = new AnalyticsBatchDTO();
        List<AnalyticsEventDTO> items = new ArrayList<>();
        items.add(event("queued-while-off", new Date(now - 2 * 3600_000L)));
        items.add(event("after-on", new Date(now - 10 * 60_000L)));
        items.add(event("server-time", null));
        request.setEvents(items);

        assertEquals(3, service.recordBatch(OFF, request, LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(List.of("after-on", "server-time"), db.queryForList(
                "select idempotency_key from biz_event_log where member_id=? order by idempotency_key", String.class, OFF));
    }

    @Test
    void unreadableSwitchDropsInsteadOfStoring() {
        AnalyticsEventServiceImpl service = events(preferences(true));
        db.execute("rename table member_analytics_preference to member_analytics_preference_gone");
        try {
            assertEquals(2, service.recordBatch(ON, batch("unreadable", 2, null), LoginAppUser.CHANNEL_MINI_PROGRAM));
            assertEquals(0, count(ON), "读不到开关时一条都不能落库");
        } finally {
            db.execute("rename table member_analytics_preference_gone to member_analytics_preference");
        }
        assertEquals(1, service.recordBatch(ON, batch("readable-again", 1, null), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(1, count(ON));
    }

    @Test
    void defaultIsOneConfigValueAndMemberChoiceWins() {
        assertEquals(1, events(preferences(true)).recordBatch(ON, batch("default-on", 1, null), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(1, count(ON), "缺省开 = 今天的行为");
        assertEquals(1, events(preferences(false)).recordBatch(OFF, batch("default-off", 1, null), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(0, count(OFF), "缺省值配置为关时，从未设置的会员不采集");

        AnalyticsPreferenceServiceImpl defaultOff = preferences(false);
        defaultOff.set(OFF, true);
        assertEquals(1, events(defaultOff).recordBatch(OFF, batch("chosen-on", 1, null), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(1, count(OFF), "本人选择打开后按本人选择");
    }

    /**
     * 别人的事件批次还在写库事务里时，一个从没设置过（表里没有行）的会员关掉开关必须立刻成功。
     * 旧做法在批次事务里对开关表做 select ... for update：对不存在的行在 RR 下拿的是间隙锁，
     * 表几乎是空的时候这个间隙盖住几乎所有会员 id，别人的插入要等到批次提交或锁等待超时。
     */
    @Test
    void switchingOffIsNotBlockedByAnotherMembersOpenBatch() throws Exception {
        // 两个 id 都比别的用例大：别的用例删掉的行即便还没被 purge，这里的间隙也总是 (已有最大 id, 上界)。
        long busy = 5202L;
        long quitter = 5201L;
        AnalyticsPreferenceServiceImpl prefs = preferences(true);
        AnalyticsEventServiceImpl service = events(prefs);
        TransactionTemplate tx = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
        CountDownLatch written = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CompletableFuture<Integer> batch = CompletableFuture.supplyAsync(() -> tx.execute(status -> {
            int accepted = service.recordBatch(busy, batch("open-batch", 2, null), LoginAppUser.CHANNEL_MINI_PROGRAM);
            written.countDown();
            try {
                if (!release.await(60, TimeUnit.SECONDS)) throw new IllegalStateException("never released");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
            return accepted;
        }));
        try {
            assertTrue(written.await(30, TimeUnit.SECONDS), "另一会员的批次已在事务里写完、尚未提交");
            CompletableFuture<IAnalyticsPreferenceService.State> off =
                    CompletableFuture.supplyAsync(() -> prefs.set(quitter, false));
            try {
                assertEquals(Boolean.FALSE, off.get(5, TimeUnit.SECONDS).enabled());
            } catch (TimeoutException blocked) {
                fail("关掉开关被另一会员未提交的事件批次挡住");
            }
        } finally {
            release.countDown();
        }
        assertEquals(2, batch.get(30, TimeUnit.SECONDS));
        assertEquals(2, count(busy));
        assertEquals(1, service.recordBatch(quitter, batch("after-off", 1, null), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(0, count(quitter), "关掉之后的批次照样丢弃");
    }

    @Test
    void stateRecordsTheMomentOfARealChangeOnly() {
        AnalyticsPreferenceServiceImpl prefs = preferences(true);
        IAnalyticsPreferenceService.State never = prefs.state(OFF, LoginAppUser.CHANNEL_MINI_PROGRAM);
        assertEquals("DEFAULT", never.source());
        assertTrue(never.enabled());
        assertEquals(null, never.changedAt());

        IAnalyticsPreferenceService.State off = prefs.set(OFF, false);
        assertEquals("MEMBER", off.source());
        assertEquals(Boolean.FALSE, off.enabled());
        db.update("update member_analytics_preference set changed_at = changed_at - interval 1 day where member_id=?", OFF);
        Date backdated = prefs.state(OFF, LoginAppUser.CHANNEL_MINI_PROGRAM).changedAt();
        assertEquals(backdated, prefs.set(OFF, false).changedAt(), "同值重复设置不改 changed_at");
        assertTrue(prefs.set(OFF, true).changedAt().after(backdated), "真正切换才更新 changed_at");
        assertEquals(0, db.queryForObject("select count(*) from member_analytics_preference where member_id=?",
                Integer.class, ON), "设置只写本人一行");
    }

    // ── 按会话渠道的缺省值(App 先征得同意;小程序暂沿用今天的行为),真推荐画像与真浏览记录 ──

    /** 生产配置的缺省值:App false、小程序 true。推荐画像与浏览记录走真实现 + 真 mapper。 */
    private AnalyticsEventServiceImpl productionEvents(AnalyticsPreferenceServiceImpl prefs) {
        com.chengyinhub.business.service.impl.RecommendationServiceImpl profiles =
                new com.chengyinhub.business.service.impl.RecommendationServiceImpl();
        ReflectionTestUtils.setField(profiles, "memberInterestProfileMapper", interestMapper);
        AnalyticsEventServiceImpl service = new AnalyticsEventServiceImpl();
        ReflectionTestUtils.setField(service, "bizEventLogMapper", eventMapper);
        ReflectionTestUtils.setField(service, "recommendationService", profiles);
        ReflectionTestUtils.setField(service, "analyticsPreferenceService", prefs);
        return service;
    }

    private com.chengyinhub.business.service.impl.TmsBrowseRecordServiceImpl browse(AnalyticsPreferenceServiceImpl prefs) {
        com.chengyinhub.business.service.impl.TmsBrowseRecordServiceImpl service =
                new com.chengyinhub.business.service.impl.TmsBrowseRecordServiceImpl();
        ReflectionTestUtils.setField(service, "tmsBrowseRecordMapper", browseMapper);
        ReflectionTestUtils.setField(service, "analyticsPreferenceService", prefs);
        return service;
    }

    private static com.chengyinhub.business.domain.TmsBrowseRecord view(long member) {
        com.chengyinhub.business.domain.TmsBrowseRecord record = new com.chengyinhub.business.domain.TmsBrowseRecord();
        record.setMemberId(member);
        record.setBrowseType(2L);
        record.setTargetId(77L);
        record.setTargetTitle("activity");
        record.setBrowseTime(new Date());
        return record;
    }

    private int rows(String table, long member) {
        return db.queryForObject("select count(*) from " + table + " where member_id=?", Integer.class, member);
    }

    @Test
    void appSessionWithoutAChoiceStoresNothingAnywhereButIsAcknowledged() {
        AnalyticsPreferenceServiceImpl prefs = wired(false, true);
        for (String channel : new String[] {LoginAppUser.CHANNEL_IOS_APP, IAnalyticsPreferenceService.CHANNEL_UNREADABLE}) {
            assertEquals(3, productionEvents(prefs).recordBatch(OFF, batch("app-" + channel, 3, null), channel),
                    "accepted 等于批大小,App 才会出队");
            assertEquals(0, browse(prefs).recordMemberView(view(OFF), channel));
        }
        assertEquals(0, rows("biz_event_log", OFF));
        assertEquals(0, rows("member_interest_profile", OFF));
        assertEquals(0, rows("tms_browse_record", OFF));
        IAnalyticsPreferenceService.State state = prefs.state(OFF, LoginAppUser.CHANNEL_IOS_APP);
        assertEquals(false, state.enabled());
        assertEquals(null, state.changedAt());
        assertEquals("DEFAULT", state.source());
    }

    @Test
    void miniProgramAndOldSessionsWithoutAChoiceAreStoredAsToday() {
        AnalyticsPreferenceServiceImpl prefs = wired(false, true);
        assertEquals(2, productionEvents(prefs).recordBatch(ON, batch("mini", 2, null), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(1, productionEvents(prefs).recordBatch(ON, batch("old-session", 1, null), null));
        assertEquals(1, browse(prefs).recordMemberView(view(ON), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(3, rows("biz_event_log", ON));
        assertEquals(1, rows("member_interest_profile", ON), "content_view 更新推荐画像(一会员一行)");
        assertEquals(1, rows("tms_browse_record", ON));
        assertEquals(true, prefs.state(ON, LoginAppUser.CHANNEL_MINI_PROGRAM).enabled());
    }

    @Test
    void afterTurningItOnInTheAppOnlyLaterEventsAreStored() {
        AnalyticsPreferenceServiceImpl prefs = wired(false, true);
        long before = System.currentTimeMillis() - 60_000L;
        assertEquals(1, productionEvents(prefs).recordBatch(OFF, batch("before-consent", 1, new Date(before)),
                LoginAppUser.CHANNEL_IOS_APP));
        assertEquals(true, prefs.set(OFF, true).enabled());
        AnalyticsBatchDTO late = batch("queued-before-consent", 1, new Date(before));
        late.getEvents().add(event("after-consent", null));
        assertEquals(2, productionEvents(prefs).recordBatch(OFF, late, LoginAppUser.CHANNEL_IOS_APP));
        assertEquals(1, browse(prefs).recordMemberView(view(OFF), LoginAppUser.CHANNEL_IOS_APP));
        assertEquals(List.of("after-consent"), db.queryForList(
                "select idempotency_key from biz_event_log where member_id=?", String.class, OFF));
        assertEquals(1, rows("member_interest_profile", OFF));
        assertEquals(1, rows("tms_browse_record", OFF));
        assertEquals("MEMBER", prefs.state(OFF, LoginAppUser.CHANNEL_IOS_APP).source());
    }

    @Test
    void anExplicitOffAlsoAppliesInTheMiniProgram() {
        AnalyticsPreferenceServiceImpl prefs = wired(false, true);
        prefs.set(OFF, false);
        assertEquals(2, productionEvents(prefs).recordBatch(OFF, batch("mini-after-off", 2, null),
                LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(1, productionEvents(prefs).recordBatch(OFF, batch("old-after-off", 1, null), null));
        assertEquals(0, browse(prefs).recordMemberView(view(OFF), LoginAppUser.CHANNEL_MINI_PROGRAM));
        assertEquals(0, rows("biz_event_log", OFF));
        assertEquals(0, rows("member_interest_profile", OFF));
        assertEquals(0, rows("tms_browse_record", OFF));
        assertEquals(false, prefs.state(OFF, LoginAppUser.CHANNEL_MINI_PROGRAM).enabled());
    }

    // ── 关掉也停止使用此前收集的数据:个人推荐不再提供,画像与推荐分删除 ──

    private com.chengyinhub.business.service.impl.RecommendationServiceImpl recommendations(AnalyticsPreferenceServiceImpl prefs) {
        com.chengyinhub.business.service.impl.RecommendationServiceImpl service =
                new com.chengyinhub.business.service.impl.RecommendationServiceImpl();
        ReflectionTestUtils.setField(service, "recommendationScoreDailyMapper", scoreMapper);
        ReflectionTestUtils.setField(service, "memberInterestProfileMapper", interestMapper);
        ReflectionTestUtils.setField(service, "analyticsPreferenceService", prefs);
        return service;
    }

    /** 两个公开主题(冷启动都看得到)+ 两位会员各自的画像与对主题 901 的个人推荐分。 */
    private void seedProfilesAndScores() {
        db.update("insert into cms_topic(id,member_id,name,status,user_status,del_flag,is_template,create_time)"
                + " values (900,1,'general',1,1,0,0,now()),(901,1,'personal',1,1,0,0,now() - interval 1 day)");
        for (long member : new long[] {OFF, ON}) {
            db.update("insert into member_interest_profile(member_id,category_weights_json,last_event_at,create_time,update_time)"
                    + " values (?,'{\"topic\": 3}',now(),now(),now())", member);
            db.update("insert into recommendation_score_daily(stat_date,member_id,candidate_type,candidate_id,score,reason_codes,"
                    + "rank_position,create_time) values (curdate(),?,'topic',901,9.5,'personal_interest',1,now())", member);
        }
    }

    private List<String> reasons(List<com.chengyinhub.business.domain.vo.RecommendationItemVO> items) {
        List<String> out = new ArrayList<>();
        for (com.chengyinhub.business.domain.vo.RecommendationItemVO item : items) out.add(item.getReasonCodes());
        return out;
    }

    @Test
    void switchingOffDeletesProfileAndScoresAndServesTheGeneralListOnly() {
        seedProfilesAndScores();
        AnalyticsPreferenceServiceImpl prefs = wired(false, true);
        assertEquals(List.of("personal_interest"),
                reasons(recommendations(prefs).listForMember(OFF, "topic", 10, LoginAppUser.CHANNEL_MINI_PROGRAM)),
                "前置:还没关时是个人推荐");

        prefs.set(OFF, false);

        assertEquals(0, rows("member_interest_profile", OFF), "关掉时画像删除");
        assertEquals(0, rows("recommendation_score_daily", OFF), "关掉时推荐分删除");
        for (String channel : new String[] {LoginAppUser.CHANNEL_MINI_PROGRAM, LoginAppUser.CHANNEL_IOS_APP}) {
            assertEquals(List.of("cold_start", "cold_start"),
                    reasons(recommendations(prefs).listForMember(OFF, "topic", 10, channel)), "只给通用列表:" + channel);
        }
        assertEquals(1, rows("member_interest_profile", ON), "另一会员的画像不动");
        assertEquals(1, rows("recommendation_score_daily", ON), "另一会员的推荐分不动");
        assertEquals(List.of("personal_interest"),
                reasons(recommendations(prefs).listForMember(ON, "topic", 10, LoginAppUser.CHANNEL_MINI_PROGRAM)));
    }

    /** 画像一人一份、不分端:在 iPhone App 里关掉,小程序里的画像与个人推荐也一起没有了(本人的选择在所有端生效)。 */
    @Test
    void switchingOffInTheAppAlsoRemovesTheProfileAndThePersonalListInTheMiniProgram() {
        seedProfilesAndScores();
        AnalyticsPreferenceServiceImpl prefs = wired(false, true);
        assertEquals(List.of("personal_interest"),
                reasons(recommendations(prefs).listForMember(ON, "topic", 10, LoginAppUser.CHANNEL_MINI_PROGRAM)),
                "前置:小程序里有个人推荐");

        // 从 App 的 /api/privacy/analytics/set 关掉(设置与渠道无关,写的是这个人的唯一一行)。
        com.chengyinhub.web.controller.api.ApiPrivacyAnalyticsController app =
                new com.chengyinhub.web.controller.api.ApiPrivacyAnalyticsController(prefs) {
                    @Override
                    public Long getAppUserId() {
                        return ON;
                    }

                    @Override
                    public LoginAppUser getLoginAppUser() {
                        LoginAppUser session = new LoginAppUser();
                        session.setLoginChannel(LoginAppUser.CHANNEL_IOS_APP);
                        return session;
                    }
                };
        assertEquals(200, app.set(java.util.Map.of("enabled", false)).get("code"));

        assertEquals(0, rows("member_interest_profile", ON), "小程序攒下的画像也删除");
        assertEquals(0, rows("recommendation_score_daily", ON));
        assertEquals(List.of("cold_start", "cold_start"),
                reasons(recommendations(prefs).listForMember(ON, "topic", 10, LoginAppUser.CHANNEL_MINI_PROGRAM)),
                "小程序里也只剩通用列表");
        assertEquals(false, prefs.state(ON, LoginAppUser.CHANNEL_MINI_PROGRAM).enabled());
    }

    @Test
    void someoneWhoNeverChoseGetsTheGeneralListInTheAppAndThePersonalOneInTheMiniProgram() {
        seedProfilesAndScores();
        AnalyticsPreferenceServiceImpl prefs = wired(false, true);
        assertEquals(List.of("cold_start", "cold_start"),
                reasons(recommendations(prefs).listForMember(ON, "topic", 10, LoginAppUser.CHANNEL_IOS_APP)));
        assertEquals(List.of("cold_start", "cold_start"),
                reasons(recommendations(prefs).listForMember(ON, "topic", 10, IAnalyticsPreferenceService.CHANNEL_UNREADABLE)));
        assertEquals(List.of("personal_interest"),
                reasons(recommendations(prefs).listForMember(ON, "topic", 10, LoginAppUser.CHANNEL_MINI_PROGRAM)));
        assertEquals(1, rows("member_interest_profile", ON), "只是不读,没有选择就不删");
    }

    @Test
    void ifTheCleanupFailsTheWholeSwitchOffFailsAndNothingChanges() {
        seedProfilesAndScores();
        AnalyticsPreferenceServiceImpl target = wired(false, true);
        org.springframework.aop.framework.ProxyFactory proxy = new org.springframework.aop.framework.ProxyFactory(target);
        proxy.addAdvice(new org.springframework.transaction.interceptor.TransactionInterceptor(
                (org.springframework.transaction.TransactionManager) new DataSourceTransactionManager(dataSource),
                new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()));
        IAnalyticsPreferenceService prefs = (IAnalyticsPreferenceService) proxy.getProxy();

        db.execute("rename table recommendation_score_daily to recommendation_score_daily_gone");
        try {
            assertThrows(IllegalStateException.class, () -> prefs.set(OFF, false));
        } finally {
            db.execute("rename table recommendation_score_daily_gone to recommendation_score_daily");
        }
        assertEquals(0, db.queryForObject("select count(*) from member_analytics_preference where member_id=?",
                Integer.class, OFF), "开关没有写成「关」");
        assertEquals(1, rows("member_interest_profile", OFF), "画像删除随整次回滚");
        assertEquals(1, rows("recommendation_score_daily", OFF));

        assertEquals(Boolean.FALSE, prefs.set(OFF, false).enabled(), "表回来后正常关掉");
        assertEquals(0, rows("member_interest_profile", OFF));
        assertEquals(0, rows("recommendation_score_daily", OFF));
    }

    @Test
    void theDailyJobSkipsProfilesOfMembersWhoSwitchedOff() {
        seedProfilesAndScores();
        // 与关掉同时写进来的画像:开关已是「关」,但画像行还在。
        db.update("insert into member_analytics_preference(member_id,enabled,changed_at) values (?,0,now(3))", OFF);
        List<Long> active = new ArrayList<>();
        for (com.chengyinhub.business.domain.MemberInterestProfile profile
                : scoreMapper.selectActiveInterestProfiles(new Date(0), 0L, 100)) {
            active.add(profile.getMemberId());
        }
        assertEquals(List.of(ON), active, "关掉的会员不进每日作业;没选过与打开的照常");
        db.update("insert into member_analytics_preference(member_id,enabled,changed_at) values (?,1,now(3))", ON);
        assertEquals(1, scoreMapper.selectActiveInterestProfiles(new Date(0), 0L, 100).size());
    }

    private int count(long member) {
        return db.queryForObject("select count(*) from biz_event_log where member_id=?", Integer.class, member);
    }

    private static AnalyticsBatchDTO batch(String prefix, int size, Date occurredAt) {
        AnalyticsBatchDTO request = new AnalyticsBatchDTO();
        List<AnalyticsEventDTO> items = new ArrayList<>();
        for (int i = 0; i < size; i++) items.add(event(prefix + "-" + i, occurredAt));
        request.setEvents(items);
        return request;
    }

    private static AnalyticsEventDTO event(String key, Date occurredAt) {
        AnalyticsEventDTO item = new AnalyticsEventDTO();
        item.setEventName("content_view");
        item.setIdempotencyKey(key);
        item.setSource("ios_app");
        item.setOccurredAt(occurredAt);
        return item;
    }
}
