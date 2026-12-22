package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.chengyinhub.business.service.support.reactive.ReactiveLineRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** L13:服务层把「说过了」写进本人本局 state(同一 CAS 条件),冲突不报错;没局时不写、once 规则不说。 */
class ReactiveLineServiceImplTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private TopicRouteSessionMapper routes;
    private CmsTopicMapper topics;
    private com.chengyinhub.business.mapper.CmsTopicNodeMapper nodes;
    private ReactiveLineServiceImpl service;
    private String story;

    @BeforeEach
    void setUp() throws Exception {
        routes = mock(TopicRouteSessionMapper.class);
        topics = mock(CmsTopicMapper.class);
        service = new ReactiveLineServiceImpl();
        ReflectionTestUtils.setField(service, "routeMapper", routes);
        ReflectionTestUtils.setField(service, "topicMapper", topics);
        nodes = mock(com.chengyinhub.business.mapper.CmsTopicNodeMapper.class);
        ReflectionTestUtils.setField(service, "nodeMapper", nodes);
        service.setClock(Clock.fixed(Instant.parse("2026-12-22T04:00:00Z"), ZoneOffset.UTC));
        try (InputStream in = getClass().getResourceAsStream("/reactive/topic-old-street.json")) {
            story = JSON.readTree(in).toString();
        }
    }

    private TopicRouteSession running(TopicRouteEngine.State state) throws Exception {
        TopicRouteSession s = new TopicRouteSession();
        s.setId(501L);
        s.setMemberId(9L);
        s.setTopicId(3L);
        s.setActivityId(0L);
        s.setStatus(TopicRouteSession.STATUS_RUNNING);
        s.setVersion(4);
        s.setConfigSnapshotJson(JSON.createObjectNode().set("journeyStory", JSON.readTree(story)).toString());
        s.setStateJson(JSON.writeValueAsString(state));
        return s;
    }

    @Test
    void remembersOnceRuleInTheSameSessionRowViaCas() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getTags().add("tag.met_li");
        TopicRouteSession session = running(state);
        when(routes.selectCurrentByOwner(0L, 3L, 9L)).thenReturn(session);
        when(routes.selectHistory(9L, 3L)).thenReturn(List.of(session));
        when(routes.updateMemoryCas(any())).thenReturn(1);

        Map<String, Object> line = service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion"));
        assertEquals("nav_story", line.get("ruleId"));
        assertEquals(Boolean.TRUE, line.get("remembered"));
        ArgumentCaptor<TopicRouteSession> saved = ArgumentCaptor.forClass(TopicRouteSession.class);
        verify(routes).updateMemoryCas(saved.capture());
        verify(routes, never()).updateStateCas(any());
        assertEquals(9L, saved.getValue().getMemberId(), "CAS 带本人 member_id");
        assertEquals(4, saved.getValue().getVersion(), "按读到的 version 提交,且台词不递增 version");
        assertEquals(4, session.getVersion(), "玩家手上的 expectedVersion=4 仍然有效");
        TopicRouteEngine.State after = JSON.readValue(saved.getValue().getStateJson(), TopicRouteEngine.State.class);
        assertEquals(1, after.getVariables().get("memory.said.nav_story").intValue());
        assertTrue(after.getTags().contains("tag.met_li"), "原状态原样保留");
    }

    @Test
    void casConflictStillReturnsTheLine() throws Exception {
        TopicRouteSession session = running(new TopicRouteEngine.State());
        when(routes.selectCurrentByOwner(0L, 3L, 9L)).thenReturn(session);
        when(routes.updateMemoryCas(any())).thenReturn(0);
        Map<String, Object> line = service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion"));
        assertEquals("nav_fallback", line.get("ruleId"));
        assertEquals(Boolean.FALSE, line.get("remembered"));
    }

    @Test
    void withoutSessionReadsLiveStoryAndNeverWrites() {
        when(routes.selectCurrentByOwner(anyLong(), anyLong(), anyLong())).thenReturn(null);
        when(routes.selectHistory(9L, 3L)).thenReturn(Collections.emptyList());
        when(topics.selectCmsTopicById(3L)).thenReturn(topic(1, 1, story, null));
        Map<String, Object> line = service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion")
                .event("progressPct", 70));
        assertEquals("nav_half", line.get("ruleId"));
        assertEquals(Boolean.FALSE, line.get("remembered"));
        verify(routes, never()).updateStateCas(any());
        verify(routes, never()).updateMemoryCas(any());
    }

    @Test
    void finishedSessionIsNotWritten() throws Exception {
        TopicRouteSession session = running(new TopicRouteEngine.State());
        session.setStatus(1);
        when(routes.selectCurrentByOwner(0L, 3L, 9L)).thenReturn(session);
        Map<String, Object> line = service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion"));
        assertFalse((Boolean) line.get("remembered"));
        verify(routes, never()).updateStateCas(any());
        verify(routes, never()).updateMemoryCas(any());
    }

    @Test
    void returnsNullWhenTopicHasNoRulesOrInputIsUnknown() {
        when(topics.selectCmsTopicById(3L)).thenReturn(topic(1, 1, "{\"schemaVersion\":1}", null));
        assertNull(service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion")));
        assertNull(service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NOPE", "companion")));
        assertNull(service.query(ReactiveLineRequest.of(0L, 0L, 3L, "NAV_PROGRESS", "companion")));
        verify(routes, never()).updateStateCas(any());
        verify(routes, never()).updateMemoryCas(any());
    }

    /** 自检发现 (1):陪伴 / 反应式台词不得递增乐观并发 version,否则玩家下一次背包操作 / 章末写入会拿到「状态已更新」。 */
    @Test
    void companionLineNeverBumpsTheRouteVersion() throws Exception {
        TopicRouteSession session = running(new TopicRouteEngine.State());
        when(routes.selectCurrentByOwner(0L, 3L, 9L)).thenReturn(session);
        when(routes.updateMemoryCas(any())).thenReturn(1);
        for (int i = 0; i < 3; i++) service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion"));
        assertEquals(4, session.getVersion());
        verify(routes, never()).updateStateCas(any());
    }

    private static com.chengyinhub.business.domain.CmsTopic topic(int status, int userStatus, String live, String published) {
        com.chengyinhub.business.domain.CmsTopic topic = new com.chengyinhub.business.domain.CmsTopic();
        topic.setId(3L); topic.setStatus(status); topic.setUserStatus(userStatus);
        topic.setJourneyStoryJson(live); topic.setPublishedRouteGraphJson(published);
        return topic;
    }

    private static final String FARM = "{\"schemaVersion\":1,\"reactive\":{\"version\":1,\"rules\":["
            + "{\"id\":\"farm\",\"concept\":\"%s\",\"channel\":\"npc\",\"lines\":[{\"id\":\"a\",\"text\":\"嗯。\"}],\"effects\":["
            + "{\"op\":\"INC\",\"var\":\"counter.help\",\"value\":1},{\"op\":\"SET\",\"var\":\"relation.li\",\"value\":9},"
            + "{\"op\":\"ADD_TAG\",\"value\":\"tag.friend\"}]}]}}";

    /** r17 R3A:客户端能问的触发点问 50 次,分支 / 结局会读的数值一个都不变(哪怕老快照里写了效果)。 */
    @Test
    void fiftyClientCallsNeverMoveCountersRelationsOrTags() throws Exception {
        for (String concept : com.chengyinhub.business.service.support.reactive.ReactiveVocabulary.CLIENT_CONCEPTS) {
            story = String.format(FARM, concept);
            TopicRouteSession session = running(new TopicRouteEngine.State());
            when(routes.selectCurrentByOwner(0L, 3L, 9L)).thenReturn(session);
            when(routes.updateMemoryCas(any())).thenReturn(1);
            for (int i = 0; i < 50; i++) {
                assertEquals("farm", service.query(ReactiveLineRequest.of(9L, 0L, 3L, concept, "npc")).get("ruleId"));
            }
            TopicRouteEngine.State after = JSON.readValue(session.getStateJson(), TopicRouteEngine.State.class);
            assertEquals(java.util.Set.of("memory.said.farm", "memory.at.farm", "memory.last.farm"),
                    after.getVariables().keySet(), concept);
            assertEquals(50, after.getVariables().get("memory.said.farm").intValue());
            assertTrue(after.getTags().isEmpty(), concept);
        }
    }

    @Test
    void serverJudgedConceptsStillApplyTheirEffects() throws Exception {
        for (String concept : List.of("KIT_PASS", "KIT_FAIL", "HINT_REQUEST")) {
            story = String.format(FARM, concept);
            TopicRouteSession session = running(new TopicRouteEngine.State());
            when(routes.selectCurrentByOwner(0L, 3L, 9L)).thenReturn(session);
            when(routes.updateMemoryCas(any())).thenReturn(1);
            service.query(ReactiveLineRequest.of(9L, 0L, 3L, concept, "npc"));
            TopicRouteEngine.State after = JSON.readValue(session.getStateJson(), TopicRouteEngine.State.class);
            assertEquals(1, after.getVariables().get("counter.help").intValue(), concept);
            assertEquals(9, after.getVariables().get("relation.li").intValue(), concept);
            assertTrue(after.getTags().contains("tag.friend"), concept);
        }
    }

    /** 站必须是本主题的:别的主题的站、查不到的站都不给台词,也不写记忆。 */
    @Test
    void nodeFromAnotherTopicGetsNoLine() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getNodeOrder().add(12L);
        TopicRouteSession session = running(state);
        when(routes.selectCurrentByOwner(0L, 3L, 9L)).thenReturn(session);
        com.chengyinhub.business.domain.CmsTopicNode foreign = new com.chengyinhub.business.domain.CmsTopicNode();
        foreign.setId(77L); foreign.setTopicId(4L);
        when(nodes.selectCmsTopicNodeById(77L)).thenReturn(foreign);
        com.chengyinhub.business.domain.CmsTopicNode own = new com.chengyinhub.business.domain.CmsTopicNode();
        own.setId(11L); own.setTopicId(3L);
        when(nodes.selectCmsTopicNodeById(11L)).thenReturn(own);
        ReactiveLineRequest ask = ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion");
        assertNull(service.query(ask.node(77L)));
        assertNull(service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion").node(78L)));
        verify(routes, never()).updateMemoryCas(any());
        assertEquals("nav_fallback", service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion").node(11L)).get("ruleId"));
        assertEquals("nav_fallback", service.query(ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion").node(12L)).get("ruleId"),
                "本局路线里的站即使后来从站点表删了也算");
    }

    /** 草稿 / 待审 / 下架 / 已删主题,拿 id 直接问不到台词;已上架主题只给发布过的那一份。 */
    @Test
    void draftLinesAreNotReadableById() throws Exception {
        ReactiveLineRequest ask = ReactiveLineRequest.of(9L, 0L, 3L, "NAV_PROGRESS", "companion");
        when(topics.selectJourneyStoryJsonById(3L)).thenReturn(story);   // 旧读法:不看上架状态
        for (int[] hidden : new int[][] {{0, 1}, {2, 1}, {1, 0}}) {
            when(topics.selectCmsTopicById(3L)).thenReturn(topic(hidden[0], hidden[1], story, null));
            assertNull(service.query(ask), "status=" + hidden[0] + " userStatus=" + hidden[1]);
        }
        com.chengyinhub.business.domain.CmsTopic deleted = topic(1, 1, story, null);
        deleted.setDelFlag(1);
        when(topics.selectCmsTopicById(3L)).thenReturn(deleted);
        assertNull(service.query(ask));
        when(topics.selectCmsTopicById(3L)).thenReturn(topic(1, 1, story.replace("慢慢逛。", "没发布的新台词"),
                JSON.createObjectNode().set("journeyStory", JSON.readTree(story)).toString()));
        assertEquals("慢慢逛。", service.query(ask).get("text"));
        when(topics.selectCmsTopicById(3L)).thenReturn(null);
        assertNull(service.query(ask));
    }

    @Test
    void memoryCasSqlKeepsVersionAndOwnerConditions() throws Exception {
        String xml;
        try (InputStream in = getClass().getResourceAsStream("/mapper/business/TopicRouteSessionMapper.xml")) {
            xml = new String(in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
        }
        int start = xml.indexOf("id=\"updateMemoryCas\"");
        assertTrue(start > 0, "updateMemoryCas 存在");
        String sql = xml.substring(start, xml.indexOf("</update>", start)).replaceAll("\\s+", " ");
        assertFalse(sql.contains("version=version+1") || sql.contains("version = version + 1"), "不递增 version: " + sql);
        assertTrue(sql.contains("member_id=#{memberId}") && sql.contains("version=#{version}") && sql.contains("status=0"),
                "仍按本人 + 读到的 version + 进行中做 CAS: " + sql);
    }
}
