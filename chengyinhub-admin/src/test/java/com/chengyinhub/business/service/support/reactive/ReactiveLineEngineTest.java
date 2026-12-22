package com.chengyinhub.business.service.support.reactive;

import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.time.ZonedDateTime;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * L13 RCS 引擎黄金用例:两个不同主题的规则包跑同一个 ReactiveLineEngine(AGENTS 复用证明),
 * 最具体者胜、优先级分层、once(RUN / MEMBER)、冷却、兜底、不连续重复、写回进本局 state。
 */
class ReactiveLineEngineTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long NOON = ZonedDateTime.of(2026, 12, 22, 12, 0, 0, 0, FactQuery.ZONE).toEpochSecond();
    private static final long NIGHT = ZonedDateTime.of(2026, 12, 22, 23, 0, 0, 0, FactQuery.ZONE).toEpochSecond();
    private final ReactiveLineEngine engine = new ReactiveLineEngine();

    static JsonNode fixture(String name) throws Exception {
        try (InputStream in = ReactiveLineEngineTest.class.getResourceAsStream("/reactive/" + name)) {
            return JSON.readTree(in);
        }
    }

    private static ReactiveLineEngine.Query q(String concept, String channel) {
        return new ReactiveLineEngine.Query(concept, channel, true, 42L);
    }

    @Test
    void fallbackWhenNothingSpecificMatches() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        ReactiveLineEngine.Selection s = engine.select(fixture("topic-old-street.json"),
                q("KIT_FAIL", "wrongReply"), FactQuery.of(state).node(7L).outcome("FAIL").now(NOON));
        assertEquals("fail_fallback", s.getRuleId());
        assertEquals("fail_fallback/a", s.getLineKey());
        assertEquals("老张", s.getSpeaker());
    }

    @Test
    void mostSpecificRuleWins() throws Exception {
        JsonNode topic = fixture("topic-old-street.json");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getVariables().put("sys.mistakes.7", 2);
        assertEquals("fail_twice", engine.select(topic, q("KIT_FAIL", "wrongReply"),
                FactQuery.of(state).node(7L).now(NOON)).getRuleId());
        state.getVariables().put("relation.laozhang", 1);
        ReactiveLineEngine.Selection s = engine.select(topic, q("KIT_FAIL", "wrongReply"), FactQuery.of(state).node(7L).now(NOON));
        assertEquals("fail_twice_friend", s.getRuleId());
        assertEquals(2, s.getSpecificity());
        // event.mistakes 是按本次节点现算的:换个节点就回到兜底
        assertEquals("fail_fallback", engine.select(topic, q("KIT_FAIL", "wrongReply"),
                FactQuery.of(state).node(8L).now(NOON)).getRuleId());
    }

    @Test
    void priorityTierBeatsSpecificityAndOnceRunIsRemembered() throws Exception {
        JsonNode topic = fixture("topic-old-street.json");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getTags().add("tag.met_li");
        FactQuery facts = FactQuery.of(state).event("progressPct", 60).member(1, 0, null).now(NOON);
        ReactiveLineEngine.Selection first = engine.select(topic, q("NAV_PROGRESS", "companion"), facts);
        assertEquals("nav_story", first.getRuleId(), "priority 5 的主线台词先于条件更多的闲聊");
        engine.commit(state, first, NOON);
        assertEquals(1, state.getVariables().get("memory.said.nav_story").intValue());
        ReactiveLineEngine.Selection second = engine.select(topic, q("NAV_PROGRESS", "companion"),
                FactQuery.of(state).event("progressPct", 60).member(1, 0, null).now(NOON + 1));
        assertEquals("nav_half", second.getRuleId(), "once=RUN 说过一次就不再说");
    }

    @Test
    void onceRulesAreSkippedWhenMemoryIsNotWritable() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getTags().add("tag.met_li");
        ReactiveLineEngine.Selection s = engine.select(fixture("topic-old-street.json"),
                new ReactiveLineEngine.Query("NAV_PROGRESS", "companion", false, 1L),
                FactQuery.of(state).event("progressPct", 10).member(1, 0, null).now(NOON));
        assertEquals("nav_fallback", s.getRuleId());
    }

    @Test
    void cooldownSuppressesUntilElapsed() throws Exception {
        JsonNode topic = fixture("topic-old-street.json");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        ReactiveLineEngine.Selection half = engine.select(topic, q("NAV_PROGRESS", "companion"),
                FactQuery.of(state).event("progressPct", 55).member(1, 0, null).now(NOON));
        assertEquals("nav_half", half.getRuleId());
        engine.commit(state, half, NOON);
        assertEquals("nav_fallback", engine.select(topic, q("NAV_PROGRESS", "companion"),
                FactQuery.of(state).event("progressPct", 95).member(1, 0, null).now(NOON + 599)).getRuleId());
        assertEquals("nav_half", engine.select(topic, q("NAV_PROGRESS", "companion"),
                FactQuery.of(state).event("progressPct", 95).member(1, 0, null).now(NOON + 600)).getRuleId());
    }

    @Test
    void onceMemberReadsCrossRunMemory() throws Exception {
        JsonNode topic = fixture("topic-old-street.json");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        assertEquals("nav_returning", engine.select(topic, q("NAV_PROGRESS", "companion"),
                FactQuery.of(state).member(2, 0, Collections.emptySet()).now(NOON)).getRuleId());
        Set<String> said = new HashSet<>(Collections.singleton("nav_returning"));
        assertEquals("nav_fallback", engine.select(topic, q("NAV_PROGRESS", "companion"),
                FactQuery.of(state).member(2, 0, said).now(NOON)).getRuleId());
        assertEquals("nav_fallback", engine.select(topic, q("NAV_PROGRESS", "companion"),
                FactQuery.of(state).member(1, 0, null).now(NOON)).getRuleId(), "第一次来不是回头客");
    }

    @Test
    void linesDoNotRepeatBackToBackAndEffectsApply() throws Exception {
        JsonNode topic = fixture("topic-old-street.json");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getVariables().put("sys.mistakes.7", 3);
        String previous = null;
        for (int i = 0; i < 6; i++) {
            ReactiveLineEngine.Selection s = engine.select(topic, new ReactiveLineEngine.Query("KIT_FAIL", "wrongReply", true, i),
                    FactQuery.of(state).node(7L).now(NOON + i));
            assertEquals("fail_twice", s.getRuleId());
            assertNotEquals(previous, s.getLineId(), "同一规则不连续说同一句");
            previous = s.getLineId();
            engine.commit(state, s, NOON + i);
        }
        state.getVariables().put("relation.laozhang", 1);
        ReactiveLineEngine.Selection friend = engine.select(topic, q("KIT_FAIL", "wrongReply"), FactQuery.of(state).node(7L).now(NOON));
        engine.commit(state, friend, NOON);
        assertEquals(1D, state.getVariables().get("counter.laozhang_help").doubleValue());
    }

    @Test
    void selectionIsDeterministicForTheSameSeed() throws Exception {
        JsonNode topic = fixture("topic-old-street.json");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getVariables().put("sys.mistakes.7", 2);
        String a = engine.select(topic, q("KIT_FAIL", "wrongReply"), FactQuery.of(state).node(7L).now(NOON)).getLineKey();
        String b = engine.select(topic, q("KIT_FAIL", "wrongReply"), FactQuery.of(state).node(7L).now(NOON)).getLineKey();
        assertEquals(a, b, "回执重放 / 重试拿到同一句");
    }

    @Test
    void secondTopicRunsTheSameEngineWithWorldAndEnvironmentFacts() throws Exception {
        JsonNode topic = fixture("topic-night-market.json");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        assertEquals("end_fallback", engine.select(topic, q("RUN_END", "finale"), FactQuery.of(state).now(NOON)).getRuleId());
        assertEquals("end_late", engine.select(topic, q("RUN_END", "finale"), FactQuery.of(state).now(NIGHT)).getRuleId());
        state.getEnvironment().put("weather", "rain");
        assertEquals("share_rain", engine.select(topic, q("SHARE", "share"), FactQuery.of(state).now(NOON)).getRuleId());
        // 一个主题没有的出口:不说话,调用方走旧文案
        assertNull(engine.select(topic, q("KIT_FAIL", "wrongReply"), FactQuery.of(state).now(NOON)));
        assertTrue(ReactiveLineEngine.hasSlot(topic, "SHARE", "share"));
    }

    @Test
    void factViewDoesNotMutateRunState() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getTrust().put("c_li", 2);
        TopicRouteEngine.State view = FactQuery.of(state).node(3L).outcome("PASS").member(3, 1, null).now(NIGHT).build();
        assertEquals(2, view.getVariables().get("trust.c_li").intValue());
        assertEquals(23, view.getVariables().get("world.hour").intValue());
        assertTrue(view.getTags().contains("event.pass"));
        assertTrue(view.getTags().contains("member.returning"));
        assertTrue(state.getVariables().isEmpty(), "原 state 不被注入的事实污染");
        assertTrue(state.getTags().isEmpty());
    }

    @Test
    void nodePlaceholderAndNodeScope() throws Exception {
        JsonNode rules = JSON.readTree("{\"version\":1,\"rules\":["
                + "{\"id\":\"f\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"lines\":[{\"id\":\"a\",\"text\":\"到了\"}]},"
                + "{\"id\":\"n9\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"nodeId\":9,\"lines\":[{\"id\":\"a\",\"text\":\"九号站\"}]},"
                + "{\"id\":\"p\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"EQ\",\"var\":\"sys.passed.{node}\",\"value\":1}],\"lines\":[{\"id\":\"a\",\"text\":\"又来啦\"}]}]}");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        assertEquals("n9", engine.select(rules, q("ARRIVE", "npc"), FactQuery.of(state).node(9L).now(NOON)).getRuleId(),
                "同分时绑节点的规则先于全主题");
        assertEquals("f", engine.select(rules, q("ARRIVE", "npc"), FactQuery.of(state).node(4L).now(NOON)).getRuleId());
        state.getVariables().put("sys.passed.4", 1);
        assertEquals("p", engine.select(rules, q("ARRIVE", "npc"), FactQuery.of(state).node(4L).now(NOON)).getRuleId());
        assertEquals("f", engine.select(rules, q("ARRIVE", "npc"), FactQuery.of(state).now(NOON)).getRuleId(), "没有节点时占位条件不成立");
    }

    @Test
    void payloadShapeIsStable() throws Exception {
        ReactiveLineEngine.Selection s = engine.select(fixture("topic-old-street.json"), q("KIT_FAIL", "wrongReply"),
                FactQuery.of(new TopicRouteEngine.State()).node(1L).now(NOON));
        assertNotNull(s);
        assertEquals("[text, speaker, channel, concept, ruleId, lineId]", s.toPayload().keySet().toString());
    }
}
