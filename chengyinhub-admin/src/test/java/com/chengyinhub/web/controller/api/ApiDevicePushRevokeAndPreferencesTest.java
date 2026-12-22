package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.service.push.DevicePushTokenService;
import com.chengyinhub.business.service.push.PushOutboxService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ApiDevicePushRevokeAndPreferencesTest
{
    static final String TOKEN = "ab".repeat(32);

    private static class SignedIn extends ApiDevicePushController
    {
        @Override
        public Long getAppUserId() { return 1001L; }
    }

    private static class SignedOut extends ApiDevicePushController
    {
        @Override
        public Long getAppUserId() { throw new IllegalStateException("no session"); }
    }

    static Map<String, Object> body()
    {
        Map<String, Object> b = new HashMap<>();
        b.put("token", TOKEN);
        b.put("environment", "PRODUCTION");
        b.put("bundleId", "com.example.app");
        return b;
    }

    static DevicePushTokenService realTokenService(AppDevicePushTokenMapper mapper, String flag)
    {
        DevicePushTokenService s = new DevicePushTokenService();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(DevicePushTokenService.FLAG_KEY)).thenReturn(flag);
        ReflectionTestUtils.setField(s, "mapper", mapper);
        ReflectionTestUtils.setField(s, "configService", config);
        return s;
    }

    @Test
    @SuppressWarnings("unchecked")
    void revokeTouchesOnlyTheSignedInMembersTokenEvenWithTheSwitchOff()
    {
        AppDevicePushTokenMapper mapper = mock(AppDevicePushTokenMapper.class);
        ApiDevicePushController c = new SignedIn();
        ReflectionTestUtils.setField(c, "pushTokenService", realTokenService(mapper, "false"));

        AjaxResult r = c.revoke(body());

        assertEquals(200, r.get(AjaxResult.CODE_TAG));
        assertEquals(true, ((Map<String, Object>) r.get(AjaxResult.DATA_TAG)).get("revoked"));
        verify(mapper).revokeOwn(1001L, TOKEN, "PRODUCTION", "com.example.app");
        verify(mapper, never()).upsert(any(AppDevicePushToken.class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void revokeRejectsMemberIdInBodyAndAnonymousCallers()
    {
        AppDevicePushTokenMapper mapper = mock(AppDevicePushTokenMapper.class);
        ApiDevicePushController c = new SignedIn();
        ReflectionTestUtils.setField(c, "pushTokenService", realTokenService(mapper, "true"));
        Map<String, Object> withMember = body();
        withMember.put("memberId", 2L);
        AjaxResult bad = c.revoke(withMember);
        assertEquals(400, bad.get(AjaxResult.CODE_TAG));
        assertEquals("INVALID_BODY", ((Map<String, Object>) bad.get(AjaxResult.DATA_TAG)).get("reasonCode"));

        ApiDevicePushController anonymous = new SignedOut();
        ReflectionTestUtils.setField(anonymous, "pushTokenService", realTokenService(mapper, "true"));
        assertEquals(401, anonymous.revoke(body()).get(AjaxResult.CODE_TAG));
        verify(mapper, never()).revokeOwn(any(), any(), any(), any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void preferencesReadAndWriteOnlyForTheSignedInMember()
    {
        PushOutboxService push = mock(PushOutboxService.class);
        when(push.preferences(1001L)).thenReturn(Map.of("eventReminders", true, "orders", true, "chat", true));
        when(push.updatePreferences(eq(1001L), any())).thenReturn(Map.of("eventReminders", true, "orders", true, "chat", false));
        ApiDevicePushController c = new SignedIn();
        ReflectionTestUtils.setField(c, "pushOutboxService", push);

        AjaxResult read = c.preferences();
        assertEquals(200, read.get(AjaxResult.CODE_TAG));
        assertEquals(true, ((Map<String, Object>) read.get(AjaxResult.DATA_TAG)).get("chat"));
        AjaxResult write = c.updatePreferences(Map.of("chat", false));
        assertEquals(false, ((Map<String, Object>) write.get(AjaxResult.DATA_TAG)).get("chat"));

        when(push.updatePreferences(eq(1001L), any()))
                .thenThrow(new DevicePushTokenService.Rejected(400, "INVALID_BODY", "请求字段不合法"));
        assertEquals(400, c.updatePreferences(Map.of("sms", true)).get(AjaxResult.CODE_TAG));

        ApiDevicePushController anonymous = new SignedOut();
        ReflectionTestUtils.setField(anonymous, "pushOutboxService", push);
        assertEquals(401, anonymous.preferences().get(AjaxResult.CODE_TAG));
        assertEquals(401, anonymous.updatePreferences(Map.of("chat", true)).get(AjaxResult.CODE_TAG));
        verify(push, times(1)).preferences(anyLong());
    }
}
