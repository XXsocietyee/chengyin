package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.push.LiveActivityTokenService;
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

class ApiLiveActivityControllerTest
{
    private static class SignedIn extends ApiLiveActivityController
    {
        @Override
        public Long getAppUserId() { return 1001L; }
    }

    private static class SignedOut extends ApiLiveActivityController
    {
        @Override
        public Long getAppUserId() { throw new IllegalStateException("no session"); }
    }

    @Test
    void iosReadsOnlyCode200()
    {
        LiveActivityTokenService service = mock(LiveActivityTokenService.class);
        LiveActivityTokenService.Outcome ok = mock(LiveActivityTokenService.Outcome.class);
        when(ok.getScope()).thenReturn("ACTIVITY");
        when(service.register(eq(1001L), any())).thenReturn(ok);
        ApiLiveActivityController c = new SignedIn();
        ReflectionTestUtils.setField(c, "tokenService", service);
        assertEquals(200, c.token(new HashMap<>()).get(AjaxResult.CODE_TAG),
                "QuestPlanActivityTokenService.register 只认 code == 200,其他一律重排队");
    }

    @Test
    @SuppressWarnings("unchecked")
    void rejectionCarriesReasonCode()
    {
        LiveActivityTokenService service = mock(LiveActivityTokenService.class);
        when(service.register(eq(1001L), any()))
                .thenThrow(new LiveActivityTokenService.Rejected(403, "FEATURE_DISABLED", "功能未开放"));
        ApiLiveActivityController c = new SignedIn();
        ReflectionTestUtils.setField(c, "tokenService", service);
        AjaxResult r = c.token(new HashMap<>());
        assertEquals(403, r.get(AjaxResult.CODE_TAG));
        assertEquals("FEATURE_DISABLED", ((Map<String, Object>) r.get(AjaxResult.DATA_TAG)).get("reasonCode"));
    }

    @Test
    void signedOutNeverReachesService()
    {
        LiveActivityTokenService service = mock(LiveActivityTokenService.class);
        ApiLiveActivityController c = new SignedOut();
        ReflectionTestUtils.setField(c, "tokenService", service);
        assertEquals(401, c.token(new HashMap<>()).get(AjaxResult.CODE_TAG));
        verify(service, never()).register(any(), any());
    }
}
