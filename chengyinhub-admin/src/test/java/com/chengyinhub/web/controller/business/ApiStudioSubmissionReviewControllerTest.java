package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.service.support.StudioAdaptationOrigin;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService.Decision;
import com.chengyinhub.common.core.domain.entity.SysUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.domain.model.LoginUser;
import com.chengyinhub.framework.web.service.PermissionService;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ApiStudioSubmissionReviewControllerTest {
    private final StudioSubmissionReviewMapper mapper = mock(StudioSubmissionReviewMapper.class);
    private final MockHttpServletResponse response = new MockHttpServletResponse();
    private final String id = UUID.randomUUID().toString();
    private final Decision decision = new Decision(id, "1".repeat(64), UUID.randomUUID().toString(), "APPROVED", null);

    @EnableMethodSecurity
    static class MethodSecurity {}

    private AnnotationConfigApplicationContext context(boolean enabled, String... profiles) {
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
        var context = new AnnotationConfigApplicationContext();
        context.getEnvironment().setActiveProfiles(profiles);
        context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",
                Map.of("chengyin.studio.preview-enabled", enabled)));
        context.getBeanFactory().registerSingleton("ss", new PermissionService());
        context.getBeanFactory().registerSingleton("reviewMapper", mapper);
        context.registerBean(StudioAdaptationOrigin.class, () -> mock(StudioAdaptationOrigin.class));
        context.register(MethodSecurity.class, ApiStudioSubmissionReviewController.class, StudioSubmissionReviewService.class);
        context.refresh();
        return context;
    }

    @AfterEach void clear() {
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
    }

    private static void login(Object principal) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, List.of()));
    }

    private static LoginUser staff(String... permissions) {
        return new LoginUser(91L, 1L, new SysUser(91L), Set.of(permissions));
    }

    @Test void disabledOutsideExplicitTestConfiguration() {
        absent(false, "studio-test");
        absent(true, "druid");
        absent(true, "studio-test", "production");
        absent(true, "studio-test", "prod");
    }

    private void absent(boolean enabled, String... profiles) {
        try (var ctx = context(enabled, profiles)) {
            assertTrue(ctx.getBeansOfType(ApiStudioSubmissionReviewController.class).isEmpty());
            assertTrue(ctx.getBeansOfType(StudioSubmissionReviewService.class).isEmpty());
        }
    }

    @Test void appMembersAndStaffWithoutAuditListPermissionNeverReachSql() {
        try (var ctx = context(true, "studio-test")) {
            var controller = ctx.getBean(ApiStudioSubmissionReviewController.class);
            for (Object actor : List.of(new LoginAppUser(), staff("business:topic:query"), staff("business:audit:review"))) {
                login(actor);
                assertThrows(AccessDeniedException.class, () -> controller.queue(null, response));
                assertThrows(AccessDeniedException.class, () -> controller.detail(id, response));
                assertThrows(AccessDeniedException.class, () -> controller.decide(decision, response));
            }
            verifyNoInteractions(mapper);
        }
    }

    @Test void listIsReadOnlyAndReviewUsesAuthenticatedStaffId() {
        try (var ctx = context(true, "studio-test")) {
            var controller = ctx.getBean(ApiStudioSubmissionReviewController.class);
            login(staff("business:audit:list"));
            assertEquals(200, controller.queue(null, response).get("code"));
            assertEquals("private, no-store", response.getHeader("Cache-Control"));
            assertEquals(404, controller.detail(id, response).get("code"));
            assertThrows(AccessDeniedException.class, () -> controller.decide(decision, response));
            verify(mapper).queue(null, 21);
            verify(mapper).pending(id, false);
            verifyNoMoreInteractions(mapper);

            login(staff("business:audit:list", "business:audit:review"));
            assertEquals(409, controller.decide(decision, response).get("code"));
            verify(mapper).pending(id, true);
            verify(mapper).receipt(91L, decision.requestId());
            verifyNoMoreInteractions(mapper);
        }
    }
}
