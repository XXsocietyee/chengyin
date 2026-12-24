package com.chengyinhub.business.dicerun.race;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;

/** 一局玩到某一处,和在那里能做的事。每一处都只走一遍,用的时候抄一份。 */
final class RaceStage {
    /** 发一次请求。seen 是手机手里那一份状态;看了觉得没得做就回 null。 */
    interface Send { Phone.Out to(Phone phone, JsonNode seen); }

    /** die 是这台手机会掷出几;0 是这一步不掷。 */
    record Step(String name, int die, Send send) {
        @Override public String toString() { return name; }
    }

    final String name;
    final Phone from;
    final JsonNode seen;
    final List<Step> steps = new ArrayList<>();

    private RaceStage(String name, Phone from) {
        this.name = name;
        this.from = from;
        Phone.Out now = from.state();
        if (!now.ok()) throw new AssertionError(name + " 没走到:" + now.code());
        this.seen = now.view();
    }

    @Override public String toString() { return name; }

    /** 抄一份给新会员。 */
    Phone copy() {
        Phone out = from.world.copyOf(from);
        // 走完以后可能再开一局:带着局号,认的还是原来那一局
        if (seen.path("road").path("over").asBoolean()) out.sessionId = out.row().getId();
        return out;
    }

    private RaceStage can(String name, int die, Send send) { steps.add(new Step(name, die, send)); return this; }

    private RaceStage can(String name, Send send) { return can(name, 0, send); }

    private static final List<String> EVERY = List.of("没开局", "等分点", "路上能掷", "路上在问", "剧情支线", "选择支线", "连线支线", "归零", "结尾能掷", "结尾在问", "背包剩一格", "背包满了");
    /** -Drace.stages=1,8 只跑第 1 处和第 8 处。 */
    static final List<String> NAMES = System.getProperty("race.stages") == null ? EVERY
            : java.util.Arrays.stream(System.getProperty("race.stages").split(",")).map(one -> EVERY.get(Integer.parseInt(one) - 1)).toList();

    static RaceStage open(RaceWorld world, String name) {
        switch (name) {
            case "没开局":
                return new RaceStage(name, world.phone(world.member(), RaceTheme.STORY))
                        .can("开局 阿蓬", 14, (p, s) -> p.act("start", "pet", "peng"))
                        .can("开局 绵绵", 9, (p, s) -> p.act("start", "pet", "mian"))
                        .can("开局 没选宠物", 20, (p, s) -> p.act("start"));
            case "等分点":
                return new RaceStage(name, world.phone(world.member(), RaceTheme.STORY).start(14))
                        .can("分点 5/8/1", (p, s) -> p.act("points", "hp", 5, "sta", 8, "luck", 1))
                        .can("分点 3/6/5", (p, s) -> p.act("points", "hp", 3, "sta", 6, "luck", 5))
                        .can("开局 再来一次", 3, (p, s) -> p.act("start", "pet", "mashu"));
            case "路上能掷":
                return new RaceStage(name, at4(world, RaceTheme.STORY))
                        .can("掷路上 8", 8, roll("mid")).can("掷路上 20", 20, roll("mid"))
                        .can("小游戏 4", deed(4)).can("小游戏 1", deed(1)).can("答错 4", wrong(4)).can("到站 4", arrive(4))
                        .can("换提示", hint()).can("逐项判 对", check(4, "{'order':['o1','o2','o3']}")).can("逐项判 错", check(4, "{'order':['o2','o1','o3']}"))
                        .can("用桂花糕", item("use", 1)).can("丢桂花糕", item("drop", 1))
                        .can("摸一件 4", 3, touch(4)).can("摸一件 1", 4, touch(1));
            case "路上在问":
                return new RaceStage(name, at4(world, RaceTheme.STORY).rolled("mid", 8))
                        .can("重掷 19", 19, reroll("mid")).can("重掷 2", 2, reroll("mid")).can("认了", accept("mid"))
                        .can("小游戏 4", deed(4)).can("答错 4", wrong(4)).can("到站 4", arrive(4)).can("换提示", hint())
                        .can("用桂花糕", item("use", 1)).can("用护身符", item("use", 2))
                        .can("花幸运补一点", nudge("mid")).can("摸一件 4", 3, touch(4));
            case "剧情支线":
                return new RaceStage(name, at4(world, RaceTheme.STORY).rolled("mid", 20))
                        .can("支线 选 a", side("{'optionId':'a'}")).can("支线 选 b", side("{'optionId':'b'}"))
                        .can("小游戏 4", deed(4)).can("答错 4", wrong(4)).can("到站 4", arrive(4)).can("换提示", hint());
            case "选择支线":
                return new RaceStage(name, at4(world, RaceTheme.CHOICE).rolled("mid", 20))
                        .can("支线 对", side("{'optionId':'a'}")).can("支线 错", side("{'optionId':'b'}"))
                        .can("小游戏 4", deed(4)).can("到站 4", arrive(4)).can("用桂花糕", item("use", 1));
            case "连线支线":
                return new RaceStage(name, at4(world, RaceTheme.LINES).rolled("mid", 20))
                        .can("支线连 对", check(0, "{'pair':['a','1']}")).can("支线连 错", check(0, "{'pair':['a','2']}"))
                        .can("支线 整份交", side("{'pairs':[['a','1'],['b','2'],['c','3']]}"))
                        .can("主线逐项判 错", check(4, "{'order':['o2','o1','o3']}")).can("到站 4", arrive(4));
            case "归零": {
                Phone p = world.phone(world.member(), RaceTheme.STORY).start(6);
                p.must(p.act("points", "hp", 1, "sta", 1, "luck", 4));
                p.walk(1, "LONG").walk(2, "COMPLETED");
                p.must(p.wrong(3, "prep-wrong"));
                return new RaceStage(name, p)
                        .can("恢复 生命", heal("hp")).can("恢复 体力", heal("sta")).can("恢复 全部", heal("all"))
                        .can("掷路上 12", 12, roll("mid")).can("小游戏 3", deed(3)).can("答错 3", wrong(3)).can("到站 3", arrive(3))
                        .can("用桂花糕", item("use", 1));
            }
            case "结尾能掷":
                return new RaceStage(name, over(world))
                        .can("掷结尾 7", 7, roll("end")).can("掷结尾 20", 20, roll("end")).can("再玩一次", (p, s) -> p.restart(p.sessionId))
                        .can("小游戏 10", deed(10)).can("用创可贴", item("use", 4)).can("支线 选 a", side("{'optionId':'a'}"));
            case "结尾在问":
                return new RaceStage(name, over(world).rolled("end", 7))
                        .can("重掷 20", 20, reroll("end")).can("重掷 3", 3, reroll("end")).can("认了", accept("end"))
                        .can("花幸运补一点", nudge("end"))
                        .can("再玩一次", (p, s) -> p.restart(p.sessionId)).can("小游戏 10", deed(10)).can("支线 选 a", side("{'optionId':'a'}"));
            // 前三站答对送三件、挖到两件:还剩一格,谁先谁占
            case "背包剩一格":
                return new RaceStage(name, dug(world))
                        .can("挖零件 4", take(4)).can("丢零件 1", (p, s) -> p.act("item", "do", "drop", "stop", 1, "from", "part")).can("挖零件 5", take(5))
                        .can("摸一件 4", 4, touch(4)).can("到站 4", arrive(4)).can("小游戏 4", deed(4)).can("答错 4", wrong(4)).can("丢桂花糕", item("drop", 1));
            case "背包满了": {
                Phone p = dug(world);
                return new RaceStage(name, p.walk(4, "COMPLETED"))
                        .can("挖零件 5", take(5)).can("丢桂花糕", item("drop", 1)).can("用创可贴", item("use", 4)).can("到站 5", arrive(5))
                        .can("装进背包 5", (q, s) -> q.act("item", "do", "take", "stop", 5, "from", "part"));
            }
            default: throw new IllegalArgumentException(name);
        }
    }

    /** 开局 14 赢,3 心 6 体力 5 幸运,前三站都一次答对,停在第 4 站(排序题,有提示)。 */
    private static Phone at4(RaceWorld world, RaceTheme theme) {
        Phone p = world.phone(world.member(), theme).start(14);
        p.must(p.act("points", "hp", 3, "sta", 6, "luck", 5));
        return p.walk(1, "LONG").walk(2, "COMPLETED").walk(3, "COMPLETED");
    }

    /** 走到第 4 站,第 1、3 站的零件都挖到了。 */
    private static Phone dug(RaceWorld world) {
        Phone p = world.phone(world.member(), RaceTheme.DIG).start(14);
        p.must(p.act("points", "hp", 3, "sta", 6, "luck", 5));
        p.must(p.act("take", "stop", 1));
        p.walk(1, "LONG").walk(2, "COMPLETED");
        p.must(p.act("take", "stop", 3));
        return p.walk(3, "COMPLETED");
    }

    /** 路上赢了,一直走到第 10 站,体力撞回来。支线还没做。 */
    private static Phone over(RaceWorld world) {
        Phone p = at4(world, RaceTheme.STORY).rolled("mid", 20);
        p.must(p.wrong(4, "prep-wrong"));
        for (int stop = 4; stop <= 7; stop++) p.walk(stop, "COMPLETED");
        p.walk(8, "RIGHT").walk(10, "COMPLETED");
        if (p.state().view().path("zero").size() > 0) p.must(p.act("heal", "what", "sta", "seq", 0));
        return p;
    }

    private static Send roll(String at) { return (p, s) -> p.act("roll", "at", at); }

    private static Send reroll(String at) { return (p, s) -> p.act("reroll", "at", at, "seq", 0); }

    private static Send nudge(String at) { return (p, s) -> p.act("nudge", "at", at, "seq", s.path(at).path("nudges").asInt()); }

    private static Send touch(int stop) { return (p, s) -> p.act("touch", "stop", stop); }

    private static Send take(int stop) { return (p, s) -> p.act("take", "stop", stop); }

    private static Send accept(String at) { return (p, s) -> p.act("accept", "at", at); }

    private static Send deed(int stop) { return (p, s) -> p.act("deed", "stop", stop); }

    private static Send item(String what, int stop) { return (p, s) -> p.act("item", "do", what, "stop", stop); }

    private static Send wrong(int stop) {
        return (p, s) -> s.path("road").path("now").asInt() == stop ? p.wrong(stop, "wrong-" + stop) : null;
    }

    /** 到站的编号带着手机:两台手机各走各的,不是同一次提交。同一次提交重发用同一台。 */
    private static Send arrive(int stop) {
        return (p, s) -> s.path("road").path("now").asInt() == stop
                ? p.arrive(stop, "COMPLETED", false, "go-" + stop, s.path("stateVersion").asInt()) : null;
    }

    private static Send hint() { return (p, s) -> p.act("hint", "stop", 4, "seq", s.path("swaps").asInt()); }

    private static Send side(String payload) {
        return (p, s) -> s.path("side").path("done").asBoolean() ? null
                : p.act("side", "seq", s.path("side").path("tries").asInt(), "payload", RaceTheme.j(payload));
    }

    private static Send check(int stop, String payload) {
        return (p, s) -> p.act("check", "stop", stop, "seq", s.path("judges").path(String.valueOf(stop)).path("seq").asInt(), "payload", RaceTheme.j(payload));
    }

    private static Send heal(String what) {
        return (p, s) -> {
            JsonNode heals = s.path("heals");
            boolean needed = false;
            for (JsonNode zero : s.path("zero")) needed |= "all".equals(what) || what.equals(zero.asText());
            return needed ? p.act("heal", "what", what, "seq", "all".equals(what) ? heals.path("hp").asInt() + heals.path("sta").asInt() : heals.path(what).asInt()) : null;
        };
    }
}
