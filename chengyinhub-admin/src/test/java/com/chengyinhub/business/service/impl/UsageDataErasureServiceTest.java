package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import com.chengyinhub.business.mapper.BizEventLogMapper;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.mapper.MemberInterestProfileMapper;
import com.chengyinhub.business.mapper.RecommendationScoreDailyMapper;
import com.chengyinhub.business.mapper.TmsBrowseRecordMapper;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.support.UsageDataReadGuard;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Date;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 关掉使用数据时清除已存记录（默认关）与选择历史：开关、分批、重复、续删、合并账号。 */
class UsageDataErasureServiceTest {
    private static final long ME = 1001L;
    private static final long OTHER = 1002L;

    private final MemberAnalyticsPreferenceMapper prefs = mock(MemberAnalyticsPreferenceMapper.class);
    private final BizEventLogMapper events = mock(BizEventLogMapper.class);
    private final TmsBrowseRecordMapper browses = mock(TmsBrowseRecordMapper.class);
    private final IConsentRecordService history = mock(IConsentRecordService.class);

    @AfterEach
    void guardOff() {
        UsageDataReadGuard.configure(false);
    }

    private UsageDataErasureService erasure(boolean enabled) {
        return new UsageDataErasureService(enabled, prefs, events, browses, null);
    }

    private AnalyticsPreferenceServiceImpl service(boolean erase) {
        AnalyticsPreferenceServiceImpl service = new AnalyticsPreferenceServiceImpl(prefs, false, true);
        ReflectionTestUtils.setField(service, "interestProfileMapper", mock(MemberInterestProfileMapper.class));
        ReflectionTestUtils.setField(service, "recommendationScoreDailyMapper", mock(RecommendationScoreDailyMapper.class));
        ReflectionTestUtils.setField(service, "consentRecordService", history);
        ReflectionTestUtils.setField(service, "usageDataErasure", erasure(erase));
        return service;
    }

    private static MemberAnalyticsPreference row(long member, boolean enabled, Date changedAt) {
        MemberAnalyticsPreference row = new MemberAnalyticsPreference();
        row.setMemberId(member);
        row.setEnabled(enabled);
        row.setChangedAt(changedAt);
        return row;
    }

    @Test
    void withTheSwitchOffNothingChanges() {
        UsageDataErasureService off = erasure(false);
        assertFalse(UsageDataReadGuard.active(), "读者 SQL 与今天一样");
        off.requestErasure(ME, new Date());
        assertTrue(off.drain(ME));
        assertEquals(0, off.drainPending());
        verifyNoInteractions(prefs, events, browses);

        when(prefs.selectByMemberIdForUpdate(ME)).thenReturn(row(ME, true, new Date(0)));
        when(prefs.updateChoice(eq(ME), eq(false), any())).thenReturn(1);
        service(false).set(ME, false);
        verify(prefs, never()).markEventErasure(anyLong(), any());
        verifyNoInteractions(events, browses);

        UsageDataErasureJob job = new UsageDataErasureJob(off);
        job.drainPending();
        verify(prefs, never()).selectPendingEventErasures(anyInt());
    }

    @Test
    void aRealChangeToOffMarksOnlyThisPerson() {
        when(prefs.selectByMemberIdForUpdate(ME)).thenReturn(row(ME, true, new Date(0)));
        when(prefs.updateChoice(eq(ME), eq(false), any())).thenReturn(1);
        when(prefs.markEventErasure(eq(ME), any())).thenReturn(1);
        AnalyticsPreferenceServiceImpl service = service(true);
        assertTrue(UsageDataReadGuard.active());

        service.set(ME, false);

        verify(prefs).markEventErasure(eq(ME), any(Date.class));
        verify(prefs, never()).markEventErasure(eq(OTHER), any());
        verify(history).record(eq(ME), eq("usage_data"), eq("1"), eq("privacy_settings"), eq("REVOKE"),
                org.mockito.ArgumentMatchers.startsWith("usage-data-"), isNull());
    }

    @Test
    void theSameValueAgainIsHarmless() {
        when(prefs.selectByMemberIdForUpdate(ME)).thenReturn(row(ME, false, new Date(0)));
        AnalyticsPreferenceServiceImpl service = service(true);

        service.set(ME, false);
        service.set(ME, false);

        verify(prefs, never()).updateChoice(anyLong(), anyBoolean(), any());
        verify(prefs, never()).markEventErasure(anyLong(), any());
        verifyNoInteractions(history);
    }

    @Test
    void switchingOnNeverMarksAndARowFromAConcurrentFirstChoiceIsCompared() {
        when(prefs.selectByMemberIdForUpdate(ME)).thenReturn(null, row(ME, true, new Date(0)));
        when(prefs.insertChoice(eq(ME), eq(true), any())).thenThrow(new DuplicateKeyException("same member, same moment"));
        AnalyticsPreferenceServiceImpl service = service(true);

        assertTrue(service.set(ME, true).source() != null);

        verify(prefs, never()).updateChoice(anyLong(), anyBoolean(), any());
        verify(prefs, never()).markEventErasure(anyLong(), any());
        verifyNoInteractions(history);
    }

    @Test
    void aFirstChoiceIsARealChangeAndHistoryFailureFailsTheWholeCall() {
        when(prefs.insertChoice(eq(ME), eq(true), any())).thenReturn(1);
        service(true).set(ME, true);
        verify(history).record(eq(ME), eq("usage_data"), eq("1"), eq("privacy_settings"), eq("AGREE"), anyString(), isNull());

        when(history.record(anyLong(), anyString(), anyString(), anyString(), anyString(), anyString(), any()))
                .thenThrow(new IllegalStateException("consent table down"));
        when(prefs.insertChoice(eq(OTHER), eq(false), any())).thenReturn(1);
        assertThrows(IllegalStateException.class, () -> service(true).set(OTHER, false), "历史写不进去,开关不算保存");
    }

    @Test
    void drainDeletesInBoundedBatchesThenClears() {
        Date before = new Date();
        when(prefs.selectEventErasureBefore(ME)).thenReturn(before, before, before, null);
        when(events.eraseByMemberBefore(ME, before, UsageDataErasureService.BATCH))
                .thenReturn(UsageDataErasureService.BATCH, UsageDataErasureService.BATCH, 3);
        when(browses.eraseByMemberBefore(ME, before, UsageDataErasureService.BATCH))
                .thenReturn(UsageDataErasureService.BATCH, 10, 0);
        when(prefs.clearEventErasure(ME, before)).thenReturn(1);

        assertTrue(erasure(true).drain(ME));

        verify(events, times(3)).eraseByMemberBefore(ME, before, UsageDataErasureService.BATCH);
        verify(prefs, times(1)).clearEventErasure(ME, before);
        verify(events, never()).eraseByMember(anyLong());
    }

    @Test
    void switchingOffAgainDuringDeletionMovesTheCutoffAndOnlyThatOneIsCleared() {
        Date first = new Date(1_000_000L);
        Date second = new Date(2_000_000L);
        when(prefs.selectEventErasureBefore(ME)).thenReturn(first, second, null);
        when(prefs.clearEventErasure(ME, first)).thenReturn(0);
        when(prefs.clearEventErasure(ME, second)).thenReturn(1);

        assertTrue(erasure(true).drain(ME));

        verify(events).eraseByMemberBefore(ME, first, UsageDataErasureService.BATCH);
        verify(events).eraseByMemberBefore(ME, second, UsageDataErasureService.BATCH);
    }

    @Test
    void aFailedDeletionStaysPendingForTheRepeatableStep() {
        Date before = new Date();
        when(prefs.selectPendingEventErasures(UsageDataErasureService.PENDING_PAGE)).thenReturn(List.of(ME, OTHER));
        when(prefs.selectEventErasureBefore(ME)).thenReturn(before);
        when(events.eraseByMemberBefore(eq(ME), any(), anyInt())).thenThrow(new IllegalStateException("lock wait"));
        when(prefs.selectEventErasureBefore(OTHER)).thenReturn(before, (Date) null);
        when(prefs.clearEventErasure(OTHER, before)).thenReturn(1);

        assertEquals(1, erasure(true).drainPending(), "一个人失败不挡其他人");
        verify(prefs, never()).clearEventErasure(eq(ME), any());
    }

    @Test
    void joiningWithOffWinningMarksBothAccountsUnderTheSwitch() {
        Date offAt = new Date(5_000L);
        when(prefs.selectByMemberId(OTHER)).thenReturn(row(OTHER, false, offAt));
        when(prefs.selectByMemberId(ME)).thenReturn(row(ME, true, new Date(1_000L)));
        when(prefs.markEventErasure(anyLong(), any())).thenReturn(1);

        service(true).moveChoice(OTHER, ME);

        verify(prefs).writeChoice(ME, false, offAt);
        verify(prefs).markEventErasure(eq(ME), any(Date.class));
        verify(prefs).markEventErasure(eq(OTHER), any(Date.class));
        verify(prefs, never()).deleteByMemberId(OTHER);
        verify(history).record(eq(ME), eq("usage_data"), eq("1"), eq("account_link"), eq("REVOKE"), anyString(), isNull());
    }

    @Test
    void joiningWithTheSwitchOffBehavesAsToday() {
        when(prefs.selectByMemberId(OTHER)).thenReturn(row(OTHER, false, new Date(5_000L)));
        when(prefs.selectByMemberId(ME)).thenReturn(row(ME, false, new Date(1_000L)));

        service(false).moveChoice(OTHER, ME);

        verify(prefs).deleteByMemberId(OTHER);
        verify(prefs, never()).markEventErasure(anyLong(), any());
        verifyNoInteractions(history, events, browses);
    }

    @Test
    void joiningWhenBothStayOnDeletesNothing() {
        when(prefs.selectByMemberId(OTHER)).thenReturn(row(OTHER, true, new Date(5_000L)));
        when(prefs.selectByMemberId(ME)).thenReturn(row(ME, true, new Date(1_000L)));

        service(true).moveChoice(OTHER, ME);

        verify(prefs, never()).markEventErasure(anyLong(), any());
        verify(prefs).deleteByMemberId(OTHER);
        verifyNoInteractions(history);
    }

    /** consent_record 只追加：没有任何 mapper 删改它，注销后选择历史因此保留。 */
    @Test
    void noMapperDeletesOrUpdatesConsentRecords() throws IOException {
        Path root = Files.isDirectory(Path.of("chengyinhub-system")) ? Path.of("") : Path.of("..");
        Pattern write = Pattern.compile("(?is)\\b(delete\\s+from|update)\\s+`?consent_record`?\\b");
        try (Stream<Path> files = Files.walk(root.resolve("chengyinhub-system/src/main/resources/mapper"))) {
            List<Path> offenders = files.filter(p -> p.toString().endsWith(".xml"))
                    .filter(p -> {
                        try {
                            return write.matcher(Files.readString(p)).find();
                        } catch (IOException e) {
                            throw new IllegalStateException(e);
                        }
                    }).toList();
            assertEquals(List.of(), offenders);
        }
    }
}
