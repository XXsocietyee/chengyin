package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * 确认 silentOrder / diyName / musicCorner / slowTask 四种旧玩法已退出支持矩阵与校验，
 * 同时读取含这些旧字段的存量配置不报错。
 */
class RemovedLegacyGameplaysTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final List<String> REMOVED = Arrays.asList("silentOrder", "diyName", "musicCorner", "slowTask");

    @Test
    void removedFromSupportMatrixAndPlayableSections() {
        JsonNode matrix = GameplaySupportMatrix.view();
        for (String section : REMOVED) {
            assertFalse(NodeJourneySnapshot.PLAYABLE_SECTIONS.contains(section), section + " should be removed from PLAYABLE_SECTIONS");
            for (JsonNode row : matrix.path("addons")) {
                assertFalse(section.equals(row.path("key").asText()), section + " should be removed from addons");
            }
            for (JsonNode row : matrix.path("types")) {
                assertFalse(section.equals(row.path("key").asText()), section + " should be removed from types");
            }
        }
    }

    @Test
    void legacyRecordsIgnoredSafelyWithoutThrowing() throws Exception {
        String legacyConfig = "{\"schemaVersion\":1,"
                + "\"silentOrder\":{\"enabled\":true,\"title\":\"默契点单\",\"limitSeconds\":1},"
                + "\"diyName\":{\"enabled\":true,\"title\":\"起名\",\"maxLength\":99},"
                + "\"musicCorner\":{\"enabled\":true,\"title\":\"音乐角\",\"durationSeconds\":1},"
                + "\"slowTask\":{\"enabled\":true,\"title\":\"慢任务\",\"waitDays\":99}"
                + "}";
        AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();
        assertFalse(validator.hasEnabledMechanic(legacyConfig), "legacy-only config should not count as active advanced game");

        String projected = AdvancedGamePublicProjection.safeConfigJson(legacyConfig);
        JsonNode out = JSON.readTree(projected);
        for (String section : REMOVED) {
            assertFalse(out.has(section), "projection should omit removed section " + section);
        }
    }
}
