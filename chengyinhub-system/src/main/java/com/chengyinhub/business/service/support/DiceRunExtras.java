package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.IntFunction;
import java.util.function.IntSupplier;

/**
 * rules.js 里 core 外面那一层的 Java 版:逐项判题、幸运换提示、道具,加上变化记录和计数。纯函数。
 *
 * <p>{@link #apply} 走 check hint look item ask 这五步;DiceRunEngine 走的那些步,走完再交给 {@link #after} 记一笔。
 * 和引擎一样:重复的请求返回 false,抛错时状态一个字都不变;存进状态的字段缺了就当「还没有」。
 */
public final class DiceRunExtras {
    private static final int BAG = 6;
    private static final int LOG = 12;
    /** 问话送的东西。和答对送的分开认,同一站可以各有一件。 */
    private static final String ASK = "ask";
    /** 摸到的。也分开认,名字和用处照答对送的那张表。 */
    private static final String TOUCH = "touch";
    /** 宠物挖到的零件。只占一格:不能用、不能丢,也不算进「漏掉的」。 */
    private static final String PART = "part";
    /** 路上、结尾掷输给的。作者写的名字;不占格子,不能用、不能丢。 */
    private static final List<String> LOST = Arrays.asList("mid", "end");
    private static final int NEXT_GAIN = 2;
    private static final int MAX_HP = 5;
    private static final int MAX_STA = 10;
    private static final int PLACE_CHARS = 6;
    private static final List<String> STATS = Arrays.asList("hp", "sta", "luck");
    /** 和 DiceRunEngine 的 GRADED 一样:有对错的题。 */
    private static final List<String> GRADED =
            Arrays.asList("choice", "image", "spell", "order", "match", "sorting", "estimate");
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;

    /** 一次答对送的东西,第几站送哪一件按这个顺序轮。 */
    private enum Item {
        cake("桂花糕", "sta", 2), charm("护身符", "luck", 1), ticket("旧车票", null, 0),
        plaster("创可贴", "hp", 1), tea("凉茶", "sta", 3);

        final String title;
        final String stat;
        final int gain;

        Item(String title, String stat, int gain) { this.title = title; this.stat = stat; this.gain = gain; }

        static Item at(int stop) { return values()[(stop - 1) % values().length]; }
    }

    /** 是不是答对送的那几样的编号。 */
    static boolean known(String id) {
        for (Item one : Item.values()) if (one.name().equals(id)) return true;
        return false;
    }

    /** 名字写在这一件自己身上的:问话送的、掷输给的。别的都在 {@link Item} 里。 */
    private static boolean named(JsonNode one) {
        String from = one.path("from").asText();
        return ASK.equals(from) || LOST.contains(from);
    }

    private DiceRunExtras() { }

    /**
     * op = check | hint | look | item | ask。返回有没有改动。
     * args 由服务层拼:check 是 {stop,seq,payload},hint 是 {stop,seq},look 是 {stop},item 是 {stop,do,from},ask 是 {stop,i}。
     * hint 的 stop=0 是支线的提示。item 的 from 不传是答对送的那件,ask 是问话送的那件,touch 是摸到的那件,part 是挖到的零件,mid、end 是掷输给的。
     * payload 是玩家交的那份,原样放在里面,不许摊平到 args 上。answers 只有 check hint ask 要。
     */
    public static boolean apply(DiceRunRules c, ObjectNode run, String op, JsonNode args, DiceRunJudge.Answers answers) {
        JsonNode was = run.path("stat").deepCopy();
        int stop = number(args, "stop");
        if ("look".equals(op)) return look(run, stop);
        if (!run.hasNonNull("points")) throw order();
        String why;
        boolean changed;
        ObjectNode about = NODES.objectNode();
        switch (op) {
            case "check": why = "wrong"; about.put("stop", stop); changed = check(c, run, stop, args, answers); break;
            case "hint": why = "swap"; about.put("stop", stop); changed = stop == 0 ? sideHint(c, run, number(args, "seq")) : hint(run, stop, number(args, "seq"), answers); break;
            case "ask": why = "use"; changed = ask(c, run, stop, number(args, "i"), answers.road()); break;
            case "item": {
                why = "use";
                String from = args.path("from").asText("");
                if (!from.isEmpty() && !ASK.equals(from) && !TOUCH.equals(from) && !PART.equals(from) && !LOST.contains(from)) throw DiceRunJudge.badRequest();
                int at = held(run, stop, from);
                if ("mid".equals(from) && "take".equals(args.path("do").asText()) && run.has("lostItem")) {
                    JsonNode gift = run.get("lostItem");
                    if (at >= 0 || !lost(run.path("mid")) || stop != gift.path("stop").asInt(-1)
                            || !gift.hasNonNull("id") || !gift.get("id").equals(c.loseGive.path("mid").path("id"))) throw order();
                    array(run, "items").add(((ObjectNode) run.remove("lostItem")).put("in", "bag"));
                    return true;
                }
                if (at >= 0) about.setAll(called(run.get("items").get(at)));
                changed = item(run, stop, from, at, args.path("do").asText());
                break;
            }
            default: throw DiceRunJudge.badRequest();
        }
        if (changed) for (String key : STATS) note(run, was, key, why, about);
        return changed;
    }

    /**
     * 摸一件:每站一次,花 1 点幸运,从还没满的几样里随机得一样。小东西按站号轮,和答对送的同一张表。
     * 重复的请求返回 false,不叫骰子。自己记变化,不用再调 {@link #after}。
     */
    public static boolean touch(ObjectNode run, DiceRunEngine.Road road, int stop, IntSupplier d20) {
        if (!run.hasNonNull("points")) throw order();
        if (stop < 1 || stop > road.stops) throw DiceRunJudge.badRequest();
        if (stop != road.now && !has(run.path("done"), stop)) throw order();
        if (touched(run, stop)) return false;
        if (!DiceRunEngine.zero(run).isEmpty()) throw new Refusal("DR_ZERO", "归零了，先撞回来再摸");
        if (stat(run, "luck") < 1) throw new Refusal("DR_NO_LUCK", "没有幸运可以摸了");
        List<String> can = finds(run);
        if (can.isEmpty()) throw new Refusal("DR_FULL", "都是满的，先留着幸运");
        String got = can.get(pick(can.size(), d20));
        JsonNode was = run.get("stat").deepCopy();
        setStat(run, "luck", stat(run, "luck") - 1);
        ObjectNode one = array(run, "touched").addObject().put("stop", stop).put("got", got);
        if ("next".equals(got)) {
            run.put(DiceRunEngine.NEXT, NEXT_GAIN);
        } else if ("item".equals(got)) {
            one.put("id", Item.at(stop).name());
            array(run, "items").addObject().put("stop", stop).put("from", TOUCH).put("id", Item.at(stop).name()).put("in", "bag");
        } else {
            setStat(run, got, stat(run, got) + 1);
        }
        ObjectNode about = NODES.objectNode().put("stop", stop);
        for (String key : STATS) note(run, was, key, TOUCH, about);
        return true;
    }

    /**
     * 宠物在这一段路上挖到的零件进背包,放不下就先等着。是哪一件只看这一局冻住的配置,和 leg 里给出去的是同一件。
     * 每站一件:给过就返回 false,走过去以后重发也一样。小游戏做成(deeds)时零件从背包拿掉,所以背包和 deeds 都要看。
     */
    public static boolean take(DiceRunRules c, ObjectNode run, DiceRunEngine.Road road, int stop) {
        if (!run.hasNonNull("points")) throw order();
        if (stop < 1 || stop > road.stops) throw DiceRunJudge.badRequest();
        if (held(run, stop, PART) >= 0 || has(run.path("deeds"), stop)) return false;
        if (stop != road.now) throw order();
        String part = c.petStops == null || c.quietStops.contains(stop) || !c.petStops.containsKey(stop) ? ""
                : c.petStops.get(stop).path(PART).asText("");
        if (part.isEmpty()) throw DiceRunJudge.badRequest();
        String in = inBag(run) < BAG ? "bag" : "wait";
        array(run, "items").addObject().put("stop", stop).put("from", PART).put("id", part).put(PART, true).put("in", in);
        return true;
    }

    static boolean lost(JsonNode die) {
        return die.path("final").asBoolean() && die.path("ok").isBoolean() && !die.get("ok").booleanValue();
    }

    /** 有路上掷输故事的局先留在场景里，看见后用原来的 item/take 收下。旧局和结尾仍直接进包。 */
    public static void lose(DiceRunRules c, ObjectNode run, JsonNode before) {
        for (String at : LOST) {
            JsonNode die = run.path(at), gift = c.loseGive.path(at);
            if (!gift.isObject() || before.path(at).path("final").asBoolean() || !lost(die)) continue;
            JsonNode done = run.path("done");
            int stop = done.path(done.size() - 1).asInt();
            boolean pending = "mid".equals(at) && !c.lostLines.isEmpty();
            ObjectNode one = pending ? run.putObject("lostItem") : array(run, "items").addObject();
            one.put("stop", stop).put("from", at);
            one.setAll((ObjectNode) gift.deepCopy());
            one.put("name", DiceRunRules.text(one.path("name").asText(), run.path("pet").asText())).putNull("stat").put("d", 0);
            if (!pending) one.put("in", "bag");
        }
    }

    /** 现在该去的这一站还能不能摸。 */
    public static boolean canTouch(ObjectNode run, DiceRunEngine.Road road) {
        return run.hasNonNull("points") && road.now > 0 && !touched(run, road.now) && DiceRunEngine.zero(run).isEmpty()
                && stat(run, "luck") > 0 && !finds(run).isEmpty();
    }

    /** 还能摸到哪几样,已经满了的不算。 */
    private static List<String> finds(ObjectNode run) {
        List<String> out = new ArrayList<String>();
        if (stat(run, "sta") < MAX_STA) out.add("sta");
        if (stat(run, "hp") < MAX_HP) out.add("hp");
        if (run.path(DiceRunEngine.NEXT).asInt() == 0) out.add("next");
        if (inBag(run) < BAG) out.add("item");
        return out;
    }

    /** 用二十面骰在 count 样里挑一样。除不尽的那几面作废再掷,机会才一样。 */
    private static int pick(int count, IntSupplier d20) {
        int n;
        do {
            n = d20.getAsInt();
            if (n < 1 || n > 20) throw new IllegalStateException("骰子只能是 1 到 20，得到 " + n);
        } while (n > 20 - 20 % count);
        return (n - 1) % count;
    }

    private static boolean touched(ObjectNode run, int stop) {
        for (JsonNode one : run.path("touched")) if (one.path("stop").asInt() == stop) return true;
        return false;
    }

    /**
     * 引擎走完一步以后调。before 是走这一步以前 run 的一份拷贝(deepCopy)。返回这里又改了没有:
     * 生命已经是 0 时再答错,引擎说没改,这里照样要记。
     * op 是 wrong stop deed reroll nudge heal side,别的什么都不做;side 的 clean 填这次对没对,没有站号的填 0。
     * 重复的请求也可以调;只有 wrong 和引擎一样没有重复保护,同一次提交只能调一次。
     */
    public static boolean after(DiceRunRules c, ObjectNode run, ObjectNode before, String op, int stop, String kind,
                                boolean clean, boolean skip) {
        ObjectNode came = run.deepCopy();
        boolean graded = GRADED.contains(kind);
        ObjectNode about = NODES.objectNode();
        switch (op) {
            case "wrong":
                if (graded) missed(run, stop);
                about.put("stop", stop);
                break;
            case "side":
                if (graded && !clean && before.path("side").path("tries").asInt() != run.path("side").path("tries").asInt()) wrongs(run, 0);
                about.put("stop", 0);
                break;
            case "deed": {
                JsonNode gifts = run.path("gifts");
                if (gifts.size() > before.path("gifts").size() && "hint".equals(gifts.get(gifts.size() - 1).path("k").asText())) {
                    ObjectNode passes = object(run, "passes");
                    passes.put(String.valueOf(stop), passes.path(String.valueOf(stop)).asInt() + 1);
                }
                // 小游戏做成,这一站的零件用掉了:装着的、等着的都拿掉
                if (has(run.path("deeds"), stop)) {
                    for (java.util.Iterator<JsonNode> it = run.path("items").iterator(); it.hasNext();) {
                        JsonNode one = it.next();
                        if (one.path(PART).asBoolean() && one.path("stop").asInt() == stop) it.remove();
                    }
                }
                about.put("stop", stop);
                break;
            }
            case "stop": about.put("stop", stop); break;
            case "reroll": case "nudge": case "heal": break;
            default: return false;
        }
        for (String key : STATS) note(run, before.path("stat"), key, why(op, key), about);
        if ("stop".equals(op) && !skip && run.path("done").size() != before.path("done").size()) {
            count(run, "act");
            if (graded && clean(run, stop, clean)) {
                if (!has(run.path("hinted"), stop)) count(run, "first");
                if (c.itemStops == null || c.itemStops.contains(stop)) {
                    array(run, "items").addObject().put("stop", stop).put("id", Item.at(stop).name())
                            .put("in", inBag(run) < BAG ? "bag" : "wait");
                }
            }
        }
        return !came.equals(run);
    }

    /** 这一站算不算一次答对:逐项判错过、答错过的不算。到站时先过这里,再把结果传给 DiceRunEngine.stop。 */
    public static boolean clean(ObjectNode run, int stop, boolean clean) { return clean && !has(run.path("missed"), stop); }

    /**
     * 合同第 2 节里归这一层的字段:items passes swaps touched next judge judges log misses tally,是一份拷贝。
     * petName 是这一局那只宠物的名字,place 按站号给站名。
     */
    public static ObjectNode view(ObjectNode run, String petName, IntFunction<String> place) {
        ObjectNode out = NODES.objectNode();
        ArrayNode items = out.putArray("items");
        for (JsonNode one : run.path("items")) {
            if (named(one)) { items.add(one.deepCopy()); continue; }
            if (one.path(PART).asBoolean()) {
                ObjectNode part = ((ObjectNode) one.deepCopy()).put("name", DiceRunRules.partName(one.path("id").asText())).putNull("stat").put("d", 0);
                if (!"bag".equals(one.path("in").asText())) part.put("pending", true);
                items.add(part);
                continue;
            }
            Item item = Item.valueOf(one.get("id").asText());
            items.add(((ObjectNode) one.deepCopy()).put("name", item.title).put("stat", item.stat).put("d", item.gain));
        }
        out.set("passes", run.path("passes").isObject() ? run.get("passes").deepCopy() : NODES.objectNode());
        out.put("swaps", run.path("swaps").asInt());
        out.set("touched", run.path("touched").isArray() ? run.get("touched").deepCopy() : NODES.arrayNode());
        out.put("next", run.path(DiceRunEngine.NEXT).asInt());
        ObjectNode judges = NODES.objectNode();
        for (java.util.Map.Entry<String, JsonNode> one : run.path("judges").properties()) {
            ObjectNode judge = one.getValue().deepCopy();
            judge.set("done", DiceRunJudge.shown(judge.get("done")));
            judges.set(one.getKey(), judge);
        }
        JsonNode last = run.hasNonNull("judgeAt") ? judges.path(run.get("judgeAt").asText()) : NODES.nullNode();
        out.set("judge", last.deepCopy());
        out.set("judges", judges);
        ArrayNode log = out.putArray("log");
        for (JsonNode one : run.path("log")) log.add(((ObjectNode) one.deepCopy()).put("text", text(one, petName, place)));
        out.set("misses", run.path("misses").isObject() ? run.get("misses").deepCopy() : NODES.objectNode());
        out.putObject("tally").put("first", run.path("tally").path("first").asInt())
                .put("wrong", run.path("tally").path("wrong").asInt()).put("act", run.path("tally").path("act").asInt());
        return out;
    }

    /**
     * 这一局能得到、一次都没得到过的物品编号,和 {@link #view} 里 items 的 id 是同一套。用掉、丢掉、还放在外面没收的都算得到过。
     * 能得到的:每一站答对送的或摸到的那一件,加上问话会送的;同一个编号在哪一站得到都算。
     */
    public static Set<String> missed(DiceRunRules c, JsonNode run) {
        Set<String> out = new LinkedHashSet<String>();
        Set<String> got = new HashSet<String>();
        // 零件和问话送的东西可能撞上同一个代号,拿到零件不算拿到那一件
        for (JsonNode one : run.path("items")) if (!one.path(PART).asBoolean()) got.add(one.path("id").asText());
        for (String gone : Arrays.asList("gone", TOUCH + "Gone")) {
            for (JsonNode stop : run.path(gone)) got.add(Item.at(stop.asInt()).name());
        }
        for (int stop = 1; stop <= run.path("order").size(); stop++) {
            out.add(Item.at(stop).name());
            JsonNode pet = c.petStops == null || !c.petStops.containsKey(stop) ? NODES.objectNode() : c.petStops.get(stop);
            if (!ASK.equals(pet.path("play").asText())) continue;
            for (JsonNode one : pet.path("ask").path("items")) {
                String id = one.path("give").path("id").asText("");
                if (id.isEmpty()) continue;
                out.add(id);
                if (has(run.path(ASK + "Gone"), stop)) got.add(id);
            }
        }
        out.removeAll(got);
        return out;
    }

    // ---- 五步 ----

    /** 逐项判题。答案只在真要判的时候才取。 */
    private static boolean check(DiceRunRules c, ObjectNode run, int stop, JsonNode args, DiceRunJudge.Answers answers) {
        JsonNode payload = args.path("payload");
        String kind = DiceRunJudge.kind(payload);
        int seq = number(args, "seq");
        if (kind == null) throw DiceRunJudge.badRequest();
        boolean side = stop == 0;
        if (side ? run.path("side").path("done").asBoolean() : has(run.path("done"), stop)) return false;
        if (side ? !run.hasNonNull("side") : stop != answers.road().now) throw order();
        JsonNode old = run.path("judges").path(String.valueOf(stop));
        int now = old.path("seq").asInt();
        if (seq < now || "solved".equals(old.path("result").asText())) return false;
        // 一站只有一份进度,半路换成另一种题认不出来
        if (seq > now || old.isObject() && !kind.equals(old.path("kind").asText())) throw DiceRunJudge.badRequest();
        ObjectNode done = old.isObject() ? old.get("done").deepCopy() : DiceRunJudge.nothingDone(kind);
        DiceRunJudge.Verdict v = DiceRunJudge.judge(kind,
                answers.answer(run, stop, kind, payload.path("text").asText()), done, payload);
        ObjectNode judge = object(run, "judges").putObject(String.valueOf(stop)).put("stop", stop).put("kind", kind).put("seq", now + 1)
                .put("result", !v.bad.isEmpty() ? "wrong" : v.solved ? "solved" : "step");
        judge.set("bad", v.bad);
        judge.set("done", done);
        if (v.peek != null) judge.set("peek", v.peek);
        run.put("judgeAt", stop);
        if (!v.bad.isEmpty()) {
            String text = answers.wrong(run, stop, kind, payload.path("text").asText()).trim();
            if (!text.isEmpty()) judge.put("text", DiceRunRules.text(text, run.path("pet").asText()));
            missed(run, stop);
            if (!c.safeStops.contains(stop)) setStat(run, "hp", Math.max(0, stat(run, "hp") - 1));
        }
        return true;
    }

    /** 1 点幸运换这一站下一条提示;手上还有没看的那条时不能再换。 */
    private static boolean hint(ObjectNode run, int stop, int seq, DiceRunJudge.Answers answers) {
        int swaps = run.path("swaps").asInt();
        if (seq < swaps) return false;
        if (seq > swaps) throw DiceRunJudge.badRequest();
        String key = String.valueOf(stop);
        if (stop != answers.road().now || !answers.hint() || run.path("passes").path(key).asInt() > 0) throw order();
        if (stat(run, "luck") < 1) throw new Refusal("DR_NO_LUCK", "没有幸运可以换了");
        setStat(run, "luck", stat(run, "luck") - 1);
        run.put("swaps", swaps + 1);
        object(run, "passes").put(key, 1);
        return true;
    }

    /** 看了一条提示:记下这一站看过,有免单就用掉一张。 */
    private static boolean look(ObjectNode run, int stop) {
        boolean first = !has(run.path("hinted"), stop);
        if (first) array(run, "hinted").add(stop);
        String key = String.valueOf(stop);
        int left = run.path("passes").path(key).asInt();
        if (left > 1) object(run, "passes").put(key, left - 1);
        else if (left == 1) object(run, "passes").remove(key);
        return first || left > 0;
    }

    /** 支线的提示:点了就给下一条,不扣东西,不算换过。 */
    private static boolean sideHint(DiceRunRules c, ObjectNode run, int seq) {
        if (!run.hasNonNull("side")) throw order();
        ObjectNode side = (ObjectNode) run.get("side");
        int seen = side.path("hints").asInt();
        if (seq < seen) return false;
        if (seq > seen) throw DiceRunJudge.badRequest();
        if (side.path("done").asBoolean() || seen >= c.sideHints.size()) throw order();
        side.put("hints", seen + 1);
        return true;
    }

    /** 宠物模式里问了第 i 句。这一句带着东西就给,一站只给一次;没带就什么都不变。 */
    private static boolean ask(DiceRunRules c, ObjectNode run, int stop, int i, DiceRunEngine.Road road) {
        JsonNode pet = c.petStops == null || !c.petStops.containsKey(stop) ? NODES.objectNode() : c.petStops.get(stop);
        JsonNode one = ASK.equals(pet.path("play").asText()) ? pet.path("ask").path("items").path(i) : NODES.missingNode();
        if (one.isMissingNode()) throw DiceRunJudge.badRequest();
        if (stop != road.now && !has(run.path("done"), stop)) throw order();
        if (!one.path("give").isObject() || has(run.path("asked"), stop)) return false;
        array(run, "asked").add(stop);
        ObjectNode item = NODES.objectNode().put("stop", stop).put("from", ASK).putNull("stat").put("d", 0);
        item.setAll((ObjectNode) one.get("give").deepCopy());
        item.put("name", DiceRunRules.text(item.path("name").asText(), run.path("pet").asText()));
        item.put("in", inBag(run) < BAG ? "bag" : "wait");
        array(run, "items").add(item);
        return true;
    }

    /** 手上那件在第几格,没有是 -1。 */
    private static int held(ObjectNode run, int stop, String from) {
        for (int i = 0; i < run.path("items").size(); i++) {
            JsonNode one = run.get("items").get(i);
            if (one.path("stop").asInt() == stop && one.path("from").asText("").equals(from)) return i;
        }
        return -1;
    }

    /** 记录里怎么叫这一件:答对送的、摸到的只记代号,名字是作者写的那几件跟着记。 */
    private static ObjectNode called(JsonNode one) {
        ObjectNode out = NODES.objectNode();
        out.set("id", one.get("id"));
        if (named(one)) out.set("name", one.get("name"));
        return out;
    }

    private static boolean item(ObjectNode run, int stop, String from, int at, String what) {
        String gone = from.isEmpty() ? "gone" : from + "Gone";
        if (!Arrays.asList("use", "drop", "take").contains(what)) throw DiceRunJudge.badRequest();
        if (has(run.path(gone), stop)) return false;
        if (at < 0) throw order();
        ObjectNode one = (ObjectNode) run.get("items").get(at);
        boolean bag = "bag".equals(one.path("in").asText());
        if ("take".equals(what)) {
            if (bag) return false;
            if (inBag(run) >= BAG) throw new Refusal("DR_BAG_FULL", "背包满了，先用掉或丢掉一件");
            one.put("in", "bag");
            return true;
        }
        if (one.path(PART).asBoolean() || LOST.contains(from)) throw new Refusal("DR_ORDER", "这件要留着");
        if ("use".equals(what)) {
            Item item = ASK.equals(from) ? null : Item.valueOf(one.get("id").asText());
            String stat = item == null ? one.path("stat").asText(null) : item.stat;
            if (!bag || stat == null || one.path("stat").isNull()) throw order();
            int max = "sta".equals(stat) ? MAX_STA : 5;
            if (stat(run, stat) >= max) throw new Refusal("DR_FULL", "已经是满的，先留着");
            setStat(run, stat, Math.min(max, stat(run, stat) + (item == null ? one.path("d").asInt() : item.gain)));
        }
        ((ArrayNode) run.get("items")).remove(at);
        array(run, gone).add(stop);
        return true;
    }

    // ---- 记录和计数 ----

    private static String why(String op, String stat) {
        switch (op) {
            case "wrong": return "wrong";
            case "deed": return "pet";
            case "reroll": return "reroll";
            case "nudge": return "nudge";
            case "heal": return "heal";
            default: return "sta".equals(stat) ? "stop" : "hp".equals(stat) ? "wrong" : "clean";
        }
    }

    /** 记一笔变化,新的在前,只留最近 12 笔。没变就不记。 */
    private static void note(ObjectNode run, JsonNode was, String key, String why, ObjectNode about) {
        if (!was.isObject()) return;
        int n = stat(run, key) - was.path(key).asInt();
        if (n == 0) return;
        ArrayNode log = array(run, "log");
        ObjectNode one = NODES.objectNode().put("k", key).put("n", n).put("why", why);
        one.setAll(about);
        log.insert(0, one);
        while (log.size() > LOG) log.remove(LOG);
    }

    /** 一笔变化给玩家看的字。 */
    private static String text(JsonNode one, String petName, IntFunction<String> place) {
        int n = one.get("n").intValue();
        String what;
        switch (one.get("why").asText()) {
            case "stop": what = "走到" + head(place.apply(one.path("stop").asInt())); break;
            case "pet": what = "和" + petName + "一起"; break;
            case "use": what = "使用" + (one.has("name") ? one.get("name").asText() : Item.valueOf(one.get("id").asText()).title); break;
            case "wrong": what = "答错"; break;
            case "clean": what = "一次答对"; break;
            case "reroll": what = "重掷"; break;
            case "heal": what = "撞回来的"; break;
            case "nudge": what = "差一点，补上"; break;
            case TOUCH: what = "摸到的"; break;
            default: what = "换提示";
        }
        return what + " " + (n > 0 ? "+" : "") + n;
    }

    private static String head(String place) {
        if (place == null) return "";
        return place.codePointCount(0, place.length()) <= PLACE_CHARS ? place
                : place.substring(0, place.offsetByCodePoints(0, PLACE_CHARS));
    }

    private static void missed(ObjectNode run, int stop) {
        wrongs(run, stop);
        if (!has(run.path("missed"), stop)) array(run, "missed").add(stop);
    }

    /** 总数和这一站的一起记,支线是第 0 站;各站加起来就是总数。 */
    private static void wrongs(ObjectNode run, int stop) {
        count(run, "wrong");
        ObjectNode misses = object(run, "misses");
        String key = String.valueOf(stop);
        misses.put(key, misses.path(key).asInt() + 1);
    }

    private static void count(ObjectNode run, String key) {
        ObjectNode tally = object(run, "tally");
        tally.put(key, tally.path(key).asInt() + 1);
    }

    // ---- 里面用的 ----

    private static int inBag(ObjectNode run) {
        int n = 0;
        for (JsonNode one : run.path("items")) if ("bag".equals(one.path("in").asText()) && !LOST.contains(one.path("from").asText())) n++;
        return n;
    }

    private static int stat(ObjectNode run, String key) { return run.get("stat").get(key).intValue(); }

    private static void setStat(ObjectNode run, String key, int value) { ((ObjectNode) run.get("stat")).put(key, value); }

    private static boolean has(JsonNode list, int value) {
        for (JsonNode one : list) if (one.intValue() == value) return true;
        return false;
    }

    private static ArrayNode array(ObjectNode run, String key) {
        return run.path(key).isArray() ? (ArrayNode) run.get(key) : run.putArray(key);
    }

    private static ObjectNode object(ObjectNode run, String key) {
        return run.path(key).isObject() ? (ObjectNode) run.get(key) : run.putObject(key);
    }

    private static int number(JsonNode args, String key) {
        JsonNode v = args.path(key);
        if (!v.isInt() || v.intValue() < 0) throw DiceRunJudge.badRequest();
        return v.intValue();
    }

    private static Refusal order() { return new Refusal("DR_ORDER", "还没轮到这一步"); }
}
