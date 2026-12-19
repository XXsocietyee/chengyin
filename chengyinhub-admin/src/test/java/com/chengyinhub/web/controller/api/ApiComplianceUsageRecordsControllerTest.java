package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** routes-v11 usage-records:GET /api/compliance/usage-records 与 /usage-records/request 的登录、开关与参数闸。 */
class ApiComplianceUsageRecordsControllerTest {

    private static class SignedIn extends ApiComplianceController {
        @Override
        public Long getAppUserId() { return 7L; }
    }

    private static class SignedOut extends ApiComplianceController {
        @Override
        public Long getAppUserId() { throw new IllegalStateException("no session"); }
    }

    private static ApiComplianceController wire(ApiComplianceController c, IConsentRecordService s) {
        ReflectionTestUtils.setField(c, "consentRecordService", s);
        return c;
    }

    @Test
    void signedOutIs401() {
        IConsentRecordService s = mock(IConsentRecordService.class);
        assertEquals(401, wire(new SignedOut(), s).usageRecords(new MockHttpServletRequest()).get(AjaxResult.CODE_TAG));
        verify(s, never()).usageRecordPage(any(), anyLong());
    }

    @Test
    void flagOffIs403AndNeverReads() {
        IConsentRecordService s = mock(IConsentRecordService.class);
        when(s.usageRecordsEnabled()).thenReturn(false);
        assertEquals(403, wire(new SignedIn(), s).usageRecords(new MockHttpServletRequest()).get(AjaxResult.CODE_TAG));
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setParameter("requestId", "req-1");
        assertEquals(403, wire(new SignedIn(), s).usageRecordOriginal(req).get(AjaxResult.CODE_TAG));
        verify(s, never()).usageRecordPage(any(), anyLong());
        verify(s, never()).usageRecordOriginal(any(), anyString());
    }

    @Test
    void beforeIdMustBeCanonicalPositive() {
        IConsentRecordService s = mock(IConsentRecordService.class);
        when(s.usageRecordsEnabled()).thenReturn(true);
        when(s.usageRecordPage(7L, 42L)).thenReturn(new HashMap<>());
        MockHttpServletRequest ok = new MockHttpServletRequest();
        ok.setParameter("beforeId", "42");
        assertEquals(200, wire(new SignedIn(), s).usageRecords(ok).get(AjaxResult.CODE_TAG));
        verify(s).usageRecordPage(7L, 42L);
        for (String bad : new String[]{"0", "-1", "042", "x"}) {
            MockHttpServletRequest r = new MockHttpServletRequest();
            r.setParameter("beforeId", bad);
            assertEquals(500, wire(new SignedIn(), s).usageRecords(r).get(AjaxResult.CODE_TAG), bad);
        }
    }

    @Test
    void missingRecordIs404() {
        IConsentRecordService s = mock(IConsentRecordService.class);
        when(s.usageRecordsEnabled()).thenReturn(true);
        when(s.usageRecordOriginal(7L, "req-9")).thenReturn(null);
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setParameter("requestId", "req-9");
        assertEquals(404, wire(new SignedIn(), s).usageRecordOriginal(req).get(AjaxResult.CODE_TAG));
        MockHttpServletRequest blank = new MockHttpServletRequest();
        assertEquals(500, wire(new SignedIn(), s).usageRecordOriginal(blank).get(AjaxResult.CODE_TAG));
    }
}
