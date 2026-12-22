package com.chengyinhub.business.service.support.reactive;

import com.chengyinhub.business.domain.JourneyStory;
import com.chengyinhub.business.service.support.JourneyStoryValidator;
import com.chengyinhub.business.util.StateKeyRefs;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ReactiveRulesValidatorTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static JsonNode reactive(String rules) throws Exception {
        return JSON.readTree("{\"version\":1,\"rules\":[" + rules + "]}");
    }

    private static void rejects(String rules, String fragment) throws Exception {
        JsonNode r = reactive(rules);
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> ReactiveRulesValidator.validate(r, Set.of(1L, 2L)));
        assertTrue(e.getMessage().contains(fragment), e.getMessage());
    }

    @Test
    void fixturesAreValid() throws Exception {
        assertDoesNotThrow(() -> ReactiveRulesValidator.validate(
                ReactiveLineEngineTest.fixture("topic-old-street.json").path("reactive"), null));
        assertDoesNotThrow(() -> ReactiveRulesValidator.validate(
                ReactiveLineEngineTest.fixture("topic-night-market.json").path("reactive"), null));
    }

    @Test
    void rejectsBadShapes() throws Exception {
        String line = "\"lines\":[{\"id\":\"a\",\"text\":\"你好\"}]";
        rejects("{\"id\":\"x\",\"concept\":\"NOPE\",\"channel\":\"npc\"," + line + "}", "不支持的触发点");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"tv\"," + line + "}", "不支持的出口");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\"," + line + ",\"extra\":1}", "不支持的字段");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"lines\":[]}", "须为 1 至");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\"," + line + "},{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\"," + line + "}", "规则 id 重复");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"nodeId\":99," + line + "}", "不是本主题的节点");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"GTE\",\"var\":\"event.mistake\",\"value\":1}]," + line + "}", "未知事实");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"GTE\",\"var\":\"money.balance\",\"value\":1}]," + line + "}", "未知事实");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"HAS_TAG\",\"value\":\"vip\"}]," + line + "}", "未知标签");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"effects\":[{\"op\":\"GRANT_XP\",\"value\":5}]," + line + "}", "只支持 SET、INC、ADD_TAG");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"effects\":[{\"op\":\"SET\",\"var\":\"sys.hp\",\"value\":5}]," + line + "}", "只能写 counter");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"once\":\"DAILY\"," + line + "}", "NONE、RUN 或 MEMBER");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"lines\":[{\"id\":\"a\",\"text\":\"" + "长".repeat(121) + "\"}]}", "不能超过 120 字");
        rejects("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"GTE\",\"var\":\"counter.{node}\",\"value\":1}]," + line + "}", "{node} 占位只能用在 sys.*");
    }

    /** r17 R3A:客户端能反复触发的触发点不许带效果;服务端判定的三个照旧可以。 */
    @Test
    void effectsAreOnlyAllowedOnServerJudgedConcepts() throws Exception {
        for (String concept : ReactiveVocabulary.CONCEPTS) {
            String rule = "{\"id\":\"x\",\"concept\":\"" + concept + "\",\"channel\":\"npc\","
                    + "\"effects\":[{\"op\":\"INC\",\"var\":\"counter.help\",\"value\":1}],\"lines\":[{\"id\":\"a\",\"text\":\"嗯。\"}]}";
            if (ReactiveVocabulary.CLIENT_CONCEPTS.contains(concept)) rejects(rule, "反复触发");
            else ReactiveRulesValidator.validate(reactive(rule), null);
        }
    }

    @Test
    void acceptsComposedCriteriaFromStoryVocabulary() throws Exception {
        JsonNode r = reactive("{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"criteria\":[{\"op\":\"OR\",\"conditions\":["
                + "{\"op\":\"ENV_IN\",\"key\":\"daypart\",\"values\":[\"night\"]},{\"op\":\"NOT\",\"condition\":{\"op\":\"HAS_TAG\",\"value\":\"member.first\"}}]},"
                + "{\"op\":\"VISIT_COUNT\",\"nodeId\":1,\"cmp\":\"GTE\",\"value\":2},{\"op\":\"NODE_COMPLETED\",\"nodeId\":2}],"
                + "\"lines\":[{\"id\":\"a\",\"text\":\"你好\"}]}");
        assertDoesNotThrow(() -> ReactiveRulesValidator.validate(r, Set.of(1L, 2L)));
    }

    @Test
    void journeyStoryValidatorEnforcesReactiveOnlyOnSaveSide() {
        String story = "{\"schemaVersion\":1,\"reactive\":{\"version\":1,\"rules\":[{\"id\":\"x\",\"concept\":\"NOPE\",\"channel\":\"npc\",\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]}]}}";
        JourneyStoryValidator validator = new JourneyStoryValidator();
        assertThrows(IllegalArgumentException.class, () -> validator.validate(story, JourneyStoryValidator.Context.none()));
        assertDoesNotThrow(() -> validator.validate(story, JourneyStoryValidator.Context.none(), false),
                "运行期读冻结快照不重验反应式段");
    }

    @Test
    void stateKeyRefsCollectAuthorKeysOnly() throws Exception {
        String story = ReactiveLineEngineTest.fixture("topic-old-street.json").toString();
        Set<String> keys = StateKeyRefs.collectJourneyStory(story);
        assertTrue(keys.contains("relation.laozhang"));
        assertTrue(keys.contains("counter.laozhang_help"));
        assertTrue(keys.contains("tag.met_li"));
        assertTrue(keys.stream().noneMatch(k -> k.startsWith("event.") || k.startsWith("member.")), keys.toString());
    }

    @Test
    void topicCopyRemapsReactiveNodeReferences() throws Exception {
        String story = "{\"schemaVersion\":1,\"reactive\":{\"version\":1,\"rules\":[{\"id\":\"x\",\"concept\":\"ARRIVE\",\"channel\":\"npc\",\"nodeId\":1,"
                + "\"criteria\":[{\"op\":\"NOT\",\"condition\":{\"op\":\"NODE_COMPLETED\",\"nodeId\":2}},{\"op\":\"GTE\",\"var\":\"sys.mistakes.1\",\"value\":1},"
                + "{\"op\":\"EQ\",\"var\":\"sys.passed.{node}\",\"value\":1}],\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]}]}}";
        JsonNode out = JSON.readTree(JourneyStory.remapNodeIds(story, Map.of(1L, 11L, 2L, 22L)));
        JsonNode rule = out.path("reactive").path("rules").get(0);
        assertEquals(11L, rule.path("nodeId").asLong());
        assertEquals(22L, rule.path("criteria").get(0).path("condition").path("nodeId").asLong());
        assertEquals("sys.mistakes.11", rule.path("criteria").get(1).path("var").asText());
        assertEquals("sys.passed.{node}", rule.path("criteria").get(2).path("var").asText());
    }
}
