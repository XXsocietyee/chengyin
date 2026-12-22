package com.chengyinhub.business.task;

import com.chengyinhub.business.service.IDataRetentionService;
import com.chengyinhub.business.service.impl.AlarmService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** be-platform L09:app_diagnostic_report 走既有留存任务,默认 90 天,<=0 跳过,失败不吞。 */
class DataRetentionDiagnosticsStepTest {

    private static DataRetentionCleanupTask task(IDataRetentionService service) {
        DataRetentionCleanupTask task = new DataRetentionCleanupTask();
        ReflectionTestUtils.setField(task, "dataRetentionService", service);
        ReflectionTestUtils.setField(task, "alarmService", mock(AlarmService.class));
        ReflectionTestUtils.setField(task, "batchSize", 1000);
        ReflectionTestUtils.setField(task, "maxBatches", 500);
        return task;
    }

    @Test
    void defaultRetentionIs90Days() {
        IDataRetentionService service = mock(IDataRetentionService.class);
        long before = System.currentTimeMillis();
        task(service).run();
        ArgumentCaptor<Date> cutoff = ArgumentCaptor.forClass(Date.class);
        verify(service).cleanAppDiagnostics(cutoff.capture(), eq(1000), eq(500));
        assertEquals(90, (before - cutoff.getValue().getTime() + 60_000L) / (24L * 60 * 60 * 1000));
    }

    @Test
    void nonPositiveDaysSkipsTheStep() {
        IDataRetentionService service = mock(IDataRetentionService.class);
        DataRetentionCleanupTask task = task(service);
        ReflectionTestUtils.setField(task, "diagnosticsDays", 0);
        task.run();
        verify(service, never()).cleanAppDiagnostics(any(), anyInt(), anyInt());
    }

    @Test
    void failureIsReportedAndOtherStepsStillRun() {
        IDataRetentionService service = mock(IDataRetentionService.class);
        when(service.cleanAppDiagnostics(any(), anyInt(), anyInt())).thenThrow(new IllegalStateException("x"));
        IllegalStateException thrown = assertThrows(IllegalStateException.class, task(service)::run);
        assertTrue(thrown.getMessage().contains("app_diagnostic_report"));
        verify(service).cleanBizEventLogs(any(), anyInt(), anyInt());
        verify(service).cleanMetricsSnapshots(any(), anyInt(), anyInt());
    }
}
