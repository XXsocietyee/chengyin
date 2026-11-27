package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 体验升级可选字段向后兼容契约：
 * mistakeCooldownSec / hintChallenge / corridorBeats / remoteFallbackImage / faceDownRitual
 * 经由 AdvancedGameConfigValidator、GameplaySupportMatrix、AdvancedGamePublicProjection、ThemeRuntimeConfig
 * 全链路校验通过且不被静默剥离，同时不削弱既有 FREE_RETRY 约束。
 */
class GameplayExperienceMetadataTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private final AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();

    private static ObjectNode theme() {
        ObjectNode theme = JSON.createObjectNode();
        ObjectNode game = theme.putObject("gameplayRuntime").put("runtimeScope", "PLAYER");
        game.putArray("quests").addObject().put("nodeId", 11);
        return theme;
    }

    @ParameterizedTest
    @ValueSource(strings = {"qaText", "qaPick", "sort", "match", "classify"})
    void validatorMatrixAndProjectionAcceptOptionalExperienceFieldsWithoutStripping(String key) throws Exception {
        ObjectNode config = GameplaySupportMatrixTest.config(key);
        String sectionName = key.startsWith("qa") ? "qa" : key;
        ObjectNode section = (ObjectNode) config.get(sectionName);

        // 根层与玩法段均可携带可选体验字段
        config.put("mistakeCooldownSec", 8);
        config.put("remoteFallbackImage", "https://cdn.example.com/fallback-root.jpg");
        config.putObject("hintChallenge")
                .put("enabled", true)
                .put("kind", "shake")
                .put("target", 8)
                .put("prompt", "摇晃手机 8 下解锁线索提示")
                .put("internalSecret", "never-leak");
        config.putArray("corridorBeats")
                .addObject()
                .put("id", "beat_1")
                .put("distanceMeters", 120)
                .put("text", "穿过外滩万国建筑群的拱廊")
                .put("audioUrl", "https://cdn.example.com/corridor-1.mp3")
                .put("internalSecret", "never-leak");
        config.putObject("faceDownRitual")
                .put("enabled", true)
                .put("seconds", 5)
                .put("prompt", "请将手机正面朝下静置 5 秒");

        section.put("mistakeCooldownSec", 6);
        section.put("remoteFallbackImage", "media-asset:9001");
        section.put("faceDownRitual", 4);
        section.putObject("hintChallenge")
                .put("enabled", true)
                .put("kind", "steps")
                .put("target", 12)
                .put("prompt", "往前走 12 步触发线索");

        // 1) 配置校验器放行并保留原值
        String normalized = validator.validateAndNormalize(config.toString());
        JsonNode saved = JSON.readTree(normalized);
        assertEquals(8, saved.path("mistakeCooldownSec").asInt());
        assertEquals("https://cdn.example.com/fallback-root.jpg", saved.path("remoteFallbackImage").asText());
        assertEquals("shake", saved.path("hintChallenge").path("kind").asText());
        assertEquals(8, saved.path("hintChallenge").path("target").asInt());
        assertEquals(1, saved.path("corridorBeats").size());
        assertEquals(5, saved.path("faceDownRitual").path("seconds").asInt());
        assertEquals(6, saved.path(sectionName).path("mistakeCooldownSec").asInt());
        assertEquals("media-asset:9001", saved.path(sectionName).path("remoteFallbackImage").asText());
        assertEquals(4, saved.path(sectionName).path("faceDownRitual").asInt());
        assertEquals("steps", saved.path(sectionName).path("hintChallenge").path("kind").asText());

        // 2) GameplaySupportMatrix 不把 hintChallenge / faceDownRitual / corridorBeats 误判为未注册玩法
        assertDoesNotThrow(() -> GameplaySupportMatrix.validateNode(theme(), 11, "外滩站", saved, 0), key);
        assertTrue(GameplaySupportMatrix.presentation("hintChallenge"));
        assertTrue(GameplaySupportMatrix.presentation("faceDownRitual"));
        assertTrue(GameplaySupportMatrix.presentation("corridorBeats"));

        // 3) 公开投影保留这些体验字段，且仍剥离未知字段与答案
        String safeJson = AdvancedGamePublicProjection.safeConfigJson(normalized);
        JsonNode projected = JSON.readTree(safeJson);
        assertEquals(8, projected.path("mistakeCooldownSec").asInt());
        assertEquals("https://cdn.example.com/fallback-root.jpg", projected.path("remoteFallbackImage").asText());
        assertEquals("shake", projected.path("hintChallenge").path("kind").asText());
        assertEquals(8, projected.path("hintChallenge").path("target").asInt());
        assertEquals(8, projected.path("hintChallenge").path("targetTaps").asInt());
        assertEquals("摇晃手机 8 下解锁线索提示", projected.path("hintChallenge").path("prompt").asText());
        assertFalse(projected.path("hintChallenge").has("internalSecret"), "白名单投影不得泄漏未知字段");
        assertEquals(1, projected.path("corridorBeats").size());
        assertEquals("穿过外滩万国建筑群的拱廊", projected.path("corridorBeats").get(0).path("text").asText());
        assertFalse(projected.path("corridorBeats").get(0).has("internalSecret"));
        assertEquals(5, projected.path("faceDownRitual").path("seconds").asInt());

        JsonNode projectedSection = projected.path(sectionName);
        assertEquals(6, projectedSection.path("mistakeCooldownSec").asInt());
        assertEquals("media-asset:9001", projectedSection.path("remoteFallbackImage").asText());
        assertEquals(4, projectedSection.path("faceDownRitual").asInt());
        assertEquals("steps", projectedSection.path("hintChallenge").path("kind").asText());
        assertEquals(12, projectedSection.path("hintChallenge").path("target").asInt());
        assertEquals(12, projectedSection.path("hintChallenge").path("targetTaps").asInt());
        assertFalse(safeJson.contains("answerText"));
        assertFalse(safeJson.contains("answerOrder"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"barter", "mixer", "hangman", "blindTaste"})
    void validatorAndProjectionAcceptSectionExperienceMetadataAndTargetTapsOnExtendedPlaykits(String sectionName) throws Exception {
        ObjectNode config = JSON.createObjectNode().put("schemaVersion", 1);
        ObjectNode section = config.putObject(sectionName).put("enabled", true);
        switch (sectionName) {
            case "barter":
                section.put("title", "老街以物换物");
                section.set("items", JSON.readTree("[{\"id\":\"a\",\"name\":\"旧书\"},{\"id\":\"b\",\"name\":\"铜钥匙\"}]"));
                section.set("start", JSON.readTree("[\"a\"]"));
                section.set("goals", JSON.readTree("[{\"id\":\"g1\",\"label\":\"换钥匙\",\"need\":\"b\"}]"));
                section.set("offers", JSON.readTree("[{\"id\":\"o1\",\"key\":\"A\",\"give\":\"a\",\"get\":\"b\",\"fb\":\"secret-fb\"},{\"id\":\"o2\",\"key\":\"B\",\"give\":\"b\",\"get\":\"a\",\"fb\":\"secret-fb-2\"}]"));
                break;
            case "mixer":
                section.put("title", "老电台调音");
                section.set("tracks", JSON.readTree("[{\"id\":\"t1\",\"label\":\"雨声\",\"muted\":true},{\"id\":\"t2\",\"label\":\"钟声\",\"muted\":false}]"));
                section.put("answer", "t1").put("wrongReply", "secret-wrong");
                break;
            case "hangman":
                section.put("answer", "SHANGHAI");
                section.set("format", JSON.readTree("[\"S\",\"\",\"\",\"\",\"\",\"\",\"\",\"I\"]"));
                break;
            case "blindTaste":
                section.put("title", "盲品汽水");
                section.set("options", JSON.readTree("[{\"key\":\"a\",\"label\":\"盐汽水\"},{\"key\":\"b\",\"label\":\"橘子水\"}]"));
                section.put("answerKey", "a");
                break;
            default:
                throw new IllegalArgumentException(sectionName);
        }
        section.put("mistakeCooldownSec", 7);
        section.put("remoteFallbackImage", "https://cdn.example.com/" + sectionName + "-fallback.jpg");
        section.putObject("hintChallenge")
                .put("enabled", true)
                .put("kind", "tap")
                .put("targetTaps", 9)
                .put("prompt", "轻点 9 次唤醒提示");

        String normalized = validator.validateAndNormalize(config.toString());
        String safeJson = AdvancedGamePublicProjection.safeConfigJson(normalized);
        JsonNode projectedSection = JSON.readTree(safeJson).path(sectionName);
        assertEquals(7, projectedSection.path("mistakeCooldownSec").asInt());
        assertEquals("https://cdn.example.com/" + sectionName + "-fallback.jpg",
                projectedSection.path("remoteFallbackImage").asText());
        assertEquals("tap", projectedSection.path("hintChallenge").path("kind").asText());
        assertEquals(9, projectedSection.path("hintChallenge").path("target").asInt(), "targetTaps must mirror to target");
        assertEquals(9, projectedSection.path("hintChallenge").path("targetTaps").asInt());
        assertFalse(safeJson.contains("secret-fb"));
        assertFalse(safeJson.contains("secret-wrong"));
        assertFalse(safeJson.contains("answerKey"));
    }

    @Test
    void freeRetryContractRemainsEnforcedEvenWithCooldownMetadata() throws Exception {
        ObjectNode qa = GameplaySupportMatrixTest.config("qaText");
        qa.with("qa").put("mistakeCooldownSec", 5).put("maxTries", 2);
        assertThrows(IllegalArgumentException.class,
                () -> GameplaySupportMatrix.validateNode(theme(), 11, "问答站", qa, 1));

        ObjectNode sort = GameplaySupportMatrixTest.config("sort");
        sort.with("sort").put("mistakeCooldownSec", 5).put("maxAttempts", 2);
        assertThrows(IllegalArgumentException.class,
                () -> GameplaySupportMatrix.validateNode(theme(), 11, "排序站", sort, 0));
    }

    @Test
    void basicCompletionKindStillWorksWithPresentationHintChallengeAndFaceDownRitual() {
        ObjectNode config = JSON.createObjectNode().put("schemaVersion", 1);
        config.putObject("hintChallenge").put("enabled", true).put("kind", "shake").put("target", 8);
        config.putObject("faceDownRitual").put("enabled", true).put("seconds", 5);
        assertEquals("GPS", GameplaySupportMatrix.basicCompletionKind(config, 5));
        assertEquals("ANSWER", GameplaySupportMatrix.basicCompletionKind(config, 1));
    }

    @Test
    void validatorEnforcesMistakeCooldownBoundsAndMediaUrlRules() {
        assertDoesNotThrow(() -> validator.validateAndNormalize("{\"schemaVersion\":1,\"mistakeCooldownSec\":0}"));
        assertDoesNotThrow(() -> validator.validateAndNormalize("{\"schemaVersion\":1,\"mistakeCooldownSec\":15}"));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateAndNormalize("{\"schemaVersion\":1,\"mistakeCooldownSec\":-1}"));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateAndNormalize("{\"schemaVersion\":1,\"mistakeCooldownSec\":16}"));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateAndNormalize("{\"schemaVersion\":1,\"mistakeCooldownSec\":\"5\"}"));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateAndNormalize("{\"schemaVersion\":1,\"remoteFallbackImage\":\"http://insecure.example.com/a.jpg\"}"));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateAndNormalize("{\"schemaVersion\":1,\"faceDownRitual\":121}"));
    }

    @Test
    void themeRuntimeConfigAcceptsCorridorBeatsAndFaceDownRitualOnTopicAndChapters() {
        String raw = "{"
                + "\"schemaVersion\":1,"
                + "\"corridorBeats\":[{\"distanceMeters\":80,\"text\":\"沿苏州河向东步行\"}],"
                + "\"faceDownRitual\":{\"enabled\":true,\"seconds\":6,\"prompt\":\"把手机扣在桌面\"},"
                + "\"chapters\":[{\"index\":0,\"hpCost\":0,\"luckCost\":0,"
                + "\"corridorBeats\":[{\"distanceMeters\":150,\"text\":\"经过邮政博物馆转角\"}],"
                + "\"faceDownRitual\":5}]"
                + "}";
        ObjectNode parsed = ThemeRuntimeConfig.parseDraft(raw);
        assertEquals(1, parsed.path("corridorBeats").size());
        assertEquals(6, parsed.path("faceDownRitual").path("seconds").asInt());
        assertEquals(1, parsed.path("chapters").get(0).path("corridorBeats").size());
        assertEquals(5, parsed.path("chapters").get(0).path("faceDownRitual").asInt());
    }
}
