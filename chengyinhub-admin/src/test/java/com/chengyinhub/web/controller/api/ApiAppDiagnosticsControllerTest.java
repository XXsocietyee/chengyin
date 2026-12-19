package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IAppDiagnosticsService;
import com.chengyinhub.business.service.support.AppDiagnosticsFeatureGate;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ApiAppDiagnosticsControllerTest {
    private final IAppDiagnosticsService service = mock(IAppDiagnosticsService.class);
    private final AppDiagnosticsFeatureGate gate = mock(AppDiagnosticsFeatureGate.class);

    private ApiAppDiagnosticsController controller(Long memberId) {
        ApiAppDiagnosticsController c = new ApiAppDiagnosticsController() {
            @Override
            public Long getAppUserId() {
                return memberId;
            }
        };
        ReflectionTestUtils.setField(c, "appDiagnosticsService", service);
        ReflectionTestUtils.setField(c, "appDiagnosticsFeatureGate", gate);
        return c;
    }

    private static MockHttpServletRequest request(String body) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/app/diagnostics");
        request.setContentType("application/json");
        request.setContent(body.getBytes(StandardCharsets.UTF_8));
        return request;
    }

    @Test
    void requiresLoginThenFlag() {
        when(gate.isEnabled()).thenReturn(true);
        assertEquals("诊断上报需要登录", controller(null).diagnostics(request("{}")).get(AjaxResult.MSG_TAG));
        when(gate.isEnabled()).thenReturn(false);
        AjaxResult off = controller(7L).diagnostics(request("{}"));
        assertEquals(503, off.get(AjaxResult.CODE_TAG));
        assertEquals("诊断上报未开启", off.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(service);
    }

    @Test
    void oversizedBodyIsRejectedBeforeParsing() {
        when(gate.isEnabled()).thenReturn(true);
        String big = "x".repeat(ApiAppDiagnosticsController.MAX_BODY_BYTES + 1);
        AjaxResult declared = controller(7L).diagnostics(request(big));
        assertEquals(413, declared.get(AjaxResult.CODE_TAG));

        MockHttpServletRequest lying = request(big);
        lying.addHeader("Content-Length", "10");
        lying.setContent(big.getBytes(StandardCharsets.UTF_8));
        assertEquals(413, controller(7L).diagnostics(lying).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(service);
    }

    @Test
    void invalidPayloadIs400AndValidReturnsCounts() {
        when(gate.isEnabled()).thenReturn(true);
        when(service.ingest("bad")).thenThrow(new IllegalArgumentException("诊断数据不是合法 JSON"));
        AjaxResult bad = controller(7L).diagnostics(request("bad"));
        assertEquals(400, bad.get(AjaxResult.CODE_TAG));
        assertEquals("诊断数据不是合法 JSON", bad.get(AjaxResult.MSG_TAG));

        when(service.ingest("good")).thenReturn(Map.of("accepted", 1, "duplicates", 0));
        AjaxResult ok = controller(7L).diagnostics(request("good"));
        assertEquals(200, ok.get(AjaxResult.CODE_TAG));
        assertEquals(Map.of("accepted", 1, "duplicates", 0), ok.get(AjaxResult.DATA_TAG));
    }

    @Test
    void boundedReadStopsAtLimit() throws Exception {
        assertNull(ApiAppDiagnosticsController.readBounded(new ByteArrayInputStream(new byte[11]), 10));
        assertEquals("abc", ApiAppDiagnosticsController.readBounded(
                new ByteArrayInputStream("abc".getBytes(StandardCharsets.UTF_8)), 10));
        assertEquals("", ApiAppDiagnosticsController.readBounded(null, 10));
    }
}
