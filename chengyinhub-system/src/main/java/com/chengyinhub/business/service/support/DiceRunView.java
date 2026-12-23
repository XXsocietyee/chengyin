package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.chengyinhub.business.service.support.DiceRunEngine.Road;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * 掷骰一局对外的样子(合同第 2 节),加上站号怎么数(第 3 节)。纯函数:配置、站点只从传进来的快照里取,不查库。
 *
 * <p>线索、支线、两版结局没到时候一个字都不给,也不说还有。
 */
public final class DiceRunView {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;
    private static final DateTimeFormatter MINUTE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.of("Asia/Shanghai"));

    private DiceRunView() { }

    /** 不掷的局:没有别的字段。 */
    public static ObjectNode off() { return NODES.objectNode().put("v", 1).put("enabled", false); }

    // ---- 站号 ----

    /** 发布快照里作者排的站序,和玩家看到的站点列表同一个顺序。 */
    public static ArrayNode order(JsonNode snapshot) {
        ArrayNode out = NODES.arrayNode();
        for (JsonNode station : snapshot.path("routeStations")) out.add(station.path("nodeId").asText());
        return out;
    }

    /**
     * 走到哪了。开过局的只认 run.order,没开局的用快照的同一个顺序。
     * 现在该去的站不在里面就抛 DR_NEED_UPDATE,不猜。
     */
    public static Road road(JsonNode snapshot, JsonNode run, Long current, boolean over) {
        JsonNode order = run.path("order").isArray() ? run.get("order") : order(snapshot);
        int now = 0;
        if (!over) {
            for (int i = 0; i < order.size() && now == 0; i++) {
                if (current != null && order.get(i).asLong() == current) now = i + 1;
            }
            if (now == 0) throw new Refusal("DR_NEED_UPDATE", "这一局要用新版小程序，请更新后再来");
        }
        return new Road(order.size(), now, over);
    }

    // ---- 整份 ----

    /**
     * session、state 是 null 就是还没有局。endingId 是现有的结局代码,结尾没掷完时不用查,传 null。
     * peekPet 只在开局以前用来填台词里的名字。
     */
    public static ObjectNode full(DiceRunRules rules, JsonNode snapshot, TopicRouteSession session, TopicRouteEngine.State state,
                                  ObjectNode run, Road road, String endingId, String peekPet) {
        String pet = run.path("pet").asText(peekPet);
        JsonNode config = config(snapshot);
        ObjectNode out = NODES.objectNode().put("v", 1).put("enabled", true);
        out.put("sessionId", session == null ? null : String.valueOf(session.getId()));
        out.put("stateVersion", session == null ? 0 : session.getVersion());
        out.setAll(DiceRunEngine.view(rules, run, road));
        JsonNode order = run.path("order").isArray() ? run.get("order") : order(snapshot);
        JsonNode here = station(snapshot, road.over ? last(state) : order.path(road.now - 1).asText());
        ((ObjectNode) out.get("road")).put("nodeId", here.path("nodeId").asText(null)).put("chapterId", here.path("chapterId").asText(null));
        out.set("answers", list(run, "answers"));
        out.setAll(DiceRunExtras.view(run, rules.text("{pet}", pet),
                stop -> station(snapshot, order.path(stop - 1).asText()).path("nodeName").asText()));
        out.set("words", list(run, "words"));

        JsonNode mid = run.path("mid");
        out.set("say", say(rules, config, run, road, pet));
        out.set("clue", won(run.path("start")) || won(mid) ? written(rules, config.path("clue"), "", pet) : NODES.nullNode());
        out.set("miss", mid.path("final").asBoolean() && !won(mid)
                ? written(rules, config.path("miss"), "{pet}绕了一圈回来，什么也没找着。", pet) : NODES.nullNode());
        out.set("side", side(rules, config.path("side"), run.path("side"), pet));
        ObjectNode ending = ending(rules, snapshot, run, endingId);
        out.set("ending", ending == null ? NODES.nullNode() : ending);
        out.set("echo", list(run, "echo"));
        out.set("card", ending == null || session == null ? NODES.nullNode() : card(run, session));
        return out;
    }

    /** 收尾讲哪一版;结尾没掷完是 null。没选中的那一版不给,也不提。 */
    public static ObjectNode ending(DiceRunRules rules, JsonNode snapshot, ObjectNode run, String endingId) {
        Boolean good = DiceRunEngine.good(run);
        if (good == null) return null;
        JsonNode config = config(snapshot);
        String version = "whole";
        boolean replace = false;
        JsonNode lines = config.path("win");
        if (!good) {
            lines = NODES.arrayNode();
            for (JsonNode bad : config.path("bad")) if (endingId != null && endingId.equals(bad.path("endingId").asText())) lines = bad.path("lines");
            replace = lines.size() > 0;
            if (!replace) lines = config.path("lose");
            version = lines.size() > 0 ? "regret" : "plain";
        }
        ObjectNode out = NODES.objectNode().put("version", version).put("endingId", endingId).put("replace", replace);
        out.set("lines", named(rules, lines.isArray() ? lines : NODES.arrayNode(), run.path("pet").asText()));
        return out;
    }

    /** 作者写的配置,原样。 */
    public static JsonNode config(JsonNode snapshot) {
        JsonNode rules = snapshot.path(NodeJourneySnapshot.JOURNEY_RULES_KEY);
        if (rules.isTextual()) {
            try {
                rules = JSON.readTree(rules.asText());
            } catch (com.fasterxml.jackson.core.JsonProcessingException broken) {
                throw new IllegalStateException("本局的掷骰配置读不出来");
            }
        }
        return rules.path("diceRun");
    }

    // ---- 里面用的 ----

    /** 路上、结尾那两句轮到了才给:作者写的话里可能就有剧情。 */
    private static ObjectNode say(DiceRunRules rules, JsonNode config, ObjectNode run, Road road, String pet) {
        String next = next(rules, run, road);
        ObjectNode out = NODES.objectNode();
        out.set("lead", written(rules, config.path("lead"), "跟我摇骰子\n决定你的点数", pet));
        out.set("start", written(rules, config.path("sayStart"), "掷到 " + rules.startNeed + "，我给你看样东西。", pet));
        out.set("mid", "mid".equals(next) || run.hasNonNull("mid")
                ? written(rules, config.path("sayMid"), "那边好像有东西，要不要看看？", pet) : NODES.textNode(""));
        out.set("end", "end".equals(next) || run.hasNonNull("end")
                ? written(rules, config.path("sayEnd"), "最后一次，我陪你掷。", pet) : NODES.textNode(""));
        return out;
    }

    /** 轮到哪一颗,归零挡着也算轮到。 */
    private static String next(DiceRunRules rules, ObjectNode run, Road road) {
        ObjectNode well = run.deepCopy();
        if (well.path("stat").isObject()) ((ObjectNode) well.get("stat")).put("hp", 1).put("sta", 1);
        return DiceRunEngine.view(rules, well, road).get("canRoll").asText();
    }

    private static JsonNode side(DiceRunRules rules, JsonNode config, JsonNode mine, String pet) {
        if (!mine.isObject()) return NODES.nullNode();
        boolean done = mine.path("done").asBoolean();
        ObjectNode out = NODES.objectNode();
        out.set("title", config.path("title").deepCopy());
        out.set("lines", config.path("lines").isArray() ? config.get("lines").deepCopy() : NODES.arrayNode());
        out.put("tries", mine.path("tries").asInt()).put("done", done);
        ObjectNode question = DiceRunSide.question(config.path("question"), mine);
        out.set("question", question == null ? NODES.nullNode() : question);
        out.set("reply", mine.path("reply").asText("").isEmpty() ? NODES.nullNode() : mine.get("reply").deepCopy());
        out.set("gift", done && !config.path("gift").asText("").isEmpty() ? config.get("gift").deepCopy() : NODES.nullNode());
        return named(rules, out, pet);
    }

    /** 票根。M2-d 存了 run.card 就用它;没有就用局号后六位和完成时间。 */
    private static JsonNode card(ObjectNode run, TopicRouteSession session) {
        if (run.path("card").isObject()) return run.get("card").deepCopy();
        ObjectNode out = NODES.objectNode().put("serial", String.format("%06d", session.getId() % 1_000_000));
        return out.put("completedAt", session.getCompletedAt() == null ? null : MINUTE.format(session.getCompletedAt().toInstant()));
    }

    private static boolean won(JsonNode die) { return die.path("final").asBoolean() && die.path("ok").asBoolean(); }

    /** 作者写了用作者的,没写用默认的;都没有是 null。 */
    private static JsonNode written(DiceRunRules rules, JsonNode raw, String otherwise, String pet) {
        String text = raw.asText("").trim().isEmpty() ? otherwise : raw.asText();
        return text.isEmpty() ? NODES.nullNode() : NODES.textNode(rules.text(text, pet));
    }

    /** 每一段字里的 {pet} 都换成名字。 */
    private static JsonNode named(DiceRunRules rules, JsonNode value, String pet) {
        if (value.isTextual()) return TextNode.valueOf(rules.text(value.asText(), pet));
        if (value.isArray()) {
            ArrayNode out = NODES.arrayNode();
            for (JsonNode one : value) out.add(named(rules, one, pet));
            return out;
        }
        if (!value.isObject()) return value;
        ObjectNode out = NODES.objectNode();
        value.properties().forEach(one -> out.set(one.getKey(), named(rules, one.getValue(), pet)));
        return out;
    }

    private static JsonNode station(JsonNode snapshot, String nodeId) {
        for (JsonNode one : snapshot.path("routeStations")) if (one.path("nodeId").asText().equals(nodeId)) return one;
        return NODES.missingNode();
    }

    /** 最后走完的那一站。 */
    private static String last(TopicRouteEngine.State state) {
        Long out = null;
        if (state != null) for (Long id : state.getCompletedNodeIds()) out = id;
        return String.valueOf(out);
    }

    private static ArrayNode list(ObjectNode run, String key) {
        return run.path(key).isArray() ? run.get(key).deepCopy() : NODES.arrayNode();
    }
}
