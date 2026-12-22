package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Action;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Input;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Plan;
import com.chengyinhub.business.service.support.AdvancedGameConfigValidator;
import com.chengyinhub.business.service.support.ContentCapabilityRequirements;
import com.chengyinhub.business.service.support.DeductionKits;
import com.chengyinhub.business.service.support.GameplaySupportMatrix;
import com.chengyinhub.business.service.support.NodeJourneySnapshot;
import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** r17 #18 推理 kit 家族:卷宗 / 证言 / 街道序列。示例内容均为虚构占位。 */
class DeductionKitsTest {
    private final ObjectMapper json = new ObjectMapper();
    private final AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();

    static final String CASEBOOK = "{\"schemaVersion\":1,\"casebook\":{\"enabled\":true,\"title\":\"账本去哪了\","
            + "\"chips\":[{\"id\":\"p_wang\",\"label\":\"王掌柜\",\"kind\":\"person\",\"fromNode\":11,\"rumor\":\"听说老井边有人见过他\"},"
            + "{\"id\":\"p_li\",\"label\":\"李更夫\",\"kind\":\"person\"},"
            + "{\"id\":\"l_well\",\"label\":\"老井\",\"kind\":\"place\"},"
            + "{\"id\":\"l_bridge\",\"label\":\"桥头\",\"kind\":\"place\"},"
            + "{\"id\":\"o_key\",\"label\":\"铜钥匙\",\"kind\":\"object\",\"fromNode\":12},"
            + "{\"id\":\"x_lamp\",\"label\":\"油灯\",\"kind\":\"object\",\"decoy\":true}],"
            + "\"panels\":[{\"id\":\"s1\",\"text\":\"{b1}在{b2}用{b3}拿走了账本\","
            + "\"blanks\":[{\"id\":\"b1\",\"accepts\":[\"person\"]},{\"id\":\"b2\",\"accepts\":[\"place\"]},{\"id\":\"b3\",\"accepts\":[\"object\"]}],"
            + "\"answer\":{\"b1\":\"p_wang\",\"b2\":\"l_well\",\"b3\":\"o_key\"}},"
            + "{\"id\":\"s2\",\"text\":\"那晚{c1}在{c2}打更\",\"blanks\":[{\"id\":\"c1\",\"accepts\":[\"person\"]},{\"id\":\"c2\",\"accepts\":[\"place\"]}],"
            + "\"answer\":{\"c1\":\"p_li\",\"c2\":\"l_bridge\"}}],"
            + "\"closeWithin\":2,\"confirmInSets\":0,\"maxTries\":0,\"mistakeCooldownSec\":5,\"xp\":30}}";

    static final String TESTIMONY = "{\"schemaVersion\":1,\"testimony\":{\"enabled\":true,"
            + "\"speaker\":{\"name\":\"更夫老李\"},"
            + "\"statements\":[{\"id\":\"t1\",\"text\":\"我三更时一直在桥头打更。\",\"press\":\"那晚雾大，啥也看不清。\"},"
            + "{\"id\":\"t2\",\"text\":\"我没见过那把铜钥匙。\",\"press\":\"钥匙？我哪知道什么钥匙。\",\"unlocks\":[\"t3\"]},"
            + "{\"id\":\"t3\",\"text\":\"我只是捡了个东西交给了掌柜。\",\"hidden\":true}],"
            + "\"evidence\":[{\"id\":\"o_key\",\"label\":\"铜钥匙\",\"fromNode\":12},{\"id\":\"x_fog\",\"label\":\"雾\"}],"
            + "\"accept\":[{\"statement\":\"t2\",\"evidence\":\"o_key\"}],"
            + "\"specialReplies\":[{\"statement\":\"t1\",\"evidence\":\"x_fog\",\"reply\":\"雾大是真的，可这跟他在不在桥头有什么关系？\"}],"
            + "\"credibility\":2,\"wrongReply\":\"他摇了摇头\",\"xp\":40}}";

    static String street(String mode, String extra) {
        String body = "heading".equals(mode)
                ? "\"mode\":\"heading\",\"directions\":4,\"tolerance\":20,\"holdSeconds\":1,"
                + "\"variants\":[{\"id\":\"v1\",\"pictogram\":\"https://example.invalid/a.jpg\",\"answer\":[\"N\",\"E\",\"E\",\"S\"]},"
                + "{\"id\":\"v2\",\"pictogram\":\"https://example.invalid/b.jpg\",\"answer\":[\"W\",\"N\",\"S\",\"S\"]}]"
                : "\"mode\":\"tap\",\"icons\":[{\"id\":\"lion\",\"label\":\"石狮\"},{\"id\":\"arch\",\"label\":\"牌坊\"},{\"id\":\"well\",\"label\":\"古井\"}],"
                + "\"variants\":[{\"id\":\"v1\",\"pictogram\":\"https://example.invalid/c.jpg\",\"answer\":[\"lion\",\"arch\",\"well\"]}]";
        return "{\"schemaVersion\":1,\"streetSeq\":{\"enabled\":true,\"prompt\":\"照着壁画走\"," + body + extra + ",\"xp\":20}}";
    }

    private AdvancedActionJudgement judge() {
        return new AdvancedActionJudgement(json, () -> new Date(100_000), bound -> 0, () -> 42);
    }

    private Plan act(Action action, String config, JsonNode state, Map<String, Object> payload, Set<Long> owned) throws Exception {
        return judge().evaluate(action, new Input(json.readTree(config), (ObjectNode) state, payload, 5, 7L, owned));
    }

    // ------------------------------------------------------------------ 校验 / 投影 / 名册

    @Test void validatorAcceptsAllThreeAndRejectsBrokenShapes() {
        assertDoesNotThrow(() -> validator.validateAndNormalize(CASEBOOK));
        assertDoesNotThrow(() -> validator.validateAndNormalize(TESTIMONY));
        assertDoesNotThrow(() -> validator.validateAndNormalize(street("heading", "")));
        assertDoesNotThrow(() -> validator.validateAndNormalize(street("tap", ",\"closeWithin\":1")));
        assertTrue(validator.hasEnabledMechanic(CASEBOOK));
        assertTrue(validator.hasEnabledMechanic(TESTIMONY));
        assertTrue(validator.hasEnabledMechanic(street("tap", "")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(CASEBOOK.replace("{b3}拿走", "拿走")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(CASEBOOK.replace("\"b3\":\"o_key\"", "\"b3\":\"l_bridge\"")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(CASEBOOK.replace("\"kind\":\"place\"}", "\"kind\":\"weapon\"}")));
        // 答案同一句重复用一张卡:判定端拒收重复,所以保存时就要拦下(否则这一句永远交不对)
        assertTrue(assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(
                CASEBOOK.replace("\"answer\":{\"c1\":\"p_li\",\"c2\":\"l_bridge\"}", "\"answer\":{\"c1\":\"p_li\",\"c2\":\"l_bridge\"},\"alt\":[{\"c1\":\"p_li\",\"c2\":\"p_li\"}]")
                        .replace("{\"id\":\"c2\",\"accepts\":[\"place\"]}", "{\"id\":\"c2\",\"accepts\":[]}"))).getMessage().contains("一张卡只能用一次"));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(CASEBOOK.replace("\"confirmInSets\":0", "\"confirmInSets\":3")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(TESTIMONY.replace("\"unlocks\":[\"t3\"]", "\"unlocks\":[]")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(TESTIMONY.replace("\"evidence\":\"o_key\"}]", "\"evidence\":\"nope\"}]")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(TESTIMONY.replace("\"credibility\":2", "\"credibility\":9")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(street("heading", "").replace("\"S\"]}]", "\"NE\"]}]")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(street("tap", "").replace("\"well\"]}]", "\"tower\"]}]")));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(street("heading", "").replace("https://example.invalid/a.jpg", "http://x/a.jpg")));
    }

    @Test void projectionNeverCarriesAnswers() throws Exception {
        String cb = AdvancedGamePublicProjection.safeConfigJson(CASEBOOK);
        assertFalse(cb.contains("\"answer\""));
        assertFalse(cb.contains("decoy"));
        assertFalse(cb.contains("王掌柜"), "带来源站点的卡到手前不给字");
        assertTrue(cb.contains("老井边有人见过"));
        assertTrue(cb.contains("李更夫"));
        String ts = AdvancedGamePublicProjection.safeConfigJson(TESTIMONY);
        for (String secret : new String[] {"accept", "specialReplies", "wrongReply", "捡了个东西", "雾大", "哪知道"})
            assertFalse(ts.contains(secret), secret);
        String st = AdvancedGamePublicProjection.safeConfigJson(street("heading", ""));
        assertFalse(st.contains("variants\""));
        assertFalse(st.contains("example.invalid"));
        assertEquals(2, json.readTree(st).path("streetSeq").path("variantCount").asInt());
    }

    @Test void adoptionRestoresSecretsFieldByFieldById() throws Exception {
        // 卷宗:采用者改了一张卡的字和一句的题面、删了诱饵卡;补回只补缺的字段,不整段覆盖
        ObjectNode cb = (ObjectNode) json.readTree(AdvancedGamePublicProjection.safeConfigJson(CASEBOOK));
        assertTrue(TemplatePublishServiceImpl.deductionProjected(cb));
        ObjectNode chips = (ObjectNode) cb.path("casebook").path("chips").get(1);
        chips.put("label", "李打更");
        ((ObjectNode) cb.path("casebook").path("panels").get(1)).put("text", "当晚{c1}守在{c2}");
        ((com.fasterxml.jackson.databind.node.ArrayNode) cb.path("casebook").path("chips")).remove(5);
        DeductionKits.restoreProjected(cb, json.readTree(CASEBOOK));
        assertFalse(TemplatePublishServiceImpl.deductionProjected(cb));
        assertEquals("李打更", cb.path("casebook").path("chips").get(1).path("label").asText());
        assertEquals("王掌柜", cb.path("casebook").path("chips").get(0).path("label").asText());
        assertEquals(11, cb.path("casebook").path("chips").get(0).path("fromNode").asInt());
        assertEquals("当晚{c1}守在{c2}", cb.path("casebook").path("panels").get(1).path("text").asText());
        assertEquals("p_wang", cb.path("casebook").path("panels").get(0).path("answer").path("b1").asText());
        assertEquals(5, cb.path("casebook").path("chips").size(), "删掉的卡不会被补回");
        assertFalse(cb.toString().contains("\"owned\""));
        assertDoesNotThrow(() -> validator.validateAndNormalize(cb.toString()));

        // 证言:改了一句可见证言;隐藏句、追问、正解、专属回复、答错回复与证据名按 id 补回
        ObjectNode ts = (ObjectNode) json.readTree(AdvancedGamePublicProjection.safeConfigJson(TESTIMONY));
        assertTrue(TemplatePublishServiceImpl.deductionProjected(ts));
        ((ObjectNode) ts.path("testimony").path("statements").get(0)).put("text", "三更天我一直守在桥头。");
        DeductionKits.restoreProjected(ts, json.readTree(TESTIMONY));
        JsonNode t = ts.path("testimony");
        assertEquals("三更天我一直守在桥头。", t.path("statements").get(0).path("text").asText());
        assertEquals("t3", t.path("statements").get(2).path("id").asText());
        assertTrue(t.path("statements").get(2).path("hidden").asBoolean());
        assertEquals("t3", t.path("statements").get(1).path("unlocks").get(0).asText());
        assertEquals("铜钥匙", t.path("evidence").get(0).path("label").asText());
        assertEquals(1, t.path("accept").size());
        assertEquals(1, t.path("specialReplies").size());
        assertEquals("他摇了摇头", t.path("wrongReply").asText());
        assertDoesNotThrow(() -> validator.validateAndNormalize(ts.toString()));

        // 证言:采用者删掉了能解锁 t3 的那句 → 不补回孤儿隐藏句,正解里指向已删句子的行也不补
        ObjectNode ts2 = (ObjectNode) json.readTree(AdvancedGamePublicProjection.safeConfigJson(TESTIMONY));
        ((com.fasterxml.jackson.databind.node.ArrayNode) ts2.path("testimony").path("statements")).remove(1);
        DeductionKits.restoreProjected(ts2, json.readTree(TESTIMONY));
        assertEquals(1, ts2.path("testimony").path("statements").size());
        assertEquals(0, ts2.path("testimony").path("accept").size());

        // 街道序列:各版图与答案整体是秘密(没有可见的同 id 行),补回 variants,去掉 variantCount;改过的题面保留
        ObjectNode sq = (ObjectNode) json.readTree(AdvancedGamePublicProjection.safeConfigJson(street("heading", "")));
        assertTrue(TemplatePublishServiceImpl.deductionProjected(sq));
        ((ObjectNode) sq.path("streetSeq")).put("prompt", "沿着壁画走");
        DeductionKits.restoreProjected(sq, json.readTree(street("heading", "")));
        assertEquals("沿着壁画走", sq.path("streetSeq").path("prompt").asText());
        assertEquals(2, sq.path("streetSeq").path("variants").size());
        assertFalse(sq.path("streetSeq").has("variantCount"));
        assertDoesNotThrow(() -> validator.validateAndNormalize(sq.toString()));

        // 完整配置(作者自己的原稿)不判为投影,不触发补回
        assertFalse(TemplatePublishServiceImpl.deductionProjected(json.readTree(CASEBOOK)));
        assertFalse(TemplatePublishServiceImpl.deductionProjected(json.readTree(TESTIMONY)));
        assertFalse(TemplatePublishServiceImpl.deductionProjected(json.readTree(street("tap", ""))));
    }

    @Test void registries() throws Exception {
        for (String s : DeductionKits.SECTIONS) {
            assertTrue(NodeJourneySnapshot.PLAYABLE_SECTIONS.contains(s), s);
            assertFalse(GameplaySupportMatrix.gameLabel(s).isEmpty());
        }
        assertEquals("卷宗", GameplaySupportMatrix.gameLabel("casebook"));
        ObjectNode snapshot = json.createObjectNode();
        snapshot.putObject("nodeConfigs").set("31", json.readTree(TESTIMONY));
        boolean found = false;
        for (JsonNode row : ContentCapabilityRequirements.required(snapshot)) found |= "game.testimony".equals(row.path("key").asText());
        assertTrue(found);
        assertEquals(AdvancedGameConfigValidator.PRESENT_INLINE, AdvancedGameConfigValidator.resolvePresent(json.readTree(CASEBOOK)));
        assertTrue(TemplatePublishServiceImpl.deductionProjected(json.readTree(AdvancedGamePublicProjection.safeConfigJson(CASEBOOK))));
        assertFalse(TemplatePublishServiceImpl.deductionProjected(json.readTree(CASEBOOK)));
    }

    // ------------------------------------------------------------------ 卷宗

    @Test void casebookRumourCardsUntilTheStopIsDone() throws Exception {
        JsonNode cfg = json.readTree(CASEBOOK).path("casebook");
        Map<String, Object> before = DeductionKits.casebookView(cfg, json.createObjectNode(), Set.of());
        String text = json.writeValueAsString(before);
        assertFalse(text.contains("王掌柜"));
        assertFalse(text.contains("\"answer\""));
        assertTrue(text.contains("老井边有人见过"));
        Map<String, Object> after = DeductionKits.casebookView(cfg, json.createObjectNode(), Set.of(11L, 12L));
        assertTrue(json.writeValueAsString(after).contains("王掌柜"));
        Map<String, Object> fill = Map.of("b1", "p_wang", "b2", "l_well", "b3", "o_key");
        IllegalArgumentException notYet = assertThrows(IllegalArgumentException.class,
                () -> act(Action.SUBMIT_CASEBOOK, CASEBOOK, json.createObjectNode(), Map.of("panelId", "s1", "fill", fill), Set.of(12L)));
        assertTrue(notYet.getMessage().contains("还没拿到"));
        assertThrows(IllegalArgumentException.class, () -> act(Action.SUBMIT_CASEBOOK, CASEBOOK, json.createObjectNode(),
                Map.of("panelId", "s1", "fill", Map.of("b1", "l_well", "b2", "l_well", "b3", "o_key")), Set.of(11L, 12L)));
    }

    @Test void casebookLocksPerPanelSaysCloseAndPaysOnce() throws Exception {
        Set<Long> owned = Set.of(11L, 12L);
        Plan close = act(Action.SUBMIT_CASEBOOK, CASEBOOK, json.createObjectNode(),
                Map.of("panelId", "s1", "fill", Map.of("b1", "p_li", "b2", "l_well", "b3", "o_key")), owned);
        JsonNode st = close.state().path("casebook");
        assertFalse(st.path("lastCorrect").asBoolean());
        assertTrue(st.path("lastClose").asBoolean());
        assertEquals("差一点：最多 2 处不对", st.path("lastFeedback").asText());
        assertEquals(Boolean.FALSE, AdvancedActionJudgement.judgedOutcome("SUBMIT_CASEBOOK", close.state()));
        assertNull(judge().serverGameplayDecision("SUBMIT_CASEBOOK", json.readTree(CASEBOOK), close.state()), "不限次答错不结算");
        Plan s1 = act(Action.SUBMIT_CASEBOOK, CASEBOOK, close.state(),
                Map.of("panelId", "s1", "fill", Map.of("b1", "p_wang", "b2", "l_well", "b3", "o_key")), owned);
        assertTrue(s1.state().path("casebook").path("panels").path("s1").path("locked").asBoolean());
        assertFalse(s1.state().path("casebook").path("finished").asBoolean());
        assertFalse(AdvancedActionJudgement.mechanicsReady(json.readTree(CASEBOOK), s1.state()));
        assertThrows(IllegalStateException.class, () -> act(Action.SUBMIT_CASEBOOK, CASEBOOK, s1.state(),
                Map.of("panelId", "s1", "fill", Map.of("b1", "p_wang", "b2", "l_well", "b3", "o_key")), owned));
        Plan done = act(Action.SUBMIT_CASEBOOK, CASEBOOK, s1.state(), Map.of("panelId", "s2", "fill", Map.of("c1", "p_li", "c2", "l_bridge")), owned);
        assertTrue(done.state().path("casebook").path("passed").asBoolean());
        assertEquals(35, done.score());
        assertEquals("PASS", judge().serverGameplayDecision("SUBMIT_CASEBOOK", json.readTree(CASEBOOK), done.state()).path("outcome").asText());
        assertTrue(AdvancedActionJudgement.mechanicsReady(json.readTree(CASEBOOK), done.state()));
        Map<String, Object> view = DeductionKits.casebookView(json.readTree(CASEBOOK).path("casebook"), done.state().path("casebook"), owned);
        assertTrue(json.writeValueAsString(view).contains("\"locked\":true"));
    }

    @Test void casebookConfirmInSetsRevealsNothingBelowTheSet() throws Exception {
        String sets = CASEBOOK.replace("\"confirmInSets\":0", "\"confirmInSets\":2");
        Map<String, Object> fills = Map.of("fills", Map.of(
                "s1", Map.of("b1", "p_wang", "b2", "l_well", "b3", "o_key"),
                "s2", Map.of("c1", "p_wang", "c2", "l_bridge")));
        Plan one = act(Action.SUBMIT_CASEBOOK, sets, json.createObjectNode(), fills, Set.of(11L, 12L));
        JsonNode st = one.state().path("casebook");
        assertFalse(st.path("panels").path("s1").path("locked").asBoolean(), "只对一句,不锁也不说哪句对");
        assertFalse(st.path("lastClose").asBoolean());
        Plan both = act(Action.SUBMIT_CASEBOOK, sets, one.state(), Map.of("fills", Map.of(
                "s1", Map.of("b1", "p_wang", "b2", "l_well", "b3", "o_key"),
                "s2", Map.of("c1", "p_li", "c2", "l_bridge"))), Set.of(11L, 12L));
        assertTrue(both.state().path("casebook").path("passed").asBoolean());
    }

    @Test void casebookMaxTriesSettlesFail() throws Exception {
        String limited = CASEBOOK.replace("\"maxTries\":0", "\"maxTries\":1");
        Plan spent = act(Action.SUBMIT_CASEBOOK, limited, json.createObjectNode(),
                Map.of("panelId", "s2", "fill", Map.of("c1", "p_wang", "c2", "l_well")), Set.of(11L));
        assertTrue(spent.state().path("casebook").path("finished").asBoolean());
        assertEquals("FAIL", judge().serverGameplayDecision("SUBMIT_CASEBOOK", json.readTree(limited), spent.state()).path("outcome").asText());
    }

    // ------------------------------------------------------------------ 证言

    @Test void testimonyPressUnlocksHiddenAndRevealsOnlyPressedLines() throws Exception {
        JsonNode cfg = json.readTree(TESTIMONY).path("testimony");
        String fresh = json.writeValueAsString(DeductionKits.testimonyView(cfg, json.createObjectNode(), Set.of()));
        assertFalse(fresh.contains("捡了个东西"));
        assertFalse(fresh.contains("哪知道"));
        JsonNode ev = json.readTree(fresh).path("evidence").path(0);
        assertFalse(ev.path("owned").asBoolean());
        assertFalse(ev.has("label"), "证据到手前不给字");
        Plan pressed = act(Action.PRESS_TESTIMONY, TESTIMONY, json.createObjectNode(), Map.of("statementId", "t2"), Set.of());
        assertNull(judge().serverGameplayDecision("PRESS_TESTIMONY", json.readTree(TESTIMONY), pressed.state()));
        String after = json.writeValueAsString(DeductionKits.testimonyView(cfg, pressed.state().path("testimony"), Set.of(12L)));
        assertTrue(after.contains("捡了个东西"));
        assertTrue(after.contains("哪知道"));
        assertFalse(after.contains("雾大"), "没追问的台词不下发");
        assertThrows(IllegalArgumentException.class, () -> act(Action.PRESS_TESTIMONY, TESTIMONY, json.createObjectNode(), Map.of("statementId", "t3"), Set.of()));
    }

    @Test void testimonyCredibilityZeroRestartsTheTestimonyAndNeverFails() throws Exception {
        Plan p = act(Action.PRESS_TESTIMONY, TESTIMONY, json.createObjectNode(), Map.of("statementId", "t1"), Set.of());
        Plan w1 = act(Action.SUBMIT_TESTIMONY, TESTIMONY, p.state(), Map.of("statementId", "t1", "evidenceId", "x_fog"), Set.of());
        JsonNode st = w1.state().path("testimony");
        assertEquals("雾大是真的，可这跟他在不在桥头有什么关系？", st.path("lastFeedback").asText());
        assertEquals(1, st.path("credibility").asInt());
        assertNull(AdvancedActionJudgement.judgedOutcome("SUBMIT_TESTIMONY", w1.state()), "不扣路线血量");
        assertNull(judge().serverGameplayDecision("SUBMIT_TESTIMONY", json.readTree(TESTIMONY), w1.state()), "答错从不结算 FAIL");
        Plan w2 = act(Action.SUBMIT_TESTIMONY, TESTIMONY, w1.state(), Map.of("statementId", "t2", "evidenceId", "x_fog"), Set.of());
        st = w2.state().path("testimony");
        assertEquals("他摇了摇头", st.path("lastFeedback").asText());
        assertEquals(2, st.path("credibility").asInt(), "归零即回满");
        assertEquals(1, st.path("restarts").asInt());
        assertTrue(st.path("lastRestart").asBoolean());
        assertEquals("t1", st.path("pressed").path(0).asText(), "追问记录保留");
        assertFalse(st.path("finished").asBoolean());
        assertNull(judge().serverGameplayDecision("SUBMIT_TESTIMONY", json.readTree(TESTIMONY), w2.state()));
        assertThrows(IllegalArgumentException.class, () -> act(Action.SUBMIT_TESTIMONY, TESTIMONY, w2.state(),
                Map.of("statementId", "t2", "evidenceId", "o_key"), Set.of()), "证据没到手不能出示");
        Plan right = act(Action.SUBMIT_TESTIMONY, TESTIMONY, w2.state(), Map.of("statementId", "t2", "evidenceId", "o_key"), Set.of(12L));
        assertTrue(right.state().path("testimony").path("passed").asBoolean());
        assertEquals(45, right.score());
        assertEquals("PASS", judge().serverGameplayDecision("SUBMIT_TESTIMONY", json.readTree(TESTIMONY), right.state()).path("outcome").asText());
        assertTrue(AdvancedActionJudgement.mechanicsReady(json.readTree(TESTIMONY), right.state()));
        assertFalse(AdvancedActionJudgement.mechanicsReady(json.readTree(TESTIMONY), w2.state()));
    }

    // ------------------------------------------------------------------ round-2

    @Test void casebookOneLockedSentenceIsNotAPassForTheStop() throws Exception {
        Set<Long> owned = Set.of(11L, 12L);
        Plan s1 = act(Action.SUBMIT_CASEBOOK, CASEBOOK, json.createObjectNode(),
                Map.of("panelId", "s1", "fill", Map.of("b1", "p_wang", "b2", "l_well", "b3", "o_key")), owned);
        assertTrue(s1.state().path("casebook").path("panels").path("s1").path("locked").asBoolean());
        assertTrue(s1.state().path("casebook").path("lastCorrect").asBoolean(), "这一句对(给界面)");
        assertNull(AdvancedActionJudgement.judgedOutcome("SUBMIT_CASEBOOK", s1.state()), "一句对 ≠ 整站过,不写成败");
        assertNull(AdvancedActionJudgement.passedFact("SUBMIT_CASEBOOK", s1.state()));
        assertNull(judge().serverGameplayDecision("SUBMIT_CASEBOOK", json.readTree(CASEBOOK), s1.state()), "还有句子没定稿,不结算 PASS");
        Plan wrong = act(Action.SUBMIT_CASEBOOK, CASEBOOK, s1.state(), Map.of("panelId", "s2", "fill", Map.of("c1", "p_wang", "c2", "l_bridge")), owned);
        assertEquals(Boolean.FALSE, AdvancedActionJudgement.judgedOutcome("SUBMIT_CASEBOOK", wrong.state()));
        Plan done = act(Action.SUBMIT_CASEBOOK, CASEBOOK, wrong.state(), Map.of("panelId", "s2", "fill", Map.of("c1", "p_li", "c2", "l_bridge")), owned);
        assertEquals(Boolean.TRUE, AdvancedActionJudgement.judgedOutcome("SUBMIT_CASEBOOK", done.state()));
    }

    @Test void testimonyWithdrawsInsteadOfSoftLockingWhenNoAnswerIsReachable() throws Exception {
        JsonNode state = json.createObjectNode();
        for (int i = 0; i < 4; i++)   // credibility 2 → 归零两次
            state = act(Action.SUBMIT_TESTIMONY, TESTIMONY, state, Map.of("statementId", "t1", "evidenceId", "x_fog"), Set.of()).state();
        JsonNode st = state.path("testimony");
        assertEquals(2, st.path("restarts").asInt());
        assertTrue(st.path("finished").asBoolean(), "正解要用的铜钥匙拿不到 → 证人退场");
        assertFalse(st.path("passed").asBoolean());
        assertTrue(st.path("withdrawn").asBoolean());
        assertEquals(DeductionKits.TESTIMONY_WITHDRAW_REPLY, st.path("lastFeedback").asText());
        assertNull(AdvancedActionJudgement.judgedOutcome("SUBMIT_TESTIMONY", (ObjectNode) state), "不扣路线血量");
        assertEquals(Boolean.FALSE, AdvancedActionJudgement.passedFact("SUBMIT_TESTIMONY", (ObjectNode) state));
        assertEquals("SKIPPED", judge().serverGameplayDecision("SUBMIT_TESTIMONY", json.readTree(TESTIMONY), (ObjectNode) state).path("outcome").asText(), "从不判 FAIL");
        assertTrue(AdvancedActionJudgement.mechanicsReady(json.readTree(TESTIMONY), (ObjectNode) state), "打卡前置放行");
        assertTrue(json.writeValueAsString(DeductionKits.testimonyView(json.readTree(TESTIMONY).path("testimony"), st, Set.of())).contains("\"withdrawn\":true"));
        final JsonNode closed = state;
        assertThrows(IllegalStateException.class, () -> act(Action.SUBMIT_TESTIMONY, TESTIMONY, closed, Map.of("statementId", "t1", "evidenceId", "x_fog"), Set.of()));

        JsonNode solvable = json.createObjectNode();
        for (int i = 0; i < 6; i++)
            solvable = act(Action.SUBMIT_TESTIMONY, TESTIMONY, solvable, Map.of("statementId", "t1", "evidenceId", "x_fog"), Set.of(12L)).state();
        assertFalse(solvable.path("testimony").path("finished").asBoolean(), "有解(钥匙到手、t2 可见)就一直重来,不收摊");
        assertEquals(3, solvable.path("testimony").path("restarts").asInt());
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(
                TESTIMONY.replace("\"credibility\":2", "\"credibility\":2,\"giveUpAfter\":0")));
    }

    @Test void copyRemapsSourceNodesAndDropsOnesThatDidNotComeAlong() throws Exception {
        JsonNode cb = json.readTree(com.chengyinhub.business.util.StateKeyRefs.remapNodeIds(CASEBOOK, Map.of(11L, 111L)));
        assertEquals(111L, cb.path("casebook").path("chips").path(0).path("fromNode").asLong(), "映射到新站");
        assertFalse(cb.path("casebook").path("chips").path(4).has("fromNode"), "来源站没复制过来 → 开局即到手");
        assertEquals("王掌柜", cb.path("casebook").path("chips").path(0).path("label").asText());
        JsonNode ts = json.readTree(com.chengyinhub.business.util.StateKeyRefs.remapNodeIds(TESTIMONY, Map.of(12L, 212L)));
        assertEquals(212L, ts.path("testimony").path("evidence").path(0).path("fromNode").asLong());
        assertDoesNotThrow(() -> validator.validateAndNormalize(json.writeValueAsString(cb)));
    }

    @Test void danglingSourcesCountAsOwnedSoAdoptedKitsDoNotLock() throws Exception {
        JsonNode cfg = json.readTree(CASEBOOK);
        assertEquals(Set.of(11L, 12L), DeductionKits.sourceNodes(cfg));
        Set<Long> owned = DeductionKits.withDanglingSources(Set.of(), cfg, id -> id == 11L);   // 11 在本主题,12 不在
        assertEquals(Set.of(12L), owned, "本主题的站仍要走到;悬空的 12 按到手");
        Plan ok = act(Action.SUBMIT_CASEBOOK, CASEBOOK, json.createObjectNode(),
                Map.of("panelId", "s2", "fill", Map.of("c1", "p_li", "c2", "l_bridge")), owned);
        assertTrue(ok.state().path("casebook").path("panels").path("s2").path("locked").asBoolean());
        assertEquals(Set.of(), DeductionKits.withDanglingSources(Set.of(), cfg, id -> true));
    }

    // ------------------------------------------------------------------ 街道序列

    @Test void streetSeedPicksOneVariantAndOnlyItsPictogramIsShown() throws Exception {
        JsonNode cfg = json.readTree(street("heading", "")).path("streetSeq");
        ObjectNode st = DeductionKits.streetInitial(cfg, bound -> 1);
        assertEquals(1, st.path("variant").asInt());
        String view = json.writeValueAsString(DeductionKits.streetView(cfg, st));
        assertTrue(view.contains("b.jpg"));
        assertFalse(view.contains("a.jpg"));
        assertFalse(view.contains("\"answer\""));
        assertEquals(4, json.readTree(view).path("length").asInt());
        ObjectNode state = json.createObjectNode();
        state.set("streetSeq", st);
        Plan v2 = act(Action.SUBMIT_STREET_SEQ, street("heading", ""), state, Map.of("bearings", List.of(268, 5, 185, 170)), Set.of());
        assertTrue(v2.state().path("streetSeq").path("passed").asBoolean());
        ObjectNode other = json.createObjectNode();
        other.set("streetSeq", DeductionKits.streetInitial(cfg, bound -> 0));
        Plan shared = act(Action.SUBMIT_STREET_SEQ, street("heading", ""), other, Map.of("bearings", List.of(268, 5, 185, 170)), Set.of());
        assertFalse(shared.state().path("streetSeq").path("lastCorrect").asBoolean(), "别的局的答案对本局无效");
    }

    @Test void streetHeadingToleranceCloseAndFallback() throws Exception {
        String cfg = street("heading", ",\"closeWithin\":1,\"maxTries\":3");
        Plan wide = act(Action.SUBMIT_STREET_SEQ, cfg, json.createObjectNode(), Map.of("bearings", List.of(355, 90, 90, 215)), Set.of());
        JsonNode st = wide.state().path("streetSeq");
        assertFalse(st.path("lastCorrect").asBoolean(), "215° 偏南 35°,超出 20° 容差");
        assertTrue(st.path("lastClose").asBoolean());
        assertEquals(Boolean.FALSE, AdvancedActionJudgement.judgedOutcome("SUBMIT_STREET_SEQ", wide.state()));
        Plan tap = act(Action.SUBMIT_STREET_SEQ, cfg, wide.state(), Map.of("seq", List.of("N", "E", "E", "S")), Set.of());
        assertTrue(tap.state().path("streetSeq").path("passed").asBoolean(), "传感器兜底点选");
        assertEquals(25, tap.score());
        assertThrows(IllegalArgumentException.class, () -> act(Action.SUBMIT_STREET_SEQ, street("heading", ",\"sensorFallback\":\"none\""),
                json.createObjectNode(), Map.of("seq", List.of("N", "E", "E", "S")), Set.of()));
        assertThrows(IllegalArgumentException.class, () -> act(Action.SUBMIT_STREET_SEQ, cfg, json.createObjectNode(), Map.of("bearings", List.of(0, 90)), Set.of()));
    }

    @Test void streetTapModeAndExhaustion() throws Exception {
        String cfg = street("tap", ",\"maxTries\":1");
        Plan wrong = act(Action.SUBMIT_STREET_SEQ, cfg, json.createObjectNode(), Map.of("seq", List.of("arch", "lion", "well")), Set.of());
        assertTrue(wrong.state().path("streetSeq").path("finished").asBoolean());
        assertFalse(wrong.state().path("streetSeq").path("lastClose").asBoolean(), "没配 closeWithin 就不回差一点");
        assertEquals("FAIL", judge().serverGameplayDecision("SUBMIT_STREET_SEQ", json.readTree(cfg), wrong.state()).path("outcome").asText());
        assertThrows(IllegalArgumentException.class, () -> act(Action.SUBMIT_STREET_SEQ, street("tap", ""), json.createObjectNode(),
                Map.of("seq", List.of("arch", "lion", "tower")), Set.of()));
        Plan right = act(Action.SUBMIT_STREET_SEQ, street("tap", ""), json.createObjectNode(), Map.of("seq", List.of("lion", "arch", "well")), Set.of());
        assertTrue(AdvancedActionJudgement.mechanicsReady(json.readTree(street("tap", "")), right.state()));
    }
    // ------------------------------------------------------------------ 跨端契约

    private JsonNode xcxFixture(String name) throws Exception {
        Path p = Paths.get("chengyinhub-xcx/tests/unit/fixtures/" + name);
        if (!Files.exists(p)) p = Paths.get("..").resolve(p);
        return json.readTree(new String(Files.readAllBytes(p), StandardCharsets.UTF_8));
    }

    @Test void editorSeedsPassTheServerValidator() throws Exception {
        JsonNode seeds = xcxFixture("deduce-seeds.json");
        for (String s : DeductionKits.SECTIONS) {
            ObjectNode root = json.createObjectNode().put("schemaVersion", 1);
            root.set(s, seeds.path(s));
            assertDoesNotThrow(() -> validator.validateAndNormalize(json.writeValueAsString(root)), s);
        }
    }

    @Test void clientMatrixFixtureMirrorsServerRows() throws Exception {
        JsonNode fixture = xcxFixture("gameplay-support-matrix.json");
        for (String s : DeductionKits.SECTIONS) {
            JsonNode server = null;
            for (JsonNode row : GameplaySupportMatrix.view().path("types")) if (s.equals(row.path("key").asText())) server = row;
            JsonNode client = null;
            for (JsonNode row : fixture.path("data").path("types")) if (s.equals(row.path("key").asText())) client = row;
            assertNotNull(server, s);
            assertEquals(server, client, s);
        }
    }
}
