package com.chengyinhub.web.task;

import com.chengyinhub.business.service.ILocalLegendService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class LocalLegendTaskTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 19);

    @Test
    void flagOffIsANoOp() {
        ILocalLegendService service = mock(ILocalLegendService.class);
        when(service.isEnabled()).thenReturn(false);
        LocalLegendTask task = new LocalLegendTask();
        ReflectionTestUtils.setField(task, "legendService", service);

        task.run();

        verify(service, never()).today();
        verify(service, never()).candidatePlaces(anyString(), org.mockito.ArgumentMatchers.any(), anyLong(), anyInt());
        verify(service, never()).recomputePlace(anyString(), anyLong(), org.mockito.ArgumentMatchers.any());
    }

    @Test
    void pagesCandidatesPerTypeAndOneFailureDoesNotStopOthers() {
        ILocalLegendService service = mock(ILocalLegendService.class);
        when(service.isEnabled()).thenReturn(true);
        when(service.today()).thenReturn(TODAY);
        List<Long> fullBatch = new ArrayList<>();
        for (long i = 1; i <= LocalLegendTask.BATCH; i++) fullBatch.add(i);
        when(service.candidatePlaces("STATION", TODAY, 0L, LocalLegendTask.BATCH)).thenReturn(fullBatch);
        when(service.candidatePlaces("STATION", TODAY, (long) LocalLegendTask.BATCH, LocalLegendTask.BATCH))
                .thenReturn(Arrays.asList(1000L, 1001L));
        when(service.candidatePlaces("MERCHANT", TODAY, 0L, LocalLegendTask.BATCH))
                .thenReturn(Collections.singletonList(70L));
        doThrow(new RuntimeException("boom")).when(service).recomputePlace("STATION", 5L, TODAY);
        LocalLegendTask task = new LocalLegendTask();
        ReflectionTestUtils.setField(task, "legendService", service);

        task.run();

        verify(service).recomputePlace("STATION", 1001L, TODAY);
        verify(service).recomputePlace("MERCHANT", 70L, TODAY);
        verify(service, times(LocalLegendTask.BATCH + 2)).recomputePlace(eq("STATION"), anyLong(), eq(TODAY));
        verify(service, never()).candidatePlaces("STATION", TODAY, 1001L, LocalLegendTask.BATCH);
    }
}
