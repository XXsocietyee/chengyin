package com.chengyinhub.business.dicerun;

import com.chengyinhub.business.service.support.DiceRunEngine;
import com.chengyinhub.business.service.support.DiceRunEngine.Road;
import com.chengyinhub.business.service.support.DiceRunExtras;
import com.chengyinhub.business.service.support.DiceRunJudge;
import com.chengyinhub.business.service.support.CastRunRules;
import com.chengyinhub.business.service.support.DiceRunOdds;
import com.chengyinhub.business.service.support.DiceRunRules;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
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
import java.util.List;
import java.util.Map;
import java.util.function.IntSupplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 共用考题的每一条流程,引擎加外面这一层一起走,一条不跳、一个字段不漏;再加考题没写到的。 */
class DiceRunExtrasTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @TestFactory
    List<DynamicTest> everySharedFlow() throws Exception {
        JsonNode flows = JSON.readTree(Files.readAllBytes(contract().resolve("dice-run-cases.json"))).get("flows");
        assertTrue(flows.size() > 0);
        List<DynamicTest> out = new ArrayList<>();
        for (JsonNode c : flows) out.add(DynamicTest.dynamicTest(c.get("id").asText(), () -> flow(c)));
        return out;
    }

    private static void flow(JsonNode c) throws Exception {
        Game g = new Game(c.get("config"), c.get("stops").intValue());
        for (JsonNode n : c.get("dice")) g.dice.add(n.intValue());
        int no = 0;
        for (JsonNode step : c.get("steps")) {
            String at = "第 " + ++no + " 步 " + step;
            String before = g.run.toString();
            String code = "";
            boolean changed = false;
            if ("story".equals(step.get("op").asText())) g.story(step);
            else try {
                changed = g.step(step);
            } catch (DiceRunEngine.Refusal e) {
                code = e.getErrorCode();
                assertFalse(e.getMessage().isEmpty(), at);
            }
            assertEquals(step.path("error").asText(""), code, at);
            if (step.has("error") || step.path("same").asBoolean()) assertEquals(before, g.run.toString(), at + ":不该改变任何东西");
            assertEquals(!before.equals(g.run.toString()), changed, at + ":返回值要如实说有没有改动");
            if (step.has("want")) {
                ObjectNode view = g.view();
                // 考题里的变化记录不带文字
                for (JsonNode one : view.get("log")) assertFalse(((ObjectNode) one).remove("text").asText().isEmpty(), at);
                contains(step.get("want"), view, at);
            }
            for (JsonNode field : step.path("bare")) assertFalse(g.view().has(field.asText()), at + " 不该有 " + field);
            if (step.has("tags") && !"story".equals(step.get("op").asText())) {
                assertEquals(new java.util.TreeSet<>(JSON.convertValue(step.get("tags"), List.class)), new java.util.TreeSet<>(g.story.getTags()), at + " 标签");
            }
            for (Map.Entry<String, JsonNode> one : step.path("vars1").properties()) assertEquals(one.getValue().asInt(), g.story.getVariables().get(one.getKey()).intValue(), at);
            if (step.has("trust1")) assertEquals(step.get("trust1"), JSON.valueToTree(g.story.getTrust()), at);
            for (Map.Entry<String, JsonNode> gone : step.path("none").properties()) {
                for (JsonNode field : gone.getValue()) assertFalse(g.view().get(gone.getKey()).has(field.asText()), at + " 不该有 " + field);
            }
            g.run = (ObjectNode) JSON.readTree(g.run.toString());
        }
        assertTrue(g.dice.isEmpty(), "还剩骰子没掷,次数不对");
    }

    // ---- 考题没写到的 ----

    @Test
    void logWordsFollowTheContract() throws Exception {
        Game g = started("{\"afterStop\":1}", 11, 4, 6, 1);
        g.play("{'op':'deed','stop':1}");
        g.play("{'op':'wrong','stop':1,'kind':'choice'}");
        g.play("{'op':'stop','stop':1,'kind':'choice','clean':false}");
        g.play("{'op':'hint','stop':2,'seq':0,'hint':true}");
        g.play("{'op':'look','stop':2}");
        g.play("{'op':'stop','stop':2,'kind':'choice','clean':true}");
        g.play("{'op':'item','do':'use','stop':2}");
        assertEquals("[使用护身符 +1, 一次答对 +1, 走到铃声铺二楼的 -1, 换提示 -1, 走到铃声铺二楼的 -1, 答错 -1, 和豆芽一起 +1]", words(g));
        g.dice.addAll(Arrays.asList(5, 6));
        g.play("{'op':'roll','at':'mid'}");
        g.play("{'op':'reroll','at':'mid'}");
        assertTrue(words(g).startsWith("[重掷 -1, "), words(g));
        for (int i = 0; i < 3; i++) g.play("{'op':'wrong','stop':3,'kind':'choice'}");
        g.play("{'op':'heal','what':'hp','seq':0}");
        assertTrue(words(g).startsWith("[撞回来的 +2, 答错 -1, "), words(g));
    }

    @Test
    void nudgeAndTouchHaveTheirOwnWords() throws Exception {
        Game g = started("{'afterStop':1}".replace('\'', '"'), 14, 4, 7, 3);
        g.dice.addAll(Arrays.asList(1, 9));
        g.play("{'op':'touch','stop':1}");
        g.play("{'op':'stop','stop':1,'kind':'photo'}");
        g.play("{'op':'roll','at':'mid'}");
        g.play("{'op':'nudge','at':'mid','seq':0}");
        assertEquals("[差一点，补上 -1, 走到铃声铺二楼的 -1, 摸到的 -1, 摸到的 +1]", words(g));
    }

    /** 每一面都试一遍:四样各五面;剩三样时 19、20 作废再掷,各六面。 */
    @Test
    void everyFindHasTheSameChance() throws Exception {
        for (int full = 0; full < 2; full++) {
            java.util.Map<String, Integer> seen = new java.util.TreeMap<>();
            for (int n = 1; n <= 20; n++) {
                Game g = started("{}", 14, 4 + full, 8, 2 - full);
                g.dice.add(n);
                if (full == 1 && n > 18) {
                    g.dice.add(1);
                    assertTrue(g.play("{'op':'touch','stop':1}"));
                    assertTrue(g.dice.isEmpty(), "作废了要再掷");
                    continue;
                }
                assertTrue(g.play("{'op':'touch','stop':1}"));
                seen.merge(g.view().get("touched").get(0).get("got").asText(), 1, Integer::sum);
            }
            assertEquals(full == 0 ? "{hp=5, item=5, next=5, sta=5}" : "{item=6, next=6, sta=6}", seen.toString());
        }
    }

    /** 零件和问话送的东西撞上同一个代号:拿到零件,那一件照样算漏掉。零件自己不算漏。 */
    @Test
    void aPartIsNeverCountedAsTheGiftWithTheSameId() throws Exception {
        Game g = started("{'petStops':{'1':{'thing':'gate','part':'key','play':'ask','ask':{'open':'敲敲看？','items':[{'q':'这是什么','say':'给你的。','give':{'id':'key','name':'旧钥匙'}}]}}}}"
                .replace('\'', '"'), 14, 4, 8, 2);
        g.run.putArray("order").add("9001");
        java.util.Set<String> before = DiceRunExtras.missed(g.rules, g.run);
        assertTrue(before.contains("key"));
        assertTrue(g.play("{'op':'take','stop':1}"));
        assertEquals(before, DiceRunExtras.missed(g.rules, g.run));
        assertTrue(g.play("{'op':'ask','stop':1,'i':0}"));
        assertFalse(DiceRunExtras.missed(g.rules, g.run).contains("key"));
        assertEquals(2, g.view().get("items").size());
    }

    private static final String LOSE = "{\"afterStop\":1,\"loseGive\":{\"mid\":{\"id\":\"umbrella\",\"name\":\"还回来的伞\"},\"end\":{\"id\":\"postcard\",\"name\":\"对岸寄来的明信片\"}}}";

    /** 掷输给的东西不占格子:背包满了照样直接进来,后面该给的一格都不少;它也不算「没得到过」。 */
    @Test
    void whatALostRollGivesTakesNoRoomAndIsNeverMissed() throws Exception {
        Game g = started(LOSE, 14, 4, 8, 2);
        g.play("{'op':'stop','stop':1,'kind':'image','clean':false}");
        for (int stop = 11; stop <= 16; stop++) g.run.withArray("items").addObject().put("stop", stop).put("id", "cake").put("in", "bag");
        g.dice.add(6);
        g.play("{'op':'roll','at':'mid'}");
        g.play("{'op':'accept','at':'mid'}");
        assertEquals("{\"stop\":1,\"from\":\"mid\",\"id\":\"umbrella\",\"name\":\"还回来的伞\",\"stat\":null,\"d\":0,\"in\":\"bag\"}", g.view().path("items").path(6).toString());
        g.play("{'op':'item','do':'drop','stop':11}");
        g.play("{'op':'stop','stop':2,'kind':'image','clean':true}");
        assertEquals("bag", g.view().path("items").path(6).path("in").asText(), "手里五件加一把伞,这一件还放得下");

        for (String id : Arrays.asList("umbrella", "postcard")) assertFalse(DiceRunExtras.missed(g.rules, g.run).contains(id), id);
        Game won = started(LOSE, 14, 4, 8, 2);
        won.play("{'op':'stop','stop':1,'kind':'image','clean':false}");
        won.dice.add(20);
        won.play("{'op':'roll','at':'mid'}");
        assertEquals("[]", won.view().path("items").toString());
        for (String id : Arrays.asList("umbrella", "postcard")) assertFalse(DiceRunExtras.missed(won.rules, won.run).contains(id), "赢家不该看见漏了 " + id);
    }

    @Test
    void theNameOnALostRollGiftSaysWhichPet() throws Exception {
        Game g = started(LOSE.replace("还回来的伞", "{pet}拖出来的伞"), 14, 4, 8, 2);
        g.play("{'op':'stop','stop':1,'kind':'image','clean':false}");
        g.dice.add(6);
        g.play("{'op':'roll','at':'mid'}");
        g.play("{'op':'accept','at':'mid'}");
        assertEquals("豆芽拖出来的伞", g.view().path("items").path(0).path("name").asText());
    }

    /** 问话送的那件,名字里的 {pet} 是这一局那只,不是默认那只。 */
    @Test
    void theNameOnAnAskedGiftSaysWhichPet() throws Exception {
        Game g = started("{'petStops':{'1':{'play':'ask','ask':{'items':[{'q':'这是什么','say':'拿着。','give':{'id':'bell','name':'{pet}的铃铛'}}]}}}}".replace('\'', '"'), 14, 4, 8, 2);
        assertTrue(g.play("{'op':'ask','stop':1,'i':0}"));
        assertEquals("豆芽的铃铛", g.view().path("items").path(0).path("name").asText());
    }

    /** 小游戏做成,零件从背包拿掉;再 take 不变、不报错,也不又发一件。 */
    @Test
    void thePartLeavesTheBagOnceItsGameIsWon() throws Exception {
        Game g = started("{\"petStops\":{\"1\":{\"thing\":\"clock\",\"part\":\"hand\",\"play\":\"strike\"}}}", 14, 4, 8, 2);
        assertTrue(g.play("{'op':'take','stop':1}"));
        assertTrue(g.play("{'op':'deed','stop':1}"));
        assertEquals(0, g.view().get("items").size());
        assertFalse(g.play("{'op':'take','stop':1}"));
        assertEquals(0, g.view().get("items").size());
    }

    /** 能配的零件都有名字。 */
    @Test
    void everyPartHasAName() throws Exception {
        for (String part : "crank knob hand rope wing film lens stamp key ring leaf bulb bucket brush coin".split(" ")) {
            Game g = started("{\"petStops\":{\"1\":{\"thing\":\"gate\",\"part\":\"" + part + "\"}}}", 14, 4, 8, 2);
            assertTrue(g.play("{'op':'take','stop':1}"));
            assertFalse(g.view().get("items").get(0).get("name").asText().isEmpty(), part);
        }
    }

    /** 同一层里的样例:字、道具名和 samples.json 里写的一样。 */
    @Test
    void sampleWordsAndItemsMatch() throws Exception {
        JsonNode samples = JSON.readTree(Files.readAllBytes(contract().resolve("samples.json")));
        int seen = 0;
        for (JsonNode sample : samples) {
            if (!sample.path("log").isArray()) continue;
            ObjectNode run = JSON.createObjectNode();
            for (String key : new String[]{"log", "items", "passes", "swaps", "misses", "tally", "judges"}) run.set(key, sample.get(key).deepCopy());
            run.set("touched", sample.get("touched"));
            run.set("next", sample.get("next"));
            for (JsonNode one : run.get("log")) ((ObjectNode) one).remove("text");
            for (JsonNode one : run.get("items")) if (!one.has("from")) ((ObjectNode) one).remove(Arrays.asList("name", "stat", "d"));
            if (sample.get("judge").isObject()) run.set("judgeAt", sample.get("judge").get("stop"));
            ObjectNode view = DiceRunExtras.view(run, "阿蓬", stop -> "第 " + stop + " 站");
            for (Map.Entry<String, JsonNode> field : view.properties()) assertEquals(sample.get(field.getKey()), field.getValue(), field.getKey());
            seen++;
        }
        assertTrue(seen > 10);
    }

    @Test
    void onlyTheLastTwelveChangesAreKept() throws Exception {
        Game g = started("{}", 20, 5, 10, 5);
        for (int i = 0; i < 9; i++) {
            g.play("{'op':'wrong','stop':1,'kind':'choice'}");
            if (g.view().get("stat").get("hp").intValue() == 0) g.play("{'op':'heal','what':'hp','seq':" + g.view().get("heals").get("hp") + "}");
        }
        for (int stop = 1; stop < 6; stop++) g.play("{'op':'stop','stop':" + stop + ",'kind':'photo','clean':true}");
        assertEquals(12, g.view().get("log").size());
        assertEquals(5, g.view().get("log").get(0).get("stop").intValue());
        assertEquals(9, g.view().get("tally").get("wrong").intValue(), "没有心可扣也算答错一次");
    }

    @Test
    void aGiftedHintBecomesAFreePassOnlyOnce() throws Exception {
        Game g = started("{}", 14, 5, 8, 1);
        g.play("{'op':'deed','stop':1,'hint':true}");
        assertEquals("{\"1\":1}", g.view().get("passes").toString());
        assertFalse(g.play("{'op':'deed','stop':1,'hint':true}"));
        assertEquals("{\"1\":1}", g.view().get("passes").toString());
        assertEquals("DR_ORDER", assertThrows(DiceRunEngine.Refusal.class, () -> g.play("{'op':'hint','stop':1,'seq':0,'hint':true}")).getErrorCode());
        assertTrue(g.play("{'op':'look','stop':1}"));
        assertFalse(g.play("{'op':'look','stop':1}"));
        assertEquals("{}", g.view().get("passes").toString());
    }

    @Test
    void switchingTheKindOfPuzzleHalfwayIsRefusedAndTouchesNothing() throws Exception {
        Game g = started("{}", 14, 5, 8, 1);
        g.play("{'op':'check','stop':1,'seq':0,'answer':[['a','1'],['b','2']],'pair':['a','1']}");
        String before = g.run.toString();
        assertEquals("DR_BAD_REQUEST", assertThrows(DiceRunEngine.Refusal.class,
                () -> g.play("{'op':'check','stop':1,'seq':1,'answer':['a','b'],'order':['a','b']}")).getErrorCode());
        assertEquals("DR_BAD_REQUEST", assertThrows(DiceRunEngine.Refusal.class,
                () -> DiceRunExtras.apply(g.rules, g.run, "nothing", JSON.readTree("{\"stop\":1}"), null)).getErrorCode());
        assertEquals("DR_BAD_REQUEST", assertThrows(DiceRunEngine.Refusal.class,
                () -> DiceRunExtras.apply(g.rules, g.run, "check", JSON.readTree("{\"stop\":\"1\"}"), null)).getErrorCode());
        assertEquals(before, g.run.toString());
    }

    @Test
    void anUnstartedRunHasEmptyExtrasAndStaysEmpty() {
        ObjectNode run = DiceRunEngine.state(null);
        ObjectNode view = DiceRunExtras.view(run, "阿蓬", stop -> null);
        assertEquals("{\"items\":[],\"passes\":{},\"swaps\":0,\"touched\":[],\"next\":0,\"judge\":null,\"judges\":{},\"log\":[],\"misses\":{},\"tally\":{\"first\":0,\"wrong\":0,\"act\":0}}", view.toString());
        assertTrue(run.isEmpty());
    }

    // ---- 工具 ----

    /** 一局:引擎加外面那一层,走站引擎由考题代替。 */
    private static final class Game {
        final DiceRunRules rules;
        final int stops;
        final Deque<Integer> dice = new ArrayDeque<>();
        ObjectNode run = DiceRunEngine.state(null);
        int now = 1;
        boolean over;
        /** 骰子以外的本局状态,条件看它。 */
        final TopicRouteEngine.State story = new TopicRouteEngine.State();
        private final JsonNode order;
        private final java.util.Set<String> chosen = new java.util.HashSet<>();

        Game(JsonNode config, int stops) throws Exception { rules = rules(config); this.stops = stops; order = config.path("order"); }

        void story(JsonNode s) {
            for (JsonNode one : s.path("tags")) story.getTags().add(one.asText());
            for (JsonNode one : s.path("gone")) story.getTags().remove(one.asText());
            for (Map.Entry<String, JsonNode> one : s.path("vars").properties()) story.getVariables().put(one.getKey(), one.getValue().numberValue());
            for (Map.Entry<String, JsonNode> one : s.path("held").properties()) story.getThemeRuntime().withObject("/inventory").set(one.getKey(), one.getValue());
        }

        /** 支线选项的效果由服务层结(DiceRunRuntimeTest 走真的);这里只照同一条规矩摆出结果。 */
        private void choose(JsonNode s) {
            String step = s.path("step").asText(), id = step + ":" + s.path("option").asText();
            if (s.has("effects") && !chosen.contains(id)) new TopicRouteEngine().applyEffects(s.get("effects"), story);
            if (s.has("trust") && chosen.stream().noneMatch(one -> one.startsWith(step + ":"))) {
                CastRunRules.applyTrust(story.getTrust(), s.get("trust"), java.util.Set.of(s.get("trust").get(0).get("castId").asText()));
            }
            chosen.add(id);
        }

        Road road() { return new Road(stops, now, over); }

        ObjectNode view() {
            ObjectNode view = DiceRunEngine.view(rules, run, road());
            view.setAll(DiceRunExtras.view(run, "豆芽", stop -> "铃声铺二楼的窗台"));
            view.put("canTouch", DiceRunExtras.canTouch(run, road()));
            view.set("good", JSON.valueToTree(DiceRunEngine.good(run)));
            DiceRunOdds.ahead(rules, run, story, view);
            return view;
        }

        boolean play(String step) throws Exception { return step(JSON.readTree(step.replace('\'', '"'))); }

        boolean step(JsonNode s) {
            if ("other".equals(s.path("by").asText())) throw new DiceRunEngine.Refusal("DR_NOT_YOURS", "找不到这一局");
            String op = s.get("op").asText();
            if (Arrays.asList("check", "hint", "look", "item", "ask").contains(op)) return DiceRunExtras.apply(rules, run, op, args(s), answers(s));
            IntSupplier d20 = () -> { assertFalse(dice.isEmpty(), "多掷了一次"); return dice.poll(); };
            if ("touch".equals(op)) return DiceRunExtras.touch(run, road(), s.path("stop").asInt(), d20);
            if ("take".equals(op)) return DiceRunExtras.take(rules, run, road(), s.path("stop").asInt());
            ObjectNode before = run.deepCopy();
            String at = s.path("at").asText();
            String kind = s.path("kind").asText(null);
            int stop = s.path("stop").asInt();
            int seq = s.path("seq").asInt();
            boolean clean = s.path("clean").asBoolean();
            boolean changed;
            switch (op) {
                case "start": changed = DiceRunEngine.start(rules, run, s.path("pet").asText(null), d20); break;
                case "points": changed = DiceRunEngine.points(rules, run, s.get("hp").intValue(), s.get("sta").intValue(), s.get("luck").intValue()); break;
                case "wrong": changed = DiceRunEngine.wrong(rules, run, stop, kind); break;
                case "stop": {
                    clean = DiceRunExtras.clean(run, stop, clean);
                    int next = s.path("next").asInt();
                    boolean end = s.path("over").asBoolean();
                    if (!s.has("next") && !s.has("over")) {
                        for (int i = stops; i > 0; i--) if (i != stop && !done(i)) next = i;
                        end = next == 0;
                    }
                    changed = DiceRunEngine.stop(rules, run, new Road(stops, next, end), stop, kind, clean, s.path("skip").asBoolean());
                    if (changed) { now = end ? 0 : next; over = end; if (order.has(stop - 1)) story.getCompletedNodeIds().add(order.get(stop - 1).asLong()); }
                    break;
                }
                case "deed": changed = DiceRunEngine.deed(rules, run, road(), stop, s.path("hint").asBoolean()); break;
                case "roll": changed = DiceRunEngine.roll(rules, run, road(), at, d20, story); break;
                case "reroll": changed = DiceRunEngine.reroll(rules, run, at, seq, d20, story); break;
                case "nudge": changed = DiceRunEngine.nudge(rules, run, at, seq); break;
                case "accept": changed = DiceRunEngine.accept(rules, run, at); break;
                case "heal": changed = DiceRunEngine.heal(rules, run, s.path("what").asText(), seq); break;
                case "side": clean = s.path("right").asBoolean(); changed = DiceRunEngine.side(rules, run, seq, clean, kind); if (changed) choose(s); break;
                default: throw new AssertionError("考题里有不认识的一步:" + s);
            }
            DiceRunExtras.lose(rules, run, before);
            DiceRunOdds.tag(rules, before, run, story);
            return DiceRunExtras.after(rules, run, before, op, stop, kind, clean, s.path("skip").asBoolean()) | changed;
        }

        private boolean done(int stop) {
            for (JsonNode one : run.path("done")) if (one.intValue() == stop) return true;
            return false;
        }

        /** 考题把玩家交的摊在步骤上,这里照接口装回 payload。 */
        private static ObjectNode args(JsonNode s) {
            ObjectNode args = JSON.createObjectNode();
            ObjectNode payload = JSON.createObjectNode();
            for (Map.Entry<String, JsonNode> field : s.properties()) {
                if (Arrays.asList("stop", "seq", "do", "from", "i").contains(field.getKey())) args.set(field.getKey(), field.getValue());
                if (Arrays.asList("pair", "cat", "rows", "in", "order", "text").contains(field.getKey())) payload.set(field.getKey(), field.getValue());
            }
            args.set("payload", payload);
            return args;
        }

        private DiceRunJudge.Answers answers(JsonNode s) {
            return new DiceRunJudge.Answers() {
                @Override public Road road() { return Game.this.road(); }
                @Override public boolean hint() { return s.path("hint").asBoolean(); }
                @Override public String wrong(ObjectNode run, int stop, String kind, String text) { return s.path("fail").asText(""); }
                @Override public JsonNode answer(ObjectNode run, int stop, String kind, String text) {
                    if (!s.has("word")) return s.get("answer");
                    ObjectNode both = JSON.createObjectNode();
                    both.set("order", s.get("answer"));
                    both.set("word", s.get("word"));
                    return both;
                }
            };
        }
    }

    private static Game started(String config, int die, int hp, int sta, int luck) throws Exception {
        Game g = new Game(JSON.readTree(config), 6);
        g.dice.add(die);
        g.play("{'op':'start','pet':'douya'}");
        g.play("{'op':'points','hp':" + hp + ",'sta':" + sta + ",'luck':" + luck + "}");
        return g;
    }

    private static String words(Game g) {
        List<String> out = new ArrayList<>();
        for (JsonNode one : g.view().get("log")) out.add(one.get("text").asText());
        return out.toString();
    }

    /** 只比考题写了的字段;数组和 null 要完全一样。 */
    private static void contains(JsonNode want, JsonNode got, String at) {
        if (!want.isObject()) { assertEquals(want, got, at); return; }
        assertTrue(got != null && got.isObject(), at + " 没有");
        // passes 写了 {} 就是一张都不剩
        if (want.isEmpty()) assertEquals(want, got, at);
        for (Map.Entry<String, JsonNode> field : want.properties()) contains(field.getValue(), got.get(field.getKey()), at + "." + field.getKey());
    }

    /** 考题里的 hasClue / hasSide / hasSideQuestion 换成合同第 6 节的写法,其余原样。 */
    static DiceRunRules rules(JsonNode config) throws Exception {
        ObjectNode dice = config.deepCopy();
        dice.remove(Arrays.asList("hasClue", "hasSide", "hasSideQuestion", "sideHints", "thoughts", "order"));
        dice.put("enabled", true);
        if (config.path("hasClue").asBoolean(true)) dice.put("clue", "录音机底下压着半张船票。");
        if (config.path("hasSide").asBoolean(true)) {
            ObjectNode side = dice.putObject("side").put("title", "纸条上的规矩");
            if (config.path("hasSideQuestion").asBoolean(true)) side.putObject("question").put("kind", "story").put("kit", "branch").putObject("config");
            for (int i = 0; i < config.path("sideHints").asInt(); i++) side.withObject("/question").withArray("hints").add("第 " + (i + 1) + " 条");
        }
        ObjectNode journey = JSON.createObjectNode();
        journey.set("diceRun", dice);
        if (config.has("thoughts")) journey.set("thoughts", config.get("thoughts"));
        return DiceRunRules.published(journey.toString());
    }

    /** 测试的工作目录不一定是仓库根,往上找。 */
    private static Path contract() {
        for (Path dir = Paths.get("").toAbsolutePath(); dir != null; dir = dir.getParent()) {
            Path found = dir.resolve("contract/dice-run");
            if (Files.isDirectory(found)) return found;
        }
        throw new AssertionError("往上找不到 contract/dice-run");
    }
}
