package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicChapterMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.PlayerActivityRoleMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IPlayEncounterService;
import com.chengyinhub.business.service.support.RouteReachabilityProvider;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 念头的 bonus / told、内心声音的 heard:真实 syncThoughts,会话表是内存里的一份。 */
class VoiceThoughtRunFieldsTest {
    private final TopicRouteSessionMapper routeMapper = mock(TopicRouteSessionMapper.class);
    private final CmsTopicMapper topicMapper = mock(CmsTopicMapper.class);
    private final CmsTopicNodeMapper nodeMapper = mock(CmsTopicNodeMapper.class);
    private final CmsActivityMapper activityMapper = mock(CmsActivityMapper.class);
    private final CmsRegistrationMapper registrationMapper = mock(CmsRegistrationMapper.class);
    private final CmsTopicChapterMapper chapterMapper = mock(CmsTopicChapterMapper.class);
    private final ObjectMapper json = new ObjectMapper();
    private final Map<String, TopicRouteSession> sessions = new HashMap<>();
    private TopicRouteRuntimeServiceImpl runtime;

    private static String voice(String key, String at, String when) {
        return "{\"type\":\"voice\",\"key\":\"" + key + "\",\"who\":\"心\",\"content\":\"" + key + "\",\"at\":\"" + at + "\","
                + "\"when\":" + when + "}";
    }

    private static final String BLOCKS = "[{\"type\":\"thought\",\"thoughtKey\":\"afternoon\"},{\"type\":\"thought\",\"thoughtKey\":\"plain\"},"
            + voice("low", "v1", "{\"op\":\"LTE\",\"var\":\"dice.hp\",\"value\":2}") + ","
            + voice("high", "v1", "{\"op\":\"GTE\",\"var\":\"dice.hp\",\"value\":3}") + ","
            + "{\"type\":\"node\",\"nodeId\":1},"
            + "{\"type\":\"voice\",\"key\":\"later\",\"who\":\"心\",\"content\":\"later\",\"at\":\"v2\"}]";

    private static String key(Object activity, Object member) {
        return (activity == null ? 0L : ((Number) activity).longValue()) + ":" + member;
    }

    @BeforeEach
    void setUp() {
        runtime = new TopicRouteRuntimeServiceImpl(routeMapper, topicMapper, nodeMapper,
                mock(CmsMemberTemplateMapper.class), mock(PlayerNodeProgressMapper.class), activityMapper,
                registrationMapper, mock(PlayerActivityRoleMapper.class), () -> 12345L,
                Clock.systemUTC(), RouteReachabilityProvider.UNKNOWN);
        IPlayEncounterService encounters = mock(IPlayEncounterService.class);
        ReflectionTestUtils.setField(runtime, "playEncounterService", encounters);
        ReflectionTestUtils.setField(runtime, "cmsTopicChapterMapper", chapterMapper);

        CmsTopic topic = new CmsTopic();
        topic.setId(10L); topic.setRouteMode("BRANCH_GRAPH"); topic.setConfigVersion(3L);
        topic.setRouteGraphJson("{\"schemaVersion\":1,\"startNodeId\":1,\"terminalNodeIds\":[2],"
                + "\"edges\":[{\"id\":\"go\",\"fromNodeId\":1,\"toNodeId\":2,"
                + "\"trigger\":{\"type\":\"CHOICE\",\"outcomeCode\":\"COMPLETED\"}}]}");
        topic.setPublishedRouteGraphJson(topic.getRouteGraphJson());
        topic.setPublishedConfigVersion(3L);
        topic.setJourneyRulesJson("{\"schemaVersion\":1,\"checkEnabled\":true,\"luck\":{\"enabled\":true,\"max\":3,\"init\":1},"
                + "\"thoughts\":[{\"key\":\"afternoon\",\"name\":\"那个下午\",\"need\":120,"
                + "\"bonus\":[{\"k\":\"luck\",\"n\":1},{\"k\":\"sta\",\"n\":2}]},{\"key\":\"plain\",\"name\":\"没配加点\",\"need\":120}]}");
        when(topicMapper.selectCmsTopicById(10L)).thenReturn(topic);
        CmsTopicNode one = node(1L, 1L), two = node(2L, 2L);
        one.setChapterId(1L); two.setChapterId(2L);
        when(nodeMapper.selectCmsTopicNodeList(any(CmsTopicNode.class))).thenReturn(Arrays.asList(one, two));
        when(nodeMapper.selectCmsTopicNodeById(1L)).thenReturn(one);
        when(nodeMapper.selectCmsTopicNodeById(2L)).thenReturn(two);
        CmsTopicChapter chapter = new CmsTopicChapter();
        chapter.setId(1L); chapter.setTopicId(10L); chapter.setSortId(1L); chapter.setRequired(1);
        chapter.setBlocksJson(BLOCKS);
        when(chapterMapper.selectCmsTopicChapterList(any(CmsTopicChapter.class)))
                .thenReturn(Collections.singletonList(chapter));
        // 移植分支 A包当前资格按 activity→registration 锁读当前行(CurrentPlayRegistration)，夹具同 PersonalGameplayRuntimeServiceTest。
        CurrentRegistrationStubs.currentFromProbe(registrationMapper);
        CmsActivity activity = new CmsActivity();
        activity.setId(44L); activity.setTopicId(10L); activity.setStatus(1L);
        activity.setPublishStatus(1L); activity.setDelFlag(0);
        when(activityMapper.selectCmsActivityById(44L)).thenReturn(activity);
        when(activityMapper.selectCmsActivityByIdForUpdate(44L)).thenReturn(activity);

        when(routeMapper.selectByOwner(anyLong(), eq(10L), anyLong(), eq("default")))
                .thenAnswer(inv -> sessions.get(key(inv.getArgument(0), inv.getArgument(2))));
        when(routeMapper.insertSession(any(TopicRouteSession.class))).thenAnswer(inv -> {
            TopicRouteSession s = inv.getArgument(0);
            s.setId(99L + sessions.size());
            sessions.put(key(s.getActivityId(), s.getMemberId()), s);
            return 1;
        });
        when(routeMapper.updateDiceRunCas(any(TopicRouteSession.class))).thenReturn(1);
        when(routeMapper.updateStateCas(any(TopicRouteSession.class))).thenReturn(1);
        when(routeMapper.selectActionByAction(anyLong(), anyLong(), anyString())).thenReturn(null);
        when(routeMapper.insertAction(any(com.chengyinhub.business.domain.TopicRouteAction.class))).thenAnswer(inv -> {
            ((com.chengyinhub.business.domain.TopicRouteAction) inv.getArgument(0)).setId(501L); return 1;
        });
        when(routeMapper.updateActionResponse(anyLong(), anyString())).thenReturn(1);
    }

    private static CmsTopicNode node(Long id, Long sort) {
        CmsTopicNode n = new CmsTopicNode(); n.setId(id); n.setTopicId(10L); n.setSortId(sort); n.setStatus(1L);
        return n;
    }

    private JsonNode stateOf(long activity, long member) throws Exception {
        return json.readTree(sessions.get(key(activity, member)).getStateJson());
    }

    private TopicRouteSession run(long member) { return sessions.get(key(0L, member)); }

    /** 开一局,把掷骰的三个数放进去;没有 stat = 没开掷骰。 */
    private void open(String stat) throws Exception {
        runtime.state(7L, 10L, 0L);
        if (stat == null) return;
        ObjectNode state = (ObjectNode) stateOf(0, 7);
        state.putObject("diceRun").set("stat", json.readTree(stat));
        run(7L).setStateJson(state.toString());
    }

    private JsonNode sync(List<String> claim, int steps, Map<String, String> heard, List<String> told) {
        return json.valueToTree(runtime.syncThoughts(7L, 10L, 0L, claim, steps, 20000L, heard, told));
    }

    private static final Map<String, String> NOTHING = Collections.emptyMap();
    private static final List<String> NONE = Collections.emptyList();

    @Test
    void bonusIsAddedOnceWhenTheThoughtIsDoneAndNeverPassesTheCap() throws Exception {
        open("{\"hp\":3,\"sta\":9,\"luck\":2}");
        JsonNode got = sync(Arrays.asList("afternoon", "plain"), 1000, NOTHING, NONE);
        for (JsonNode one : got.path("thoughts")) assertTrue(!one.has("bonus") && !one.has("told"), "没想通不下发 bonus:" + one);
        assertEquals("{\"hp\":3,\"sta\":9,\"luck\":2}", stateOf(0, 7).path("diceRun").path("stat").toString());

        JsonNode done = sync(NONE, 1200, NOTHING, NONE);
        assertEquals("[{\"k\":\"luck\",\"n\":1},{\"k\":\"sta\",\"n\":2}]", done.path("thoughts").get(0).path("bonus").toString());
        assertTrue(!done.path("thoughts").get(1).has("bonus"), "没配就不给");
        assertEquals("{\"hp\":3,\"sta\":10,\"luck\":3}", stateOf(0, 7).path("diceRun").path("stat").toString());
        assertEquals(5, stateOf(0, 7).path("variables").path("sys.luck.max").asInt(), "旧的幸运上限照旧,两个念头各 +1");

        sync(Collections.singletonList("afternoon"), 1500, NOTHING, NONE);
        assertEquals(3, stateOf(0, 7).path("diceRun").path("stat").path("luck").asInt(), "再报一次也只加一次");
    }

    @Test
    void withoutDiceTheThoughtIsDoneAsBeforeAndClaimsNoBonus() throws Exception {
        open(null);
        sync(Collections.singletonList("afternoon"), 1000, NOTHING, NONE);
        JsonNode done = sync(NONE, 1200, NOTHING, NONE).path("thoughts").get(0);
        assertTrue(done.path("done").asBoolean() && !done.has("bonus"), done.toString());
        assertEquals(4, stateOf(0, 7).path("variables").path("sys.luck.max").asInt());
        for (String field : new String[] { "diceRun", "bonusThoughts", "toldThoughts", "heardVoices" })
            assertTrue(!stateOf(0, 7).has(field), field);
    }

    @Test
    void bonusCapsMatchTheDiceView() {
        com.chengyinhub.business.service.support.DiceRunRules rules = com.chengyinhub.business.service.support.DiceRunRules.frozen(
                json.createObjectNode().set("journeyRules", json.createObjectNode().set("diceRun", json.createObjectNode().put("enabled", true))));
        JsonNode caps = com.chengyinhub.business.service.support.DiceRunEngine.view(rules,
                com.chengyinhub.business.service.support.DiceRunEngine.state(null),
                new com.chengyinhub.business.service.support.DiceRunEngine.Road(1, 1, false)).path("caps");
        assertEquals(json.valueToTree(new java.util.TreeMap<>(TopicRouteNarrativeProgress.DICE_CAPS)), caps);
    }

    /** 授权了微信运动却取不到数:前端不带步数来领,照样领得到,步数基线不动。 */
    @Test
    void aThoughtCanBeClaimedWithoutAnyStepReading() throws Exception {
        open(null);
        JsonNode view = sync(Collections.singletonList("afternoon"), -1, NOTHING, NONE);
        assertEquals("afternoon", view.path("thoughts").get(0).path("key").asText());
        assertTrue(!stateOf(0, 7).path("variables").has("sys.steps.last"));
    }

    @Test
    void theFirstHeardLineStaysEvenWhenBloodChanges() throws Exception {
        open("{\"hp\":4,\"sta\":5,\"luck\":0}");
        assertEquals("[high]", voices(), "没读过:照现在的血");
        sync(NONE, -1, Collections.singletonMap("v1", "low"), NONE);
        assertTrue(!stateOf(0, 7).has("heardVoices"), "现在没下发的那一句不记");
        sync(NONE, -1, Collections.singletonMap("v2", "later"), NONE);
        assertTrue(!stateOf(0, 7).has("heardVoices"), "还没走到的地方不记");

        sync(NONE, -1, Collections.singletonMap("v1", "high"), NONE);
        assertEquals("{\"1:v1\":\"high\"}", stateOf(0, 7).path("heardVoices").toString());
        ObjectNode state = (ObjectNode) stateOf(0, 7);
        ((ObjectNode) state.path("diceRun").path("stat")).put("hp", 1);
        run(7L).setStateJson(state.toString());
        assertEquals("[high]", voices(), "血掉了也不换");
        sync(NONE, -1, Collections.singletonMap("v1", "low"), NONE);
        assertEquals("{\"1:v1\":\"high\"}", stateOf(0, 7).path("heardVoices").toString(), "一处只记第一次");
    }

    /** 手机现在看到的声音,用 /api/play/nodes 筛块的那个办法。 */
    private String voices() throws Exception {
        List<Object> blocks = json.readValue(BLOCKS, new com.fasterxml.jackson.core.type.TypeReference<List<Object>>() { });
        List<String> keys = new java.util.ArrayList<>();
        for (Object block : com.chengyinhub.business.util.ChapterBlockReadSupport.projectForRun(blocks, Collections.<Long>emptySet(),
                Collections.<String>emptySet(), () -> runtime.storyState(7L, 10L, 0L), 1L)) {
            if ("voice".equals(((Map<?, ?>) block).get("type"))) keys.add(String.valueOf(((Map<?, ?>) block).get("key")));
        }
        return keys.toString();
    }

    @Test
    void toldIsKeptOnlyForThoughtsThisRunHas() throws Exception {
        open(null);
        sync(NONE, -1, NOTHING, Arrays.asList("afternoon", "nobody"));
        assertTrue(!stateOf(0, 7).has("toldThoughts"), "没领到的不记");
        JsonNode view = sync(Collections.singletonList("afternoon"), -1, NOTHING, Collections.singletonList("afternoon"));
        assertTrue(view.path("thoughts").get(0).path("told").asBoolean());
        sync(NONE, -1, NOTHING, Collections.singletonList("afternoon"));
        assertEquals("[\"afternoon\"]", stateOf(0, 7).path("toldThoughts").toString());

        runtime.state(8L, 10L, 0L);
        assertTrue(!stateOf(0, 8).has("toldThoughts"), "别人的局不受影响");
        assertEquals(null, runtime.storyState(9L, 10L, 0L), "没有局就没有状态");
    }

    @Test
    void aFinishedRunTakesHeardAndToldButNoMoreThoughts() throws Exception {
        open("{\"hp\":4,\"sta\":5,\"luck\":0}");
        sync(Collections.singletonList("afternoon"), -1, NOTHING, NONE);
        ObjectNode state = (ObjectNode) stateOf(0, 7);
        state.putArray("completedNodeIds").add(1);
        run(7L).setStateJson(state.toString());
        run(7L).setStatus(TopicRouteSession.STATUS_COMPLETED);
        clearInvocations(routeMapper);
        sync(NONE, -1, Collections.singletonMap("v2", "later"), Collections.singletonList("afternoon"));
        assertEquals("later", stateOf(0, 7).path("heardVoices").path("1:v2").asText());
        verify(routeMapper, times(1)).updateDiceRunCas(any(TopicRouteSession.class));
        sync(NONE, -1, Collections.singletonMap("v2", "later"), Collections.singletonList("afternoon"));
        verify(routeMapper, times(1)).updateDiceRunCas(any(TopicRouteSession.class));
        verify(routeMapper, never()).updateStateCas(any(TopicRouteSession.class));

        assertThrows(IllegalStateException.class, () -> sync(Collections.singletonList("plain"), -1, NOTHING, Collections.singletonList("afternoon")));
        assertThrows(IllegalStateException.class, () -> runtime.syncThoughts(7L, 10L, 0L, NONE, -1));
        run(7L).setStatus(TopicRouteSession.STATUS_ENDED);
        assertThrows(IllegalStateException.class, () -> sync(NONE, -1, NOTHING, Collections.singletonList("afternoon")));
    }
}
