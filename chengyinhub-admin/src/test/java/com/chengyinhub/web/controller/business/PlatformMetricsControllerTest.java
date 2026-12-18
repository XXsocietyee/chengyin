package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.IPlatformMetricsService;
import com.chengyinhub.business.service.support.PlatformMetricsFeatureGate;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PlatformMetricsControllerTest {
    private IPlatformMetricsService service;
    private PlatformMetricsFeatureGate gate;
    private PlatformMetricsController controller;

    @BeforeEach
    void setUp() {
        service = mock(IPlatformMetricsService.class);
        gate = mock(PlatformMetricsFeatureGate.class);
        controller = new PlatformMetricsController();
        ReflectionTestUtils.setField(controller, "platformMetricsService", service);
        ReflectionTestUtils.setField(controller, "platformMetricsFeatureGate", gate);
        ReflectionTestUtils.setField(controller, "clock",
                Clock.fixed(Instant.parse("2026-12-18T04:00:00Z"), ZoneId.of("Asia/Shanghai")));
    }

    @Test
    void flagOffRejectsBothEntriesWithoutTouchingData() {
        when(gate.isEnabled()).thenReturn(false);
        assertEquals(PlatformMetricsController.DISABLED,
                controller.questifyMetrics(null, null).get(AjaxResult.MSG_TAG));
        assertEquals(PlatformMetricsController.DISABLED,
                controller.markTestAccount(Map.of("memberId", 1, "type", 1)).get(AjaxResult.MSG_TAG));
        verifyNoInteractions(service);
    }

    @Test
    void defaultWindowIsLast90DaysAndBoundsAreEnforced() {
        assertArrayEquals(new LocalDate[] {LocalDate.parse("2026-09-20"), LocalDate.parse("2026-12-18")},
                (LocalDate[]) controller.window(null, null));
        assertEquals("日期格式必须为 yyyy-MM-dd", controller.window("2026-1-1", null));
        assertEquals("开始日期不能晚于结束日期", controller.window("2026-02-01", "2026-01-01"));
        assertEquals("查询窗口不能超过366天", controller.window("2025-01-01", "2026-06-01"));
        assertEquals("日期超出可查询范围", controller.window("1999-12-01", "2000-01-01"));
    }

    @Test
    void readFailureSurfacesAsError() {
        when(gate.isEnabled()).thenReturn(true);
        when(service.questifyMetrics(LocalDate.parse("2026-01-01"), LocalDate.parse("2026-01-31")))
                .thenThrow(new IllegalStateException("指标视图读取失败"));
        AjaxResult result = controller.questifyMetrics("2026-01-01", "2026-01-31");
        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("指标视图读取失败", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void markTestAccountValidatesBodyAndReturnsPreviousType() {
        when(gate.isEnabled()).thenReturn(true);
        String invalid = "参数不合法:memberId 必填,type 只能是 0/1/2";
        assertEquals(invalid, controller.markTestAccount(null).get(AjaxResult.MSG_TAG));
        assertEquals(invalid, controller.markTestAccount(Map.of("memberId", 1)).get(AjaxResult.MSG_TAG));
        assertEquals(invalid, controller.markTestAccount(Map.of("memberId", 1, "type", 3)).get(AjaxResult.MSG_TAG));
        assertEquals(invalid, controller.markTestAccount(Map.of("memberId", 1.5, "type", 1)).get(AjaxResult.MSG_TAG));
        verifyNoInteractions(service);

        when(service.markTestAccount(42L, 1)).thenReturn(0);
        AjaxResult ok = controller.markTestAccount(Map.of("memberId", "42", "type", 1));
        assertEquals(200, ok.get(AjaxResult.CODE_TAG));
        Map<?, ?> data = (Map<?, ?>) ok.get(AjaxResult.DATA_TAG);
        assertEquals(0, data.get("previousType"));
        assertEquals(1, data.get("type"));
        verify(service).markTestAccount(42L, 1);

        when(service.markTestAccount(43L, 2)).thenThrow(new IllegalArgumentException("会员不存在"));
        assertEquals("会员不存在", controller.markTestAccount(Map.of("memberId", 43, "type", 2)).get(AjaxResult.MSG_TAG));
    }
}
