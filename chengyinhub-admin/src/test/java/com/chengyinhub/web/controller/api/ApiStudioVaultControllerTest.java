package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.service.support.StudioAdaptationOrigin;
import com.chengyinhub.business.service.support.StudioPreviewService;
import com.chengyinhub.business.service.support.StudioAdaptationService;
import com.chengyinhub.business.service.support.StudioVaultService;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class ApiStudioVaultControllerTest {
    private final StudioVaultService vaults = mock(StudioVaultService.class);
    private final MockHttpServletResponse response = new MockHttpServletResponse();
    private final UUID vault = UUID.randomUUID(), project = UUID.randomUUID(), operation = UUID.randomUUID();

    private ApiStudioVaultController controller(Long owner) {
        return new ApiStudioVaultController(vaults) {
            @Override public Long getAppUserId() { return owner; }
        };
    }

    @Test void onlyExplicitOptInInTestExposesBothServiceAndController() {
        assertFalse(mapped(false, "studio-test"));
        assertFalse(mapped(true, "druid"));
        assertFalse(mapped(true, "studio-test", "prod"));
        assertFalse(mapped(true, "studio-test", "production"));
        assertTrue(mapped(true, "studio-test", "druid"));
    }

    private boolean mapped(boolean enabled, String... profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource(
                    "vault-test", Map.of("chengyin.studio.preview-enabled", enabled)));
            context.getBeanFactory().registerSingleton("redis", mock(StringRedisTemplate.class));
            context.registerBean(StudioAdaptationOrigin.class, () -> mock(StudioAdaptationOrigin.class));
            context.register(StudioPreviewService.class, StudioVaultService.class, ApiStudioVaultController.class);
            context.refresh();
            boolean present = !context.getBeansOfType(ApiStudioVaultController.class).isEmpty();
            assertEquals(present, !context.getBeansOfType(StudioVaultService.class).isEmpty());
            return present;
        }
    }

    @Test void anonymousRequestsDoNotReachTheVaultOrConsumeUploadBytes() {
        var guest = controller(null);
        assertEquals(401, guest.open(response).get("code"));
        assertEquals(401, guest.save(vault, project, 0, operation, null, response).get("code"));
        assertEquals(401, guest.read(vault, project, 1, response).get("code"));
        assertEquals(401, guest.restore(vault, project, 1, operation, 1, response).get("code"));
        assertEquals(401, guest.delete(vault, project, 1, operation, response).get("code"));
        verifyNoInteractions(vaults);
    }

    @Test void adoptedSaveRequiresASingleMatchingMarker() {
        var api = controller(17L);
        var wrong = new MockHttpServletRequest();
        wrong.addParameter("adoptedProjectId", UUID.randomUUID().toString());
        assertEquals(400, api.save(vault, project, 0, operation, wrong, response).get("code"));
        var duplicate = new MockHttpServletRequest();
        duplicate.addParameter("adoptedProjectId", project.toString(), project.toString());
        assertEquals(400, api.save(vault, project, 0, operation, duplicate, response).get("code"));
        verifyNoInteractions(vaults);
        var save = new MockHttpServletRequest();
        byte[] bytes = "{}".getBytes(StandardCharsets.UTF_8);
        save.setContent(bytes);
        save.addParameter("adoptedProjectId", project.toString().toUpperCase(java.util.Locale.ROOT));
        api.save(vault, project, 0, operation, save, response);
        verify(vaults).save(eq(17L), eq(new StudioVaultService.Change(vault, project, 0, operation, project)), eq(bytes));
    }

    @Test void bindsToAuthenticatedMemberAndForbidsCachingPrivateDrafts() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addParameter("owner", "42");
        byte[] bytes = "{}".getBytes(StandardCharsets.UTF_8);
        request.setContent(bytes);
        var expected = new StudioVaultService.Change(vault, project, 0, operation);
        var api = controller(17L);
        api.save(vault, project, 0, operation, request, response);
        verify(vaults).save(eq(17L), eq(expected), eq(bytes));
        var copy = new StudioVaultService.Copy(project, 1, "private", new StudioAdaptationService.Origin(project, null));
        when(vaults.read(17L, vault, project, 1)).thenReturn(copy);
        assertEquals(copy, api.read(vault, project, 1, response).get("data"));
        verify(vaults).read(17L, vault, project, 1);
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        request.setContent(new byte[StudioPreviewService.MAX_BYTES + 1]);
        assertEquals(413, api.save(vault, project, 1, operation, request, response).get("code"));
        verifyNoMoreInteractions(vaults);
    }
}
