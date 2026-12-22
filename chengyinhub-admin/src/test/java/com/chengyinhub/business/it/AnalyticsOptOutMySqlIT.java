package com.chengyinhub.business.it;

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

    @BeforeAll
    void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8.0."), "必须使用 MySQL 8.0,实际 " + version);
        P0AcceptanceSchema.baseTables(db, "biz_event_log");
        // 与 migration_community_post_platform_20260909.sql 中的列定义同文(该文件其余部分依赖社区全套表)。
        db.execute("ALTER TABLE biz_event_log ADD COLUMN actor_scope VARCHAR(96) NOT NULL DEFAULT 'ANONYMOUS' AFTER idempotency_key");
        P0AcceptanceSchema.migrations(dataSource, "migration_20261222_analytics_opt_out.sql");
        // 迁移可重复执行。
        P0AcceptanceSchema.migrations(dataSource, "migration_20261222_analytics_opt_out.sql");
        SqlSessionTemplate sql = P0AcceptanceSchema.sql(dataSource, "BizEventLogMapper", "MemberAnalyticsPreferenceMapper");
        preferenceMapper = sql.getMapper(MemberAnalyticsPreferenceMapper.class);
        eventMapper = sql.getMapper(BizEventLogMapper.class);
    }

    @AfterAll
    void stop() {
        P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void wipe() {
        db.execute("delete from biz_event_log");
        db.execute("delete from member_analytics_preference");
        recommendation = mock(IRecommendationService.class);
    }

    private AnalyticsPreferenceServiceImpl preferences(boolean defaultEnabled) {
        return new AnalyticsPreferenceServiceImpl(preferenceMapper, defaultEnabled);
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

        assertEquals(3, service.recordBatch(OFF, batch("off", 3, null)), "丢弃的事件照常计入 accepted");
        assertEquals(2, service.recordBatch(ON, batch("on", 2, null)));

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

        assertEquals(3, service.recordBatch(OFF, request));
        assertEquals(List.of("after-on", "server-time"), db.queryForList(
                "select idempotency_key from biz_event_log where member_id=? order by idempotency_key", String.class, OFF));
    }

    @Test
    void unreadableSwitchDropsInsteadOfStoring() {
        AnalyticsEventServiceImpl service = events(preferences(true));
        db.execute("rename table member_analytics_preference to member_analytics_preference_gone");
        try {
            assertEquals(2, service.recordBatch(ON, batch("unreadable", 2, null)));
            assertEquals(0, count(ON), "读不到开关时一条都不能落库");
        } finally {
            db.execute("rename table member_analytics_preference_gone to member_analytics_preference");
        }
        assertEquals(1, service.recordBatch(ON, batch("readable-again", 1, null)));
        assertEquals(1, count(ON));
    }

    @Test
    void defaultIsOneConfigValueAndMemberChoiceWins() {
        assertEquals(1, events(preferences(true)).recordBatch(ON, batch("default-on", 1, null)));
        assertEquals(1, count(ON), "缺省开 = 今天的行为");
        assertEquals(1, events(preferences(false)).recordBatch(OFF, batch("default-off", 1, null)));
        assertEquals(0, count(OFF), "缺省值配置为关时，从未设置的会员不采集");

        AnalyticsPreferenceServiceImpl defaultOff = preferences(false);
        defaultOff.set(OFF, true);
        assertEquals(1, events(defaultOff).recordBatch(OFF, batch("chosen-on", 1, null)));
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
            int accepted = service.recordBatch(busy, batch("open-batch", 2, null));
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
        assertEquals(1, service.recordBatch(quitter, batch("after-off", 1, null)));
        assertEquals(0, count(quitter), "关掉之后的批次照样丢弃");
    }

    @Test
    void stateRecordsTheMomentOfARealChangeOnly() {
        AnalyticsPreferenceServiceImpl prefs = preferences(true);
        IAnalyticsPreferenceService.State never = prefs.state(OFF);
        assertEquals("DEFAULT", never.source());
        assertTrue(never.enabled());
        assertEquals(null, never.changedAt());

        IAnalyticsPreferenceService.State off = prefs.set(OFF, false);
        assertEquals("MEMBER", off.source());
        assertEquals(Boolean.FALSE, off.enabled());
        db.update("update member_analytics_preference set changed_at = changed_at - interval 1 day where member_id=?", OFF);
        Date backdated = prefs.state(OFF).changedAt();
        assertEquals(backdated, prefs.set(OFF, false).changedAt(), "同值重复设置不改 changed_at");
        assertTrue(prefs.set(OFF, true).changedAt().after(backdated), "真正切换才更新 changed_at");
        assertEquals(0, db.queryForObject("select count(*) from member_analytics_preference where member_id=?",
                Integer.class, ON), "设置只写本人一行");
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
