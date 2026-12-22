package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Action;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.ChoiceRef;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Input;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Plan;
import com.chengyinhub.business.service.support.AccusationOutcomePolicy;
import com.chengyinhub.business.service.support.AccusationTemplateSupport;
import com.chengyinhub.business.service.support.AdvancedGameConfigValidator;
import com.chengyinhub.business.service.support.CloseHintSupport;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** r17 #12 推理终局:多槽指认(谁 + 怎么 + 为什么)与「≤N 处错」提示。 */
class DeductionFinaleR17Test {
    private final ObjectMapper json = new ObjectMapper();

    private static final String ACCUSE = "{"
            + "\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"judge\":true,\"maxTries\":3,\"xp\":5,\"options\":["
            + "{\"id\":\"o1\",\"label\":\"张医生\",\"correct\":false},"
            + "{\"id\":\"o2\",\"label\":\"李师傅\",\"correct\":true}]},"
            + "\"accusation\":{\"enabled\":true,"
            + "\"suspects\":[{\"id\":\"o1\",\"name\":\"张医生\",\"avatar\":\"https://cdn.example/a.png\"},"
            + "{\"id\":\"o2\",\"name\":\"李师傅\",\"avatar\":\"https://cdn.example/b.png\"}],"
            + "\"winScreen\":\"真相大白\",\"loseScreen\":\"凶手逍遥\","
            + "\"closeHint\":{\"within\":2},"
            + "\"slots\":["
            + "{\"id\":\"how\",\"label\":\"怎么做到的\",\"options\":[{\"id\":\"h1\",\"label\":\"换了药\",\"correct\":true},{\"id\":\"h2\",\"label\":\"翻窗\"}]},"
            + "{\"id\":\"why\",\"label\":\"为什么\",\"options\":[{\"id\":\"w1\",\"label\":\"旧债\"},{\"id\":\"w2\",\"label\":\"灭口\",\"correct\":true}]}]}}";

    private AdvancedActionJudgement judge() {
        return new AdvancedActionJudgement(json, () -> new Date(100_000), bound -> 0, () -> 42);
    }

    private JsonNode read(String text) throws Exception { return json.readTree(text); }

    @Test void slotsValidateAndPublicViewNeverShipsCorrectFlags() throws Exception {
        JsonNode config = read(ACCUSE);
        AccusationTemplateSupport.validate(config);
        ObjectNode view = AccusationTemplateSupport.publicView(config, null, null);
        assertEquals(2, view.path("slots").size());
        assertEquals("怎么做到的", view.path("slots").get(0).path("label").asText());
        assertFalse(view.toString().contains("correct"), "追加槽答案不出服务端");
        assertFalse(view.has("closeHint"), "配置不下发;运行视图只给判定后的整数");
    }

    @Test void slotShapeIsGated() throws Exception {
        ObjectNode config = (ObjectNode) read(ACCUSE);
        ObjectNode slot = (ObjectNode) config.path("accusation").path("slots").get(0);
        slot.put("id", "who");
        assertThrows(IllegalArgumentException.class, () -> AccusationTemplateSupport.validate(config));
        slot.put("id", "how");
        ((ObjectNode) slot.path("options").get(1)).put("correct", true);
        assertThrows(IllegalArgumentException.class, () -> AccusationTemplateSupport.validate(config), "一槽两个正确项");
        ((ObjectNode) slot.path("options").get(1)).remove("correct");
        ((ObjectNode) config.path("accusation")).putObject("closeHint").put("within", 9);
        assertThrows(IllegalArgumentException.class, () -> AccusationTemplateSupport.validate(config));
    }

    @Test void rightSuspectWithWrongMotiveIsAWrongAccusationWithCloseHint() throws Exception {
        JsonNode config = read(ACCUSE);
        Plan plan = judge().evaluate(Action.SUBMIT_ACCUSATION, new Input(config, json.createObjectNode(),
                Map.of("suspectId", "o2", "slots", Map.of("how", "h1", "why", "w1")), 0, 7L));
        JsonNode qa = plan.state().path("qa");
        assertFalse(qa.path("lastCorrect").asBoolean());
        assertFalse(qa.path("finished").asBoolean());
        assertEquals(2, qa.path(CloseHintSupport.STATE_FIELD).asInt(), "错 1 处 ≤ 2:只给上限不给位置");
        assertEquals("w1", qa.path("lastSlots").path("why").asText());
        assertEquals(List.of(new ChoiceRef("qa", "o2")), plan.choices());
        assertNull(judge().serverGameplayDecision("SUBMIT_ACCUSATION", config, plan.state()), "还有机会不结算");
        AccusationOutcomePolicy.Verdict verdict = AccusationOutcomePolicy.judge("o2", "o2", false,
                new AccusationOutcomePolicy.EarlyAccuse(false, null), true, 0);
        assertEquals(AccusationOutcomePolicy.VERDICT_FAILED, verdict.verdict(), "选对人但理由不成立不算结案");
    }

    private ObjectNode accuseWith(int maxTries, boolean versioned) throws Exception {
        ObjectNode config = (ObjectNode) read(ACCUSE);
        ((ObjectNode) config.path("qa")).put("maxTries", maxTries);
        if (versioned) config.put("answerScoringVersion", 1);
        return config;
    }

    private ObjectNode accuse(JsonNode config, ObjectNode state) {
        return judge().evaluate(Action.SUBMIT_ACCUSATION, new Input(config, state,
                Map.of("suspectId", "o2", "slots", Map.of("how", "h1", "why", "w1")), 0, 7L)).state();
    }

    /** r17 R3A:多槽指认与单选指认同一个机会数 —— 新局里 maxTries=0 也是 2 次,不能逐槽穷举。 */
    @Test void slottedAccusationOnAVersionedRunStopsAfterTwoTries() throws Exception {
        for (int written : new int[] {0, 3}) {
            JsonNode config = accuseWith(written, true);
            ObjectNode first = accuse(config, json.createObjectNode());
            assertFalse(first.path("qa").path("finished").asBoolean());
            assertEquals(2, first.path("qa").path(CloseHintSupport.STATE_FIELD).asInt(), "还剩一次:给接近提示");
            ObjectNode second = accuse(config, first);
            assertTrue(second.path("qa").path("finished").asBoolean(), "maxTries=" + written);
            assertFalse(second.path("qa").path("passed").asBoolean());
            assertFalse(second.path("qa").has(CloseHintSupport.STATE_FIELD), "已收场:不再给提示");
            assertThrows(IllegalStateException.class, () -> accuse(config, second));
            assertEquals("FAIL", judge().serverGameplayDecision("SUBMIT_ACCUSATION", config, second).path("outcome").asText());
        }
    }

    @Test void unlimitedOldSnapshotKeepsUnlimitedTriesButNeverGivesTheCloseHint() throws Exception {
        ObjectNode state = json.createObjectNode();
        for (int i = 1; i <= 20; i++) {
            state = accuse(accuseWith(0, false), state);
            assertEquals(i, state.path("qa").path("attempts").asInt());
            assertFalse(state.path("qa").path("finished").asBoolean());
            assertFalse(state.path("qa").has(CloseHintSupport.STATE_FIELD), "不限次 + 接近提示 = 逐槽试答案");
        }
    }

    /** 失败后重试会清零次数;接近提示一局总共只给一轮,重试不再给。 */
    @Test void retryingDoesNotBringTheCloseHintBack() throws Exception {
        JsonNode config = accuseWith(0, true);
        for (int retry = 0; retry < 10; retry++) {
            ObjectNode restarted = json.createObjectNode();
            AdvancedActionJudgement.carryAccusationHint(config, restarted);
            ObjectNode first = accuse(config, restarted);
            assertFalse(first.path("qa").has(CloseHintSupport.STATE_FIELD));
            assertTrue(accuse(config, first).path("qa").path("finished").asBoolean());
        }
    }

    @Test void allSlotsRightClosesTheCase() throws Exception {
        JsonNode config = read(ACCUSE);
        Plan plan = judge().evaluate(Action.SUBMIT_ACCUSATION, new Input(config, json.createObjectNode(),
                Map.of("suspectId", "o2", "slots", Map.of("how", "h1", "why", "w2")), 1, 7L));
        assertTrue(plan.state().path("qa").path("passed").asBoolean());
        assertFalse(plan.state().path("qa").has(CloseHintSupport.STATE_FIELD));
        assertEquals(6, plan.score());
        assertEquals("PASS", judge().serverGameplayDecision("SUBMIT_ACCUSATION", config, plan.state()).path("outcome").asText());
    }

    @Test void threeWrongIsBeyondTheHintAndBadInputIsNotAnAttempt() throws Exception {
        JsonNode config = read(ACCUSE);
        Plan plan = judge().evaluate(Action.SUBMIT_ACCUSATION, new Input(config, json.createObjectNode(),
                Map.of("suspectId", "o1", "slots", Map.of("how", "h2", "why", "w1")), 0, 7L));
        assertFalse(plan.state().path("qa").has(CloseHintSupport.STATE_FIELD));
        ObjectNode before = plan.state().deepCopy();
        assertThrows(IllegalArgumentException.class, () -> judge().evaluate(Action.SUBMIT_ACCUSATION,
                new Input(config, before, Map.of("suspectId", "o2", "slots", Map.of("how", "h1")), 0, 7L)));
        assertThrows(IllegalArgumentException.class, () -> judge().evaluate(Action.SUBMIT_ACCUSATION,
                new Input(config, before, Map.of("suspectId", "o2", "slots", Map.of("how", "h1", "why", "w2", "x", "y")), 0, 7L)));
        assertEquals(1, before.path("qa").path("attempts").asInt());
    }

    @Test void oldClientPlainAnswerIsStillAcceptedOnSlottedStation() throws Exception {
        // 自检 #3:线上小程序 / chein-app main 只交「谁」,加了槽的站也必须照旧收、照旧判
        JsonNode config = read(ACCUSE);
        Plan right = judge().evaluate(Action.SUBMIT_QA, new Input(config, json.createObjectNode(), Map.of("optionId", "o2"), 0, 7L));
        assertTrue(right.state().path("qa").path("passed").asBoolean(), "老客户端选对人 = 旧口径通过");
        assertTrue(right.state().path("qa").path("lastCorrect").asBoolean());

        // 先用新客户端交错一次(留下 lastSlots / closeHint),再用老客户端交:回执不残留新口径字段
        Plan wrong = judge().evaluate(Action.SUBMIT_ACCUSATION, new Input(config, json.createObjectNode(),
                Map.of("suspectId", "o2", "slots", Map.of("how", "h2", "why", "w2")), 0, 7L));
        assertTrue(wrong.state().path("qa").has(CloseHintSupport.STATE_FIELD), "前置:新口径留下了 closeHint");
        assertFalse(wrong.state().path("qa").path("lastCorrect").asBoolean());
        Plan legacy = judge().evaluate(Action.SUBMIT_QA, new Input(config, wrong.state().deepCopy(), Map.of("optionId", "o1"), 0, 7L));
        assertFalse(legacy.state().path("qa").path("lastCorrect").asBoolean(), "选错人照旧判错");
        assertFalse(legacy.state().path("qa").has("lastSlots"));
        assertFalse(legacy.state().path("qa").has(CloseHintSupport.STATE_FIELD));
        assertEquals(2, legacy.state().path("qa").path("attempts").asInt(), "同一次数口径");
    }

    @Test void accusationCountsAsTheQaObjectiveInChallenges() {
        // 自检:归零挑战按 OBJECTIVE_ACTIONS 隔离题态 / 判题组,多槽指认与 SUBMIT_QA 同列
        assertTrue(AdvancedActionJudgement.OBJECTIVE_ACTIONS.contains("SUBMIT_ACCUSATION"));
        assertTrue(AdvancedActionJudgement.OBJECTIVE_ACTIONS.contains("SUBMIT_QA"));
        assertEquals(Boolean.FALSE, AdvancedActionJudgement.judgedOutcome("SUBMIT_ACCUSATION",
                (ObjectNode) json.createObjectNode().set("qa", json.createObjectNode().put("lastCorrect", false))));
    }

    @Test void legacyAccusationWithoutSlotsKeepsSubmitQa() throws Exception {
        ObjectNode config = (ObjectNode) read(ACCUSE);
        ((ObjectNode) config.path("accusation")).remove("slots");
        Plan plan = judge().evaluate(Action.SUBMIT_QA, new Input(config, json.createObjectNode(), Map.of("optionId", "o2"), 0, 7L));
        assertTrue(plan.state().path("qa").path("passed").asBoolean());
        assertThrows(IllegalArgumentException.class, () -> judge().evaluate(Action.SUBMIT_ACCUSATION,
                new Input(config, json.createObjectNode(), Map.of("suspectId", "o2", "slots", Map.of()), 0, 7L)));
    }

    @Test void sortMatchClassifyCountWrongPlacesOnlyWhenConfigured() throws Exception {
        JsonNode sort = read("{\"sort\":{\"enabled\":true,\"closeHint\":{\"within\":2},\"items\":[{\"id\":\"a\"},{\"id\":\"b\"},{\"id\":\"c\"},{\"id\":\"d\"}],\"answerOrder\":[\"a\",\"b\",\"c\",\"d\"]}}");
        Plan near = judge().evaluate(Action.SUBMIT_SORT, new Input(sort, json.createObjectNode(), Map.of("order", List.of("b", "a", "c", "d")), 0, 7L));
        assertEquals(2, near.state().path("sort").path("closeHint").asInt());
        Plan far = judge().evaluate(Action.SUBMIT_SORT, new Input(sort, near.state(), Map.of("order", List.of("d", "c", "b", "a")), 0, 7L));
        assertFalse(far.state().path("sort").has("closeHint"), "错 4 处不提示,且上次的提示被摘掉");
        JsonNode plain = read("{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}],\"answerOrder\":[\"a\",\"b\"]}}");
        Plan old = judge().evaluate(Action.SUBMIT_SORT, new Input(plain, json.createObjectNode(), Map.of("order", List.of("b", "a")), 0, 7L));
        assertFalse(old.state().path("sort").has("closeHint"), "未配置 = 旧行为");

        JsonNode match = read("{\"match\":{\"enabled\":true,\"closeHint\":{\"within\":1},\"left\":[{\"id\":\"l1\"},{\"id\":\"l2\"},{\"id\":\"l3\"}],\"right\":[{\"id\":\"r1\"},{\"id\":\"r2\"},{\"id\":\"r3\"}],\"pairs\":[[\"l1\",\"r1\"],[\"l2\",\"r2\"],[\"l3\",\"r3\"]]}}");
        Plan m = judge().evaluate(Action.SUBMIT_MATCH, new Input(match, json.createObjectNode(),
                Map.of("pairs", List.of(List.of("l1", "r2"), List.of("l2", "r1"), List.of("l3", "r3"))), 0, 7L));
        assertFalse(m.state().path("match").has("closeHint"), "错 2 条 > 1");

        JsonNode classify = read("{\"classify\":{\"enabled\":true,\"closeHint\":{\"within\":2},\"bins\":[{\"id\":\"x\"},{\"id\":\"y\"}],\"items\":[{\"id\":\"i1\"},{\"id\":\"i2\"}],\"answer\":{\"i1\":\"x\",\"i2\":\"y\"}}}");
        Plan c = judge().evaluate(Action.SUBMIT_CLASSIFY, new Input(classify, json.createObjectNode(),
                Map.of("placement", Map.of("i1", "x", "i2", "x")), 0, 7L));
        assertEquals(2, c.state().path("classify").path("closeHint").asInt());
    }

    @Test void hangmanSlotSubmissionCountsWrongSlots() throws Exception {
        JsonNode config = read("{\"hangman\":{\"enabled\":true,\"answer\":\"ABCD\",\"closeHint\":{\"within\":2}}}");
        Plan plan = judge().evaluate(Action.SUBMIT_HANGMAN, new Input(config, json.createObjectNode(), Map.of("input", "ABXD"), 0, 7L));
        assertEquals(2, plan.state().path("hangman").path("closeHint").asInt());
        Plan whole = judge().evaluate(Action.SUBMIT_HANGMAN, new Input(config, json.createObjectNode(), Map.of("input", "ABCDEFG"), 0, 7L));
        assertFalse(whole.state().path("hangman").has("closeHint"), "整词长度对不上算不出,不提示");
    }

    @Test void validatorGatesCloseHintShape() throws Exception {
        AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();
        String sort = "{\"schemaVersion\":1,\"sort\":{\"enabled\":true,\"prompt\":\"排\",\"closeHint\":{\"within\":%d},\"items\":[{\"id\":\"a\",\"label\":\"A\"},{\"id\":\"b\",\"label\":\"B\"},{\"id\":\"c\",\"label\":\"C\"}],\"answerOrder\":[\"a\",\"b\",\"c\"]}}";
        validator.validateAndNormalize(String.format(sort, 2));
        IllegalArgumentException bad = assertThrows(IllegalArgumentException.class,
                () -> validator.validateAndNormalize(String.format(sort, 0)));
        assertTrue(bad.getMessage().contains("within"), bad.getMessage());
    }
}
