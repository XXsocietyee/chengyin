package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.chengyinhub.business.util.JourneyReviewTexts;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L10 #11:corridorBeats 新增可选字段白名单 / 投影 / 送审(角色反应台词走 L13 reactive{},这里不设台词表)。 */
class CorridorBeatRulesTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final JourneyStoryValidator validator = new JourneyStoryValidator();

    private static String story(String extra) {
        return "{\"schemaVersion\":1," + extra + "}";
    }

    @Test
    void acceptsNewOptionalFieldsAndOldShapes() {
        String ok = story("\"corridorBeats\":[{\"id\":\"s3-1\",\"triggerType\":\"LANDMARK\",\"lat\":31.23,\"lng\":121.49,\"radiusM\":35,"
                + "\"nodeId\":123,\"phase\":\"enroute\",\"cooldownSec\":120,\"minAccuracyM\":50,\"castId\":\"c_abc123\",\"once\":true,\"aiVoice\":true,"
                + "\"text\":\"快到了\",\"audioUrl\":\"https://x.test/a.mp3\"},{\"id\":\"old\",\"text\":\"老数据不带新字段\"}]");
        assertEquals(ok, validator.validate(ok, null));
    }

    @Test
    void rejectsBadNewFields() {
        for (String bad : new String[]{
                "{\"nodeId\":-1,\"text\":\"a\"}", "{\"nodeId\":\"12\",\"text\":\"a\"}", "{\"phase\":\"later\",\"text\":\"a\"}",
                "{\"cooldownSec\":99999,\"text\":\"a\"}", "{\"minAccuracyM\":1,\"text\":\"a\"}", "{\"castId\":\"沈青\",\"text\":\"a\"}",
                "{\"once\":\"yes\",\"text\":\"a\"}", "{\"audioUrl\":\"http://x.test/a.mp3\",\"text\":\"a\"}", "{\"radiusM\":2,\"text\":\"a\"}"}) {
            String raw = story("\"corridorBeats\":[" + bad + "]");
            assertThrows(IllegalArgumentException.class, () -> validator.validate(raw, null), bad);
        }
    }

    @Test
    void runtimeReadOfFrozenSnapshotDoesNotRejectOldData() {
        String legacy = story("\"corridorBeats\":[{\"phase\":\"later\",\"text\":\"a\"}]");
        assertDoesNotThrow(() -> validator.validate(legacy, null, false));
    }

    @Test
    void acceptsL29PhaseNamesAndProposedCastIds() {
        // 自检 2026-12-22:与 L29 内容稿(docs/delivery/r17/L29-corridor-beats.json)同一套叫法,原样能存
        String ok = story("\"corridorBeats\":[{\"id\":\"l29-9913021-approach\",\"nodeId\":9913021,\"phase\":\"approach\",\"castId\":\"host\","
                + "\"speaker\":\"主播\",\"text\":\"a\",\"triggerType\":\"APPROACH\",\"radiusM\":150,\"cooldownSec\":90,\"minAccuracyM\":80},"
                + "{\"id\":\"l29-9913021-arrival\",\"nodeId\":9913021,\"phase\":\"arrival\",\"castId\":\"zhongbo\",\"text\":\"b\"}]");
        assertEquals(ok, validator.validate(ok, null));
    }

    @Test
    void noSeparateLinesTable() {
        // 角色反应台词只走 L13 的 reactive{};本车道不再校验 / 送审一份 lines 台词表
        String raw = story("\"lines\":{\"沈青\":{\"chat\":[]}}");
        assertDoesNotThrow(() -> validator.validate(raw, null));
        List<JourneyReviewTexts.Entry> entries = JourneyReviewTexts.collectJourneyStory(story("\"lines\":{\"c_abc123\":{\"near\":\"台词一\"}}"));
        assertTrue(entries.stream().noneMatch(e -> "台词一".equals(e.getText())));
    }

    @Test
    void publicProjectionKeepsWhitelistOnly() throws Exception {
        List<Map<String, Object>> rows = AdvancedGamePublicProjection.projectCorridorBeats(JSON.readTree(
                "[{\"id\":\"a\",\"text\":\"t\",\"nodeId\":5,\"phase\":\"after\",\"cooldownSec\":60,\"minAccuracyM\":40,\"castId\":\"c_abc123\","
                + "\"once\":false,\"aiVoice\":true,\"secret\":\"剧透\"},{\"id\":\"b\",\"text\":\"t\",\"phase\":\"nope\",\"castId\":\"x\"},"
                + "{\"id\":\"c\",\"text\":\"t\",\"phase\":\"approach\",\"castId\":\"zhongbo\"},{\"id\":\"d\",\"text\":\"t\",\"phase\":\"arrival\"}]"));
        Map<String, Object> a = rows.get(0);
        assertEquals(5L, a.get("nodeId")); assertEquals("after", a.get("phase")); assertEquals(60L, a.get("cooldownSec"));
        assertEquals(40L, a.get("minAccuracyM")); assertEquals("c_abc123", a.get("castId"));
        assertEquals(Boolean.FALSE, a.get("once"));
        assertEquals(Boolean.TRUE, a.get("aiVoice"));
        assertFalse(rows.get(1).containsKey("once"));
        assertFalse(rows.get(1).containsKey("aiVoice"));
        assertFalse(a.containsKey("secret"));
        assertFalse(rows.get(1).containsKey("phase")); assertFalse(rows.get(1).containsKey("castId"));
        assertEquals("enroute", rows.get(2).get("phase")); assertEquals("zhongbo", rows.get(2).get("castId"));
        assertEquals("station", rows.get(3).get("phase"));
    }

    @Test
    void voiceFlagsSurviveSavingWithoutExposingPrivateFields() throws Exception {
        String raw = story("\"corridorBeats\":[{\"text\":\"a\",\"once\":true,\"aiVoice\":false},"
                + "{\"text\":\"b\"}]");
        var beats = JSON.readTree(validator.validate(raw, null)).get("corridorBeats");
        ((com.fasterxml.jackson.databind.node.ObjectNode) beats.get(0))
                .put("answer", true).put("authorNote", "private").put("correctIndex", 1);
        var rows = AdvancedGamePublicProjection.projectCorridorBeats(beats);
        assertEquals(List.of(Map.of("text", "a", "once", true, "aiVoice", false),
                Map.of("text", "b")), rows);
    }

    @Test
    void reviewTextsIncludeBeats() {
        List<JourneyReviewTexts.Entry> entries = JourneyReviewTexts.collectJourneyStory(story(
                "\"corridorBeats\":[{\"text\":\"沿途一句\",\"speaker\":\"钟伯\"}]"));
        String all = entries.stream().map(JourneyReviewTexts.Entry::getText).reduce("", (x, y) -> x + "|" + y);
        for (String t : new String[]{"沿途一句", "钟伯"}) assertTrue(all.contains(t), t);
    }
}
