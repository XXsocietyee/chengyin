package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.business.domain.dto.AnalyticsBatchDTO;
import com.chengyinhub.business.domain.dto.AnalyticsEventDTO;
import com.chengyinhub.business.service.IAnalyticsEventService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.enums.LimitType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.lang.reflect.Method;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ApiAnalyticsControllerTest {

    private IAnalyticsEventService analyticsEventService;
    private TestableApiAnalyticsController controller;

    @BeforeEach
    void setUp() {
        analyticsEventService = mock(IAnalyticsEventService.class);
        controller = new TestableApiAnalyticsController(1001L);
        ReflectionTestUtils.setField(controller, "analyticsEventService", analyticsEventService);
    }

    @Test
    void recordBatchRejectsUnkeyedGeneralEventBeforePersistence() {
        AjaxResult result = controller.recordBatch(batch(event("content_view", null)));
        assertRejectedOnly(result);
        assertEquals("埋点必须携带幂等键", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void conflictingIdentityReturnsFailureRatherThanSuccessAcceptedZero() {
        AnalyticsBatchDTO request = batch(event("content_view", "conflict"));
        when(analyticsEventService.recordEach(1001L, request.getEvents(), IAnalyticsPreferenceService.CHANNEL_UNREADABLE))
                .thenReturn(Collections.singletonList("IDEMPOTENCY_CONFLICT"));
        AjaxResult result = controller.recordBatch(request);
        assertRejectedOnly(result);
        assertEquals("事件幂等键已用于不同内容或未确认落库", result.get(AjaxResult.MSG_TAG));
        assertEquals("IDEMPOTENCY_CONFLICT", rejected(result).get(0).get("code"));
    }

    @Test
    void stageIssueReportRequiresKnownIssueKind() {
        AnalyticsEventDTO bad = event("stage_issue_report", "issue-1");
        bad.setPropertiesJson("{\"issueKind\":\"OTHER\"}");
        AjaxResult result = controller.recordBatch(batch(bad));
        assertEquals("问题分类不合法", result.get(AjaxResult.MSG_TAG));
        AnalyticsEventDTO missing = event("stage_issue_report", "issue-2");
        assertEquals("问题分类不合法", controller.recordBatch(batch(missing)).get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void playFlowEventsPassWhitelistValidation() {
        for (String name : new String[] { "stage_enter", "hint_open", "stage_skip", "assisted_complete",
                "wrong_answer", "material_view" }) {
            AnalyticsEventDTO item = event(name, "play-" + name);
            item.setPropertiesJson("{\"level\":1}");
            AjaxResult result = controller.recordBatch(batch(item));
            org.junit.jupiter.api.Assertions.assertNotEquals("不支持的埋点事件：" + name, result.get(AjaxResult.MSG_TAG));
        }
        AnalyticsEventDTO ok = event("stage_issue_report", "issue-3");
        ok.setPropertiesJson("{\"issueKind\":\"UNREADABLE\"}");
        org.junit.jupiter.api.Assertions.assertNotEquals("问题分类不合法", controller.recordBatch(batch(ok)).get(AjaxResult.MSG_TAG));
    }

    @Test
    void feedbackLoopEventsPassWhitelistAndStuckIsAnIssueKind() {
        stubAllStored();
        for (String name : new String[] { "play_hide", "verdict_wait", "flow_dead_end", "client_error" }) {
            AnalyticsEventDTO item = event(name, "loop-" + name);
            item.setBizType("topic_node");
            item.setBizId(7L);
            item.setPropertiesJson("{\"topicId\":\"42\",\"kind\":\"photo\"}");
            assertEquals(1, data(controller.recordBatch(batch(item))).get("accepted"), name);
        }
        AnalyticsEventDTO stuck = event("stage_issue_report", "issue-stuck");
        stuck.setBizType("topic_chapter");
        stuck.setPropertiesJson("{\"issueKind\":\"STUCK\",\"surface\":\"chapter_end\"}");
        assertEquals(1, data(controller.recordBatch(batch(stuck))).get("accepted"));
    }

    @Test
    void routeSurveyRequiresScoreOneToThree() {
        stubAllStored();
        AnalyticsEventDTO ok = event("route_survey", "survey-1");
        ok.setPropertiesJson("{\"score\":3,\"topicId\":\"42\"}");
        assertEquals(1, data(controller.recordBatch(batch(ok))).get("accepted"));
        for (String bad : new String[] { null, "{}", "{\"score\":0}", "{\"score\":4}", "{\"score\":\"3\"}" }) {
            AnalyticsEventDTO item = event("route_survey", "survey-bad");
            item.setPropertiesJson(bad);
            assertEquals("满意度不合法", controller.recordBatch(batch(item)).get(AjaxResult.MSG_TAG), String.valueOf(bad));
        }
    }

    @Test
    void purchaseAndPlayFunnelEventsPassWhitelistAndKeepSanitising() {
        for (String name : new String[] { "checkout_open", "checkout_profile_done", "pay_start", "pay_cancel",
                "pay_fail", "play_start", "route_finish", "finish_offer_shown", "finish_offer_click",
                "code_redeem_open", "code_redeem_success" }) {
            AnalyticsEventDTO item = event(name, "funnel-" + name);
            item.setBizType("topic");
            item.setBizId(42L);
            item.setPropertiesJson("{\"step\":1}");
            stubAllStored();
            AjaxResult result = controller.recordBatch(batch(item));
            assertEquals(1, data(result).get("accepted"), name);
        }
        // 既有属性清洗规则不因新事件放宽：敏感键仍整条拒绝。
        AnalyticsEventDTO sensitive = event("pay_fail", "funnel-sensitive");
        sensitive.setPropertiesJson("{\"phone\":\"13800000000\"}");
        assertEquals("事件属性不得包含敏感个人信息",
                controller.recordBatch(batch(sensitive)).get(AjaxResult.MSG_TAG));
    }

    @Test
    void appUsageEventsPassWhitelistAndKeepSanitising() {
        stubAllStored();
        AnalyticsEventDTO open = event("app_open", "app-open-1");
        assertEquals(1, data(controller.recordBatch(batch(open))).get("accepted"));
        AnalyticsEventDTO shareFail = event("content_share_fail", "share-fail-1");
        shareFail.setBizType("topic");
        shareFail.setBizId(42L);
        shareFail.setPropertiesJson("{\"channel\":\"album\"}");
        assertEquals(1, data(controller.recordBatch(batch(shareFail))).get("accepted"));
        shareFail.setPropertiesJson("{\"title\":\"x\"}");
        assertEquals("事件属性不得包含敏感个人信息",
                controller.recordBatch(batch(shareFail)).get(AjaxResult.MSG_TAG));
    }

    @Test
    void cityGameEventsAcceptOnlyTheAgreedCodes() {
        stubAllStored();
        for (String[] ok : new String[][] {
                {"city_game_start", "{\"game\":\"monopoly\"}"},
                {"city_game_start", "{\"game\":\"mist\",\"resumed\":true}"},
                {"city_game_finish", "{\"game\":\"orienteering\"}"},
                {"city_game_fail", "{\"game\":\"mist\",\"reason\":\"load\"}"},
                {"city_game_fail", "{\"game\":\"monopoly\",\"reason\":\"crash\"}"}}) {
            AnalyticsEventDTO item = event(ok[0], "game-ok");
            item.setBizType("city_game");
            item.setBizId(null);
            item.setPropertiesJson(ok[1]);
            assertEquals(1, data(controller.recordBatch(batch(item))).get("accepted"), ok[0] + ok[1]);
        }
        for (String[] bad : new String[][] {
                {"city_game_start", "city_game", "{\"game\":\"chess\"}"},
                {"city_game_start", "city_game", null},
                {"city_game_start", "topic", "{\"game\":\"mist\"}"},
                {"city_game_start", "city_game", "{\"game\":\"mist\",\"resumed\":\"yes\"}"},
                {"city_game_start", "city_game", "{\"game\":\"mist\",\"reason\":\"load\"}"},
                {"city_game_finish", "city_game", "{\"game\":\"mist\",\"city\":\"shanghai\"}"},
                {"city_game_fail", "city_game", "{\"game\":\"mist\"}"},
                {"city_game_fail", "city_game", "{\"game\":\"mist\",\"reason\":\"other\"}"}}) {
            AnalyticsEventDTO item = event(bad[0], "game-bad");
            item.setBizType(bad[1]);
            item.setBizId(null);
            item.setPropertiesJson(bad[2]);
            assertEquals("城市游戏埋点只接受约定的游戏与原因码",
                    controller.recordBatch(batch(item)).get(AjaxResult.MSG_TAG), bad[0] + bad[2]);
        }
        AnalyticsEventDTO linked = event("city_game_finish", "game-linked");
        linked.setBizType("city_game");
        linked.setBizId(7L);
        linked.setPropertiesJson("{\"game\":\"mist\"}");
        assertEquals("城市游戏埋点只接受约定的游戏与原因码",
                controller.recordBatch(batch(linked)).get(AjaxResult.MSG_TAG));
    }

    /** r17-L04:一条未知事件名只拒收它自己,同批合法事件照常落库 —— App 先发新名字也不会卡住整批。 */
    @Test
    void oneUnknownNameIsRefusedAloneAndTheRestIsStored() {
        when(analyticsEventService.recordEach(eq(1001L), org.mockito.ArgumentMatchers.argThat(
                events -> events != null && events.size() == 1 && "content_view".equals(events.get(0).getEventName())), eq(IAnalyticsPreferenceService.CHANNEL_UNREADABLE)))
                .thenReturn(java.util.Collections.singletonList(null));
        AjaxResult result = controller.recordBatch(batch(List.of(
                event("content_view", "known-1"), event("unknown_event", "unknown-1"))));
        assertEquals("不支持的埋点事件：unknown_event", result.get(AjaxResult.MSG_TAG));
        java.util.Map<?, ?> data = (java.util.Map<?, ?>) result.get(AjaxResult.DATA_TAG);
        assertEquals(1, data.get("accepted"));
        List<?> rejected = (List<?>) data.get("rejected");
        assertEquals(1, rejected.size());
        assertEquals("UNKNOWN_EVENT", ((java.util.Map<?, ?>) rejected.get(0)).get("code"));
    }

    @Test
    void recordBatchRejectsUnknownEventName() {
        AnalyticsBatchDTO batch = batch(event("unknown_event", "id-1"));

        AjaxResult result = controller.recordBatch(batch);

        assertRejectedOnly(result);
        assertEquals("不支持的埋点事件：unknown_event", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void authenticatedAnalyticsEndpointHasMemberRateLimit() throws Exception {
        Method method = ApiAnalyticsController.class.getMethod("recordBatch", AnalyticsBatchDTO.class);
        RateLimiter limiter = method.getAnnotation(RateLimiter.class);
        assertNotNull(limiter);
        assertEquals(LimitType.MEMBER, limiter.limitType());
        assertEquals(60, limiter.time());
        assertEquals(30, limiter.count());
    }

    @Test
    void recordBatchRejectsOnlyTheThirtySeventhUnknownEventAndStoresTheRest() {
        // r17-L04:以前一条未知事件让整批 50 条全部失败并永久滞留;现在只拒这一条,其余 49 条照常落库。
        List<AnalyticsEventDTO> events = new ArrayList<>();
        for (int i = 0; i < 50; i++) {
            events.add(event(i == 36 ? "client_only_event" : "content_view", "id-" + i));
        }
        stubAllStored();

        AjaxResult result = controller.recordBatch(batch(events));

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals(49, data(result).get("accepted"));
        List<Map<String, Object>> rejected = rejected(result);
        assertEquals(1, rejected.size());
        assertEquals(36, rejected.get(0).get("index"));
        assertEquals("id-36", rejected.get(0).get("idempotencyKey"));
        assertEquals("UNKNOWN_EVENT", rejected.get(0).get("code"));
        assertEquals("不支持的埋点事件：client_only_event", result.get(AjaxResult.MSG_TAG));
        verify(analyticsEventService).recordEach(eq(1001L), org.mockito.ArgumentMatchers.argThat(list -> list.size() == 49), eq(IAnalyticsPreferenceService.CHANNEL_UNREADABLE));
    }

    @Test
    void serviceConflictRejectsOnlyThatEvent() {
        AnalyticsBatchDTO request = batch(Arrays.asList(event("content_view", "a"), event("content_view", "b")));
        when(analyticsEventService.recordEach(1001L, request.getEvents(), IAnalyticsPreferenceService.CHANNEL_UNREADABLE))
                .thenReturn(Arrays.asList(null, "REGISTRATION_FACT"));
        AjaxResult result = controller.recordBatch(request);
        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals(1, data(result).get("accepted"));
        assertEquals("b", rejected(result).get(0).get("idempotencyKey"));
        assertEquals("成交埋点必须关联原报名事实", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void clockFastPhoneIsCorrectedByClientNowAtSendInsteadOfRejected() {
        // 手机快 10 分钟:occurredAt 和 clientNowAtSend 都快 10 分钟 → 校正后在窗口内。
        long fast = 10L * 60 * 1000;
        AnalyticsEventDTO item = event("chapter_enter", "fast-1");
        item.setOccurredAt(new Date(System.currentTimeMillis() + fast));
        AnalyticsBatchDTO request = batch(item);
        stubAllStored();
        assertEquals("TIME_WINDOW", rejected(controller.recordBatch(request)).get(0).get("code"));
        request.setClientNowAtSend(System.currentTimeMillis() + fast);
        AjaxResult result = controller.recordBatch(request);
        assertEquals(1, data(result).get("accepted"));
        assertEquals(0, rejected(result).size());
        // 落库时间不被改写,同一事件重放仍与首次一致。
        assertEquals(item.getOccurredAt().getTime(), request.getEvents().get(0).getOccurredAt().getTime());
    }

    private AjaxResult send(String key, long occurredAt, long clientNow) {
        AnalyticsEventDTO item = event("chapter_enter", key);
        item.setOccurredAt(new Date(occurredAt));
        AnalyticsBatchDTO request = batch(item);
        request.setClientNowAtSend(clientNow);
        AjaxResult result = controller.recordBatch(request);
        assertEquals(occurredAt, item.getOccurredAt().getTime(), "落库时间不改写,重放才对得上");
        return result;
    }

    /** r17 R3A:报一个离谱的发送时钟,不能把事件存到任意过去 / 未来日期。 */
    @Test
    void forgedSendClockCannotStoreEventsAtArbitraryTimes() {
        stubAllStored();
        long now = System.currentTimeMillis(), day = 24L * 60 * 60 * 1000;
        long[] offsets = {-3650 * day, -30 * day, -16 * day, 2 * day, 30 * day, 3650 * day};
        for (long offset : offsets) {
            AjaxResult result = send("forged" + offset, now + offset, now + offset);
            assertEquals("TIME_WINDOW", rejected(result).get(0).get("code"), offset / day + " 天");
        }
        assertEquals("TIME_WINDOW", rejected(send("overflow", Long.MAX_VALUE, 1L)).get(0).get("code"));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void phonesAFewHoursOffStillReportAndReplaysStayAccepted() {
        stubAllStored();
        long now = System.currentTimeMillis(), hour = 60L * 60 * 1000;
        for (long off : new long[] {-23 * hour, -8 * hour, 5 * hour, 12 * hour, 23 * hour}) {
            long happened = now + off - 60_000L;
            assertEquals(1, data(send("off" + off, happened, now + off)).get("accepted"), off / hour + " 小时");
            // 同一条再发一次(弱网重发):原始时间不变,仍被接受,交给幂等键确认
            assertEquals(1, data(send("off" + off, happened, now + off + 60_000L)).get("accepted"));
        }
    }

    @Test
    void clockCorrectionIsCappedAtTwentyFourHours() {
        long now = System.currentTimeMillis(), day = 24L * 60 * 60 * 1000;
        assertEquals(day, ApiAnalyticsController.clockSkew(1L));
        assertEquals(-day, ApiAnalyticsController.clockSkew(Long.MAX_VALUE));
        assertEquals(0, ApiAnalyticsController.clockSkew(now));
        assertTrue(ApiAnalyticsController.storable(now + day, now));
        assertFalse(ApiAnalyticsController.storable(now + day + 6L * 60 * 1000, now));
        assertFalse(ApiAnalyticsController.storable(now - 15 * day - 1, now));
    }

    @Test
    void stuckVisibilityEventsAreWhitelisted() {
        stubAllStored();
        for (String name : new String[] { "chapter_enter", "chapter_end_shown", "chapter_continue_tap", "tap_dead",
                "kit_fail", "analytics_reject" }) {
            AnalyticsEventDTO item = event(name, "stuck-" + name);
            item.setBizType("topic_chapter");
            item.setPropertiesJson("{\"topicId\":\"12\",\"runId\":\"34\",\"chapterIdx\":2,\"blocked\":\"read_cursor\",\"control\":\"chapter_continue\",\"code\":\"subpkg_load\",\"attempt\":3}");
            AjaxResult result = controller.recordBatch(batch(item));
            assertEquals(1, data(result).get("accepted"), name);
        }
    }

    @Test
    void recordBatchRejectsMoreThanFiftyEvents() {
        List<AnalyticsEventDTO> events = new ArrayList<>();
        for (int i = 0; i < 51; i++) {
            events.add(event("content_view", "id-" + i));
        }

        AjaxResult result = controller.recordBatch(batch(events));

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("单次最多上报50条事件", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void recordBatchRejectsSensitiveAnalyticsProperties() {
        AnalyticsEventDTO event = event("content_view", "id-sensitive");
        event.setPropertiesJson("{\"phone\":\"13800138000\",\"address\":\"上海\"}");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("事件属性不得包含敏感个人信息", result.get(AjaxResult.MSG_TAG));
    }

    @SuppressWarnings("unchecked")
    @Test
    void recordBatchReturnsAcceptedCountFromService() {
        AnalyticsBatchDTO batch = batch(event("content_view", "id-1"));
        stubAllStored();

        AjaxResult result = controller.recordBatch(batch);

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        Map<String, Object> data = (Map<String, Object>) result.get(AjaxResult.DATA_TAG);
        assertEquals(1, data.get("accepted"));
        verify(analyticsEventService).recordEach(eq(1001L), eq(batch.getEvents()), eq(IAnalyticsPreferenceService.CHANNEL_UNREADABLE));
    }

    @Test
    void recordBatchAcceptsDistinctCommunityPostConsumptionEvents() {
        List<AnalyticsEventDTO> events = Arrays.asList(
                event("community_post_impression", "post-impression-42"),
                event("community_post_open", "post-open-42"),
                event("community_post_qualified_view", "post-qualified-42"));
        for (AnalyticsEventDTO event : events) {
            event.setBizType("community_post");
            event.setActorScope("member:1001");
        }
        AnalyticsBatchDTO batch = batch(events);
        when(analyticsEventService.visibleCommunityPostAuthor(1001L, 10L)).thenReturn(2002L);
        stubAllStored();

        AjaxResult result = controller.recordBatch(batch);

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        verify(analyticsEventService).visibleCommunityPostAuthor(1001L, 10L);
        verify(analyticsEventService).recordEach(eq(1001L), eq(batch.getEvents()), eq(IAnalyticsPreferenceService.CHANNEL_UNREADABLE));
    }

    @Test
    void recordBatchRejectsOversizedScalarFieldBeforePersistence() {
        AnalyticsEventDTO event = event("content_view", "id-long-path");
        event.setPagePath(String.join("", Collections.nCopies(256, "x")));

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("事件字段超过长度限制", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsCommunityEventCapturedUnderAnotherPrincipalGeneration() {
        AnalyticsEventDTO event = event("community_post_open", "post-open-42");
        event.setBizType("community_post");
        event.setActorScope("member:2002");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("登录状态已变化，请丢弃旧埋点", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsCommunityNamedEventWithMismatchedBizType() {
        AnalyticsEventDTO event = event("community_post_open", "post-open-wrong-type");
        event.setBizType("template");
        event.setActorScope("member:1001");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("社区事件业务类型必须为 community_post", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchNormalizesBizTypeBeforeCommunitySecurityChecks() {
        AnalyticsEventDTO event = event("content_like", "like-42");
        event.setBizType(" COMMUNITY_POST ");
        event.setBizId(42L);
        event.setActorScope("member:1001");
        when(analyticsEventService.visibleCommunityPostAuthor(1001L, 42L)).thenReturn(2002L);
        AnalyticsBatchDTO batch = batch(event);
        stubAllStored();

        AjaxResult result = controller.recordBatch(batch);

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals("community_post", event.getBizType());
        verify(analyticsEventService).visibleCommunityPostAuthor(1001L, 42L);
    }

    @Test
    void recordBatchRejectsBizTypeOutsideCanonicalWireFormat() {
        AnalyticsEventDTO event = event("content_view", "bad-biz-type");
        event.setBizType("community/post");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("业务类型格式不合法", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsAnyScopedEventCapturedUnderAnotherPrincipalGeneration() {
        AnalyticsEventDTO event = event("search_submit", "search-42");
        event.setActorScope("member:2002");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("登录状态已变化，请丢弃旧埋点", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsCommunityEventWithoutIdempotencyKey() {
        AnalyticsEventDTO event = event("community_post_open", null);
        event.setBizType("community_post");
        event.setActorScope("member:1001");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("社区埋点必须携带幂等键", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsOccurredAtOutsideTheBoundedLateArrivalWindow() {
        AnalyticsEventDTO event = event("community_post_open", "post-open-old");
        event.setBizType("community_post");
        event.setActorScope("member:1001");
        event.setOccurredAt(new Date(System.currentTimeMillis() - 15L * 24 * 60 * 60 * 1000));

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("事件时间超出允许窗口", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsOccurredAtBeyondSmallClockSkew() {
        AnalyticsEventDTO event = event("community_post_open", "post-open-future");
        event.setBizType("community_post");
        event.setActorScope("member:1001");
        event.setOccurredAt(new Date(System.currentTimeMillis() + 6L * 60 * 1000));

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("事件时间超出允许窗口", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsAnonymousQualifiedViewBecausePilotDenominatorRequiresAUser() {
        controller = new TestableApiAnalyticsController(null);
        ReflectionTestUtils.setField(controller, "analyticsEventService", analyticsEventService);
        AnalyticsEventDTO event = event("community_post_qualified_view", "post-qualified-42");
        event.setBizType("community_post");
        event.setBizId(42L);
        event.setActorScope("anonymous");

        AjaxResult result = controller.recordBatch(batch(event));

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("行为采集需要登录", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsAnonymousFinancialEvents() {
        controller = new TestableApiAnalyticsController(null);
        ReflectionTestUtils.setField(controller, "analyticsEventService", analyticsEventService);
        AnalyticsEventDTO event = event("payment_success", "fake-payment");

        AjaxResult result = controller.recordBatch(batch(event));

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("行为采集需要登录", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsQualifiedViewWithoutPostId() {
        AnalyticsEventDTO event = event("community_post_qualified_view", "post-qualified-missing");
        event.setBizType("community_post");
        event.setBizId(null);
        event.setActorScope("member:1001");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("社区埋点必须关联有效帖文", result.get(AjaxResult.MSG_TAG));
        verifyNoInteractions(analyticsEventService);
    }

    @Test
    void recordBatchRejectsQualifiedViewForMissingOrInvisiblePost() {
        AnalyticsEventDTO event = event("community_post_qualified_view", "post-qualified-42");
        event.setBizType("community_post");
        event.setBizId(42L);
        event.setActorScope("member:1001");
        when(analyticsEventService.visibleCommunityPostAuthor(1001L, 42L)).thenReturn(null);

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("帖文不存在或不可见", result.get(AjaxResult.MSG_TAG));
        verify(analyticsEventService).visibleCommunityPostAuthor(1001L, 42L);
    }

    @Test
    void recordBatchRejectsQualifiedViewFromPostAuthor() {
        AnalyticsEventDTO event = event("community_post_qualified_view", "post-qualified-own");
        event.setBizType("community_post");
        event.setBizId(42L);
        event.setActorScope("member:1001");
        when(analyticsEventService.visibleCommunityPostAuthor(1001L, 42L)).thenReturn(1001L);

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("帖文不可见或不能计入合格阅读", result.get(AjaxResult.MSG_TAG));
        verify(analyticsEventService).visibleCommunityPostAuthor(1001L, 42L);
        verifyNoMoreInteractions(analyticsEventService);
    }

    @Test
    void recordBatchAcceptsRoamAiSurfaceEventWithoutSensitiveProperties() {
        AnalyticsEventDTO event = event("roam_route_story_shown", "id-roam-story");
        event.setBizId(0L);
        event.setPropertiesJson("{}");
        AnalyticsBatchDTO batch = batch(event);
        stubAllStored();

        AjaxResult result = controller.recordBatch(batch);

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        verify(analyticsEventService).recordEach(eq(1001L), eq(batch.getEvents()), eq(IAnalyticsPreferenceService.CHANNEL_UNREADABLE));
    }

    @Test
    void recordBatchRejectsRoamAiSurfaceEventLinkedToPoiOrStory() {
        AnalyticsEventDTO event = event("roam_poi_meaning_shown", "id-roam-poi");
        event.setBizId(12L);
        event.setPropertiesJson("{}");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("漫游 AI 表面埋点不得关联业务对象或携带属性", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void recordBatchRejectsRoamAiSurfaceEventWithAnyProperty() {
        AnalyticsEventDTO event = event("roam_footprint_hint_shown", "id-roam-footprint");
        event.setBizId(0L);
        event.setPropertiesJson("{\"x\":1}");

        AjaxResult result = controller.recordBatch(batch(event));

        assertRejectedOnly(result);
        assertEquals("漫游 AI 表面埋点不得关联业务对象或携带属性", result.get(AjaxResult.MSG_TAG));
    }

    private void stubAllStored() {
        when(analyticsEventService.recordEach(eq(1001L), org.mockito.ArgumentMatchers.any(), eq(IAnalyticsPreferenceService.CHANNEL_UNREADABLE))).thenAnswer(invocation -> {
            List<?> events = invocation.getArgument(1);
            return new ArrayList<String>(Collections.nCopies(events.size(), (String) null));
        });
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(AjaxResult result) {
        return (Map<String, Object>) result.get(AjaxResult.DATA_TAG);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> rejected(AjaxResult result) {
        return (List<Map<String, Object>>) data(result).get("rejected");
    }

    /** r17-L04:单条不合法 = 200 + accepted 0 + rejected[该条],msg 保留原拒收文案。 */
    private static void assertRejectedOnly(AjaxResult result) {
        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals(0, data(result).get("accepted"));
        assertEquals(1, rejected(result).size());
    }

    private static AnalyticsBatchDTO batch(AnalyticsEventDTO event) {
        return batch(Collections.singletonList(event));
    }

    private static AnalyticsBatchDTO batch(List<AnalyticsEventDTO> events) {
        AnalyticsBatchDTO batch = new AnalyticsBatchDTO();
        batch.setEvents(events);
        return batch;
    }

    private static AnalyticsEventDTO event(String eventName, String idempotencyKey) {
        AnalyticsEventDTO event = new AnalyticsEventDTO();
        event.setEventName(eventName);
        event.setIdempotencyKey(idempotencyKey);
        event.setPagePath("/pages/template/index");
        event.setBizType("template");
        event.setBizId(10L);
        event.setOccurredAt(new Date());
        return event;
    }

    private static class TestableApiAnalyticsController extends ApiAnalyticsController {
        private final Long appUserId;

        private TestableApiAnalyticsController(Long appUserId) {
            this.appUserId = appUserId;
        }

        @Override
        public Long getAppUserId() {
            return appUserId;
        }
    }
}
