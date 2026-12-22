package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IAdvancedGameRuntimeService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * r17 L23 自检 P1:倒计时到 0 时来读状态,服务端还在 5 秒收件宽限内。
 * 这一读必须等完宽限、带回超时结果;否则只查一次的客户端(线上旧版)永远停在「剩余 0 秒」。
 */
class ApiAdvancedPlayDeadlineGraceTest {

    private IAdvancedGameRuntimeService runtimeService;
    private ApiAdvancedPlayController controller;
    private final List<Long> slept = new ArrayList<>();

    @BeforeEach
    void setUp() {
        runtimeService = mock(IAdvancedGameRuntimeService.class);
        controller = new ApiAdvancedPlayController() {
            @Override
            public Long getAppUserId() { return 7L; }
        };
        ReflectionTestUtils.setField(controller, "runtimeService", runtimeService);
        controller.graceSleeper = slept::add;
    }

    private static Map<String, Object> view(String status, long deadline, long now) {
        Map<String, Object> v = new HashMap<>();
        v.put("status", status);
        v.put("deadlineAt", deadline);
        v.put("serverNow", now);
        return v;
    }

    @Test
    void readAtZeroInsideGraceWaitsOutGraceAndReturnsEndState() {
        when(runtimeService.state(7L, 51L))
                .thenReturn(view("RUNNING", 100_000L, 100_200L))
                .thenReturn(view("FAILED", 100_000L, 105_500L));
        AjaxResult result = controller.state("51");
        assertEquals(List.of(4_800L + ApiAdvancedPlayController.GRACE_WAIT_SLACK_MS), slept);
        verify(runtimeService, times(2)).state(7L, 51L);
        assertTrue(String.valueOf(result.get(AjaxResult.DATA_TAG)).contains("FAILED"));
    }

    @Test
    void ordinaryReadsDoNotWait() {
        when(runtimeService.state(7L, 51L)).thenReturn(view("RUNNING", 100_000L, 90_000L));
        controller.state("51");
        when(runtimeService.state(7L, 51L)).thenReturn(view("FAILED", 100_000L, 101_000L));
        controller.state("51");
        assertTrue(slept.isEmpty());
        verify(runtimeService, times(2)).state(7L, 51L);
    }

    @Test
    void waitIsBoundedByGrace() {
        assertEquals(0L, ApiAdvancedPlayController.deadlineGraceWaitMs(view("RUNNING", 100_000L, 99_999L)));
        assertEquals(5_000L + ApiAdvancedPlayController.GRACE_WAIT_SLACK_MS,
                ApiAdvancedPlayController.deadlineGraceWaitMs(view("RUNNING", 100_000L, 100_000L)));
        assertEquals(0L, ApiAdvancedPlayController.deadlineGraceWaitMs(view("RUNNING", 100_000L, 105_001L)));
        Map<String, Object> noDeadline = view("RUNNING", 0L, 0L);
        noDeadline.put("deadlineAt", null);
        assertEquals(0L, ApiAdvancedPlayController.deadlineGraceWaitMs(noDeadline));
    }
}
