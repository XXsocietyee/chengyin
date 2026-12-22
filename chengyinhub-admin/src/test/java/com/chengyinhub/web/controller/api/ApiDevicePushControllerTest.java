package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.service.push.DevicePushTokenService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ApiDevicePushControllerTest
{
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

    @Test
    @SuppressWarnings("unchecked")
    void successEnvelopeCarriesNoTokenEcho()
    {
        DevicePushTokenService service = mock(DevicePushTokenService.class);
        AppDevicePushToken saved = new AppDevicePushToken();
        saved.setMemberId(1001L);
        saved.setPlatform("IOS");
        saved.setEnvironment("PRODUCTION");
        saved.setBundleId("com.chengyinhub.chengyinApp");
        Map<String, Object> body = new HashMap<>();
        when(service.register(eq(1001L), any())).thenReturn(saved);
        ApiDevicePushController c = new SignedIn();
        ReflectionTestUtils.setField(c, "pushTokenService", service);

        AjaxResult r = c.register(body);
        assertEquals(200, r.get(AjaxResult.CODE_TAG));
        Map<String, Object> data = (Map<String, Object>) r.get(AjaxResult.DATA_TAG);
        assertEquals(true, data.get("registered"));
        assertEquals("PRODUCTION", data.get("environment"));
        assertEquals(false, data.containsKey("token"), "响应不回显令牌");
    }

    @Test
    @SuppressWarnings("unchecked")
    void rejectionKeepsCodeAndReason()
    {
        DevicePushTokenService service = mock(DevicePushTokenService.class);
        when(service.register(eq(1001L), any()))
                .thenThrow(new DevicePushTokenService.Rejected(403, "FEATURE_DISABLED", "功能未开放"));
        ApiDevicePushController c = new SignedIn();
        ReflectionTestUtils.setField(c, "pushTokenService", service);

        AjaxResult r = c.register(new HashMap<>());
        assertEquals(403, r.get(AjaxResult.CODE_TAG));
        assertEquals("FEATURE_DISABLED", ((Map<String, Object>) r.get(AjaxResult.DATA_TAG)).get("reasonCode"));
    }

    @Test
    void signedOutNeverReachesService()
    {
        DevicePushTokenService service = mock(DevicePushTokenService.class);
        ApiDevicePushController c = new SignedOut();
        ReflectionTestUtils.setField(c, "pushTokenService", service);

        AjaxResult r = c.register(new HashMap<>());
        assertEquals(401, r.get(AjaxResult.CODE_TAG));
        verify(service, never()).register(any(), any());
    }
}
