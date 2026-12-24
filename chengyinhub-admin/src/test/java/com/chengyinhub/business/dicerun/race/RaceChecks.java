package com.chengyinhub.business.dicerun.race;

import com.chengyinhub.business.dicerun.race.RaceStage.Step;
import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 几条规矩。正式的代码要全过,故意写坏的替身要被它们抓住({@link RaceSabotageTest})。 */
final class RaceChecks {
    private RaceChecks() { }

    // ---- 同一个请求发很多次 ----

    /** 连着发 10 次:骰子只叫一次,只登记一行,10 次回的一样。 */
    static void tenTimes(RaceStage stage, Step step) {
        Phone phone = stage.copy().dice(step.die());
        int before = phone.written();
        int games = phone.rows().size();
        Phone.Out first = null;
        int thrown = 0;
        for (int i = 1; i <= 10; i++) {
            Phone.Out out = step.send().to(phone, stage.seen);
            thrown += out.dice().size();
            if (first == null) first = out;
            assertEquals(first.code(), out.code(), "第 " + i + " 次回的错误码不一样");
            assertEquals(first.view(), out.view(), "第 " + i + " 次回的状态不一样");
            clean(out);
        }
        boolean changes = first.ok() && !"开局 再来一次".equals(step.name());
        assertEquals(changes && step.die() > 0 ? 1 : 0, thrown, "骰子叫了几次");
        boolean another = "再玩一次".equals(step.name());
        assertEquals(changes && !another ? 1 : 0, phone.written() - before, "登记了几行动作");
        assertEquals(another ? games + 1 : Math.max(1, games), phone.rows().size(), "开了几局");
    }

    /**
     * 8 个线程同一刻发同一个请求:只算一次,回的都一样。每个线程掷出来的数不同,看得出留下的是谁的。
     * 返回骰子一共叫了几次:没抢到的那几个也可能掷了,但掷出来的作废,没存也没给人看。
     */
    static int eightAtOnce(RaceStage stage, Step step) {
        Phone owner = stage.copy();
        int before = owner.written();
        List<Phone> phones = new ArrayList<>();
        for (int i = 0; i < 8; i++) phones.add(owner.twin(step.die() == 0 ? 0 : 11 + i));
        List<Phone.Out> outs = together(phones, phone -> step.send().to(phone, stage.seen));
        int thrown = 0;
        for (Phone.Out out : outs) {
            clean(out);
            thrown += out.dice().size();
            assertEquals(outs.get(0).code(), out.code(), "8 个线程的错误码不一样");
            assertEquals(outs.get(0).view(), out.view(), "8 个线程回的状态不一样");
        }
        int added = owner.written() - before;
        boolean another = "再玩一次".equals(step.name());
        boolean changes = outs.get(0).ok() && !another && !"开局 再来一次".equals(step.name());
        assertEquals(changes ? 1 : 0, added, "登记了几行动作");
        // 和只发一次比:骰子用留下来的那一颗
        final int kept = step.die() == 0 || !changes ? 0 : step.name().startsWith("摸一件") ? touched(stage, step, outs) : kept(outs.get(0).view(), step);
        if (kept > 0) assertTrue(outs.stream().anyMatch(out -> out.dice().contains(kept)), "存下的 " + kept + " 不是任何一个线程掷的");
        Phone once = stage.copy().dice(kept == 0 ? step.die() : kept);
        step.send().to(once, stage.seen);
        assertEquals(once.stored(), owner.stored(), "8 个线程同一刻发,和只发一次的结果不一样");
        return thrown;
    }

    /** 摸一件的回应里没有骰面:挑一颗线程掷过的,单独摸一次能摸到同一样的。 */
    private static int touched(RaceStage stage, Step step, List<Phone.Out> outs) {
        JsonNode got = outs.get(0).view().path("touched");
        for (Phone.Out out : outs) for (int n : out.dice()) {
            if (n <= 18 && step.send().to(stage.copy().dice(n), stage.seen).view().path("touched").equals(got)) return n;
        }
        throw new AssertionError("存下的 " + got + " 不是任何一个线程摸到的");
    }

    private static int kept(JsonNode view, Step step) {
        return view.path(step.name().startsWith("开局") ? "start" : view.path("end").isObject() ? "end" : "mid").path("n").asInt();
    }

    // ---- 两台手机做不同的事 ----

    /** 一对做完以后记一行。 */
    static final class Row {
        int first, second, conflicts, thrownAway;
        @Override public String toString() { return first + " | " + second + " | " + conflicts + " | " + thrownAway; }
    }

    /** 一台手机的做法:发;说是同时改了就重新读,再看要不要做。 */
    private static Phone.Out untilDone(Phone phone, Step step, JsonNode seen) {
        for (int i = 0; i < 4; i++) {
            Phone.Out out = step.send().to(phone, seen);
            if (out == null) return new Phone.Out("", null, List.of());
            if (!out.conflict()) return out;
            seen = phone.state().view();
        }
        throw new AssertionError(step + " 一直说同时改了");
    }

    /**
     * 一前一后各做一遍,最后存下的是什么。后一台手里可能还是旧的那一份,也可能重新读过再做,两种都算「先后」:
     * 恢复那一步带着旧 seq 是当成重发的,重新读过才真的再补一样。
     */
    private static java.util.Set<String> inOrder(RaceStage stage, Step first, Step second) {
        java.util.Set<String> out = new java.util.HashSet<>();
        for (boolean fresh : new boolean[]{false, true}) {
            Phone owner = stage.copy();
            untilDone(owner.twin(first.die()), first, stage.seen);
            untilDone(owner.twin(second.die()), second, fresh ? owner.state().view() : stage.seen);
            out.add(owner.stored());
        }
        return out;
    }

    /**
     * 两台手机同时做 a 和 b,最后存下的必须等于先 a 后 b 或者先 b 后 a。被挡下的那一台必须什么都没留下。
     * 先排三种一定撞上的先后(停在登记前、停在登记后),再让两个线程真的一起跑 rounds 轮。
     */
    static Row pair(RaceStage stage, Step a, Step b, int rounds) {
        java.util.Set<String> ab = inOrder(stage, a, b), ba = inOrder(stage, b, a);
        Row row = new Row();
        for (int i = 0; i < 4 + rounds; i++) {
            Phone owner = stage.copy();
            Phone pa = owner.twin(a.die()), pb = owner.twin(b.die());
            Phone.Out[] outs = new Phone.Out[2];
            if (i >= 4) {
                List<Phone.Out> both = together(List.of(pa, pb), phone -> (phone == pa ? a : b).send().to(phone, stage.seen));
                outs[0] = both.get(0); outs[1] = both.get(1);
            } else {
                // 0:a 停在登记前,b 整个做完;1:反过来;2:a 登记了还没写回,b 来了;3:反过来
                Phone slow = i % 2 == 0 ? pa : pb, quick = i % 2 == 0 ? pb : pa;
                Step slowStep = i % 2 == 0 ? a : b, quickStep = i % 2 == 0 ? b : a;
                Phone.Out[] answer = new Phone.Out[1];
                Thread other = new Thread(() -> answer[0] = quickStep.send().to(quick, stage.seen));
                // 登记以后,同一个动作会在库里等着;没开局的,建局那一行已经占住了。都不能死等它
                long wait = i < 2 && !stage.seen.path("sessionId").isNull() ? 20_000 : 60;
                slow.when(i < 2 ? Phone.At.BEFORE_ACTION : Phone.At.AFTER_ACTION, () -> { other.start(); join(other, wait); });
                Phone.Out late = slowStep.send().to(slow, stage.seen);
                if (other.getState() == Thread.State.NEW) other.start(); // 它没走到登记那一步(被拒绝、或者没改东西)
                join(other, 20_000);
                assertFalse(other.isAlive(), quickStep + " 卡住了");
                outs[i % 2] = late; outs[1 - i % 2] = answer[0];
            }
            String where = "【" + stage + "】" + a + " × " + b + " 第 " + i + " 种先后";
            clean(outs[0], where);
            clean(outs[1], where);
            assertFalse(outs[0].conflict() && outs[1].conflict(), where + ":两边都被挡下");
            owner.written();
            String now = owner.stored();
            for (int side = 0; side < 2; side++) {
                if (!outs[side].conflict()) continue;
                row.conflicts++;
                row.thrownAway += outs[side].dice().size();
                Phone alone = stage.copy();
                (side == 0 ? b : a).send().to(alone.twin((side == 0 ? b : a).die()), stage.seen);
                assertEquals(alone.stored(), now, where + ":被挡下的那一台留下了东西");
                Phone again = side == 0 ? pa : pb;
                clean(untilDone(again, side == 0 ? a : b, again.state().view()));
                now = owner.stored();
            }
            if (ab.contains(now)) row.first++;
            else if (ba.contains(now)) row.second++;
            else throw new AssertionError(where + ":出现了第三种结果\n  得到   " + now + "\n  先a后b " + ab + "\n  先b后a " + ba
                    + "\n  a 回 " + outs[0].code() + " b 回 " + outs[1].code());
            // 最后写的那一台手里的,就是现在存着的
            JsonNode saved = owner.state().view();
            for (Phone.Out out : outs) {
                if (out.ok() && out.view() != null && out.view().path("sessionId").equals(saved.path("sessionId"))
                        && out.view().path("stateVersion").asInt() == saved.path("stateVersion").asInt()) {
                    assertEquals(saved, out.view(), where + ":回给手机的和存着的不一样");
                }
            }
        }
        return row;
    }

    // ---- 断在一半 ----

    /** 登记了动作、写了状态,没等提交就断电:什么都不能留下;重发以后和没断过一样。 */
    static void cutBeforeCommit(RaceStage stage, Step step, Phone.At at) {
        Phone phone = stage.copy();
        String before = phone.stored();
        int rows = phone.written();
        Phone.Out cut = step.send().to(phone.dice(step.die()).when(at, () -> { throw new RaceWorld.PowerCut(at.name()); }), stage.seen);
        if (!"断电".equals(cut.code())) { // 这一步本来就不写东西
            assertEquals(rows, phone.written(), step + " 没断成");
            return;
        }
        assertEquals(rows, phone.written(), "断电以后还留着动作");
        // 第一次开局时连局也没了,重发会重新建
        assertEquals(before, phone.stored(), "断电以后还留着状态");
        Phone.Out again = step.send().to(phone, stage.seen);
        clean(again);
        assertTrue(again.ok(), "重发没成:" + again.code());
        Phone once = stage.copy().dice(step.die());
        step.send().to(once, stage.seen);
        assertEquals(once.stored(), phone.stored(), "断过再重发,和没断过不一样");
        assertEquals(step.die() > 0 ? 1 : 0, again.dice().size(), "重发掷了几次");
    }

    /** 存好了,回应没发出去,服务器也重启了:重发回的还是原来那一份,不多掷。 */
    static void cutAfterReply(RaceStage stage, Step step) {
        Phone phone = stage.copy();
        Phone.Out shown = step.send().to(phone.dice(step.die()), stage.seen);
        phone.world.crash();
        clean(shown);
        if (!shown.ok()) return;
        JsonNode saved = phone.state().view();
        assertEquals(shown.view(), saved, "回给手机的,重启以后库里没有");
        Phone.Out again = step.send().to(phone.dice(step.die() == 0 ? 0 : 21 - step.die()), stage.seen);
        assertEquals(shown.view(), again.view(), "重发回的不是原来那一份");
        assertEquals(0, again.dice().size(), "重发又掷了一次");
    }

    // ---- 里面用的 ----

    /** 不许 500;拒绝只许是合同里的错误码。 */
    static void clean(Phone.Out out) { clean(out, ""); }

    private static void clean(Phone.Out out, String where) {
        String code = out.code();
        if (code.isEmpty() || code.startsWith("DR_") || out.conflict()) return;
        throw new AssertionError(where + " 不该有的错误:" + code);
    }

    static List<Phone.Out> together(List<Phone> phones, java.util.function.Function<Phone, Phone.Out> send) {
        CyclicBarrier gate = new CyclicBarrier(phones.size());
        Phone.Out[] outs = new Phone.Out[phones.size()];
        Throwable[] failed = new Throwable[1];
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < outs.length; i++) {
            int at = i;
            Thread one = new Thread(() -> {
                try {
                    gate.await(20, TimeUnit.SECONDS);
                    outs[at] = send.apply(phones.get(at));
                } catch (Throwable broken) {
                    failed[0] = broken;
                }
            });
            threads.add(one);
            one.start();
        }
        for (Thread one : threads) { join(one, 40_000); assertFalse(one.isAlive(), "有一个线程卡住了"); }
        if (failed[0] != null) throw new AssertionError(failed[0]);
        return List.of(outs);
    }

    private static void join(Thread one, long millis) {
        try { one.join(millis); } catch (InterruptedException stop) { Thread.currentThread().interrupt(); throw new IllegalStateException(stop); }
    }
}
