package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/** 替身:只有 frozen,没有任何字段;合并时用 M2-c 的。 */
public final class DiceRunRules {
    private static final ObjectMapper JSON = new ObjectMapper();

    private DiceRunRules() { }

    /** 只认这一局的快照;没有、没开都回 null,不查库。 */
    public static DiceRunRules frozen(String configSnapshotJson) {
        if (configSnapshotJson == null || !configSnapshotJson.contains("diceRun")) return null;
        try {
            JsonNode rules = JSON.readTree(configSnapshotJson).path(NodeJourneySnapshot.JOURNEY_RULES_KEY);
            if (rules.isTextual()) rules = JSON.readTree(rules.asText());
            return rules.path("diceRun").path("enabled").asBoolean() ? new DiceRunRules() : null;
        } catch (com.fasterxml.jackson.core.JsonProcessingException broken) {
            throw new IllegalStateException("本局掷骰配置读不出来", broken);
        }
    }
}
