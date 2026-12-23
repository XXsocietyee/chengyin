package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.chengyinhub.business.service.support.DiceRunEngine.Road;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * 掷骰一局对外的样子(合同第 2 节),加上站号怎么数(第 3 节)。纯函数:配置、站点只从传进来的快照里取,不查库。
 *
 * <p>线索、支线、两版结局没到时候一个字都不给,也不说还有。
 */
public final class DiceRunView {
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
     * session 是 null 就是还没有局。endingId 是现有的结局代码,结尾没掷完时不用查,传 null。
     * peekPet 只在开局以前用来填台词里的名字。
     */
    public static ObjectNode full(DiceRunRules rules, JsonNode snapshot, TopicRouteSession session,
                                  ObjectNode run, Road road, String endingId, String peekPet) {
        String pet = run.path("pet").asText(peekPet);
        ObjectNode out = NODES.objectNode().put("v", 1).put("enabled", true);
        out.put("sessionId", session == null ? null : String.valueOf(session.getId()));
        out.put("stateVersion", session == null ? 0 : session.getVersion());
        out.setAll(DiceRunEngine.view(rules, run, road));
        JsonNode order = run.path("order").isArray() ? run.get("order") : order(snapshot);
        // 走完以后算在最后走的那一站。completedNodeIds 读回来没有先后,所以认 done。
        JsonNode done = run.path("done");
        JsonNode here = station(snapshot, order.path((road.over ? done.path(done.size() - 1).asInt() : road.now) - 1).asText());
        ((ObjectNode) out.get("road")).put("nodeId", here.path("nodeId").asText(null)).put("chapterId", here.path("chapterId").asText(null));
        out.set("answers", list(run, "answers"));
        out.setAll(DiceRunExtras.view(run, DiceRunRules.petName(pet),
                stop -> station(snapshot, order.path(stop - 1).asText()).path("nodeName").asText()));
        out.set("words", list(run, "words"));

        JsonNode mid = run.path("mid");
        out.set("say", say(rules, run, road, pet));
        out.set("clue", (won(run.path("start")) || won(mid)) && rules.hasClue ? said(rules.clue, pet) : NODES.nullNode());
        out.set("miss", mid.path("final").asBoolean() && !won(mid) ? said(rules.miss, pet) : NODES.nullNode());
        out.set("side", side(rules, run.path("side"), pet));
        ObjectNode ending = ending(rules, run, endingId);
        out.set("ending", ending == null ? NODES.nullNode() : ending);
        out.set("echo", list(run, "echo"));
        out.set("card", ending == null || session == null ? NODES.nullNode() : card(run, session));
        return out;
    }

    /** 收尾讲哪一版;结尾没掷完是 null。没选中的那一版不给,也不提。 */
    public static ObjectNode ending(DiceRunRules rules, ObjectNode run, String endingId) {
        Boolean good = DiceRunEngine.good(run);
        if (good == null) return null;
        List<String> own = good || endingId == null ? null : rules.bad.get(endingId);
        List<String> lines = good ? rules.win : own == null ? rules.lose : own;
        ObjectNode out = NODES.objectNode().put("version", good ? "whole" : lines.isEmpty() ? "plain" : "regret")
                .put("endingId", endingId).put("replace", own != null);
        out.set("lines", said(lines, run.path("pet").asText()));
        return out;
    }

    // ---- 里面用的 ----

    /** 路上、结尾那两句轮到了才给:作者写的话里可能就有剧情。 */
    private static ObjectNode say(DiceRunRules rules, ObjectNode run, Road road, String pet) {
        String next = next(rules, run, road);
        ObjectNode out = NODES.objectNode();
        out.set("lead", said(rules.lead, pet));
        out.set("start", said(rules.sayStart, pet));
        out.set("mid", "mid".equals(next) || run.hasNonNull("mid") ? said(rules.sayMid, pet) : NODES.textNode(""));
        out.set("end", "end".equals(next) || run.hasNonNull("end") ? said(rules.sayEnd, pet) : NODES.textNode(""));
        return out;
    }

    /** 轮到哪一颗,归零挡着也算轮到。 */
    private static String next(DiceRunRules rules, ObjectNode run, Road road) {
        ObjectNode well = run.deepCopy();
        if (well.path("stat").isObject()) ((ObjectNode) well.get("stat")).put("hp", 1).put("sta", 1);
        return DiceRunEngine.view(rules, well, road).get("canRoll").asText();
    }

    private static JsonNode side(DiceRunRules rules, JsonNode mine, String pet) {
        if (!mine.isObject()) return NODES.nullNode();
        boolean done = mine.path("done").asBoolean();
        String reply = mine.path("reply").asText("");
        ObjectNode out = NODES.objectNode();
        out.set("title", said(rules.sideTitle, pet));
        out.set("lines", said(rules.sideLines, pet));
        out.put("tries", mine.path("tries").asInt()).put("done", done);
        out.set("question", rules.hasSideQuestion ? named(DiceRunSide.question(rules.sideQuestion(), mine), pet) : NODES.nullNode());
        out.set("reply", reply.isEmpty() ? NODES.nullNode() : said(reply, pet));
        out.set("gift", done && !rules.sideGift.isEmpty() ? said(rules.sideGift, pet) : NODES.nullNode());
        return out;
    }

    /** 票根。M2-d 存了 run.card 就用它;没有就用局号后六位和完成时间。 */
    private static JsonNode card(ObjectNode run, TopicRouteSession session) {
        if (run.path("card").isObject()) return run.get("card").deepCopy();
        ObjectNode out = NODES.objectNode().put("serial", String.format("%06d", session.getId() % 1_000_000));
        return out.put("completedAt", session.getCompletedAt() == null ? null : MINUTE.format(session.getCompletedAt().toInstant()));
    }

    private static boolean won(JsonNode die) { return die.path("final").asBoolean() && die.path("ok").asBoolean(); }

    private static JsonNode said(String line, String pet) { return NODES.textNode(DiceRunRules.text(line, pet)); }

    private static ArrayNode said(List<String> lines, String pet) {
        ArrayNode out = NODES.arrayNode();
        for (String line : lines) out.add(said(line, pet));
        return out;
    }

    /** 题里每一段字的 {pet} 都换成名字。 */
    private static JsonNode named(JsonNode value, String pet) {
        if (value.isTextual()) return said(value.asText(), pet);
        if (value.isArray()) {
            ArrayNode out = NODES.arrayNode();
            for (JsonNode one : value) out.add(named(one, pet));
            return out;
        }
        if (!value.isObject()) return value;
        ObjectNode out = NODES.objectNode();
        value.properties().forEach(one -> out.set(one.getKey(), named(one.getValue(), pet)));
        return out;
    }

    private static JsonNode station(JsonNode snapshot, String nodeId) {
        for (JsonNode one : snapshot.path("routeStations")) if (one.path("nodeId").asText().equals(nodeId)) return one;
        return NODES.missingNode();
    }

    private static ArrayNode list(ObjectNode run, String key) {
        return run.path(key).isArray() ? run.get(key).deepCopy() : NODES.arrayNode();
    }
}
