package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.support.DiceRunEngine.Road;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Deque;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.function.IntSupplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 三端共用考题逐条过(直接读 contract/dice-run/dice-run-cases.json,不抄),再加带种子的随机乱走。 */
class DiceRunEngineTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final IntSupplier NO_DIE = () -> { throw new AssertionError("多掷了一次"); };
    private static final int GAMES = 2000;
    private static final long SEED = 20261223L;

    /** rules.js 里 core 外面那一层,归 DiceRunExtras(M2-g),由 DiceRunExtrasTest 走完整考题。 */
    private static final List<String> EXTRA_OPS = Arrays.asList("check", "hint", "look", "item", "ask", "touch", "take");
    private static final List<String> EXTRA_FIELDS = Arrays.asList("items", "passes", "swaps", "judge", "judges", "log", "misses", "tally", "touched", "next", "canTouch");

    // ---- 共用考题 ----

    @TestFactory
    List<DynamicTest> sharedCases() throws Exception {
        JsonNode cases = JSON.readTree(Files.readAllBytes(contract().resolve("dice-run-cases.json")));
        List<DynamicTest> out = new ArrayList<>();
        for (JsonNode c : cases.path("suggest")) out.add(DynamicTest.dynamicTest("分点建议 " + c.get("n"), () -> {
            assertEquals(c.get("base").intValue(), DiceRunEngine.base(c.get("n").intValue()));
            assertEquals(c.get("suggest"), DiceRunEngine.suggest(c.get("base").intValue()));
            assertTrue(DiceRunEngine.pointsOk(c.get("base").intValue(), c.get("suggest")));
        }));
        for (JsonNode c : cases.path("points")) out.add(DynamicTest.dynamicTest("分点 " + id(c), () ->
                assertEquals(c.get("ok").booleanValue(), DiceRunEngine.pointsOk(c.get("base").intValue(), c.get("points")))));
        for (JsonNode c : cases.path("bonus")) out.add(DynamicTest.dynamicTest("加成 " + id(c), () -> {
            JsonNode list = DiceRunEngine.bonus(c.get("at").asText(), c.get("hp").intValue(), c.get("deeds"),
                    c.get("startOk").booleanValue(), c.get("sideDone").booleanValue());
            assertEquals(c.get("list"), list);
            int sum = 0;
            for (JsonNode one : list) sum += one.get("n").intValue();
            assertEquals(c.get("sum").intValue(), sum);
        }));
        for (JsonNode c : cases.path("cap")) out.add(DynamicTest.dynamicTest("封顶 " + id(c), () ->
                assertEquals(c.get("want"), DiceRunOdds.cap(c.get("list").deepCopy(), c.get("max").intValue()))));
        for (JsonNode c : cases.path("judge")) out.add(DynamicTest.dynamicTest("输赢 " + id(c), () ->
                assertEquals(c.get("want"), DiceRunEngine.judge(c.get("n").intValue(), c.get("need").intValue(),
                        c.get("plus").intValue(), c.get("luck").intValue()))));
        for (JsonNode c : cases.path("flows")) out.add(DynamicTest.dynamicTest("流程 " + id(c), () -> flow(c)));

        int written = 0;
        for (Map.Entry<String, JsonNode> group : cases.properties()) if (group.getValue().isArray()) written += group.getValue().size();
        assertTrue(written > 0);
        assertEquals(written, out.size(), "考题里有这里不认识的一组,没有跑到");
        return out;
    }

    private static void flow(JsonNode c) throws Exception {
        for (JsonNode step : c.get("steps")) {
            Assumptions.assumeFalse(EXTRA_OPS.contains(step.get("op").asText()), "用到引擎外面那一层,归 DiceRunExtras");
        }
        DiceRunRules rules = rules(c.get("config"));
        Assumptions.assumeTrue(rules.odds == null, "条件要看整份本局状态,由 DiceRunExtrasTest 走完整考题");
        Road[] road = {new Road(c.get("stops").intValue(), 1, false)};
        Deque<Integer> dice = new ArrayDeque<>();
        for (JsonNode n : c.get("dice")) dice.add(n.intValue());
        IntSupplier d20 = () -> { assertFalse(dice.isEmpty(), "多掷了一次"); return dice.poll(); };
        ObjectNode run = DiceRunEngine.state(null);
        int no = 0;
        for (JsonNode step : c.get("steps")) {
            String at = "第 " + ++no + " 步 " + step;
            String before = run.toString();
            String code = "";
            boolean changed = false;
            try {
                changed = step(rules, run, road, step, d20);
            } catch (DiceRunEngine.Refusal e) {
                code = e.getErrorCode();
                assertFalse(e.getMessage().isEmpty(), at);
            }
            assertEquals(step.path("error").asText(""), code, at);
            if (step.has("error") || step.path("same").asBoolean()) assertEquals(before, run.toString(), at + ":不该改变任何东西");
            assertEquals(!before.equals(run.toString()), changed, at + ":返回值要如实说有没有改动");
            if (step.has("want")) {
                ObjectNode view = DiceRunEngine.view(rules, run, road[0]);
                view.set("good", JSON.valueToTree(DiceRunEngine.good(run)));
                contains(((ObjectNode) step.get("want")).deepCopy().remove(EXTRA_FIELDS), view, at);
            }
            // 每一步都像存库再读回来一样
            run = (ObjectNode) JSON.readTree(run.toString());
        }
        assertTrue(dice.isEmpty(), "还剩骰子没掷,次数不对");
    }

    @Test
    void theBallClockStartsWhenAStatReachesZero() throws Exception {
        DiceRunRules rules = rules(JSON.createObjectNode());
        ObjectNode run = DiceRunEngine.state(null);
        DiceRunEngine.start(rules, run, "peng", () -> 14);
        JsonNode sum = DiceRunEngine.view(rules, run, new Road(8, 1, false)).get("suggest");
        DiceRunEngine.points(rules, run, sum.get("hp").intValue(), sum.get("sta").intValue(), sum.get("luck").intValue());
        ObjectNode before = run.deepCopy();
        DiceRunEngine.mark(run, before, 5_000L);
        assertFalse(run.has("ballAt"), "没归零、没补过就不记");
        ((ObjectNode) run.get("stat")).put("sta", 0);
        DiceRunEngine.mark(run, before, 5_000L);
        before = run.deepCopy();
        DiceRunEngine.mark(run, before, 9_000L);
        assertEquals(5_000L, run.get("ballAt").longValue(), "一直是零,不往后挪");
        assertEquals("DR_TOO_SOON", org.junit.jupiter.api.Assertions.assertThrows(DiceRunEngine.Refusal.class,
                () -> DiceRunEngine.ball(run, "sta", 0, 16_999L, false)).getErrorCode());
        assertTrue(DiceRunEngine.ball(run, "sta", 0, 17_000L, false));
        assertEquals(1, run.get("stat").get("sta").intValue());
        DiceRunEngine.mark(run, before, 17_000L);
        assertEquals(17_000L, run.get("ballAt").longValue());
    }

    private static boolean step(DiceRunRules c, ObjectNode run, Road[] road, JsonNode s, IntSupplier d20) {
        // 归属由服务层在进引擎以前查;这里替它拦下,真正的归属测试在 M2-b / M2-v
        if ("other".equals(s.path("by").asText())) throw new DiceRunEngine.Refusal("DR_NOT_YOURS", "找不到这一局");
        String at = s.path("at").asText();
        String kind = s.path("kind").asText(null);
        int stop = s.path("stop").asInt();
        int seq = s.path("seq").asInt();
        switch (s.get("op").asText()) {
            case "start": return DiceRunEngine.start(c, run, s.path("pet").asText(null), d20);
            case "points": return DiceRunEngine.points(c, run, s.get("hp").intValue(), s.get("sta").intValue(), s.get("luck").intValue());
            case "wrong": return DiceRunEngine.wrong(c, run, stop, kind);
            case "stop":
                Road after = walk(run, road[0].stops, stop, s);
                if (!DiceRunEngine.stop(c, run, after, stop, kind, s.path("clean").asBoolean(), s.path("skip").asBoolean())) return false;
                road[0] = after;
                return true;
            case "deed": return DiceRunEngine.deed(c, run, road[0], stop, s.path("hint").asBoolean());
            case "roll": return DiceRunEngine.roll(c, run, road[0], at, d20);
            case "reroll": return DiceRunEngine.reroll(c, run, at, seq, d20);
            case "nudge": return DiceRunEngine.nudge(c, run, at, seq);
            case "accept": return DiceRunEngine.accept(c, run, at);
            case "heal": return DiceRunEngine.heal(c, run, s.path("what").asText(), seq);
            case "side": return DiceRunEngine.side(c, run, seq, s.path("right").asBoolean(), kind);
            default: throw new AssertionError("考题里有不认识的一步:" + s);
        }
    }

    /** 代替走站引擎:考题写了 next / over 就照它,没写当直线。 */
    private static Road walk(ObjectNode run, int stops, int here, JsonNode s) {
        if (s.has("next") || s.has("over")) return new Road(stops, s.path("next").asInt(), s.path("over").asBoolean());
        for (int stop = 1; stop <= stops; stop++) if (stop != here && !done(run, stop)) return new Road(stops, stop, false);
        return new Road(stops, 0, true);
    }

    private static boolean done(ObjectNode run, int stop) {
        for (JsonNode one : run.path("done")) if (one.intValue() == stop) return true;
        return false;
    }

    /** 只比考题写了的字段;数组和 null 要完全一样。 */
    private static void contains(JsonNode want, JsonNode got, String at) {
        if (!want.isObject()) { assertEquals(want, got, at); return; }
        assertTrue(got != null && got.isObject(), at + " 没有");
        for (Iterator<String> keys = want.fieldNames(); keys.hasNext(); ) {
            String key = keys.next();
            contains(want.get(key), got.get(key), at + "." + key);
        }
    }

    // ---- 随机乱走 ----

    @Test
    void randomWalksStayInRangeIgnoreRepeatsAndAlwaysReachTheEnd() throws Exception {
        int[] endings = new int[2];
        int rerolls = 0;
        int nudges = 0;
        for (int game = 0; game < GAMES; game++) {
            Random random = new Random(SEED + game);
            String at = "种子 " + (SEED + game);
            int stops = 2 + random.nextInt(8);
            Road[] road = {new Road(stops, 1, false)};
            DiceRunRules rules = rules(randomConfig(random, stops));
            ObjectNode run = DiceRunEngine.state(null);
            IntSupplier d20 = () -> 1 + random.nextInt(20);
            for (int i = random.nextInt(80); i > 0; i--) play(rules, run, road, randomStep(random, stops), d20, at);
            int left = 200;
            while (!"DONE".equals(DiceRunEngine.view(rules, run, road[0]).get("phase").asText())) {
                assertTrue(left-- > 0, at + ":走不到结尾 " + run);
                assertTrue(play(rules, run, road, nextStep(rules, run, road[0], random), d20, at), at + ":该走的一步没走成 " + run);
            }
            Boolean good = DiceRunEngine.good(run);
            assertNotNull(good, at);
            endings[good ? 1 : 0]++;
            if (run.get("end").path("rerolled").asBoolean()) rerolls++;
            if (run.get("end").path("nudges").asInt() > 0) nudges++;
        }
        assertTrue(endings[0] > 0 && endings[1] > 0 && rerolls > 0 && nudges > 0, "乱走没有碰到两种结尾、重掷和花幸运");
    }

    /** 走一步,查范围,再把同一步重发一遍。返回这一步有没有改动。 */
    private static boolean play(DiceRunRules c, ObjectNode run, Road[] road, ObjectNode step, IntSupplier d20, String at) {
        String where = at + " " + step;
        String before = run.toString();
        boolean changed;
        try {
            changed = step(c, run, road, step, d20);
        } catch (DiceRunEngine.Refusal e) {
            assertEquals(before, run.toString(), where + ":出错时不该改变任何东西");
            return false;
        }
        assertEquals(!before.equals(run.toString()), changed, where);
        inRange(c, run, road[0], where);
        // 答错没有请求号,重放由服务层的动作登记挡,别的都要自己认得
        if (!"wrong".equals(step.get("op").asText())) {
            String after = run.toString();
            assertFalse(step(c, run, road, step, NO_DIE), where + ":重发");
            assertEquals(after, run.toString(), where + ":重发不该改变任何东西");
        }
        return changed;
    }

    private static void inRange(DiceRunRules c, ObjectNode run, Road road, String at) {
        String before = run.toString();
        ObjectNode view = DiceRunEngine.view(c, run, road);
        assertEquals(before, run.toString(), at + ":看一眼不该改变任何东西");
        JsonNode stat = view.get("stat");
        if (stat.isObject()) {
            between(0, 5, stat.get("hp").intValue(), at);
            between(0, 10, stat.get("sta").intValue(), at);
            between(0, 5, stat.get("luck").intValue(), at);
        }
        for (String key : new String[]{"start", "mid", "end"}) {
            JsonNode die = view.get(key);
            if (!die.isObject()) continue;
            between(1, 20, die.get("n").intValue(), at);
            between(1, 30, die.get("total").intValue(), at);
            assertTrue(!die.get("canReroll").booleanValue() || !die.get("final").booleanValue(), at);
        }
        assertTrue(view.get("deeds").size() <= road.stops && view.get("deeds").size() == view.get("gifts").size(), at);
    }

    private static void between(int min, int max, int value, String at) {
        assertTrue(value >= min && value <= max, at + ":" + value + " 不在 " + min + "~" + max);
    }

    private static final String[] KINDS = {"choice", "image", "spell", "order", "match", "sorting", "estimate", "story", "photo", "note"};

    private static ObjectNode randomStep(Random r, int stops) {
        String[] ops = {"start", "points", "wrong", "stop", "deed", "roll", "reroll", "nudge", "accept", "heal", "side"};
        String op = ops[r.nextInt(ops.length)];
        ObjectNode s = JSON.createObjectNode().put("op", op);
        switch (op) {
            case "start": return s.put("pet", r.nextBoolean() ? "gudu" : "nobody");
            case "points": return s.put("hp", r.nextInt(7)).put("sta", r.nextInt(12)).put("luck", r.nextInt(7));
            case "wrong": return s.put("stop", 1 + r.nextInt(stops)).put("kind", kind(r));
            case "stop": return s.put("stop", 1 + r.nextInt(stops)).put("kind", kind(r)).put("clean", r.nextBoolean()).put("skip", r.nextInt(5) == 0);
            case "deed": return s.put("stop", r.nextInt(stops + 2)).put("hint", r.nextBoolean());
            case "heal": return s.put("what", new String[]{"hp", "sta", "all", "luck"}[r.nextInt(4)]).put("seq", r.nextInt(4));
            case "side": return s.put("seq", r.nextInt(4)).put("right", r.nextBoolean()).put("kind", kind(r));
            default: return s.put("at", new String[]{"mid", "end", "start"}[r.nextInt(3)]).put("seq", r.nextInt(3));
        }
    }

    /** 老老实实往下走的一步。有时候这一站就是终点,后面的站不走了。 */
    private static ObjectNode nextStep(DiceRunRules c, ObjectNode run, Road road, Random r) {
        ObjectNode view = DiceRunEngine.view(c, run, road);
        ObjectNode s = JSON.createObjectNode();
        switch (view.get("phase").asText()) {
            case "START": return s.put("op", "start");
            case "POINTS": return s.put("op", "points").setAll((ObjectNode) view.get("suggest"));
            case "ASK": {
                String at = view.get("end").isObject() ? "end" : "mid";
                if (view.get(at).get("canNudge").asBoolean() && r.nextInt(3) == 0) {
                    return s.put("op", "nudge").put("at", at).put("seq", view.get(at).get("nudges").intValue());
                }
                return view.get(at).get("canReroll").asBoolean() && r.nextBoolean()
                        ? s.put("op", "reroll").put("at", at).put("seq", view.get(at).get("rerolls").intValue())
                        : s.put("op", "accept").put("at", at);
            }
            default:
        }
        if (!view.get("zero").isEmpty()) {
            return s.put("op", "heal").put("what", "all").put("seq", view.get("heals").get("hp").intValue() + view.get("heals").get("sta").intValue());
        }
        if (!view.get("canRoll").asText().isEmpty()) return s.put("op", "roll").put("at", view.get("canRoll").asText());
        if (road.now > 0) {
            s.put("op", "stop").put("stop", road.now).put("kind", kind(r)).put("clean", r.nextBoolean());
            return r.nextInt(4) == 0 ? s.put("over", true) : s;
        }
        throw new AssertionError("没有下一步可走:" + run);
    }

    private static String kind(Random r) { return KINDS[r.nextInt(KINDS.length)]; }

    private static ObjectNode randomConfig(Random r, int stops) {
        ObjectNode c = JSON.createObjectNode().put("startNeed", 5 + r.nextInt(16)).put("midNeed", 8 + r.nextInt(19))
                .put("endNeed", 8 + r.nextInt(23)).put("afterStop", 1 + r.nextInt(stops - 1))
                .put("hasClue", r.nextBoolean()).put("hasSide", r.nextBoolean()).put("hasSideQuestion", r.nextBoolean());
        c.putObject("heal").put("hp", 1 + r.nextInt(5)).put("sta", 1 + r.nextInt(5));
        for (String key : new String[]{"staStops", "luckStops", "safeStops"}) {
            if (r.nextInt(3) == 0) c.putArray(key).add(1 + r.nextInt(stops));
        }
        return c;
    }

    // ---- 考题没写到的 ----

    @Test
    void badDieThrowsWithoutTouchingTheRun() throws Exception {
        DiceRunRules rules = rules(JSON.createObjectNode());
        ObjectNode run = DiceRunEngine.state(null);
        assertThrows(IllegalStateException.class, () -> DiceRunEngine.start(rules, run, "peng", () -> 21));
        assertThrows(IllegalStateException.class, () -> DiceRunEngine.start(rules, run, "peng", () -> 0));
        assertTrue(run.isEmpty());
    }

    @Test
    void rerollKeepsTheLuckWhenTheDieFails() throws Exception {
        DiceRunRules rules = rules(JSON.createObjectNode().put("afterStop", 1));
        ObjectNode run = DiceRunEngine.state(null);
        DiceRunEngine.start(rules, run, "peng", () -> 6);
        DiceRunEngine.points(rules, run, 2, 2, 2);
        DiceRunEngine.stop(rules, run, new Road(3, 2, false), 1, "story", true, false);
        DiceRunEngine.roll(rules, run, new Road(3, 2, false), "mid", () -> 3);
        String before = run.toString();
        assertThrows(IllegalStateException.class, () -> DiceRunEngine.reroll(rules, run, "mid", 0, () -> 0));
        assertEquals(before, run.toString());
    }

    /** 没花过幸运的骰子,存的东西和以前一字不差。 */
    @Test
    void aRunThatNeverNudgesIsStoredAsBefore() throws Exception {
        DiceRunRules rules = rules(JSON.createObjectNode().put("afterStop", 1));
        ObjectNode run = DiceRunEngine.state(null);
        DiceRunEngine.start(rules, run, "peng", () -> 6);
        DiceRunEngine.points(rules, run, 2, 2, 2);
        DiceRunEngine.stop(rules, run, new Road(3, 2, false), 1, "story", true, false);
        DiceRunEngine.roll(rules, run, new Road(3, 2, false), "mid", () -> 3);
        assertFalse(run.toString().contains("nudge") || run.toString().contains("Nudge") || run.has("next"), run.toString());
    }

    @Test
    void viewOfAnUnstartedRunMatchesTheSample() throws Exception {
        JsonNode sample = JSON.readTree(Files.readAllBytes(contract().resolve("samples.json"))).get("还没掷开局");
        ObjectNode run = DiceRunEngine.state(null);
        ObjectNode view = DiceRunEngine.view(rules(JSON.createObjectNode()), run, new Road(5, 1, false));
        // road 里的 nodeId、chapterId 由服务层补,这里只核对引擎给的字段
        contains(view, sample, "还没掷开局");
        assertNull(DiceRunEngine.good(run));
        assertTrue(run.isEmpty(), "只读不该把状态写出来");
    }

    // ---- 工具 ----

    /** 考题里的 hasClue / hasSide / hasSideQuestion 换成合同第 6 节的写法,其余原样。 */
    private static DiceRunRules rules(JsonNode config) throws Exception {
        ObjectNode dice = config.deepCopy();
        boolean clue = config.path("hasClue").asBoolean(true);
        boolean side = config.path("hasSide").asBoolean(true);
        boolean question = config.path("hasSideQuestion").asBoolean(true);
        dice.remove(Arrays.asList("hasClue", "hasSide", "hasSideQuestion", "sideHints"));
        dice.put("enabled", true);
        if (clue) dice.put("clue", "录音机底下压着半张船票。");
        if (side) {
            ObjectNode node = dice.putObject("side").put("title", "纸条上的规矩");
            node.putArray("lines").add("纸条是上一任看店的人留的。");
            if (question) node.set("question", JSON.readTree("{\"kind\":\"story\",\"kit\":\"branch\",\"config\":{\"title\":\"纸条上的规矩\",\"start\":\"s1\","
                    + "\"steps\":{\"s1\":{\"text\":\"第三样叫墨点盖住了。\",\"options\":[{\"id\":\"a\",\"text\":\"写上名字\"},{\"id\":\"b\",\"text\":\"问它\"}]}}}}"));
        }
        ObjectNode journey = JSON.createObjectNode();
        journey.set("diceRun", dice);
        return DiceRunRules.published(journey.toString());
    }

    private static String id(JsonNode c) { return c.get("id").asText(); }

    /** 测试的工作目录不一定是仓库根,往上找。 */
    private static Path contract() {
        for (Path dir = Paths.get("").toAbsolutePath(); dir != null; dir = dir.getParent()) {
            Path found = dir.resolve("contract/dice-run");
            if (Files.isDirectory(found)) return found;
        }
        throw new AssertionError("往上找不到 contract/dice-run");
    }
}
