package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.creator.CreatorTemplateService;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ApiCreatorForkStatsTest {

    private ApiCreatorCenterController controller;
    private ISysConfigService config;
    private CreatorTemplateService service;
    private AuthorWriteReceiptService receipts;

    @BeforeEach
    void setUp() {
        controller = spy(new ApiCreatorCenterController());
        config = mock(ISysConfigService.class);
        service = mock(CreatorTemplateService.class);
        receipts = mock(AuthorWriteReceiptService.class);
        ReflectionTestUtils.setField(controller, "configService", config);
        ReflectionTestUtils.setField(controller, "creatorTemplateService", service);
        ReflectionTestUtils.setField(controller, "authorWriteReceipts", receipts);
        when(receipts.execute(anyLong(), anyString(), anyString(), any(), any())).thenAnswer(inv -> {
            @SuppressWarnings("unchecked")
            Supplier<AjaxResult> write = (Supplier<AjaxResult>) inv.getArgument(4);
            return write.get();
        });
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
        verify(receipts).execute(eq(34L), eq("MINI_TEMPLATE_FORK"), eq("fork-0001"), any(), any());
    }
}
