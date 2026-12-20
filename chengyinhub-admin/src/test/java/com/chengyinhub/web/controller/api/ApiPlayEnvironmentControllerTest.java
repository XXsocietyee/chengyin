package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.support.PlayNodeAccessService;
import com.chengyinhub.business.service.support.StudioPlayEnvironmentService;
import com.chengyinhub.business.service.support.StudioPlayEnvironmentService.Snapshot;
import com.chengyinhub.business.service.support.rpg.FixedTopicWeatherProvider;
import com.chengyinhub.business.service.support.rpg.TopicEnvironmentService;
import com.chengyinhub.common.core.domain.AjaxResult;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ApiPlayEnvironmentControllerTest {
    private final CmsTopicMapper topics = mock(CmsTopicMapper.class);
    private final TopicRouteSessionMapper sessions = mock(TopicRouteSessionMapper.class);
    private final PlayNodeAccessService access = mock(PlayNodeAccessService.class);
    private final TopicEnvironmentService environment = new TopicEnvironmentService(
            new FixedTopicWeatherProvider("storm"), Clock.fixed(Instant.parse("2026-12-19T23:00:00Z"), ZoneOffset.UTC));
    private final StudioPlayEnvironmentService service = new StudioPlayEnvironmentService(topics, sessions, access, environment);
    private final PlayNodeAccessService.NodeScope scope = new PlayNodeAccessService.NodeScope(null, 42L, null, null, null, null);

    private AjaxResult read(Long member, Long topic) {
        var controller = new ApiPlayEnvironmentController(service) {
            @Override public Long getAppUserId() { return member; }
        };
        var response = new MockHttpServletResponse();
        var result = controller.snapshot(topic, response);
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        return result;
    }

    private CmsTopic visible(Long owner, String rules) {
        var topic = new CmsTopic();
        topic.setId(42L);
        topic.setMemberId(owner);
        topic.setAddressName("不应回传的地点");
        topic.setJourneyRulesJson(rules);
        when(topics.selectCmsTopicDetailById(42L, 7L)).thenReturn(topic);
        return topic;
    }

    private Snapshot snapshot() {
        var result = read(7L, 42L);
        assertEquals(200, result.get("code"));
        return assertInstanceOf(Snapshot.class, result.get("data"));
    }

    @Test void requiresTestProfileAndFlagAndRejectsProductionOverlays() {
        checkMapping(false, false, "studio-test");
        checkMapping(false, true, "druid");
        checkMapping(false, true, "studio-test", "prod");
        checkMapping(false, true, "studio-test", "production");
        checkMapping(true, true, "studio-test", "druid");
    }

    private void checkMapping(boolean expected, boolean flag, String... profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",
                    Map.of("chengyin.studio.preview-enabled", flag)));
            context.getBeanFactory().registerSingleton("topics", topics);
            context.getBeanFactory().registerSingleton("sessions", sessions);
            context.getBeanFactory().registerSingleton("access", access);
            context.getBeanFactory().registerSingleton("environmentService", environment);
            context.register(StudioPlayEnvironmentService.class, ApiPlayEnvironmentController.class);
            context.refresh();
            assertEquals(expected, !context.getBeansOfType(ApiPlayEnvironmentController.class).isEmpty());
            assertEquals(expected, !context.getBeansOfType(StudioPlayEnvironmentService.class).isEmpty());
        }
    }

    @Test void rejectsInvalidInputsBeforeReadingTopics() {
        assertEquals(401, read(null, 42L).get("code"));
        assertEquals(401, read(0L, 42L).get("code"));
        assertEquals(400, read(7L, 0L).get("code"));
        assertEquals(400, read(7L, null).get("code"));
        verifyNoInteractions(topics, access, sessions);
    }

    @Test void missingDeniedAndWrongScopeRevealNothingEvenWithMalformedPrivateRules() {
        var missing = read(7L, 42L);
        assertEquals(404, missing.get("code"));
        assertFalse(missing.containsKey("data"));
        verifyNoInteractions(access);
        visible(9L, "private-draft");
        when(access.resolveContext(7L, null, "42", scope))
                .thenReturn(new PlayNodeAccessService.Context(0L, 42L, true, false, false, null, null,
                        new PlayNodeAccessService.Failure(402, "private-denial")))
                .thenReturn(new PlayNodeAccessService.Context(0L, 43L, true, false, false, 2L, null, null))
                .thenReturn(new PlayNodeAccessService.Context(5L, 42L, false, false, false, 2L, null, null));
        for (int i = 0; i < 3; i++) assertEquals(missing, read(7L, 42L));
        verifyNoInteractions(sessions);
    }

    @Test void ownerGetsShanghaiClockButNeverDemoWeatherAddressOrFabricatedEvents() {
        visible(7L, """
                {"schemaVersion":1,"checkEnabled":true,"rpg":{"environment":{"enabled":true}}}
                """);
        var result = snapshot();
        assertEquals(42L, result.topicId());
        assertTrue(result.enabled());
        assertEquals(List.of("weather", "daypart", "weekpart", "season"), result.keys());
        assertEquals(Map.of("weather", "unknown", "daypart", "dawn", "weekpart", "weekend", "season", "winter"),
                result.environment());
        assertEquals("FALLBACK_UNKNOWN", result.sourceStatus());
        assertNotNull(result.fallbackReason());
        assertTrue(result.events().isEmpty());
        assertFalse(result.toString().contains("不应回传的地点"));
        verifyNoInteractions(access);
    }

    @Test void entitledSelfPlayerGetsOnlyConfiguredTimeKeys() {
        var topic = visible(9L, "private-draft");
        when(access.resolveContext(7L, null, "42", scope))
                .thenReturn(new PlayNodeAccessService.Context(0L, 42L, true, false, true, 2L, null, null));
        assertEquals("DISABLED", snapshot().sourceStatus());
        topic.setPublishedRouteGraphJson("""
                {"journeyRules":{"schemaVersion":1,"checkEnabled":true,"rpg":{"environment":{"enabled":true,"keys":["season"]}}}}
                """);
        var result = snapshot();
        assertEquals("AVAILABLE", result.sourceStatus());
        assertEquals(List.of("season"), result.keys());
        assertEquals(Map.of("season", "winter"), result.environment());
        assertNull(result.fallbackReason());
        var session = new TopicRouteSession();
        session.setActivityId(0L);
        session.setMemberId(7L);
        session.setTopicId(42L);
        session.setStatus(TopicRouteSession.STATUS_RUNNING);
        session.setConfigSnapshotJson("""
                {"journeyRules":{"schemaVersion":1,"checkEnabled":true,"rpg":{"environment":{"enabled":true,"keys":["daypart"]}}}}
                """);
        when(sessions.selectCurrentByOwner(0L, 42L, 7L)).thenReturn(session);
        assertEquals(Map.of("daypart", "dawn"), snapshot().environment());
        session.setMemberId(8L);
        assertEquals(404, read(7L, 42L).get("code"));
    }

    @Test void legacyTopicsStayDisabledAndBadRulesDoNotBecomeSuccessfulSnapshots() {
        visible(7L, null);
        assertEquals(new Snapshot(42L, false, List.of(), Map.of(), "DISABLED", null, List.of()), snapshot());
        visible(7L, """
                {"schemaVersion":1,"checkEnabled":true,"rpg":{"environment":{"enabled":true,"keys":["gps"]}}}
                """);
        var invalid = read(7L, 42L);
        assertEquals(422, invalid.get("code"));
        assertFalse(invalid.containsKey("data"));
    }
}
