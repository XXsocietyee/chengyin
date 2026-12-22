package com.chengyinhub.business.service.impl;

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
        when(prefs.selectByMemberIdForUpdate(1001L)).thenReturn(row(false, new Date()));
        Fixture f = new Fixture(new AnalyticsPreferenceServiceImpl(prefs, true));

        assertEquals(2, f.service.recordBatch(1001L, batch(event("a", new Date()), event("b", null))));
        verifyNoInteractions(f.events, f.recommendation);
    }

    @Test
    void missingSwitchServiceOrUnreadableSwitchDropsInsteadOfStoring() {
        Fixture noService = new Fixture(null);
        assertEquals(1, noService.service.recordBatch(1001L, batch(event("a", new Date()))));
        verifyNoInteractions(noService.events);

        MemberAnalyticsPreferenceMapper broken = mock(MemberAnalyticsPreferenceMapper.class);
        when(broken.selectByMemberIdForUpdate(anyLong())).thenThrow(new IllegalStateException("db down"));
        when(broken.selectByMemberId(anyLong())).thenThrow(new IllegalStateException("db down"));
        AnalyticsPreferenceServiceImpl prefs = new AnalyticsPreferenceServiceImpl(broken, true);
        assertTrue(prefs.gate(1001L, true).dropAll());
        assertTrue(prefs.gate(1001L, false).dropAll());
        Fixture f = new Fixture(prefs);
        assertEquals(1, f.service.recordBatch(1001L, batch(event("a", new Date()))));
        verifyNoInteractions(f.events);
        assertThrows(IllegalStateException.class, () -> prefs.state(1001L), "读失败不能冒充缺省值");
    }

    @Test
    void afterSwitchingBackOnOnlyEventsFromThatMomentOnAreKept() {
        long now = System.currentTimeMillis();
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        when(prefs.selectByMemberIdForUpdate(1001L)).thenReturn(row(true, new Date(now - 3600_000L)));
        Fixture f = new Fixture(new AnalyticsPreferenceServiceImpl(prefs, true));
        when(f.events.insertBizEventLog(any(BizEventLog.class))).thenReturn(1);

        int accepted = f.service.recordBatch(1001L, batch(
                event("queued-while-off", new Date(now - 2 * 3600_000L)),
                event("after", new Date(now - 60_000L))));

        assertEquals(2, accepted);
        verify(f.events, times(1)).insertBizEventLog(org.mockito.ArgumentMatchers.argThat(
                e -> "after".equals(e.getIdempotencyKey())));
        verify(f.events, never()).insertBizEventLog(org.mockito.ArgumentMatchers.argThat(
                e -> "queued-while-off".equals(e.getIdempotencyKey())));
    }

    @Test
    void defaultComesFromOneConfigValue() {
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        assertFalse(new AnalyticsPreferenceServiceImpl(prefs, true).gate(1001L, true).dropAll());
        assertTrue(new AnalyticsPreferenceServiceImpl(prefs, true).state(1001L).enabled());
        assertTrue(new AnalyticsPreferenceServiceImpl(prefs, false).gate(1001L, true).dropAll());
        assertFalse(new AnalyticsPreferenceServiceImpl(prefs, false).state(1001L).enabled());
        assertEquals("DEFAULT", new AnalyticsPreferenceServiceImpl(prefs, false).state(1001L).source());
        assertTrue(new AnalyticsPreferenceServiceImpl(prefs, true).gate(null, true).dropAll(), "没有会员 id 不落库");
    }

    @Test
    void setWritesOnlyTheCallerAndReportsFailure() {
        MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
        Date at = new Date();
        when(prefs.selectByMemberId(1001L)).thenReturn(row(false, at));
        IAnalyticsPreferenceService.State state = new AnalyticsPreferenceServiceImpl(prefs, true).set(1001L, false);
        assertFalse(state.enabled());
        assertEquals("MEMBER", state.source());
        assertEquals(at, state.changedAt());
        verify(prefs).upsert(org.mockito.ArgumentMatchers.eq(1001L), org.mockito.ArgumentMatchers.eq(false), any(Date.class));

        MemberAnalyticsPreferenceMapper broken = mock(MemberAnalyticsPreferenceMapper.class);
        when(broken.upsert(anyLong(), org.mockito.ArgumentMatchers.anyBoolean(), any())).thenThrow(new IllegalStateException());
        assertThrows(IllegalStateException.class, () -> new AnalyticsPreferenceServiceImpl(broken, true).set(1001L, false));
    }

    @Test
    void serverSideBrowseRecordIsUsageDataToo() {
        com.chengyinhub.business.mapper.TmsBrowseRecordMapper browse = mock(com.chengyinhub.business.mapper.TmsBrowseRecordMapper.class);
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        when(prefs.gate(1001L, false)).thenReturn(IAnalyticsPreferenceService.Gate.DROP_ALL);
        when(prefs.gate(1002L, false)).thenReturn(IAnalyticsPreferenceService.Gate.KEEP_ALL);
        TmsBrowseRecordServiceImpl service = new TmsBrowseRecordServiceImpl();
        ReflectionTestUtils.setField(service, "tmsBrowseRecordMapper", browse);
        ReflectionTestUtils.setField(service, "analyticsPreferenceService", prefs);

        com.chengyinhub.business.domain.TmsBrowseRecord off = new com.chengyinhub.business.domain.TmsBrowseRecord();
        off.setMemberId(1001L);
        assertEquals(0, service.insertTmsBrowseRecord(off));
        verify(browse, never()).insertTmsBrowseRecord(off);

        com.chengyinhub.business.domain.TmsBrowseRecord on = new com.chengyinhub.business.domain.TmsBrowseRecord();
        on.setMemberId(1002L);
        when(browse.insertTmsBrowseRecord(on)).thenReturn(1);
        assertEquals(1, service.insertTmsBrowseRecord(on));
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
