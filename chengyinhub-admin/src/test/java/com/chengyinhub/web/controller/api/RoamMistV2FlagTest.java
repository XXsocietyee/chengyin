package com.chengyinhub.web.controller.api;

import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * 2026-12-09 业主开启城市迷雾:小程序默认开,只有后台建了 feature.flag.roamMistV2 才下发(远程关停用)。
 * 没有这一行 / 空值 / 读失败 → 不下发(null);有值时与其他开关同口径(true / 1 为开,其余为关)。
 */
class RoamMistV2FlagTest {

    private static ApiConfigController controllerWith(ISysConfigService configService) {
        ApiConfigController c = new ApiConfigController();
        ReflectionTestUtils.setField(c, "configService", configService);
        return c;
    }

    @Test
    void missingRowIsNotSent() {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(ApiConfigController.ROAM_MIST_V2_KEY)).thenReturn("");
        assertNull(controllerWith(config).roamMistV2());
        when(config.selectConfigByKey(ApiConfigController.ROAM_MIST_V2_KEY)).thenReturn(null);
        assertNull(controllerWith(config).roamMistV2());
    }

    @Test
    void explicitValueIsSent() {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(ApiConfigController.ROAM_MIST_V2_KEY)).thenReturn("false");
        assertEquals(Boolean.FALSE, controllerWith(config).roamMistV2());
        when(config.selectConfigByKey(ApiConfigController.ROAM_MIST_V2_KEY)).thenReturn("true");
        assertEquals(Boolean.TRUE, controllerWith(config).roamMistV2());
    }

    @Test
    void readFailureIsNotSent() {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(ApiConfigController.ROAM_MIST_V2_KEY)).thenThrow(new IllegalStateException("redis down"));
        assertNull(controllerWith(config).roamMistV2());
    }
}
