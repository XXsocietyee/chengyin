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
    private ReactiveLineServiceImpl service;
    private String story;

    @BeforeEach
    void setUp() throws Exception {
        routes = mock(TopicRouteSessionMapper.class);
        topics = mock(CmsTopicMapper.class);
        service = new ReactiveLineServiceImpl();
        ReflectionTestUtils.setField(service, "routeMapper", routes);
        ReflectionTestUtils.setField(service, "topicMapper", topics);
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
        when(topics.selectJourneyStoryJsonById(3L)).thenReturn(story);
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
        when(topics.selectJourneyStoryJsonById(3L)).thenReturn("{\"schemaVersion\":1}");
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
