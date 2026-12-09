package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.JourneyRules;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 2026-12-07 原型 stats.js 的「体力」与 stamps.js 的「每站一枚邮票」用现有配置就能表达 —— 不加表、不加字段、不改引擎。
 * 本测试把 docs/handoff/xfer-20261207-backend-design-notes.md §1/§2 的配方原样喂给现有校验器与引擎,
 * 钉住:体力是作者数值 counter.stamina(0..10,初值 10);每走完一站模板 effects INC -1;吃的东西 statKey 回体力并封顶;
 * 每站一枚邮票 = MEDAL 物品 + source=NODE 的发放,走完那一站就进 acquired(不占背包格)。
 */
class ThemeStaminaStampRecipeTest {
    private final ObjectMapper json = new ObjectMapper();
    private final ThemeRuntimeEngine engine = new ThemeRuntimeEngine();

    private JourneyRules rules() {
        return JourneyRules.parse("{\"schemaVersion\":1,\"checkEnabled\":false,\"stateEnabled\":true,\"hp\":{\"init\":8,\"max\":12},"
                + "\"attributes\":[{\"key\":\"counter.stamina\",\"label\":\"体力\",\"initial\":10,\"min\":0,\"max\":10}]}");
    }

    private ObjectNode config() {
        ObjectNode config = json.createObjectNode().put("schemaVersion", 1).put("capacity", 6);
        ArrayNode items = config.putArray("items");
        items.addObject().put("id", "tea").put("name", "凉茶").put("kind", "ITEM").put("statKey", "counter.stamina").put("delta", 3);
        items.addObject().put("id", "stamp_101").put("name", "第一站邮票").put("kind", "MEDAL");
        items.addObject().put("id", "stamp_102").put("name", "第二站邮票").put("kind", "MEDAL");
        ArrayNode grants = config.putArray("grants");
        grants.addObject().put("id", "s101").put("source", "NODE").put("nodeId", 101).put("itemId", "stamp_101").put("quantity", 1);
        grants.addObject().put("id", "s102").put("source", "NODE").put("nodeId", 102).put("itemId", "stamp_102").put("quantity", 1);
        grants.addObject().put("id", "tea101").put("source", "NODE").put("nodeId", 101).put("itemId", "tea").put("quantity", 1);
        config.putObject("gameplayRuntime").put("runtimeScope", "PLAYER");
        return ThemeRuntimeConfig.parseDraft(config.toString());
    }

    private TopicRouteEngine.State state(ObjectNode config) {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        engine.initialize(config, state);
        JourneyInitialState.initialize(rules(), state);
        return state;
    }

    /** 每站模板上的那一行 effects(作者在每个站的玩法模板里配,或由主题批量写入)。 */
    private ArrayNode walkCost() {
        ArrayNode effects = json.createArrayNode();
        effects.addObject().put("var", "counter.stamina").put("op", "INC").put("value", -1);
        return effects;
    }

    @Test
    void 配方能过现有校验器() {
        ObjectNode config = config();
        assertDoesNotThrow(() -> ThemeRuntimeConfig.assertJourneyReferences(config, rules()));
    }

    @Test
    void 每走一站耗一点体力_吃的回体力且封顶_每站发一枚邮票() {
        ObjectNode c = config();
        JourneyRules r = rules();
        TopicRouteEngine.State s = state(c);
        assertEquals(10, JourneyInitialState.numericValue(s, "counter.stamina"));

        TemplateEffects.apply(walkCost(), r, s);
        engine.signal(c, s, r, "NODE", 101L, "", "", 0, "node:101");
        assertEquals(9, JourneyInitialState.numericValue(s, "counter.stamina"));
        assertEquals(1, s.getThemeRuntime().path("acquired").path("stamp_101").asInt(), "第一站邮票到手");
        assertEquals(0, s.getThemeRuntime().path("acquired").path("stamp_102").asInt(), "第二站还没走");

        TemplateEffects.apply(walkCost(), r, s);
        TemplateEffects.apply(walkCost(), r, s);
        engine.signal(c, s, r, "NODE", 102L, "", "", 0, "node:102");
        assertEquals(7, JourneyInitialState.numericValue(s, "counter.stamina"));
        assertEquals(1, s.getThemeRuntime().path("acquired").path("stamp_102").asInt());

        engine.use(c, s, r, "tea");
        assertEquals(10, JourneyInitialState.numericValue(s, "counter.stamina"), "凉茶 +3 回到满格");

        engine.signal(c, s, r, "NODE", 101L, "", "", 0, "node:101");
        assertEquals(1, s.getThemeRuntime().path("acquired").path("stamp_101").asInt(), "同一站重放不发第二枚");
        for (int i = 0; i < 15; i++) TemplateEffects.apply(walkCost(), r, s);
        assertEquals(0, JourneyInitialState.numericValue(s, "counter.stamina"), "体力不掉到 0 以下");
    }
}
