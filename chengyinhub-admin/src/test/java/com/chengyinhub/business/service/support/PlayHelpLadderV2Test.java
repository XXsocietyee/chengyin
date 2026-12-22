package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17 #10 提示梯 v2:固定四级、分类、到站送一次、ANSWER 门槛、入口脉动不自动打开。 */
class PlayHelpLadderV2Test {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static JsonNode json(String raw) throws Exception {
        return JSON.readTree(raw);
    }

    private static final String V2 = "[{\"level\":1,\"type\":\"TEXT\",\"topic\":\"PLACE\",\"cost\":{\"points\":5}},"
            + "{\"level\":2,\"type\":\"TEXT\",\"topic\":\"ACTION\",\"cost\":{\"points\":10}},"
            + "{\"level\":3,\"type\":\"LETTER\",\"topic\":\"PERSON\",\"cost\":{\"points\":20}},"
            + "{\"level\":4,\"type\":\"ANSWER\",\"topic\":\"MOTIVE\",\"cost\":{\"points\":30}},"
            + "{\"level\":5,\"type\":\"SKIP\"}]";

    /** r17 R3A:第一层就是答案 / 部分答案时没有免费层,后面的层也不顺延;作者把答案类型标成线索级也不送。 */
    @Test
    void answerAndLetterLevelsAreNeverGivenAway() throws Exception {
        for (String first : List.of("{\"level\":1,\"type\":\"ANSWER\"}", "{\"level\":1,\"type\":\"LETTER\"}",
                "{\"level\":1,\"type\":\"DIGIT\"}", "{\"level\":1,\"type\":\"POOL_TRIM\"}",
                "{\"level\":1,\"type\":\"ANSWER\",\"kind\":\"WHERE\"}", "{\"level\":1,\"type\":\"LETTER\",\"kind\":\"HOW\"}",
                "{\"level\":1,\"type\":\"TEXT\",\"kind\":\"ANSWER\"}", "{\"level\":1,\"type\":\"TEXT\",\"kind\":\"PARTIAL\"}")) {
            JsonNode ladder = json("[{\"level\":9,\"type\":\"SKIP\"}," + first + ",{\"level\":2,\"type\":\"TEXT\"}]");
            assertFalse(PlayHelpLadderV2.arrivalFree(ladder, 1, Set.of()), first);
            assertFalse(PlayHelpLadderV2.arrivalFree(ladder, 2, Set.of()), first);
        }
        assertTrue(PlayHelpLadderV2.arrivalFree(json("[{\"level\":1,\"type\":\"IMAGE\"}]"), 1, Set.of()));
    }

    @Test
    void fixedFourLevelLadderWithTopicsPasses() throws Exception {
        assertTrue(PlayHelpLadderV2.problems(json(V2)).isEmpty());
    }

    @Test
    void v2RejectsMissingLevelWrongPartialAndMissingTopic() throws Exception {
        assertFalse(PlayHelpLadderV2.problems(json("[{\"level\":1,\"type\":\"TEXT\",\"topic\":\"PLACE\"},"
                + "{\"level\":2,\"type\":\"ANSWER\",\"topic\":\"PLACE\"}]")).isEmpty());
        List<String> partial = PlayHelpLadderV2.problems(json("[{\"level\":1,\"type\":\"TEXT\",\"topic\":\"PLACE\"},"
                + "{\"level\":2,\"type\":\"TEXT\",\"topic\":\"PLACE\"},{\"level\":3,\"type\":\"TEXT\",\"kind\":\"PARTIAL\",\"topic\":\"PLACE\"},"
                + "{\"level\":4,\"type\":\"ANSWER\",\"topic\":\"PLACE\"}]"));
        assertTrue(partial.stream().anyMatch(p -> p.contains("LETTER")));
        List<String> topic = PlayHelpLadderV2.problems(json("[{\"level\":1,\"type\":\"TEXT\"},"
                + "{\"level\":2,\"type\":\"TEXT\",\"topic\":\"PLACE\"},{\"level\":3,\"type\":\"DIGIT\",\"topic\":\"PLACE\"},"
                + "{\"level\":4,\"type\":\"ANSWER\",\"topic\":\"PLACE\"}]"));
        assertTrue(topic.stream().anyMatch(p -> p.contains("分类")));
    }

    @Test
    void kindIsDerivedForOldLaddersAndExplicitKindWins() throws Exception {
        assertEquals("WHERE", PlayHelpLadderV2.kindOf(json("{\"type\":\"TEXT\"}"), 0));
        assertEquals("HOW", PlayHelpLadderV2.kindOf(json("{\"type\":\"IMAGE\"}"), 1));
        assertEquals("PARTIAL", PlayHelpLadderV2.kindOf(json("{\"type\":\"DIGIT\"}"), 0));
        assertEquals("ANSWER", PlayHelpLadderV2.kindOf(json("{\"type\":\"ANSWER\"}"), 0));
        assertEquals("HOW", PlayHelpLadderV2.kindOf(json("{\"type\":\"TEXT\",\"kind\":\"how\"}"), 0));
        assertNull(PlayHelpLadderV2.kindOf(json("{\"type\":\"SKIP\"}"), 0));
        assertNull(PlayHelpLadderV2.topicOf(json("{\"topic\":\"WEATHER\"}")));
    }

    @Test
    void firstHintOfEachArrivalIsFreeOnceAndAnswerLevelIsGated() throws Exception {
        JsonNode ladder = json(V2);
        List<PlayHelpUsagePolicy.LevelView> raw = PlayHelpUsagePolicy.views(ladder, Set.of(), 0);
        assertEquals(5, raw.get(0).costPoints());
        PlayHelpLadderV2.AnswerGate locked = PlayHelpLadderV2.AnswerGate.of(0, 1_000L, 31_000L);
        List<PlayHelpUsagePolicy.LevelView> views = PlayHelpLadderV2.annotate(raw, ladder, Set.of(), locked, true);
        assertTrue(views.get(0).free());
        assertEquals(0, views.get(0).costPoints());
        assertEquals("ARRIVAL", views.get(0).freeReason());
        assertEquals("WHERE", views.get(0).kind());
        assertEquals("PLACE", views.get(0).topic());
        assertEquals(10, views.get(1).costPoints());
        assertEquals("HOW", views.get(1).kind());
        assertEquals("PARTIAL", views.get(2).kind());
        assertEquals(Boolean.TRUE, views.get(3).locked());
        assertEquals(Integer.valueOf(60), views.get(3).unlockInSec());
        assertEquals("先试一次或 60 秒后", views.get(3).lockText());
        assertEquals("去哪看 · 地点", views.get(0).tag());
        assertEquals("答案 · 动机", views.get(3).tag());
        assertNull(views.get(1).locked());

        // 第一层已用过:重看沿用原事实,不再标到站免费
        List<PlayHelpUsagePolicy.LevelView> after = PlayHelpLadderV2.annotate(
                PlayHelpUsagePolicy.views(ladder, Set.of(1), 0), ladder, Set.of(1), locked, true);
        assertNull(after.get(0).freeReason());
        assertTrue(PlayHelpLadderV2.arrivalFree(ladder, 1, Set.of()));
        assertFalse(PlayHelpLadderV2.arrivalFree(ladder, 1, Set.of(1)));
        assertFalse(PlayHelpLadderV2.arrivalFree(ladder, 2, Set.of()));
    }

    @Test
    void answerGateOpensAfterOneAttemptOrNinetySecondsAndAsksForZeroScoreConfirm() {
        assertTrue(PlayHelpLadderV2.AnswerGate.of(1, null, 0L).unlocked());
        assertTrue(PlayHelpLadderV2.AnswerGate.of(0, 0L, 90_000L).unlocked());
        PlayHelpLadderV2.AnswerGate unknown = PlayHelpLadderV2.AnswerGate.of(0, null, 0L);
        assertFalse(unknown.unlocked());
        assertNull(unknown.unlockInSec());
        Map<String, Object> view = unknown.view();
        assertEquals("这一站记 0 分", view.get("confirmText"));
        assertFalse(view.containsKey("unlockInSec"));
    }

    @Test
    void hintReadyPulsesAfterTwoWrongsOrNinetySecondsButNeverAutoOpens() throws Exception {
        Map<String, Object> idle = PlayHelpLadderV2.hintReady(null, 0, 0L, 30_000L);
        assertEquals(false, idle.get("ready"));
        assertEquals(false, idle.get("autoOpen"));
        assertEquals(true, PlayHelpLadderV2.hintReady(null, 2, null, 0L).get("ready"));
        assertEquals(true, PlayHelpLadderV2.hintReady(null, 0, 0L, 90_000L).get("ready"));
        Map<String, Object> custom = PlayHelpLadderV2.hintReady(json("{\"wrong\":3,\"idleSec\":120}"), 2, 0L, 100_000L);
        assertEquals(false, custom.get("ready"));
        assertEquals(3, custom.get("wrong"));
        assertEquals(true, PlayHelpLadderV2.direction(true).get("free"));
    }
}
