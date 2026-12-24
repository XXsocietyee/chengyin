package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.dto.TopicAuthorEditDTO;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IMerchantBusinessStatusService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IViewCollaboratorsService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Collections;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** 已发布的路线内容只给作者本人的编辑接口,作者页照旧能看。 */
class ApiTopicAuthorPublishedGraphTest {
    private static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();
    private static final String GRAPH = "{\"runtimeSnapshotVersion\":1}";

    private static CmsTopic topic() {
        CmsTopic topic = new CmsTopic();
        topic.setId(7001L); topic.setMemberId(901L); topic.setDelFlag(0); topic.setStatus(0); topic.setUserStatus(0);
        topic.setProductType(1); topic.setPublishMode("pro"); topic.setLifecycle(0); topic.setName("测试主题");
        topic.setPublishedRouteGraphJson(GRAPH);
        return topic;
    }

    @Test void theAuthorStillGetsThePublishedGraph() throws Exception {
        JsonNode sent = JSON.readTree(JSON.writeValueAsString(controller(901L).topicEditDetail("7001", null)));
        assertEquals(200, sent.path("code").asInt(), sent.toString());
        assertEquals(GRAPH, sent.path("data").path("topic").path("publishedRouteGraphJson").asText());
    }

    @Test void theAuthorCopyKeepsItToo() {
        CmsTopic topic = topic();
        topic.setAuthorView(true);
        assertEquals(GRAPH, JSON.valueToTree(new TopicAuthorEditDTO(topic)).path("publishedRouteGraphJson").asText());
    }

    @Test void nobodyElseCanOpenTheAuthorDetail() throws Exception {
        String sent = JSON.writeValueAsString(controller(902L).topicEditDetail("7001", null));
        assertTrue(!sent.contains("runtimeSnapshotVersion"), sent);
    }

    @Test void everywhereElseItIsNullAndTheSwitchIsNotOnTheWire() throws Exception {
        JsonNode sent = JSON.valueToTree(topic());
        assertTrue(sent.path("publishedRouteGraphJson").isNull(), sent.toString());
        assertTrue(!sent.has("authorView"), sent.toString());
        CmsTopic read = new ObjectMapper().configure(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
                .readValue("{\"publishedRouteGraphJson\":\"x\",\"authorView\":true}", CmsTopic.class);
        assertEquals("x", read.getPublishedRouteGraphJson());
        assertTrue(!read.isAuthorView(), "外面传进来的不能打开它");
    }

    private static ApiTopicController controller(long viewer) {
        ICmsTopicService topics = mock(ICmsTopicService.class);
        when(topics.selectCmsTopicById(7001L)).thenReturn(topic());
        when(topics.selectTopicIsDraft(7001L)).thenReturn(1);
        ICmsTopicChapterService chapters = mock(ICmsTopicChapterService.class);
        when(chapters.selectCmsTopicChapterList(any())).thenReturn(Collections.emptyList());
        IOmsTicketService tickets = mock(IOmsTicketService.class);
        when(tickets.selectOmsTicketList(any())).thenReturn(Collections.emptyList());
        IViewCollaboratorsService people = mock(IViewCollaboratorsService.class);
        when(people.selectViewCollaboratorsList(any())).thenReturn(Collections.emptyList());
        ApiTopicController controller = spy(new ApiTopicController());
        doReturn(viewer).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "merchantBusinessStatusService", mock(IMerchantBusinessStatusService.class));
        ReflectionTestUtils.setField(controller, "cmsTopicService", topics);
        ReflectionTestUtils.setField(controller, "cmsTopicChapterService", chapters);
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", mock(ICmsTopicNodeService.class));
        ReflectionTestUtils.setField(controller, "omsTicketService", tickets);
        ReflectionTestUtils.setField(controller, "viewCollaboratorsService", people);
        return controller;
    }
}
