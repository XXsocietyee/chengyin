package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioPreviewService;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.web.MockHttpServletRequest;
import static org.junit.jupiter.api.Assertions.*;

class ApiStudioPreviewControllerTest {
    private ApiStudioPreviewController controller(Long member) {
        return new ApiStudioPreviewController(new StudioPreviewService()) {
            @Override public Long getAppUserId() { return member; }
        };
    }

    @Test void requiresOptInTestProfileAndExplicitFeatureFlag() {
        assertFalse(mapped(false, "studio-test"));
        assertFalse(mapped(true, "druid"));
        assertFalse(mapped(true, "studio-test", "prod"));
        assertFalse(mapped(true, "studio-test", "production"));
        assertTrue(mapped(true, "studio-test", "druid"));
    }

    private boolean mapped(boolean enable, String... profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource(
                    "studio-test-config", Map.of("chengyin.studio.preview-enabled", enable)));
            context.register(StudioPreviewService.class, ApiStudioPreviewController.class);
            context.refresh();
            return !context.getBeansOfType(ApiStudioPreviewController.class).isEmpty();
        }
    }

    @Test void checksAppMembershipBeforeReadingTheBody() {
        assertEquals(401, controller(null).preview(null).get("code"));
        assertEquals(401, controller(0L).preview(null).get("code"));
    }

    @Test void enforcesSizeForDeclaredAndUnknownContentLengths() {
        MockHttpServletRequest declared = new MockHttpServletRequest();
        declared.setContent(new byte[StudioPreviewService.MAX_BYTES + 1]);
        assertEquals(413, controller(7L).preview(declared).get("code"));
        MockHttpServletRequest chunked = new MockHttpServletRequest() {
            @Override public long getContentLengthLong() { return -1; }
        };
        chunked.setContent(new byte[StudioPreviewService.MAX_BYTES + 1]);
        assertEquals(413, controller(7L).preview(chunked).get("code"));
    }

    @Test void returnsValidationReportWithoutTreatingInvalidDraftAsSuccess() {
        var request = new MockHttpServletRequest();
        request.setContent("{\"score\":99}".getBytes(StandardCharsets.UTF_8));
        var response = controller(7L).preview(request);
        assertEquals(200, response.get("code"));
        var report = assertInstanceOf(StudioPreviewService.Report.class, response.get("data"));
        assertFalse(report.playable());
        assertTrue(report.paths().isEmpty());
        assertEquals("FORMAT", report.issues().getFirst().code());
    }
}
