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
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * r17-L19 根层 answerSource(现场观察 / 知识题 / 线索推理):
 * 可选、只是标签、不参与判题;校验器只认三个字面量,投影只下发规整后的值,不配时回包逐字不变。
 */
class AnswerSourceSignpostTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private final AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();

    private static ObjectNode theme() {
        ObjectNode theme = JSON.createObjectNode();
        ObjectNode game = theme.putObject("gameplayRuntime").put("runtimeScope", "PLAYER");
        game.putArray("quests").addObject().put("nodeId", 11);
        return theme;
    }

    @ParameterizedTest
    @ValueSource(strings = {"qaPick", "sort", "match", "classify"})
    void validAnswerSourceIsKeptNormalizedAndProjected(String key) throws Exception {
        ObjectNode config = GameplaySupportMatrixTest.config(key);
        config.put("answerSource", " OnSite ");
        JsonNode saved = JSON.readTree(validator.validateAndNormalize(config.toString()));
        assertEquals("onsite", saved.path("answerSource").asText());
        assertDoesNotThrow(() -> GameplaySupportMatrix.validateNode(theme(), 11, "外滩站", saved, 0), key);
        JsonNode projected = JSON.readTree(AdvancedGamePublicProjection.safeConfigJson(saved.toString()));
        assertEquals("onsite", projected.path("answerSource").asText());
    }

    @Test
    void missingOrBlankAnswerSourceChangesNothing() throws Exception {
        ObjectNode config = GameplaySupportMatrixTest.config("qaPick");
        String before = AdvancedGamePublicProjection.safeConfigJson(validator.validateAndNormalize(config.toString()));
        assertFalse(JSON.readTree(before).has("answerSource"));
        config.put("answerSource", "  ");
        JsonNode saved = JSON.readTree(validator.validateAndNormalize(config.toString()));
        assertFalse(saved.has("answerSource"), "空串剥掉");
        assertEquals(before, AdvancedGamePublicProjection.safeConfigJson(saved.toString()));
    }

    @Test
    void unknownAnswerSourceIsRejectedAtSaveAndNeverProjected() throws Exception {
        ObjectNode config = GameplaySupportMatrixTest.config("qaPick");
        config.put("answerSource", "home");
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(config.toString()));
        // 存量脏数据绕过校验直接进库:投影不下发认不出的值
        config.put("answerSource", "<b>onsite</b>");
        String projected = AdvancedGamePublicProjection.safeConfigJson(config.toString());
        assertFalse(projected.contains("answerSource"));
        assertNull(AdvancedGameConfigValidator.normalizeAnswerSource(JSON.getNodeFactory().numberNode(1)));
    }
}
