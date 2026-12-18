package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.creator.CreatorTemplateService;
import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ApiCreatorForkStatsTest {

    private ApiCreatorCenterController controller;
    private ISysConfigService config;
    private CreatorTemplateService service;

    @BeforeEach
    void setUp() {
        controller = spy(new ApiCreatorCenterController());
        config = mock(ISysConfigService.class);
        service = mock(CreatorTemplateService.class);
        ReflectionTestUtils.setField(controller, "configService", config);
        ReflectionTestUtils.setField(controller, "creatorTemplateService", service);
    }

    private void login(Long memberId) {
        if (memberId == null) doThrow(new RuntimeException("no token")).when(controller).getAppUserId();
        else doReturn(memberId).when(controller).getAppUserId();
    }

    private static Map<String, Object> body(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    @Test
    void anonymousReadsStillObeyTheFlag() {
        login(null);
        assertEquals(404, controller.forkCredits(body("topicId", 7002)).get(AjaxResult.CODE_TAG));
        assertEquals(404, controller.stats(body("memberId", 12)).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(service);
    }

    @Test
    void guestsCanReadPublicCreditsAndStatsButNeedLoginForSelf() {
        when(config.selectConfigByKey("feature.flag.miniTemplate")).thenReturn("true");
        login(null);
        when(service.credits(null, 7002L)).thenReturn(Collections.singletonMap("topicId", 7002L));
        assertEquals(200, controller.forkCredits(body("topicId", 7002)).get(AjaxResult.CODE_TAG));
        when(service.stats(null, 12L)).thenReturn(Collections.singletonMap("memberId", 12L));
        assertEquals(200, controller.stats(body("memberId", 12)).get(AjaxResult.CODE_TAG));
        assertEquals(401, controller.stats(body()).get(AjaxResult.CODE_TAG));
        assertEquals(401, controller.templates(body("tab", "MINE")).get(AjaxResult.CODE_TAG));
        assertEquals(401, controller.fork(body("sourceTopicId", 7002, "targetCityCode", "110100",
                "requestId", "fork-0001")).get(AjaxResult.CODE_TAG));
    }

    @Test
    void forkNeedsRequestIdAndRunsInsideAWriteReceipt() {
        when(config.selectConfigByKey("feature.flag.miniTemplate")).thenReturn("1");
        login(34L);
        assertEquals(400, controller.fork(body("sourceTopicId", 7002, "targetCityCode", "110100"))
                .get(AjaxResult.CODE_TAG));
        when(service.fork(34L, 7002L, "110100", "fork-0001")).thenReturn(Collections.singletonMap("topicId", 7105L));
        AjaxResult r = controller.fork(body("sourceTopicId", 7002, "targetCityCode", "110100", "requestId", "fork-0001"));
        assertEquals(200, r.get(AjaxResult.CODE_TAG));
        verify(service).lineageByRequest(34L, "fork-0001");

        CreatorTemplateLineage prior = new CreatorTemplateLineage();
        prior.setTopicId(7105L);
        when(service.lineageByRequest(34L, "fork-0002")).thenReturn(prior);
        AjaxResult replay = controller.fork(body("sourceTopicId", 7002, "targetCityCode", "110100", "requestId", "fork-0002"));
        assertEquals(200, replay.get(AjaxResult.CODE_TAG));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) replay.get(AjaxResult.DATA_TAG);
        assertEquals(true, data.get("replayed"));
        verify(service, never()).fork(eq(34L), eq(7002L), eq("110100"), eq("fork-0002"));
    }
}
