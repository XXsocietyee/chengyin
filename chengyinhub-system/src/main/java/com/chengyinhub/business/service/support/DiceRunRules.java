package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * 掷骰一局的配置(合同第 6 节)。
 * 替身:只有 DiceRunEngine 用得到的数字,不做校验,也没有 normalize / frozen / text;合并时用 M2-c 的。
 */
public final class DiceRunRules {
    private static final ObjectMapper JSON = new ObjectMapper();

    public final int startNeed;
    public final int midNeed;
    public final int endNeed;
    public final int afterStop;
    public final int afterLine;
    public final String afterKey;
    public final String afterChapter;
    public final int healHp;
    public final int healSta;
    public final int healHits;
    public final boolean hasClue;
    public final boolean hasSide;
    public final boolean hasSideQuestion;
    /** null = 每一站;空 = 哪站都不。 */
    public final List<Integer> staStops;
    public final List<Integer> luckStops;
    public final List<Integer> itemStops;
    public final List<Integer> safeStops;
    public final List<Integer> quietStops;
    public final List<Integer> noBallStops;

    private DiceRunRules(JsonNode c) {
        startNeed = c.path("startNeed").asInt(11);
        midNeed = c.path("midNeed").asInt(16);
        endNeed = c.path("endNeed").asInt(22);
        afterStop = c.path("afterStop").asInt(3);
        afterLine = c.path("afterLine").asInt(1);
        afterKey = c.path("afterKey").asText("");
        afterChapter = c.path("afterChapter").asText("");
        healHp = c.path("heal").path("hp").asInt(2);
        healSta = c.path("heal").path("sta").asInt(3);
        healHits = c.path("heal").path("hits").asInt(3);
        hasClue = !c.path("clue").asText("").trim().isEmpty();
        hasSide = c.path("side").isObject();
        hasSideQuestion = c.path("side").path("question").isObject();
        staStops = stops(c.path("staStops"), null);
        luckStops = stops(c.path("luckStops"), null);
        itemStops = stops(c.path("itemStops"), null);
        safeStops = stops(c.path("safeStops"), Collections.<Integer>emptyList());
        quietStops = stops(c.path("quietStops"), Collections.<Integer>emptyList());
        noBallStops = stops(c.path("noBallStops"), Collections.<Integer>emptyList());
    }

    /** 替身:只认这一局的快照;没有、没开都回 null,不查库。合并时用 M2-c 的。 */
    public static DiceRunRules frozen(String configSnapshotJson) {
        if (configSnapshotJson == null || !configSnapshotJson.contains("diceRun")) return null;
        try {
            JsonNode rules = JSON.readTree(configSnapshotJson).path(NodeJourneySnapshot.JOURNEY_RULES_KEY);
            return published(rules.isTextual() ? rules.asText() : rules.toString());
        } catch (com.fasterxml.jackson.core.JsonProcessingException broken) {
            throw new IllegalStateException("本局掷骰配置读不出来", broken);
        }
    }

    public static DiceRunRules published(String journeyRulesJson) {
        if (journeyRulesJson == null) return null;
        try {
            JsonNode dice = JSON.readTree(journeyRulesJson).path("diceRun");
            return dice.path("enabled").asBoolean() ? new DiceRunRules(dice) : null;
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalArgumentException("掷骰配置读不出来", e);
        }
    }

    private static List<Integer> stops(JsonNode list, List<Integer> absent) {
        if (!list.isArray()) return absent;
        List<Integer> out = new ArrayList<Integer>();
        for (JsonNode stop : list) out.add(stop.asInt());
        return Collections.unmodifiableList(out);
    }
}
