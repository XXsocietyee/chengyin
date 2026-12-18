package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.creator.CreatorTemplateService;
import com.chengyinhub.business.creator.MiniTemplateRequest;
import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.dto.CmsTemplatePublishRequest;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.business.domain.dto.TopicUpdateDTO;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 迷你模板入口:开关默认关零副作用;提交只经既有草稿口 + V2 建题口(不另立发布器);任一步失败带阶段返回。
 */
class ApiCreatorMiniTemplateTest {

    private static final long ME = 12L;

    private ApiCreatorCenterController controller;
    private ISysConfigService config;
    private CreatorTemplateService creatorService;
    private ICmsTopicService topicService;
    private ApiTemplateController templateController;
    private ApiTopicController topicController;

    @BeforeEach
    void setUp() {
        controller = spy(new ApiCreatorCenterController());
        doReturn(ME).when(controller).getAppUserId();
        config = mock(ISysConfigService.class);
        creatorService = mock(CreatorTemplateService.class);
        topicService = mock(ICmsTopicService.class);
        templateController = mock(ApiTemplateController.class);
        topicController = mock(ApiTopicController.class);
        ReflectionTestUtils.setField(controller, "configService", config);
        ReflectionTestUtils.setField(controller, "creatorTemplateService", creatorService);
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(controller, "templateController", templateController);
        ReflectionTestUtils.setField(controller, "topicController", topicController);
        when(creatorService.inWriteTransaction(any())).thenAnswer(inv -> {
            @SuppressWarnings("unchecked")
            Supplier<AjaxResult> write = (Supplier<AjaxResult>) inv.getArgument(0);
            return write.get();
        });
    }

    private void flag(String value) {
        when(config.selectConfigByKey("feature.flag.miniTemplate")).thenReturn(value);
    }

    private static MiniTemplateRequest request() {
        MiniTemplateRequest r = new MiniTemplateRequest();
        r.setRequestId("mt-test-000001");
        r.setTitle("外滩老建筑");
        r.setCoverUrl("https://oss.example/cover.jpg");
        r.setCityCode("310100");
        r.setStops(new ArrayList<>(Arrays.asList(
                stop("和平饭店", 121.4905, 31.2400, "QUESTION"),
                stop("海关大楼", 121.4912, 31.2385, "PHOTO"),
                stop("外滩源", 121.4890, 31.2425, "SCAN"))));
        return r;
    }

    private static MiniTemplateRequest.Stop stop(String name, double lng, double lat, String type) {
        MiniTemplateRequest.Task t = new MiniTemplateRequest.Task();
        t.setType(type);
        t.setPrompt("看一看");
        if ("QUESTION".equals(type)) t.setAnswer("1929");
        MiniTemplateRequest.Stop s = new MiniTemplateRequest.Stop();
        s.setName(name);
        s.setLng(lng);
        s.setLat(lat);
        s.setTask(t);
        return s;
    }

    @Test
    void flagOffReturns404WithoutTouchingAnything() {
        flag(null);
        AjaxResult r = controller.miniSubmit(request());
        assertEquals(404, r.get(AjaxResult.CODE_TAG));
        AjaxResult walk = controller.walkSave(null);
        assertEquals(404, walk.get(AjaxResult.CODE_TAG));
        verifyNoInteractions(creatorService, templateController, topicController);
    }

    @Test
    void invalidPayloadIsRejectedBeforeAnyWrite() {
        flag("true");
        MiniTemplateRequest bad = request();
        bad.setStops(bad.getStops().subList(0, 2));
        AjaxResult r = controller.miniSubmit(bad);
        assertEquals(400, r.get(AjaxResult.CODE_TAG));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) r.get(AjaxResult.DATA_TAG);
        assertTrue(String.valueOf(data.get("issues")).contains("STOPS_COUNT"));
        verifyNoInteractions(templateController, topicController, creatorService);

        AjaxResult dry = controller.miniValidate(bad);
        assertEquals(200, dry.get(AjaxResult.CODE_TAG));
    }

    @Test
    void submitGoesThroughExistingDraftAndV2CreateChain() {
        flag("true");
        when(templateController.draft(any())).thenReturn(AjaxResult.success(81L), AjaxResult.success(82L),
                new AjaxResult(200, "操作成功", "83"));
        when(topicController.createTopicV2(any())).thenReturn(AjaxResult.success("已提交审核", 7002L));
        CmsTopic created = new CmsTopic();
        created.setId(7002L);
        when(topicService.selectCmsTopicById(7002L)).thenReturn(created);
        when(topicService.updateCmsTopic(any())).thenReturn(1);
        CreatorTemplateLineage lineage = new CreatorTemplateLineage();
        lineage.setOrigin(CreatorTemplateLineage.ORIGIN_BUILDER);
        lineage.setRootTopicId(7002L);
        when(creatorService.recordMiniTemplate(eq(ME), eq(7002L), any())).thenReturn(lineage);

        AjaxResult r = controller.miniSubmit(request());

        assertEquals(200, r.get(AjaxResult.CODE_TAG), String.valueOf(r));
        verify(creatorService).lineageByRequest(ME, "mt-test-000001");
        verify(creatorService).inWriteTransaction(any());
        ArgumentCaptor<CmsTemplatePublishRequest> drafts = ArgumentCaptor.forClass(CmsTemplatePublishRequest.class);
        verify(templateController, times(3)).draft(drafts.capture());
        assertEquals(Integer.valueOf(1), drafts.getAllValues().get(0).getValidationMethod());
        assertEquals(Integer.valueOf(2), drafts.getAllValues().get(1).getValidationMethod());
        assertEquals(Integer.valueOf(4), drafts.getAllValues().get(2).getValidationMethod());
        ArgumentCaptor<TopicCreateDTO> topic = ArgumentCaptor.forClass(TopicCreateDTO.class);
        verify(topicController).createTopicV2(topic.capture());
        assertEquals(Arrays.asList(81L, 82L, 83L), Arrays.asList(
                topic.getValue().getChapters().get(0).getNodes().get(0).getTemplateId(),
                topic.getValue().getChapters().get(0).getNodes().get(1).getTemplateId(),
                topic.getValue().getChapters().get(0).getNodes().get(2).getTemplateId()));
        ArgumentCaptor<CmsTopic> cityPatch = ArgumentCaptor.forClass(CmsTopic.class);
        verify(topicService).updateCmsTopic(cityPatch.capture());
        assertEquals("310100", cityPatch.getValue().getCityCode());
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) r.get(AjaxResult.DATA_TAG);
        assertEquals(7002L, data.get("topicId"));
        assertEquals("已提交审核", data.get("message"));
        assertEquals(3, ((List<?>) data.get("stops")).size());
    }

    @Test
    void editUsesExistingV2UpdateOnlyForOwnMiniTemplates() {
        flag("true");
        MiniTemplateRequest edit = request();
        edit.setTopicId(7002L);
        when(creatorService.requireOwnMini(ME, 7002L)).thenThrow(new ServiceException("无权操作", 403));
        AjaxResult denied = controller.miniSubmit(edit);
        assertEquals(403, denied.get(AjaxResult.CODE_TAG));
        verifyNoInteractions(templateController, topicController);
    }

    @Test
    void failingStopReturnsStageAndNeverCreatesTheTopic() {
        flag("true");
        when(templateController.draft(any())).thenReturn(AjaxResult.success(81L),
                AjaxResult.error("内容含有违规信息"));
        AjaxResult r = controller.miniSubmit(request());
        assertEquals(500, r.get(AjaxResult.CODE_TAG));
        assertEquals("内容含有违规信息", r.get(AjaxResult.MSG_TAG));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) r.get(AjaxResult.DATA_TAG);
        assertEquals("TEMPLATE", data.get("stage"));
        assertEquals(1, data.get("stopIndex"));
        verify(topicController, never()).createTopicV2(any());
        verify(topicController, never()).updateTopicV2(any(TopicUpdateDTO.class));
        verify(creatorService, never()).recordMiniTemplate(anyLong(), anyLong(), any());
    }

    @Test
    void sameRequestIdReplaysTheOriginalTopicWithoutWriting() {
        flag("true");
        CreatorTemplateLineage prior = new CreatorTemplateLineage();
        prior.setTopicId(7002L);
        prior.setOrigin(CreatorTemplateLineage.ORIGIN_BUILDER);
        when(creatorService.lineageByRequest(ME, "mt-test-000001")).thenReturn(prior);
        AjaxResult r = controller.miniSubmit(request());
        assertEquals(200, r.get(AjaxResult.CODE_TAG));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) r.get(AjaxResult.DATA_TAG);
        assertEquals(7002L, data.get("topicId"));
        assertEquals(true, data.get("replayed"));
        verify(creatorService, never()).inWriteTransaction(any());
        verifyNoInteractions(templateController, topicController);
    }
}
