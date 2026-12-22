package com.chengyinhub.web.service.play;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** 业主 12-19 #39:小程序买的票在 App 全量可玩 —— 每个节点、每种任务类型、完整(去敏)配置。 */
class OwnedPlayManifestApplicationTest {
    private static final long PLAYER = 7L, TOPIC = 40L, ACTIVITY = 60L;
    private ICmsRegistrationService registrations;
    private ICmsTopicNodeService nodes;
    private ICmsMemberTemplateService templates;
    private OwnedPlayManifestApplication app;
    private final List<CmsTopicNode> topicNodes = new ArrayList<>();
    private final List<CmsMemberTemplate> topicTemplates = new ArrayList<>();

    @BeforeEach void setUp() {
        registrations = mock(ICmsRegistrationService.class);
        ICmsTopicService topics = mock(ICmsTopicService.class);
        ICmsActivityService activities = mock(ICmsActivityService.class);
        IOmsTicketService tickets = mock(IOmsTicketService.class);
        nodes = mock(ICmsTopicNodeService.class);
        templates = mock(ICmsMemberTemplateService.class);
        CmsTopic topic = new CmsTopic(); topic.setId(TOPIC); topic.setName("城墙夜谈");
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        CmsActivity activity = new CmsActivity(); activity.setId(ACTIVITY); activity.setTopicId(TOPIC); activity.setName("周六场");
        when(activities.selectCmsActivityById(ACTIVITY)).thenReturn(activity);
        OmsTicket ticket = new OmsTicket(); ticket.setId(90L); ticket.setName("单人票");
        when(tickets.selectOmsTicketById(90L)).thenReturn(ticket);
        when(nodes.selectCmsTopicNodeList(any())).thenReturn(topicNodes);
        when(templates.selectCmsMemberTemplateByIds(anyList())).thenReturn(topicTemplates);
        app = new OwnedPlayManifestApplication(registrations, topics, activities, tickets, nodes, templates);

        // 覆盖全部完成方式:0..10 每种一个节点，外加一个无模板(到达即完成)节点
        for (int vm = 0; vm <= 10; vm++) {
            CmsMemberTemplate t = new CmsMemberTemplate();
            t.setId(1000L + vm);
            t.setValidationMethod(vm);
            t.setDelFlag(0);
            t.setQuestionName("问题" + vm);
            t.setQuestionAnswer("秘密答案" + vm);
            t.setCorrectAnswer("B");
            t.setHint1("提示一" + vm);
            t.setMerchantGuide("店员回令" + vm);
            if (vm == 7) t.setSensorType("shake");
            if (vm == 8) t.setAdvancedConfigJson("{\"schemaVersion\":1,\"estimate\":{\"prompt\":\"多少级台阶\",\"answer\":128,\"tolerance\":5}}");
            topicTemplates.add(t);
            topicNodes.add(node(100L + vm, 1000L + vm, vm));
        }
        topicNodes.add(node(200L, null, 20));
    }

    private static CmsTopicNode node(long id, Long templateId, long sort) {
        CmsTopicNode n = new CmsTopicNode();
        n.setId(id); n.setTopicId(TOPIC); n.setTemplateId(templateId); n.setSortId(sort); n.setStatus(1L); n.setName("站" + id);
        return n;
    }

    private static CmsRegistration registration(long id, long ownerType, long ownerId, Integer payment) {
        CmsRegistration r = new CmsRegistration();
        r.setId(id); r.setMemberId(PLAYER); r.setOwnerType(ownerType); r.setOwnerId(ownerId);
        r.setRegistrationStatus(2); r.setPaymentStatus(payment); r.setTicketId(90L);
        return r;
    }

    @Test void miniProgramPurchaseReturnsEveryNodeEveryTaskTypeAndFullStrippedConfig() throws Exception {
        CmsRegistration mp = registration(5L, 2L, ACTIVITY, 2);
        when(registrations.selectCmsRegistrationById(5L)).thenReturn(mp);

        Map<String, Object> manifest = app.manifest(PLAYER, 5L);

        assertEquals(12, manifest.get("nodeCount"));
        List<?> nodeList = (List<?>) manifest.get("nodes");
        assertEquals(12, nodeList.size(), "不许按 App 支持度隐藏节点");
        assertEquals(true, manifest.get("complete"));
        List<?> types = (List<?>) manifest.get("taskTypes");
        assertEquals(12, types.size(), "0..10 + 无模板 = 12 种任务键");
        Map<?, ?> entry = (Map<?, ?>) manifest.get("playEntry");
        assertEquals(ACTIVITY, entry.get("activityId"));
        assertEquals(TOPIC, entry.get("topicId"));
        Map<?, ?> sensor = (Map<?, ?>) ((Map<?, ?>) nodeList.get(7)).get("task");
        assertEquals("shake", sensor.get("sensorType"));
        Map<?, ?> estimate = (Map<?, ?>) ((Map<?, ?>) nodeList.get(8)).get("task");
        assertEquals(List.of("estimate"), estimate.get("advancedSections"));
        assertNotNull(((Map<?, ?>) nodeList.get(3)).get("config"), "配置随节点下发");

        String json = new ObjectMapper().writeValueAsString(manifest);
        for (String secret : new String[]{"秘密答案", "提示一", "店员回令", "\"correctAnswer\":\"B\""}) {
            assertFalse(json.contains(secret), "清单泄露了 " + secret);
        }
        assertTrue(json.contains("问题3"), "题面要给全");
        assertEquals("秘密答案3", topicTemplates.get(3).getQuestionAnswer(), "去敏不能改坏服务层的原实体");
    }

    @Test void ownedListIncludesEveryPaidOrFreeTicketRegardlessOfChannelAndSkipsRefunds() {
        when(registrations.selectCmsRegistrationList(any())).thenReturn(List.of(
                registration(1L, 1L, TOPIC, 2), registration(2L, 2L, ACTIVITY, 2),
                registration(3L, 1L, TOPIC, null), registration(4L, 1L, TOPIC, 4)));
        Map<String, Object> owned = app.owned(PLAYER);
        assertEquals(3, owned.get("total"));
        Map<?, ?> first = (Map<?, ?>) ((List<?>) owned.get("items")).get(0);
        assertNull(first.get("nodes"), "列表只给摘要，配置走单票清单");
        assertEquals(12, first.get("nodeCount"));
    }

    @Test void missingTemplateIsReportedNotSilentlyDropped() {
        topicTemplates.remove(2);
        when(registrations.selectCmsRegistrationById(5L)).thenReturn(registration(5L, 1L, TOPIC, 2));
        Map<String, Object> manifest = app.manifest(PLAYER, 5L);
        assertEquals(false, manifest.get("complete"));
        assertEquals(List.of(102L), manifest.get("missingTemplateNodeIds"));
        assertEquals(12, ((List<?>) manifest.get("nodes")).size());
    }

    @Test void othersRefundedAndAnonymousCannotReadAManifest() {
        CmsRegistration someoneElse = registration(5L, 1L, TOPIC, 2);
        someoneElse.setMemberId(8L);
        when(registrations.selectCmsRegistrationById(5L)).thenReturn(someoneElse);
        assertEquals(Integer.valueOf(404), assertThrows(ServiceException.class, () -> app.manifest(PLAYER, 5L)).getCode());
        when(registrations.selectCmsRegistrationById(6L)).thenReturn(registration(6L, 1L, TOPIC, 4));
        assertEquals(Integer.valueOf(409), assertThrows(ServiceException.class, () -> app.manifest(PLAYER, 6L)).getCode());
        assertEquals(Integer.valueOf(401), assertThrows(ServiceException.class, () -> app.owned(null)).getCode());
    }
}
