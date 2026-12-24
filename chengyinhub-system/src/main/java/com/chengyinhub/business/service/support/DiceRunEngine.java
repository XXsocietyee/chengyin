package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.function.IntSupplier;

/**
 * 掷骰一局的规则,contract/dice-run/rules.js 的 Java 版。纯函数:不碰库、不看时间、不产生随机数。
 *
 * <p>状态就是 State.diceRun 那个 ObjectNode;没开局时是空的 {},缺的字段一律当「还没有」。
 * 每一步返回有没有改动:重复的请求返回 false,不叫骰子。先查完、掷完再写,所以抛错时状态一个字都不变。
 * 这一局是不是他的、是不是还能玩,由调用方先查,这里不知道。
 */
public final class DiceRunEngine {
    private static final int MAX_HP = 5;
    private static final int MAX_STA = 10;
    private static final int MAX_LUCK = 5;
    /** 恢复球:碰屏幕边几下算一点,一场补几点,从能开始那一刻起最少弹几秒。 */
    private static final int BALL_HITS = 60;
    private static final int BALL_GAIN = 1;
    private static final int BALL_WAIT = 12;
    private static final int MIN_BASE = 6;
    /** 摸来的「下一掷 +2」存在这里,没有就没有这个字段。 */
    static final String NEXT = "next";
    private static final int DEEDS_COUNTED = 3;
    private static final String DEFAULT_PET = "peng";
    private static final List<String> PETS = Arrays.asList(DEFAULT_PET, "douya", "gudu", "mashu", "mian");
    /** 有对错的题。只有这些答错扣生命、一次答对给幸运。 */
    private static final List<String> GRADED =
            Arrays.asList("choice", "image", "spell", "order", "match", "sorting", "estimate");
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;

    private DiceRunEngine() { }

    /** 这一步不能做。errorCode 见合同第 5 节,message 是给玩家看的。 */
    public static final class Refusal extends RuntimeException {
        private static final long serialVersionUID = 1L;
        private final String errorCode;

        public Refusal(String errorCode, String message) {
            super(message);
            this.errorCode = errorCode;
        }

        public String getErrorCode() { return errorCode; }
    }

    /**
     * 走到哪了,由服务层每次现算,不存进来。站号是这一站在 run.order(开局时存下的作者站序)里的位置,从 1 数。
     * 走到任何一个终点站就是走完,有分支的路线不会每一站都走过,所以这里不数站数。
     */
    public static final class Road {
        final int stops;
        final int now;
        final boolean over;

        /** stops 一共几站;now 现在该去第几站,走完了是 0。 */
        public Road(int stops, int now, boolean over) {
            this.stops = stops;
            this.now = over ? 0 : now;
            this.over = over;
        }
    }

    /** 存着的状态,没有就是空的。空的不会自己写回去。 */
    public static ObjectNode state(ObjectNode saved) {
        return saved == null ? NODES.objectNode() : saved;
    }

    // ---- 每一步 ----

    /** 开局那一掷。宠物从这一刻起定死,没传或传错都是阿蓬。 */
    public static boolean start(DiceRunRules c, ObjectNode run, String pet, IntSupplier d20) {
        if (run.hasNonNull("start")) return false;
        int n = roll(d20);
        int base = base(n);
        ObjectNode die = NODES.objectNode().put("kind", "start").put("n", n).put("need", c.startNeed).put("total", n)
                .put("ok", n == 20 || n >= c.startNeed).put("crit", n == 20).put("lucky", false);
        die.putArray("bonus");
        die.put("extra", base - n).put("base", base).put("canReroll", false).put("final", true);
        if (c.odds != null) DiceRunOdds.fumble(die);
        run.put("pet", PETS.contains(pet) ? pet : DEFAULT_PET);
        run.set("start", die);
        run.putArray("deeds");
        run.putArray("gifts");
        run.putArray("done");
        run.putObject("heals").put("hp", 0).put("sta", 0);
        return true;
    }

    public static boolean points(DiceRunRules c, ObjectNode run, int hp, int sta, int luck) {
        if (!run.hasNonNull("start")) throw order();
        if (run.hasNonNull("points")) return false;
        ObjectNode points = NODES.objectNode().put("hp", hp).put("sta", sta).put("luck", luck);
        if (!pointsOk(run.get("start").get("base").intValue(), points)) {
            throw new Refusal("DR_POINTS", "点数没分对，再分一次");
        }
        run.set("points", points);
        run.set("stat", points.deepCopy());
        return true;
    }

    /** at = mid | end。 */
    public static boolean roll(DiceRunRules c, ObjectNode run, Road road, String at, IntSupplier d20) {
        return roll(c, run, road, at, d20, null);
    }

    /** story 是整份本局状态,加值、优劣势的条件看它。 */
    public static boolean roll(DiceRunRules c, ObjectNode run, Road road, String at, IntSupplier d20, TopicRouteEngine.State story) {
        requireAt(at);
        if (run.hasNonNull(at)) return false;
        if (!zero(run).isEmpty()) throw new Refusal("DR_ZERO", "归零了，先撞回来再掷");
        if (!at.equals(canRoll(c, run, road))) throw order();
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
        ArrayNode bonus = bonus(at, stat(run, "hp"), run.get("deeds"), run.get("start").path("ok").asBoolean(),
                run.path("side").path("done").asBoolean());
        // 摸来的「下一掷 +2」,这一掷用掉
        int next = run.path(NEXT).asInt();
        if (next > 0) bonus.addObject().put("k", "touch").put("n", next);
        ObjectNode die = throwDie(c, at, bonus, stat(run, "luck"), d20);
        run.remove(NEXT);
=======
        DiceRunOdds.Plan plan = DiceRunOdds.plan(c, run, at, story);
        ObjectNode die = plan.mark(throwDie(c, at, plan.bonus(bonus(run, at)), stat(run, "luck"), () -> plan.roll(d20)));
>>>>>>> origin/d20
        die.put("rerolled", false).put("rerolls", 0).put("final", false);
        run.set(at, die);
        if (die.get("ok").booleanValue()) settle(c, run, at);
        return true;
    }

    /** 花 1 点体力再掷一次,和出新点数在同一笔里。seq 是这一颗再掷过几次:重发、连点只算一次。加成用第一次那份,花幸运补的点不带过来。 */
    public static boolean reroll(DiceRunRules c, ObjectNode run, String at, int seq, IntSupplier d20) {
        return reroll(c, run, at, seq, d20, null);
    }

    /** 优劣势照这一刻的 story 重新看,加成还是第一次那份。 */
    public static boolean reroll(DiceRunRules c, ObjectNode run, String at, int seq, IntSupplier d20, TopicRouteEngine.State story) {
        requireAt(at);
        if (!run.hasNonNull(at)) throw order();
        JsonNode old = run.get(at);
        int times = old.path("rerolls").asInt(old.path("rerolled").asBoolean() ? 1 : 0);
        if (seq < times) return false;
        if (seq > times) throw badRequest();
        if (old.path("final").asBoolean()) throw new Refusal("DR_SETTLED", "这一掷已经定了");
        if (stat(run, "sta") < 1) throw new Refusal("DR_NO_STA", "没有体力可以再掷了");
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
        ObjectNode die = throwDie(c, at, withoutLuck(old.get("bonus")), stat(run, "luck"), d20);
=======
        DiceRunOdds.Plan plan = DiceRunOdds.plan(c, run, at, story);
        ObjectNode die = plan.mark(throwDie(c, at, (ArrayNode) old.get("bonus").deepCopy(), stat(run, "luck"), () -> plan.roll(d20)));
>>>>>>> origin/d20
        die.put("rerolled", true).put("rerolls", times + 1).put("final", false);
        die.putObject("first").put("n", old.get("n").intValue()).put("total", old.get("total").intValue())
                .put("luck", old.get("luck").intValue());
        setStat(run, "sta", stat(run, "sta") - 1);
        run.set(at, die);
        if (die.get("ok").booleanValue()) settle(c, run, at);
        return true;
    }

    /** 差一点就花幸运:1 点幸运换总点数 +1,够了就算过。骰面、幸运面、20 都不重判。seq 是这一颗加过几次:重发、连点只算一次。 */
    public static boolean nudge(DiceRunRules c, ObjectNode run, String at, int seq) {
        requireAt(at);
        if (!run.hasNonNull(at)) throw order();
        ObjectNode die = (ObjectNode) run.get(at);
        int times = die.path("nudges").asInt();
        if (seq < times) return false;
        if (seq > times) throw badRequest();
        if (die.path("final").asBoolean()) throw new Refusal("DR_SETTLED", "这一掷已经定了");
        if (!canNudge(run, die)) throw new Refusal("DR_NO_LUCK", "幸运不够，补不上");
        int total = die.get("total").intValue() + 1;
        setStat(run, "luck", stat(run, "luck") - 1);
        ArrayNode bonus = withoutLuck(die.get("bonus"));
        bonus.addObject().put("k", "luck").put("n", times + 1);
        die.set("bonus", bonus);
        die.put("nudges", times + 1).put("total", total);
        if (total >= die.get("need").intValue()) {
            die.put("ok", true);
            settle(c, run, at);
        }
        return true;
    }

    public static boolean accept(DiceRunRules c, ObjectNode run, String at) {
        requireAt(at);
        if (!run.hasNonNull(at)) throw order();
        if (run.get(at).path("final").asBoolean()) return false;
        settle(c, run, at);
        return true;
    }

    /** what = hp | sta | all。seq 是这一样恢复过几次,all 用两样之和。 */
    public static boolean heal(DiceRunRules c, ObjectNode run, String what, int seq) {
        boolean all = "all".equals(what);
        if (!all && !"hp".equals(what) && !"sta".equals(what)) throw badRequest();
        if (!run.hasNonNull("points")) throw order();
        ObjectNode heals = (ObjectNode) run.get("heals");
        int now = all ? heals.get("hp").intValue() + heals.get("sta").intValue() : heals.get(what).intValue();
        if (seq < now) return false;
        if (seq > now) throw badRequest();
        List<String> need = zero(run);
        if (!all) need.retainAll(Collections.singletonList(what));
        if (need.isEmpty()) throw order();
        for (String key : need) {
            setStat(run, key, Math.max(1, Math.min(5, "hp".equals(key) ? c.healHp : c.healSta)));
            heals.put(key, heals.get(key).intValue() + 1);
        }
        return true;
    }

    /** 恢复球弹满一场:只补一点,没归零也能补,补到上限为止。离这场能开始的那一刻太近,不收。
     *  still = 手机收不到晃动数据,直接放行一点:只在归零的时候给,免得人卡死。 */
    public static boolean ball(ObjectNode run, String what, int seq, long now, boolean still) {
        boolean hp = "hp".equals(what);
        if (!hp && !"sta".equals(what)) throw badRequest();
        if (!run.hasNonNull("points")) throw order();
        ObjectNode heals = (ObjectNode) run.get("heals");
        int times = heals.get(what).intValue();
        if (seq < times) return false;
        if (seq > times) throw badRequest();
        int have = stat(run, what);
        if (have >= (hp ? MAX_HP : MAX_STA) || have > 0 && !"PLAY".equals(phase(run))) throw order();
        if (still) {
            if (have > 0) throw order();
        } else if (run.hasNonNull("ballAt") && now - run.get("ballAt").longValue() < BALL_WAIT * 1000L) {
            throw new Refusal("DR_TOO_SOON", "还差一点，再弹一会儿");
        }
        setStat(run, what, have + BALL_GAIN);
        heals.put(what, times + 1);
        return true;
    }

    /** 刚归零、刚补完一次:下一场最早从这一刻开始。每次改完这一局、存库以前调。 */
    public static void mark(ObjectNode run, ObjectNode before, long now) {
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
        // 开局那一步才有 heals,不算补过
=======
        // 开局才摆上 heals,那不算补过
>>>>>>> origin/d20
        if (before.has("heals") && !run.path("heals").equals(before.path("heals")) || !zero(before).containsAll(zero(run))) run.put("ballAt", now);
    }

    /** 小游戏赢了。hint = 这一站的题还有没看过的提示,由服务器自己查,不能信手机传的。 */
    public static boolean deed(DiceRunRules c, ObjectNode run, Road road, int stop, boolean hint) {
        if (!run.hasNonNull("points")) throw order();
        if (stop < 1 || stop > road.stops) throw badRequest();
        // 配过宠物模式的主题:这一站没有小游戏就不收
        if (c.petStops != null && (!c.petStops.containsKey(stop) || !c.petStops.get(stop).has("play"))) throw badRequest();
        if (stop != road.now && !has(run.get("done"), stop)) throw order();
        if (has(run.get("deeds"), stop)) return false;
        ((ArrayNode) run.get("deeds")).add(stop);
        ObjectNode gift = ((ArrayNode) run.get("gifts")).addObject().put("stop", stop);
        if (hint && !has(run.get("done"), stop)) gift.put("k", "hint").put("n", 1);
        else gift.put("k", "luck").put("n", addLuck(run));
        return true;
    }

    /** 交支线那道题。right 是服务器判的对错。missed 是逐项判题记下的错过的站,0 是支线:错过就不算一次答对。 */
    public static boolean side(DiceRunRules c, ObjectNode run, int seq, boolean right, String kind) {
        if (!run.hasNonNull("side")) throw order();
        ObjectNode side = (ObjectNode) run.get("side");
        int tries = side.get("tries").intValue();
        if (side.get("done").booleanValue() || seq < tries) return false;
        if (seq > tries) throw badRequest();
        side.put("tries", tries + 1);
        if (right) {
            side.put("done", true);
            if (tries == 0 && GRADED.contains(kind) && !has(run.path("missed"), 0)) addLuck(run);
        } else if (GRADED.contains(kind)) {
            lose(run, "hp");
        }
        return true;
    }

    /** 主线答错一次。没有重复保护:同一次提交只能调一次。 */
    public static boolean wrong(DiceRunRules c, ObjectNode run, int stop, String kind) {
        if (!run.hasNonNull("points")) throw order();
        return GRADED.contains(kind) && !c.safeStops.contains(stop) && lose(run, "hp");
    }

    /** 走完一站。road 是走完这一站以后的;走到终点站那一次不扣体力,免得撞球挡在结局前面。clean = 有对错的题一次答对;skip = 用「跳过」离开的。 */
    public static boolean stop(DiceRunRules c, ObjectNode run, Road road, int stop, String kind,
                               boolean clean, boolean skip) {
        if (!run.hasNonNull("points")) throw order();
        if (has(run.get("done"), stop)) return false;
        ((ArrayNode) run.get("done")).add(stop);
        if (skip) return true;
        if (!road.over && (c.staStops == null || c.staStops.contains(stop))) lose(run, "sta");
        if (clean && GRADED.contains(kind) && (c.luckStops == null || c.luckStops.contains(stop))) addLuck(run);
        return true;
    }

    // ---- 对外的样子 ----

    /** 合同第 2 节里纯数字的部分,是一份拷贝。文字、局号、版本号由调用方补。 */
    public static ObjectNode view(DiceRunRules c, ObjectNode run, Road road) {
        String phase = phase(run);
        ObjectNode out = NODES.objectNode();
        out.set("pet", copy(run, "pet"));
        out.put("phase", phase).put("canRoll", canRoll(c, run, road));
        out.putObject("road").put("now", road.now).put("over", road.over);
        out.set("stat", copy(run, "stat"));
        out.putObject("caps").put("hp", MAX_HP).put("sta", MAX_STA).put("luck", MAX_LUCK);
        ArrayNode zero = out.putArray("zero");
        // 结局定了就不用再恢复:体力花光在最后一掷上,也照样看结局
        if (!"DONE".equals(phase)) for (String key : zero(run)) zero.add(key);
        out.putObject("heals").put("hp", run.path("heals").path("hp").asInt()).put("sta", run.path("heals").path("sta").asInt());
        out.putObject("healTo").put("hp", c.healHp).put("sta", c.healSta).put("hits", c.healHits)
                .putObject("ball").put("hits", BALL_HITS).put("n", BALL_GAIN).put("wait", BALL_WAIT);
        out.putObject("need").put("start", c.startNeed).put("mid", c.midNeed).put("end", c.endNeed);
        ObjectNode place = out.putObject("place").put("afterStop", c.afterStop).put("afterLine", c.afterLine)
                .put("afterChapter", c.afterChapter).put("afterKey", c.afterKey);
        if (c.afterPara > 0) place.put("afterPara", c.afterPara);
        place.set("quiet", array(c.quietStops));
        place.set("noBall", array(c.noBallStops));
        out.set("start", copy(run, "start"));
        out.set("suggest", "POINTS".equals(phase) ? suggest(run.get("start").get("base").intValue()) : NODES.nullNode());
        out.set("mid", die(run, "mid"));
        out.set("end", die(run, "end"));
        out.set("deeds", array(sorted(run.path("deeds"))));
        out.set("made", made(c, run));
        out.set("gifts", run.path("gifts").isArray() ? run.get("gifts").deepCopy() : NODES.arrayNode());
        out.set("side", copy(run, "side"));
        if (c.petStops != null) out.set("leg", leg(c, road));
        return out;
    }

    /** 没过、还没认、还有体力,才能再掷。体力补回来就又能掷,所以不存,看的时候算。 */
    private static JsonNode die(ObjectNode run, String at) {
        JsonNode die = copy(run, at);
        if (die.isObject()) ((ObjectNode) die).put("canReroll", !die.path("final").asBoolean() && stat(run, "sta") > 0)
                .put("nudges", die.path("nudges").asInt()).put("canNudge", canNudge(run, die));
        return die;
    }

    /** 没过、还没认,差的点数不超过手里的幸运,才能花幸运补;体力归零时也能。 */
    private static boolean canNudge(ObjectNode run, JsonNode die) {
        return !die.path("final").asBoolean()
                && die.get("need").intValue() - die.get("total").intValue() <= stat(run, "luck");
    }

    /** 加成的一份拷贝,去掉花幸运补的那一条。 */
    private static ArrayNode withoutLuck(JsonNode bonus) {
        ArrayNode out = NODES.arrayNode();
        for (JsonNode one : bonus) if (!"luck".equals(one.path("k").asText())) out.add(one.deepCopy());
        return out;
    }

    /** 做成过的每件事是在什么东西上做的,照 deeds 的先后。那一站没配就只有站号,主题没配宠物模式是空的。 */
    private static ArrayNode made(DiceRunRules c, ObjectNode run) {
        ArrayNode out = NODES.arrayNode();
        if (c.petStops == null) return out;
        for (int stop : sorted(run.path("deeds"))) {
            ObjectNode one = out.addObject().put("stop", stop);
            ObjectNode mine = c.petStops.get(stop);
            if (mine != null) for (String key : new String[]{"thing", "word", "part"}) if (mine.has(key)) one.set(key, mine.get(key));
        }
        return out;
    }

    /** 现在该去的那一站立着什么、玩什么。没配、安静、走完都是 null。问话里能送东西的不说,问到再给。 */
    private static JsonNode leg(DiceRunRules c, Road road) {
        ObjectNode mine = road.over || c.quietStops.contains(road.now) ? null : c.petStops.get(road.now);
        if (mine == null) return NODES.nullNode();
        ObjectNode out = NODES.objectNode().put("stop", road.now);
        out.setAll(mine.deepCopy());
        if (!c.petPaper.isEmpty()) out.put("paper", c.petPaper);
        for (JsonNode one : out.path("ask").path("items")) ((ObjectNode) one).remove("give");
        return out;
    }

    /** 结尾定了没有、是不是圆满;没定是 null。 */
    public static Boolean good(ObjectNode run) {
        JsonNode end = run.path("end");
        return end.path("final").asBoolean() ? Boolean.valueOf(end.path("ok").asBoolean()) : null;
    }

    // ---- 公式(包内可见,给考题逐条核对) ----

    /** 可以分的点数:不到 6 的补到 6。 */
    static int base(int n) { return Math.max(MIN_BASE, n); }

    static ObjectNode suggest(int total) {
        int hp = (total + 2) / 4; // ⌊total×0.25+0.5⌋
        int luck = hp;
        int sta = total - hp - luck;
        while (sta > MAX_STA) {
            sta--;
            if (hp < MAX_HP) hp++; else luck++;
        }
        return NODES.objectNode().put("hp", hp).put("sta", sta).put("luck", luck);
    }

    static boolean pointsOk(int total, JsonNode v) {
        return within(v.path("hp"), 1, MAX_HP) && within(v.path("sta"), 1, MAX_STA) && within(v.path("luck"), 0, MAX_LUCK)
                && v.get("hp").intValue() + v.get("sta").intValue() + v.get("luck").intValue() == total;
    }

    static ArrayNode bonus(ObjectNode run, String at) {
        return bonus(at, stat(run, "hp"), run.get("deeds"), run.get("start").path("ok").asBoolean(), run.path("side").path("done").asBoolean());
    }

    static ArrayNode bonus(String at, int hp, JsonNode deeds, boolean startOk, boolean sideDone) {
        ArrayNode out = NODES.arrayNode();
        for (int i = 0; i < hp; i++) out.addObject().put("k", "hp").put("n", 1);
        List<Integer> all = sorted(deeds);
        for (int stop : all.subList(Math.max(0, all.size() - DEEDS_COUNTED), all.size())) {
            out.addObject().put("k", "deed").put("n", 1).put("stop", stop);
        }
        if ("mid".equals(at) && startOk) out.addObject().put("k", "clue").put("n", 2);
        if ("end".equals(at) && sideDone) out.addObject().put("k", "side").put("n", 2);
        return out;
    }

    /** 先看 20,再看幸运面,再看加起来够不够。 */
    static ObjectNode judge(int n, int need, int plus, int luck) {
        boolean crit = n == 20;
        boolean lucky = !crit && n <= luck;
        int total = crit || lucky ? n : n + plus;
        return NODES.objectNode().put("total", total).put("ok", crit || lucky || total >= need)
                .put("crit", crit).put("lucky", lucky);
    }

    // ---- 里面用的 ----

    private static String phase(ObjectNode run) {
        if (!run.hasNonNull("start")) return "START";
        if (!run.hasNonNull("points")) return "POINTS";
        if (unsettled(run, "mid") || unsettled(run, "end")) return "ASK";
        return run.hasNonNull("end") ? "DONE" : "PLAY";
    }

    private static boolean unsettled(ObjectNode run, String at) {
        return run.hasNonNull(at) && !run.get(at).path("final").asBoolean();
    }

    /** 现在能掷哪一颗,没有就是空。 */
    private static String canRoll(DiceRunRules c, ObjectNode run, Road road) {
        if (!"PLAY".equals(phase(run)) || !zero(run).isEmpty()) return "";
        if (!run.hasNonNull("mid") && hasMid(c, run)) return "mid";
        return road.over ? "end" : "";
    }

    /** 路上那一掷有没有:骰子那一站走过,而且有支线,或者只有线索、开局又没赢到。那一站被分支绕过去就没有。 */
    private static boolean hasMid(DiceRunRules c, ObjectNode run) {
        return has(run.get("done"), c.afterStop) && (c.hasSide || c.hasClue && !run.path("start").path("ok").asBoolean());
    }

    private static ObjectNode throwDie(DiceRunRules c, String at, ArrayNode bonus, int luck, IntSupplier d20) {
        int n = roll(d20);
        int need = "mid".equals(at) ? c.midNeed : c.endNeed;
        int plus = 0;
        for (JsonNode one : bonus) plus += one.get("n").intValue();
        ObjectNode die = NODES.objectNode().put("kind", at).put("n", n).put("need", need).put("luck", luck);
        die.set("bonus", bonus);
        die.setAll(judge(n, need, plus, luck));
        return die;
    }

    private static void settle(DiceRunRules c, ObjectNode run, String at) {
        ObjectNode die = (ObjectNode) run.get(at);
        die.put("final", true);
        if ("mid".equals(at) && die.get("ok").booleanValue() && c.hasSide) {
            run.putObject("side").put("tries", 0).put("done", !c.hasSideQuestion);
        }
    }

    static int roll(IntSupplier d20) {
        int n = d20.getAsInt();
        if (n < 1 || n > 20) throw new IllegalStateException("骰子只能是 1 到 20，得到 " + n);
        return n;
    }

    static List<String> zero(ObjectNode run) {
        List<String> out = new ArrayList<String>();
        if (!run.hasNonNull("stat")) return out;
        if (stat(run, "hp") == 0) out.add("hp");
        if (stat(run, "sta") == 0) out.add("sta");
        return out;
    }

    private static int stat(ObjectNode run, String key) { return run.get("stat").get(key).intValue(); }

    private static void setStat(ObjectNode run, String key, int value) { ((ObjectNode) run.get("stat")).put(key, value); }

    private static boolean lose(ObjectNode run, String key) {
        int now = stat(run, key);
        if (now == 0) return false;
        setStat(run, key, now - 1);
        return true;
    }

    /** 幸运 +1,返回真的加了几颗。 */
    private static int addLuck(ObjectNode run) {
        int now = stat(run, "luck");
        if (now >= MAX_LUCK) return 0;
        setStat(run, "luck", now + 1);
        return 1;
    }

    private static boolean within(JsonNode v, int min, int max) {
        return v.isInt() && v.intValue() >= min && v.intValue() <= max;
    }

    private static boolean has(JsonNode list, int value) {
        for (JsonNode one : list) if (one.intValue() == value) return true;
        return false;
    }

    private static List<Integer> sorted(JsonNode list) {
        List<Integer> out = new ArrayList<Integer>();
        for (JsonNode one : list) out.add(one.intValue());
        Collections.sort(out);
        return out;
    }

    private static ArrayNode array(List<Integer> list) {
        ArrayNode out = NODES.arrayNode();
        for (int one : list) out.add(one);
        return out;
    }

    private static JsonNode copy(ObjectNode run, String key) {
        return run.hasNonNull(key) ? run.get(key).deepCopy() : NODES.nullNode();
    }

    private static void requireAt(String at) {
        if (!"mid".equals(at) && !"end".equals(at)) throw badRequest();
    }

    private static Refusal badRequest() { return new Refusal("DR_BAD_REQUEST", "这一步没认出来，再试一次"); }

    private static Refusal order() { return new Refusal("DR_ORDER", "还没轮到这一步"); }
}
