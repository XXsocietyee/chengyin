package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.chengyinhub.business.service.support.DiceRunEngine.Road;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.List;

/**
 * 掷骰一局对外的样子(合同第 2 节),加上站号怎么数(第 3 节)。纯函数:配置、站点只从传进来的快照里取,不查库。
 *
 * <p>线索、支线、两版结局没到时候一个字都不给,也不说还有。
 */
public final class DiceRunView {
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;

    private DiceRunView() { }

    /** 不掷的局:没有别的字段。 */
    public static ObjectNode off() { return NODES.objectNode().put("v", 1).put("enabled", false); }

    // ---- 站号 ----

    /** 主题没有发布快照时,开局那一刻的站序另记在这里;只有掷骰读它,到站规则和战报照旧。 */
    public static final String STATIONS = "diceStations";

    /** 发布快照里作者排的站序,和玩家看到的站点列表同一个顺序。 */
    public static ArrayNode order(JsonNode snapshot) {
        ArrayNode out = NODES.arrayNode();
        for (JsonNode station : stations(snapshot)) out.add(station.path("nodeId").asText());
        return out;
    }

    private static JsonNode stations(JsonNode snapshot) {
        return snapshot.path(snapshot.has("routeStations") ? "routeStations" : STATIONS);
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
        out.put("canTouch", DiceRunExtras.canTouch(run, road));
        out.set("words", session == null ? NODES.arrayNode() : DiceRunStory.words(snapshot, run));

        if (out.has("leg")) out.set("leg", named(out.get("leg"), pet));
        out.set("made", named(out.get("made"), pet));
        JsonNode mid = run.path("mid");
        out.set("say", say(rules, run, road, pet));
        out.put("hasClue", rules.hasClue);
        out.set("clue", (won(run.path("start")) || won(mid)) && rules.hasClue ? said(rules.clue, pet) : NODES.nullNode());
        boolean lost = DiceRunExtras.lost(mid);
        out.set("miss", lost && rules.lostLines.isEmpty() ? said(rules.miss, pet) : NODES.nullNode());
        if (lost && !rules.lostLines.isEmpty()) {
            out.set("lostLines", said(rules.lostLines, pet));
            if (run.hasNonNull("lostItem")) {
                out.set("lostItem", run.get("lostItem").deepCopy());
                out.put("lostSceneSeen", false);
            } else {
                for (JsonNode item : out.path("items")) {
                    if (!"mid".equals(item.path("from").asText())) continue;
                    out.set("lostItem", item.deepCopy());
                    out.put("lostSceneSeen", true);
                    break;
                }
            }
        }
        out.set("side", side(rules, run.path("side"), pet, session == null || session.getSeed() == null ? 0L : session.getSeed()));
        ObjectNode ending = DiceRunStory.ending(rules, run, endingId);
        out.set("ending", ending == null ? NODES.nullNode() : ending);
        out.set("echo", session == null ? NODES.arrayNode() : named(DiceRunStory.echo(snapshot, run), pet));
        ObjectNode card = ending == null ? null : DiceRunStory.card(session);
        out.set("card", card == null ? NODES.nullNode() : card);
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
        // 作者没写就没有这个字段:手机用宠物自己的话
        String end = rules.sayEnd(run.path("mid"));
        if (!end.isEmpty()) out.set("end", "end".equals(next) || run.hasNonNull("end") ? said(end, pet) : NODES.textNode(""));
        return out;
    }

    /** 轮到哪一颗,归零挡着也算轮到。 */
    private static String next(DiceRunRules rules, ObjectNode run, Road road) {
        ObjectNode well = run.deepCopy();
        if (well.path("stat").isObject()) ((ObjectNode) well.get("stat")).put("hp", 1).put("sta", 1);
        return DiceRunEngine.view(rules, well, road).get("canRoll").asText();
    }

    private static JsonNode side(DiceRunRules rules, JsonNode mine, String pet, long seed) {
        if (!mine.isObject()) return NODES.nullNode();
        boolean done = mine.path("done").asBoolean();
        String reply = mine.path("reply").asText("");
        ObjectNode out = NODES.objectNode();
        out.set("title", said(rules.sideTitle, pet));
        out.set("lines", said(rules.sideLines, pet));
        out.put("tries", mine.path("tries").asInt()).put("done", done);
        out.set("question", rules.hasSideQuestion ? named(DiceRunSide.question(rules.sideQuestion(), mine, seed), pet) : NODES.nullNode());
        int seen = Math.min(mine.path("hints").asInt(), rules.sideHints.size());
        out.set("hints", said(rules.sideHints.subList(0, seen), pet));
        out.put("hintLeft", rules.sideHints.size() - seen);
        out.set("reply", reply.isEmpty() ? NODES.nullNode() : said(reply, pet));
        out.set("gift", done && !rules.sideGift.isEmpty() ? said(rules.sideGift, pet) : NODES.nullNode());
        return out;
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
        for (JsonNode one : stations(snapshot)) if (one.path("nodeId").asText().equals(nodeId)) return one;
        return NODES.missingNode();
    }

    private static ArrayNode list(ObjectNode run, String key) {
        return run.path(key).isArray() ? run.get(key).deepCopy() : NODES.arrayNode();
    }
}
