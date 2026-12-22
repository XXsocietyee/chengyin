package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.ai.SpeechToTextService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;

/** App 凭 accountLink 决定摆不摆账号关联入口:必须与接口闸同一个配置键,且默认关。 */
class AccountLinkFeatureFlagTest {

    @Test
    void usesTheSameSwitchAsTheEndpointsAndIsOffByDefault() throws Exception {
        String key = "${chengyin.account-link.enabled:false}";
        assertEquals(key, ApiConfigController.class.getDeclaredField("accountLinkEnabled")
                .getAnnotation(Value.class).value());
        assertEquals(key, ApiLoginController.class.getDeclaredField("accountLinkEnabled")
                .getAnnotation(Value.class).value());
        assertEquals(Boolean.FALSE, features(null).get("accountLink"));
    }

    @Test
    void followsTheSwitch() {
        assertEquals(Boolean.TRUE, features(true).get("accountLink"));
        assertEquals(Boolean.FALSE, features(false).get("accountLink"));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> features(Boolean enabled) {
        ApiConfigController c = new ApiConfigController();
        ReflectionTestUtils.setField(c, "configService", mock(ISysConfigService.class));
        ReflectionTestUtils.setField(c, "npcFeatureFlags", mock(NpcFeatureFlags.class));
        ReflectionTestUtils.setField(c, "communityPostFeatureGate", mock(CommunityPostFeatureGate.class));
        ReflectionTestUtils.setField(c, "speechToTextService", mock(SpeechToTextService.class));
        if (enabled != null) ReflectionTestUtils.setField(c, "accountLinkEnabled", enabled);
        return (Map<String, Object>) c.features().get(AjaxResult.DATA_TAG);
    }
}
