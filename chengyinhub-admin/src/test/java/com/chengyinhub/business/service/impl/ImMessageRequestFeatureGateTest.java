package com.chengyinhub.business.service.impl;

import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 12-19 #46 私信消息请求总开关：缺行、读失败、非 true/1 都是关；键名与 /api/config/features 的 imMessageRequests 同源。 */
class ImMessageRequestFeatureGateTest {
    @Test
    void offUnlessExplicitlyTrueAndFailuresCountAsOff() {
        ISysConfigService config = mock(ISysConfigService.class);
        ImMessageRequestFeatureGate gate = new ImMessageRequestFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        assertEquals("feature.flag.imMessageRequests", ImMessageRequestFeatureGate.CONFIG_KEY);

        when(config.selectConfigByKey(ImMessageRequestFeatureGate.CONFIG_KEY)).thenReturn(null, "", "false", "yes", "TRUE", "1");
        assertFalse(gate.isEnabled(), "没有配置行");
        assertFalse(gate.isEnabled());
        assertFalse(gate.isEnabled());
        assertFalse(gate.isEnabled());
        assertTrue(gate.isEnabled());
        assertTrue(gate.isEnabled());

        when(config.selectConfigByKey(ImMessageRequestFeatureGate.CONFIG_KEY)).thenThrow(new IllegalStateException("redis down"));
        assertFalse(gate.isEnabled(), "读失败按关");
    }

    @Test
    void sameValueSemanticsAsTheFeaturesEndpoint() {
        ISysConfigService config = mock(ISysConfigService.class);
        ImMessageRequestFeatureGate gate = new ImMessageRequestFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        for (String value : new String[] {null, "", "true", "TRUE", "1", "0", "false", " true", "yes"}) {
            when(config.selectConfigByKey(ImMessageRequestFeatureGate.CONFIG_KEY)).thenReturn(value);
            assertEquals(com.chengyinhub.web.controller.api.NpcFeatureFlags.flagOn(value), gate.isEnabled(), "值 " + value);
        }
    }
}
