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

/** r17-L10 #11/#15:corridorBeats 新增可选字段白名单 + journey_story_json.lines 台词表校验 / 投影 / 送审。 */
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
    void validatesLinesTable() {
        String ok = story("\"lines\":{\"c_abc123\":{\"near\":[\"快到了\",{\"text\":\"注意左边那扇绿门\",\"audioUrl\":\"https://x.test/v.mp3\",\"as\":\"call\",\"ai\":true}],"
                + "\"explore_middle\":\"走了一半\"}}");
        assertEquals(ok, validator.validate(ok, null));
        for (String bad : new String[]{
                "{\"沈青\":{\"near\":\"x\"}}", "{\"c_abc123\":{\"chat\":\"x\"}}", "{\"c_abc123\":{\"near\":[]}}",
                "{\"c_abc123\":{\"near\":[{\"text\":\"x\",\"as\":\"phone\"}]}}", "{\"c_abc123\":{\"near\":\"" + "长".repeat(121) + "\"}}"}) {
            String raw = story("\"lines\":" + bad);
            assertThrows(IllegalArgumentException.class, () -> validator.validate(raw, null), bad);
        }
    }

    @Test
    void publicProjectionKeepsWhitelistOnly() throws Exception {
        List<Map<String, Object>> rows = AdvancedGamePublicProjection.projectCorridorBeats(JSON.readTree(
                "[{\"id\":\"a\",\"text\":\"t\",\"nodeId\":5,\"phase\":\"after\",\"cooldownSec\":60,\"minAccuracyM\":40,\"castId\":\"c_abc123\","
                + "\"once\":false,\"aiVoice\":true,\"secret\":\"剧透\"},{\"id\":\"b\",\"text\":\"t\",\"phase\":\"nope\",\"castId\":\"x\"}]"));
        Map<String, Object> a = rows.get(0);
        assertEquals(5L, a.get("nodeId")); assertEquals("after", a.get("phase")); assertEquals(60L, a.get("cooldownSec"));
        assertEquals(40L, a.get("minAccuracyM")); assertEquals("c_abc123", a.get("castId"));
        assertFalse(a.containsKey("secret"));
        assertFalse(rows.get(1).containsKey("phase")); assertFalse(rows.get(1).containsKey("castId"));
    }

    @Test
    void reviewTextsIncludeBeatsAndLines() {
        List<JourneyReviewTexts.Entry> entries = JourneyReviewTexts.collectJourneyStory(story(
                "\"corridorBeats\":[{\"text\":\"沿途一句\"}],\"lines\":{\"c_abc123\":{\"near\":[\"台词一\",{\"text\":\"台词二\"}],\"dwell\":\"台词三\"}}"));
        String all = entries.stream().map(JourneyReviewTexts.Entry::getText).reduce("", (x, y) -> x + "|" + y);
        for (String t : new String[]{"沿途一句", "台词一", "台词二", "台词三"}) assertTrue(all.contains(t), t);
    }
}
