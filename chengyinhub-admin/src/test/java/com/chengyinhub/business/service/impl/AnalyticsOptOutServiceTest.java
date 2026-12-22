package com.chengyinhub.business.service.impl;

import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.business.domain.BizEventLog;
import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import com.chengyinhub.business.domain.dto.AnalyticsBatchDTO;
import com.chengyinhub.business.domain.dto.AnalyticsEventDTO;
import com.chengyinhub.business.mapper.BizEventLogMapper;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.business.service.IRecommendationService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 使用数据开关：写库前丢弃、读失败丢弃、缺省值只认一个配置。 */
class AnalyticsOptOutServiceTest {

    @Test
    void switchedOffMemberHasNothingWrittenAndNoProfileSideEffect() {
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        when(prefs.selectByMemberId(1001L)).thenReturn(row(false, new Date()));
        Fixture f = new Fixture(new AnalyticsPreferenceServiceImpl(prefs, false, true));

        assertEquals(2, f.service.recordBatch(1001L, batch(event("a", new Date()), event("b", null)), LoginAppUser.CHANNEL_MINI_PROGRAM));
        verifyNoInteractions(f.events, f.recommendation);
    }

    /** r17-L04:接口走的是逐条落库这条路,开关在这里同样生效;丢弃的返回 null(已确认),不进拒收名单。 */
    @Test
    void perEventPathHonoursTheSwitchToo() {
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        when(prefs.selectByMemberId(1001L)).thenReturn(row(false, new Date()));
        Fixture off = new Fixture(new AnalyticsPreferenceServiceImpl(prefs, false, true));
        assertEquals(java.util.Arrays.asList(null, null), off.service.recordEach(1001L,
                batch(event("a", new Date()), event("b", null)).getEvents(), LoginAppUser.CHANNEL_MINI_PROGRAM));
        verifyNoInteractions(off.events, off.recommendation);

        // 从没选过:App 会话缺省不采集,小程序会话照旧采集。
        Fixture unset = new Fixture(new AnalyticsPreferenceServiceImpl(mock(MemberAnalyticsPreferenceMapper.class), false, true));
        when(unset.events.insertBizEventLog(any(BizEventLog.class))).thenReturn(1);
        unset.service.recordEach(1001L, batch(event("app", new Date())).getEvents(), LoginAppUser.CHANNEL_IOS_APP);
        verifyNoInteractions(unset.events);
        unset.service.recordEach(1001L, batch(event("mini", new Date())).getEvents(), LoginAppUser.CHANNEL_MINI_PROGRAM);
        verify(unset.events, times(1)).insertBizEventLog(any(BizEventLog.class));
    }

    @Test
    void missingSwitchServiceOrUnreadableSwitchDropsInsteadOfStoring() {
        Fixture noService = new Fixture(null);
        assertEquals(1, noService.service.recordBatch(1001L, batch(event("a", new Date())), LoginAppUser.CHANNEL_MINI_PROGRAM));
        verifyNoInteractions(noService.events);

        MemberAnalyticsPreferenceMapper broken = mock(MemberAnalyticsPreferenceMapper.class);
        when(broken.selectByMemberId(anyLong())).thenThrow(new IllegalStateException("db down"));
        AnalyticsPreferenceServiceImpl prefs = new AnalyticsPreferenceServiceImpl(broken, false, true);
        assertTrue(prefs.gate(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).dropAll());
        Fixture f = new Fixture(prefs);
        assertEquals(1, f.service.recordBatch(1001L, batch(event("a", new Date())), LoginAppUser.CHANNEL_MINI_PROGRAM));
        verifyNoInteractions(f.events);
        assertThrows(IllegalStateException.class, () -> prefs.state(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM), "读失败不能冒充缺省值");
    }

    @Test
    void afterSwitchingBackOnOnlyEventsFromThatMomentOnAreKept() {
        long now = System.currentTimeMillis();
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        when(prefs.selectByMemberId(1001L)).thenReturn(row(true, new Date(now - 3600_000L)));
        Fixture f = new Fixture(new AnalyticsPreferenceServiceImpl(prefs, false, true));
        when(f.events.insertBizEventLog(any(BizEventLog.class))).thenReturn(1);

        int accepted = f.service.recordBatch(1001L, batch(
                event("queued-while-off", new Date(now - 2 * 3600_000L)),
                event("after", new Date(now - 60_000L))), LoginAppUser.CHANNEL_MINI_PROGRAM);

        assertEquals(2, accepted);
        verify(f.events, times(1)).insertBizEventLog(org.mockito.ArgumentMatchers.argThat(
                e -> "after".equals(e.getIdempotencyKey())));
        verify(f.events, never()).insertBizEventLog(org.mockito.ArgumentMatchers.argThat(
                e -> "queued-while-off".equals(e.getIdempotencyKey())));
    }

    @Test
    void defaultComesFromOneConfigValue() {
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        assertFalse(new AnalyticsPreferenceServiceImpl(prefs, false, true).gate(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).dropAll());
        assertTrue(new AnalyticsPreferenceServiceImpl(prefs, false, true).state(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).enabled());
        assertTrue(new AnalyticsPreferenceServiceImpl(prefs, false, false).gate(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).dropAll());
        assertFalse(new AnalyticsPreferenceServiceImpl(prefs, false, false).state(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).enabled());
        assertEquals("DEFAULT", new AnalyticsPreferenceServiceImpl(prefs, false, false).state(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).source());
        assertTrue(new AnalyticsPreferenceServiceImpl(prefs, false, true).gate(null, LoginAppUser.CHANNEL_MINI_PROGRAM).dropAll(), "没有会员 id 不落库");
    }

    @Test
    void setWritesOnlyTheCallerAndReportsFailure() {
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        Date at = new Date();
        when(prefs.selectByMemberId(1001L)).thenReturn(row(false, at));
        AnalyticsPreferenceServiceImpl service = new AnalyticsPreferenceServiceImpl(prefs, false, true);
        com.chengyinhub.business.mapper.MemberInterestProfileMapper profiles =
                mock(com.chengyinhub.business.mapper.MemberInterestProfileMapper.class);
        com.chengyinhub.business.mapper.RecommendationScoreDailyMapper scores =
                mock(com.chengyinhub.business.mapper.RecommendationScoreDailyMapper.class);
        ReflectionTestUtils.setField(service, "interestProfileMapper", profiles);
        ReflectionTestUtils.setField(service, "recommendationScoreDailyMapper", scores);
        IAnalyticsPreferenceService.State state = service.set(1001L, false);
        assertFalse(state.enabled());
        assertEquals("MEMBER", state.source());
        assertEquals(at, state.changedAt());
        verify(prefs).upsert(org.mockito.ArgumentMatchers.eq(1001L), org.mockito.ArgumentMatchers.eq(false), any(Date.class));
        verify(profiles).eraseByMember(1001L);
        verify(scores).eraseByMember(1001L);

        // 打开不删任何东西。
        service.set(1001L, true);
        verify(profiles, times(1)).eraseByMember(anyLong());
        verify(scores, times(1)).eraseByMember(anyLong());

        // 清理没接上:不能装作已经关掉。
        assertThrows(IllegalStateException.class, () -> new AnalyticsPreferenceServiceImpl(prefs, false, true).set(1001L, false));

        MemberAnalyticsPreferenceMapper broken = mock(MemberAnalyticsPreferenceMapper.class);
        when(broken.upsert(anyLong(), org.mockito.ArgumentMatchers.anyBoolean(), any())).thenThrow(new IllegalStateException());
        assertThrows(IllegalStateException.class, () -> new AnalyticsPreferenceServiceImpl(broken, false, true).set(1001L, false));
    }

    @Test
    void serverSideBrowseRecordIsUsageDataToo() {
        com.chengyinhub.business.mapper.TmsBrowseRecordMapper browse = mock(com.chengyinhub.business.mapper.TmsBrowseRecordMapper.class);
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        when(prefs.gate(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM)).thenReturn(IAnalyticsPreferenceService.Gate.DROP_ALL);
        when(prefs.gate(1002L, LoginAppUser.CHANNEL_MINI_PROGRAM)).thenReturn(IAnalyticsPreferenceService.Gate.KEEP_ALL);
        TmsBrowseRecordServiceImpl service = new TmsBrowseRecordServiceImpl();
        ReflectionTestUtils.setField(service, "tmsBrowseRecordMapper", browse);
        ReflectionTestUtils.setField(service, "analyticsPreferenceService", prefs);

        com.chengyinhub.business.domain.TmsBrowseRecord off = new com.chengyinhub.business.domain.TmsBrowseRecord();
        off.setMemberId(1001L);
        assertEquals(0, service.recordMemberView(off, LoginAppUser.CHANNEL_MINI_PROGRAM));
        verify(browse, never()).insertTmsBrowseRecord(off);

        com.chengyinhub.business.domain.TmsBrowseRecord on = new com.chengyinhub.business.domain.TmsBrowseRecord();
        on.setMemberId(1002L);
        when(browse.insertTmsBrowseRecord(on)).thenReturn(1);
        assertEquals(1, service.recordMemberView(on, LoginAppUser.CHANNEL_MINI_PROGRAM));
    }

    @Test
    void defaultDependsOnTheSessionChannelAndAChoiceAlwaysWins() {
        MemberAnalyticsPreferenceMapper none = mock(MemberAnalyticsPreferenceMapper.class);
        AnalyticsPreferenceServiceImpl prefs = new AnalyticsPreferenceServiceImpl(none, false, true);
        assertTrue(prefs.gate(1001L, LoginAppUser.CHANNEL_IOS_APP).dropAll(), "App:没同意过就不采集");
        assertTrue(prefs.gate(1001L, IAnalyticsPreferenceService.CHANNEL_UNREADABLE).dropAll(), "读不到渠道按 App");
        assertTrue(prefs.gate(1001L, "SOMETHING_NEW").dropAll(), "不认识的渠道按 App");
        assertFalse(prefs.gate(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).dropAll(), "小程序沿用今天的行为");
        assertFalse(prefs.gate(1001L, null).dropAll(), "没有渠道的旧会话按小程序");
        assertFalse(prefs.state(1001L, LoginAppUser.CHANNEL_IOS_APP).enabled());
        assertTrue(prefs.state(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).enabled());

        MemberAnalyticsPreferenceMapper on = mock(MemberAnalyticsPreferenceMapper.class);
        when(on.selectByMemberId(1001L)).thenReturn(row(true, new Date(0)));
        assertFalse(new AnalyticsPreferenceServiceImpl(on, false, false).gate(1001L, LoginAppUser.CHANNEL_IOS_APP).dropAll(),
                "本人打开过:App 里也采集");
        MemberAnalyticsPreferenceMapper off = mock(MemberAnalyticsPreferenceMapper.class);
        when(off.selectByMemberId(1001L)).thenReturn(row(false, new Date(0)));
        assertTrue(new AnalyticsPreferenceServiceImpl(off, true, true).gate(1001L, LoginAppUser.CHANNEL_MINI_PROGRAM).dropAll(),
                "本人关掉过:小程序里也不采集");
    }

    private static MemberAnalyticsPreference row(boolean enabled, Date changedAt) {
        MemberAnalyticsPreference row = new MemberAnalyticsPreference();
        row.setMemberId(1001L);
        row.setEnabled(enabled);
        row.setChangedAt(changedAt);
        return row;
    }

    private static AnalyticsBatchDTO batch(AnalyticsEventDTO... events) {
        AnalyticsBatchDTO batch = new AnalyticsBatchDTO();
        batch.setEvents(Arrays.asList(events));
        return batch;
    }

    private static AnalyticsEventDTO event(String key, Date occurredAt) {
        AnalyticsEventDTO event = new AnalyticsEventDTO();
        event.setEventName("content_view");
        event.setIdempotencyKey(key);
        event.setOccurredAt(occurredAt);
        return event;
    }

    private static class Fixture {
        final BizEventLogMapper events = mock(BizEventLogMapper.class);
        final IRecommendationService recommendation = mock(IRecommendationService.class);
        final AnalyticsEventServiceImpl service = new AnalyticsEventServiceImpl();

        Fixture(IAnalyticsPreferenceService prefs) {
            ReflectionTestUtils.setField(service, "bizEventLogMapper", events);
            ReflectionTestUtils.setField(service, "recommendationService", recommendation);
            ReflectionTestUtils.setField(service, "analyticsPreferenceService", prefs);
        }
    }
}
