package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.impl.ClubNotifyDefaultService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** routes-v11 club-notify-level:登录、开关、拒绝信封(outcome_known)。 */
class ApiClubNotifyLevelControllerTest {

    private static class SignedIn extends ApiClubNotifyLevelController {
        @Override
        public Long getAppUserId() { return 100L; }
    }

    private static class SignedOut extends ApiClubNotifyLevelController {
        @Override
        public Long getAppUserId() { throw new IllegalStateException("no session"); }
    }

    private static ApiClubNotifyLevelController wire(ApiClubNotifyLevelController c, ClubNotifyDefaultService s) {
        ReflectionTestUtils.setField(c, "notifyDefaultService", s);
        return c;
    }

    private static Map<String, Object> body() {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("request_id", "req-0123456789abcdef");
        b.put("clubId", "5");
        b.put("level", 0);
        b.put("version", 0);
        return b;
    }

    @Test
    void signedOutWriteIs401WithKnownOutcome() {
        ClubNotifyDefaultService s = mock(ClubNotifyDefaultService.class);
        AjaxResult r = wire(new SignedOut(), s).save(body());
        assertEquals(401, r.get(AjaxResult.CODE_TAG));
        assertEquals(true, r.get("outcome_known"));
        assertEquals("req-0123456789abcdef", r.get("request_id"));
        verify(s, never()).save(any(), any());
    }

    @Test
    void flagOffBlocksReadAndWrite() {
        ClubNotifyDefaultService s = mock(ClubNotifyDefaultService.class);
        when(s.enabled()).thenReturn(false);
        assertEquals(403, wire(new SignedIn(), s).read("5").get(AjaxResult.CODE_TAG));
        AjaxResult w = wire(new SignedIn(), s).save(body());
        assertEquals(403, w.get(AjaxResult.CODE_TAG));
        assertEquals("FEATURE_DISABLED", w.get("errorCode"));
        verify(s, never()).read(any(), anyLong());
    }

    @Test
    void readRejectsMalformedClubId() {
        ClubNotifyDefaultService s = mock(ClubNotifyDefaultService.class);
        when(s.enabled()).thenReturn(true);
        assertEquals(400, wire(new SignedIn(), s).read("05").get(AjaxResult.CODE_TAG));
        assertEquals(400, wire(new SignedIn(), s).read(null).get(AjaxResult.CODE_TAG));
        verify(s, never()).read(any(), anyLong());
    }

    @Test
    void serviceRejectionKeepsCodeAndErrorCode() {
        ClubNotifyDefaultService s = mock(ClubNotifyDefaultService.class);
        when(s.enabled()).thenReturn(true);
        when(s.save(any(), any())).thenThrow(new ClubNotifyDefaultService.Rejected(403, "CLUB_DEFAULT_FORBIDDEN", "只有主理人可以修改默认通知"));
        AjaxResult r = wire(new SignedIn(), s).save(body());
        assertEquals(403, r.get(AjaxResult.CODE_TAG));
        assertEquals("CLUB_DEFAULT_FORBIDDEN", r.get("errorCode"));
        assertEquals(true, r.get("outcome_known"));
    }

    @Test
    void unexpectedFailureIsUnknownOutcome() {
        ClubNotifyDefaultService s = mock(ClubNotifyDefaultService.class);
        when(s.enabled()).thenReturn(true);
        when(s.save(any(), any())).thenThrow(new IllegalStateException("db down"));
        AjaxResult r = wire(new SignedIn(), s).save(body());
        assertEquals(500, r.get(AjaxResult.CODE_TAG));
        assertEquals(false, r.get("outcome_known"));
    }

    @Test
    void successPassesThroughReceipt() {
        ClubNotifyDefaultService s = mock(ClubNotifyDefaultService.class);
        when(s.enabled()).thenReturn(true);
        when(s.save(any(), any())).thenReturn(new HashMap<>());
        assertEquals(200, wire(new SignedIn(), s).save(body()).get(AjaxResult.CODE_TAG));
    }
}
