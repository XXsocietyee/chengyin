package com.chengyinhub.business.service.impl;

import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 12-19 #47 群聊扩展总开关:缺行、读失败、非 true/1 都是关;与私信消息请求开关互不影响。 */
class ImGroupExtrasFeatureGateTest {
    @Test
    void offUnlessExplicitlyTrueAndFailuresCountAsOff() {
        ISysConfigService config = mock(ISysConfigService.class);
        ImGroupExtrasFeatureGate gate = gate(config);
        assertEquals("feature.flag.imGroupExtras", ImGroupExtrasFeatureGate.CONFIG_KEY);

        when(config.selectConfigByKey(ImGroupExtrasFeatureGate.CONFIG_KEY)).thenReturn(null, "", "false", "yes", "TRUE", "1");
        assertFalse(gate.isEnabled(), "没有配置行");
        assertFalse(gate.isEnabled());
        assertFalse(gate.isEnabled());
        assertFalse(gate.isEnabled());
        assertTrue(gate.isEnabled());
        assertTrue(gate.isEnabled());

        when(config.selectConfigByKey(ImGroupExtrasFeatureGate.CONFIG_KEY)).thenThrow(new IllegalStateException("redis down"));
        assertFalse(gate.isEnabled(), "读失败按关");
    }

    @Test
    void sameValueSemanticsAsTheFeaturesEndpoint() {
        ISysConfigService config = mock(ISysConfigService.class);
        ImGroupExtrasFeatureGate gate = gate(config);
        for (String value : new String[] {null, "", "true", "TRUE", "1", "0", "false", " true", "yes"}) {
            when(config.selectConfigByKey(ImGroupExtrasFeatureGate.CONFIG_KEY)).thenReturn(value);
            assertEquals(com.chengyinhub.web.controller.api.NpcFeatureFlags.flagOn(value), gate.isEnabled(), "值 " + value);
        }
    }

    @Test
    void independentOfTheMessageRequestSwitchInBothDirections() {
        ISysConfigService config = mock(ISysConfigService.class);
        ImGroupExtrasFeatureGate groups = gate(config);
        ImMessageRequestFeatureGate requests = new ImMessageRequestFeatureGate();
        ReflectionTestUtils.setField(requests, "configService", config);

        when(config.selectConfigByKey(ImMessageRequestFeatureGate.CONFIG_KEY)).thenReturn("true");
        when(config.selectConfigByKey(ImGroupExtrasFeatureGate.CONFIG_KEY)).thenReturn(null);
        assertTrue(requests.isEnabled());
        assertFalse(groups.isEnabled(), "私信请求开着,群聊扩展仍是关");

        when(config.selectConfigByKey(ImMessageRequestFeatureGate.CONFIG_KEY)).thenReturn(null);
        when(config.selectConfigByKey(ImGroupExtrasFeatureGate.CONFIG_KEY)).thenReturn("true");
        assertFalse(requests.isEnabled(), "群聊扩展开着,私信请求仍是关");
        assertTrue(groups.isEnabled());
    }

    private static ImGroupExtrasFeatureGate gate(ISysConfigService config) {
        ImGroupExtrasFeatureGate gate = new ImGroupExtrasFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        return gate;
    }
}
