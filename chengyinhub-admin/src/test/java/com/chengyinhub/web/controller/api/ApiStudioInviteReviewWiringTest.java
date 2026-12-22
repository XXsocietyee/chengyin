package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

import com.chengyinhub.business.mapper.StudioReviewAppealMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.StudioReviewAppealService;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService;
import com.chengyinhub.business.service.support.StudioTesterAttempts;
import com.chengyinhub.business.service.support.StudioTesterInviteService;
import com.chengyinhub.web.controller.business.ApiStudioAppealReviewController;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.data.redis.core.StringRedisTemplate;

/** The new studio beans load only with studio-test, without prod/production, and with the preview flag. */
class ApiStudioInviteReviewWiringTest {
    private static final Class<?>[] BEANS = {StudioTesterAttempts.class, StudioTesterInviteService.class,
            StudioReviewAppealService.class, ApiStudioTesterController.class, ApiStudioAppealController.class,
            ApiStudioAppealReviewController.class};

    private static AnnotationConfigApplicationContext context(boolean enabled, String... profiles) {
        var context = new AnnotationConfigApplicationContext();
        context.getEnvironment().setActiveProfiles(profiles);
        context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",
                Map.of("chengyin.studio.preview-enabled", enabled)));
        context.getBeanFactory().registerSingleton("inviteMapper", mock(StudioTesterInviteMapper.class));
        context.getBeanFactory().registerSingleton("appealMapper", mock(StudioReviewAppealMapper.class));
        context.getBeanFactory().registerSingleton("reviewMapper", mock(StudioSubmissionReviewMapper.class));
        context.getBeanFactory().registerSingleton("redis", mock(StringRedisTemplate.class));
        context.getBeanFactory().registerSingleton("im", mock(IImService.class));
        context.register(BEANS);
        context.refresh();
        return context;
    }

    @Test void loadsOnlyOnTheGuardedTestProfile() {
        try (var on = context(true, "studio-test")) {
            for (Class<?> bean : BEANS) assertEquals(1, on.getBeanNamesForType(bean).length, bean.getSimpleName());
        }
        for (var off : new Object[][] {{false, new String[] {"studio-test"}}, {true, new String[] {"studio-test", "prod"}},
                {true, new String[] {"studio-test", "production"}}, {true, new String[] {}}}) {
            try (var context = context((Boolean) off[0], (String[]) off[1])) {
                for (Class<?> bean : BEANS) assertEquals(0, context.getBeanNamesForType(bean).length, bean.getSimpleName());
            }
        }
    }

    @Test void reviewBodyParsesWithAndWithoutNotes() throws Exception {
        var json = tools.jackson.databind.json.JsonMapper.builder().build();
        var old = json.readValue("""
                {"submissionId":"a","digest":"b","requestId":"c","status":"REJECTED","feedback":"f"}""",
                StudioSubmissionReviewService.Decision.class);
        assertNull(old.notes());
        var withNotes = json.readValue("""
                {"submissionId":"a","digest":"b","requestId":"c","status":"REJECTED","feedback":"f",
                 "notes":[{"sceneId":"s","field":"prompt","start":1,"length":2,"note":"n😀"}]}""",
                StudioSubmissionReviewService.Decision.class);
        assertEquals(new StudioSubmissionReviewService.NoteInput("s", "prompt", 1, 2, "n😀"), withNotes.notes().getFirst());
    }
}
