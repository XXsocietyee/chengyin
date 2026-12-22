package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.dto.AnalyticsBatchDTO;
import com.chengyinhub.business.domain.dto.AnalyticsEventDTO;
import com.chengyinhub.business.service.IAnalyticsEventService;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 使用数据开关的两个 HTTP 入口：事件上报的提前返回，以及 /api/privacy/analytics/state|set。 */
class AnalyticsOptOutControllerTest {

    @Test
    void switchedOffMemberIsAcknowledgedWithFullCountAndNothingIsRecorded() {
        IAnalyticsEventService events = mock(IAnalyticsEventService.class);
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        when(prefs.gate(eq(1001L), any())).thenReturn(IAnalyticsPreferenceService.Gate.DROP_ALL);
        ApiAnalyticsController controller = analytics(1001L, events, prefs);

        // 社区事件带着别人的 actorScope：开关关掉时连业务读取都不做，直接正常确认。
        AnalyticsEventDTO stale = event("community_post_open", "k2");
        stale.setBizType("community_post");
        stale.setBizId(42L);
        stale.setActorScope("member:9");
        AjaxResult result = controller.recordBatch(batch(event("content_view", "k1"), stale));

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals(2, ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("accepted"), "旧版 App 按 accepted == 批大小出队");
        assertEquals(java.util.List.of(), ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("rejected"), "新客户端按 accepted + rejected 出队");
        verifyNoInteractions(events);
    }

    @Test
    void switchedOnMemberGoesThroughTheNormalWritePath() {
        IAnalyticsEventService events = mock(IAnalyticsEventService.class);
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        when(prefs.gate(eq(1001L), any())).thenReturn(IAnalyticsPreferenceService.Gate.KEEP_ALL);
        AnalyticsBatchDTO request = batch(event("content_view", "k1"));
        when(events.recordEach(1001L, request.getEvents(), IAnalyticsPreferenceService.CHANNEL_UNREADABLE))
                .thenReturn(java.util.Collections.singletonList(null));

        AjaxResult result = analytics(1001L, events, prefs).recordBatch(request);

        assertEquals(1, ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("accepted"));
        verify(events).recordEach(1001L, request.getEvents(), IAnalyticsPreferenceService.CHANNEL_UNREADABLE);
    }

    @Test
    void guestStillCannotSendEventsAndTheSwitchIsNotConsulted() {
        IAnalyticsEventService events = mock(IAnalyticsEventService.class);
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        AjaxResult result = analytics(null, events, prefs).recordBatch(batch(event("content_view", "k1")));
        assertEquals("行为采集需要登录", result.get(AjaxResult.MSG_TAG));
        verify(prefs, never()).gate(any(), any());
        verifyNoInteractions(events);
    }

    @Test
    void stateAndSetOnlyTouchTheSignedInMember() {
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        Date changed = new Date(1_766_000_000_000L);
        when(prefs.state(eq(1001L), any())).thenReturn(new IAnalyticsPreferenceService.State(true, null, "DEFAULT"));
        when(prefs.set(1001L, false)).thenReturn(new IAnalyticsPreferenceService.State(false, changed, "MEMBER"));
        ApiPrivacyAnalyticsController controller = privacy(1001L, prefs);

        Map<?, ?> state = (Map<?, ?>) controller.state().get(AjaxResult.DATA_TAG);
        assertEquals(Boolean.TRUE, state.get("enabled"));
        assertEquals("DEFAULT", state.get("source"));

        Map<String, Object> body = new HashMap<>();
        body.put("enabled", false);
        body.put("memberId", 9L); // 请求体里的别人 id 不起作用
        Map<?, ?> set = (Map<?, ?>) controller.set(body).get(AjaxResult.DATA_TAG);
        assertEquals(Boolean.FALSE, set.get("enabled"));
        assertEquals(changed, set.get("changedAt"));
        verify(prefs).set(1001L, false);
        verify(prefs, never()).set(org.mockito.ArgumentMatchers.eq(9L), anyBoolean());
    }

    @Test
    void setRequiresLoginAndABoolean() {
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        assertEquals(ApiPrivacyAnalyticsController.LOGIN_REQUIRED,
                privacy(null, prefs).set(Map.of("enabled", false)).get("errorCode"));
        assertEquals(ApiPrivacyAnalyticsController.LOGIN_REQUIRED, privacy(null, prefs).state().get("errorCode"));
        ApiPrivacyAnalyticsController controller = privacy(1001L, prefs);
        assertEquals(ApiPrivacyAnalyticsController.ENABLED_REQUIRED, controller.set(null).get("errorCode"));
        assertEquals(ApiPrivacyAnalyticsController.ENABLED_REQUIRED, controller.set(Map.of("enabled", "false")).get("errorCode"));
        verifyNoInteractions(prefs);
    }

    @Test
    void storageFailureIsReportedNotSilentlyTreatedAsSaved() {
        IAnalyticsPreferenceService prefs = mock(IAnalyticsPreferenceService.class);
        when(prefs.set(1001L, false)).thenThrow(new IllegalStateException("down"));
        when(prefs.state(eq(1001L), any())).thenThrow(new IllegalStateException("down"));
        ApiPrivacyAnalyticsController controller = privacy(1001L, prefs);
        assertEquals(ApiPrivacyAnalyticsController.UNAVAILABLE, controller.set(Map.of("enabled", false)).get("errorCode"));
        assertEquals(ApiPrivacyAnalyticsController.UNAVAILABLE, controller.state().get("errorCode"));
    }

    @Test
    void theSessionChannelDecidesTheDefaultAndStateAnswersForTheCallingSession() {
        com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper none =
                mock(com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper.class);
        IAnalyticsPreferenceService prefs = new com.chengyinhub.business.service.impl.AnalyticsPreferenceServiceImpl(none, false, true);
        Map<?, ?> app = (Map<?, ?>) privacyIn(com.chengyinhub.common.core.domain.model.LoginAppUser.CHANNEL_IOS_APP, prefs)
                .state().get(AjaxResult.DATA_TAG);
        assertEquals(Boolean.FALSE, app.get("enabled"));
        assertEquals(null, app.get("changedAt"));
        assertEquals("DEFAULT", app.get("source"));
        Map<?, ?> mini = (Map<?, ?>) privacyIn(com.chengyinhub.common.core.domain.model.LoginAppUser.CHANNEL_MINI_PROGRAM, prefs)
                .state().get(AjaxResult.DATA_TAG);
        assertEquals(Boolean.TRUE, mini.get("enabled"));

        IAnalyticsEventService events = mock(IAnalyticsEventService.class);
        ApiAnalyticsController controller = new ApiAnalyticsController() {
            @Override
            public Long getAppUserId() {
                return 1001L;
            }

            @Override
            public com.chengyinhub.common.core.domain.model.LoginAppUser getLoginAppUser() {
                return session(com.chengyinhub.common.core.domain.model.LoginAppUser.CHANNEL_IOS_APP);
            }
        };
        ReflectionTestUtils.setField(controller, "analyticsEventService", events);
        ReflectionTestUtils.setField(controller, "analyticsPreferenceService", prefs);
        AjaxResult result = controller.recordBatch(batch(event("content_view", "k1"), event("content_view", "k2")));
        assertEquals(2, ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("accepted"));
        verifyNoInteractions(events);
    }

    @Test
    void unreadableSessionIsTreatedAsTheApp() {
        ApiAnalyticsController controller = new ApiAnalyticsController() {
            @Override
            public com.chengyinhub.common.core.domain.model.LoginAppUser getLoginAppUser() {
                throw new IllegalStateException("no session");
            }
        };
        assertEquals(IAnalyticsPreferenceService.CHANNEL_UNREADABLE, ApiPrivacyAnalyticsController.sessionChannel(controller));
        ApiAnalyticsController oldSession = new ApiAnalyticsController() {
            @Override
            public com.chengyinhub.common.core.domain.model.LoginAppUser getLoginAppUser() {
                return session(null);
            }
        };
        assertEquals(null, ApiPrivacyAnalyticsController.sessionChannel(oldSession), "会话在但没有渠道 = 旧会话");
    }

    private static com.chengyinhub.common.core.domain.model.LoginAppUser session(String channel) {
        com.chengyinhub.common.core.domain.model.LoginAppUser session = new com.chengyinhub.common.core.domain.model.LoginAppUser();
        session.setLoginChannel(channel);
        return session;
    }

    private static ApiPrivacyAnalyticsController privacyIn(String channel, IAnalyticsPreferenceService prefs) {
        return new ApiPrivacyAnalyticsController(prefs) {
            @Override
            public Long getAppUserId() {
                return 1001L;
            }

            @Override
            public com.chengyinhub.common.core.domain.model.LoginAppUser getLoginAppUser() {
                return session(channel);
            }
        };
    }

    private static ApiAnalyticsController analytics(Long member, IAnalyticsEventService events,
                                                    IAnalyticsPreferenceService prefs) {
        ApiAnalyticsController controller = new ApiAnalyticsController() {
            @Override
            public Long getAppUserId() {
                return member;
            }
        };
        ReflectionTestUtils.setField(controller, "analyticsEventService", events);
        ReflectionTestUtils.setField(controller, "analyticsPreferenceService", prefs);
        return controller;
    }

    private static ApiPrivacyAnalyticsController privacy(Long member, IAnalyticsPreferenceService prefs) {
        return new ApiPrivacyAnalyticsController(prefs) {
            @Override
            public Long getAppUserId() {
                return member;
            }
        };
    }

    private static AnalyticsBatchDTO batch(AnalyticsEventDTO... events) {
        AnalyticsBatchDTO batch = new AnalyticsBatchDTO();
        batch.setEvents(Arrays.asList(events));
        return batch;
    }

    private static AnalyticsEventDTO event(String name, String key) {
        AnalyticsEventDTO event = new AnalyticsEventDTO();
        event.setEventName(name);
        event.setIdempotencyKey(key);
        event.setSource("ios_app");
        event.setOccurredAt(new Date());
        return event;
    }
}
