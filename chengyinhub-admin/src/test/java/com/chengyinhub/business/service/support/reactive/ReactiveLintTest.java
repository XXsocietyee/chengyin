package com.chengyinhub.business.service.support.reactive;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ReactiveLintTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static List<String> codes(String rules, Map<Long, Set<String>> answers) throws Exception {
        JsonNode r = JSON.readTree("{\"version\":1,\"rules\":[" + rules + "]}");
        return ReactiveLint.lint(r, answers).stream().map(i -> i.getCode() + ":" + (i.getRuleId() == null ? "" : i.getRuleId()))
                .collect(Collectors.toList());
    }

    @Test
    void goldenFixturesHaveNoErrors() throws Exception {
        assertTrue(ReactiveLint.errors(ReactiveLint.lint(ReactiveLineEngineTest.fixture("topic-old-street.json"), Map.of())).isEmpty());
        assertTrue(ReactiveLint.errors(ReactiveLint.lint(ReactiveLineEngineTest.fixture("topic-night-market.json"), Map.of())).isEmpty());
    }

    /** r17 R3A:早先存下的主题(绕过了新的保存闸)在发布门仍被拦。 */
    @Test
    void effectsOnClientConceptsBlockPublishing() throws Exception {
        String rule = "{\"id\":\"x\",\"concept\":\"%s\",\"channel\":\"npc\",\"effects\":[{\"op\":\"ADD_TAG\",\"value\":\"tag.friend\"}],"
                + "\"lines\":[{\"id\":\"a\",\"text\":\"嗯。\"}]}";
        assertEquals(List.of(ReactiveLint.CLIENT_EFFECT + ":x"), codes(String.format(rule, "IDLE"), Map.of()));
        assertEquals(List.of(), codes(String.format(rule, "KIT_PASS"), Map.of()));
    }

    @Test
    void missingFallbackIsAnError() throws Exception {
        List<String> codes = codes("{\"id\":\"a\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.x\"}],\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]},"
                + "{\"id\":\"b\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"once\":\"RUN\",\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]}", Map.of());
        assertEquals(List.of("MISSING_FALLBACK:"), codes, "once 规则不能算兜底");
    }

    @Test
    void higherPriorityFallbackShadowsEverythingBelow() throws Exception {
        List<String> codes = codes("{\"id\":\"loud\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"priority\":3,\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]},"
                + "{\"id\":\"quiet\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.x\"}],\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]},"
                + "{\"id\":\"story\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"priority\":5,\"once\":\"RUN\",\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]}", Map.of());
        assertEquals(List.of("SHADOWED:quiet"), codes);
    }

    @Test
    void answerLeakChecksEveryNodeExceptOwnPassAndPostRun() throws Exception {
        Map<Long, Set<String>> answers = Map.of(7L, Set.of("门楣"), 8L, Set.of("石狮"));
        String fallback = "{\"id\":\"f\",\"concept\":\"KIT_PASS\",\"channel\":\"npc\",\"lines\":[{\"id\":\"a\",\"text\":\"好\"}]}";
        assertEquals(List.of("ANSWER_LEAK:x"), codes(fallback + ",{\"id\":\"x\",\"concept\":\"KIT_PASS\",\"channel\":\"npc\",\"nodeId\":7,"
                + "\"lines\":[{\"id\":\"a\",\"text\":\"门楣对了,下一站找石 狮。\"}]}", answers));
        assertEquals(List.of(), codes(fallback + ",{\"id\":\"x\",\"concept\":\"KIT_PASS\",\"channel\":\"npc\",\"nodeId\":7,"
                + "\"lines\":[{\"id\":\"a\",\"text\":\"门楣对了!\"}]}", answers));
        assertEquals(List.of(), codes("{\"id\":\"s\",\"concept\":\"SHARE\",\"channel\":\"share\",\"lines\":[{\"id\":\"a\",\"text\":\"我认出了门楣和石狮\"}]}", answers));
    }

    @Test
    void unknownFactsAndBubbleLength() throws Exception {
        List<String> codes = codes("{\"id\":\"f\",\"concept\":\"NAV_PROGRESS\",\"channel\":\"companion\",\"lines\":[{\"id\":\"a\",\"text\":\"这一句台词明显超过了二十个字的气泡显示长度上限\"}]},"
                + "{\"id\":\"u\",\"concept\":\"NAV_PROGRESS\",\"channel\":\"companion\",\"criteria\":[{\"op\":\"GT\",\"var\":\"world.year\",\"value\":1}],\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]}", Map.of());
        assertEquals(List.of("BUBBLE_TRUNCATED:f", "UNKNOWN_FACT:u"), codes);
    }

    @Test
    void answersAreCollectedFromBlockConfigs() throws Exception {
        JsonNode block = JSON.readTree("{\"qa\":{\"enabled\":true,\"answer\":\"门楣\",\"aliases\":[\"门头\"],\"options\":[{\"text\":\"石狮\",\"correct\":true},{\"text\":\"树\"}]},"
                + "\"typeIn\":{\"answers\":[\"牌坊\"]}}");
        assertEquals(Set.of("门楣", "门头", "石狮", "牌坊"), ReactiveLint.answersOf(block));
    }
}
