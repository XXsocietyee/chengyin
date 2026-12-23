package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.JourneyRules;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class JourneyInitialStateTest {
    private static final String CONFIG = "{\"schemaVersion\":1,\"stateEnabled\":true,\"attributes\":["
            + "{\"key\":\"counter.focus\",\"label\":\"专注\",\"initial\":2,\"min\":0,\"max\":8},"
            + "{\"key\":\"tag.awake\",\"label\":\"清醒\",\"initial\":1,\"visible\":false}]}";

    @Test
    void existingEffectsRespectAttributeBoundsAndTagsShareExistingConditionEngine() throws Exception {
        JourneyRules rules = JourneyRules.parse(CONFIG);
        TopicRouteEngine engine = new TopicRouteEngine();
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        JourneyInitialState.initialize(rules, state);
        ObjectMapper json = new ObjectMapper();
        assertTrue(engine.conditionsPass(json.readTree("[{\"op\":\"HAS_TAG\",\"value\":\"tag.awake\"}]"), state));
        engine.applyEffects(json.readTree("[{\"op\":\"INC\",\"var\":\"counter.focus\",\"value\":20}]"), state);
        JourneyInitialState.clamp(rules, state);
        assertEquals(8, state.getVariables().get("counter.focus").intValue());
        engine.applyEffects(json.readTree("[{\"op\":\"SET\",\"var\":\"counter.focus\",\"value\":-20}]"), state);
        JourneyInitialState.clamp(rules, state);
        assertEquals(0, state.getVariables().get("counter.focus").intValue());
    }

    @Test
    void publicConfigurationAndPlayerStateOmitHiddenDefinitions() throws Exception {
        String publicRules = JourneyInitialState.publicRules(CONFIG);
        assertFalse(publicRules.contains("tag.awake"));
        assertFalse(publicRules.contains("清醒"));
        assertTrue(publicRules.contains("专注"));
        JourneyRules rules = JourneyRules.parse(CONFIG);
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        JourneyInitialState.initialize(rules, state);
        assertEquals(1, JourneyInitialState.playerView(rules, state).size());
        assertFalse(JourneyInitialState.publicRules(CONFIG.replace("true", "false")).contains("清醒"));
    }

    private static final String DICE = "{\"schemaVersion\":1,\"stateEnabled\":true,\"diceRun\":{\"enabled\":true,\"clue\":\"伞柄刻着名字\","
            + "\"side\":{\"title\":\"旧票根\",\"lines\":[\"背面有半句话\"],\"question\":{\"kind\":\"spell\",\"kit\":\"qa\",\"config\":{"
            + "\"enabled\":true,\"mode\":\"TYPE\",\"title\":\"票根上写着\",\"answerText\":\"等她来\"}}},\"win\":[\"伞还回去了\"],"
            + "\"lose\":[\"伞留在了站台\"],\"bad\":[{\"endingId\":\"E1\",\"lines\":[\"雨没有停\"]}]}}";
    private static final String[] DICE_SECRETS = {"伞柄刻着名字", "旧票根", "背面有半句话", "票根上写着", "等她来", "伞还回去了", "伞留在了站台", "雨没有停"};

    /** 主题详情:只说有骰子。 */
    @Test
    void topicDetailOnlySaysThereAreDice() throws Exception {
        String shown = JourneyInitialState.publicRules(DICE);
        assertEquals("{\"enabled\":true,\"v\":1}", new ObjectMapper().readTree(shown).get("diceRun").toString());
        for (String secret : DICE_SECRETS) assertFalse(shown.contains(secret), secret);
        assertFalse(JourneyInitialState.publicRules("{\"schemaVersion\":1,\"diceRun\":{\"enabled\":false,\"clue\":\"票根\"}}").contains("diceRun"));
        assertEquals("{\"schemaVersion\":1}", JourneyInitialState.publicRules("{\"schemaVersion\":1}"));
    }

    /** 直接把主题整个返回的接口:规则这一栏不出现。 */
    @Test
    void topicEntityNeverCarriesTheRules() throws Exception {
        com.chengyinhub.business.domain.CmsTopic topic = new com.chengyinhub.business.domain.CmsTopic();
        topic.setJourneyRulesJson(DICE);
        String shown = new ObjectMapper().writeValueAsString(topic);
        for (String secret : DICE_SECRETS) assertFalse(shown.contains(secret), secret);
    }

    /** 模板广场的公开清单:从发布快照里挑字段,掷骰不在里面。 */
    @Test
    void publicManifestLeavesTheDiceOut() throws Exception {
        ObjectMapper json = new ObjectMapper();
        com.fasterxml.jackson.databind.node.ObjectNode frozen = json.createObjectNode();
        frozen.set("journeyRules", json.readTree(DICE));
        String shown = TopicContentPublicManifest.buildJson(frozen, 1L, 1L, "sha");
        for (String secret : DICE_SECRETS) assertFalse(shown.contains(secret), secret);
        assertFalse(shown.contains("diceRun"));
    }

    /** 游玩页:只有生命、幸运开没开。 */
    @Test
    void playPageOnlyGetsTheTwoSwitches() {
        assertEquals(java.util.Set.of("hp", "luck"),
                com.chengyinhub.web.service.play.PlayNodeQueryApplication.vitalsOn(DICE).keySet());
    }
}
