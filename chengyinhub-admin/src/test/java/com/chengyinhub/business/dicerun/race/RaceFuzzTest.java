package com.chengyinhub.business.dicerun.race;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.BufferedWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 任务书第 5 条:5000 局,每局随机做事、随机重发、随机被另一台手机插队,每一步都和 rules.js 比。
 * 种子固定(-Drace.seed),每一局有自己的编号;-Drace.only=编号 只重放那一局。
 */
@Execution(ExecutionMode.CONCURRENT)
class RaceFuzzTest {
    static final long SEED = Long.getLong("race.seed", 20261223L);
    static final int GAMES = Integer.getInteger("race.games", 5000);
    private static final int SHARDS = 4;

    /** 发过的一次请求,重发时原样再来。 */
    private record Sent(ObjectNode op, java.util.function.Function<Phone, Phone.Out> send) { }

    @ParameterizedTest(name = "第 {0} 份")
    @ValueSource(ints = {0, 1, 2, 3})
    @Execution(ExecutionMode.CONCURRENT)
    void everyStepMatchesTheReferenceRules(int shard) throws Exception {
        Integer only = Integer.getInteger("race.only");
        if (only != null && only % SHARDS != shard) return;
        Path file = RaceReport.folder().resolve("fuzz-" + shard + ".jsonl");
        int games = 0;
        try (RaceWorld world = new RaceWorld(); BufferedWriter out = Files.newBufferedWriter(file)) {
            for (int game = shard; game < GAMES || only != null && game <= only; game += SHARDS) {
                if (only != null && game != only) continue;
                try {
                    new Game(world, out, game).play();
                } catch (Throwable broken) {
                    out.flush();
                    throw new AssertionError("第 " + game + " 局出事,种子 " + SEED + ",重放:RACE_ONLY=" + game + " RACE_SEED=" + SEED, broken);
                }
                games++;
            }
        }
        System.out.println("随机跑 第 " + shard + " 份:" + games + " 局,种子 " + SEED);
        Path rules = Path.of(System.getProperty("race.rules", RaceWorld.repo().resolve("contract/dice-run/rules.js").toString()));
        Process judge = new ProcessBuilder("node", RaceWorld.repo().resolve("contract/dice-run/race/oracle.js").toString(), rules.toString(), file.toString())
                .redirectErrorStream(true).start();
        String said = new String(judge.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        assertTrue(judge.waitFor(60, TimeUnit.SECONDS), "裁判没跑完");
        RaceReport.line("fuzz", "第 " + shard + " 份\n" + said);
        assertEquals(0, judge.exitValue(), said);
    }

    private static final class Game {
        private final RaceWorld world;
        private final BufferedWriter out;
        private final Random dice, choice;
        private final Phone phone, other;
        private final List<Sent> sent = new ArrayList<>();
        private JsonNode seen;
        private int serial;

        Game(RaceWorld world, BufferedWriter out, int number) throws Exception {
            this.world = world;
            this.out = out;
            long seed = SEED * 1_000_003L + number;
            choice = new Random(seed);
            dice = new Random(~seed);
            RaceTheme theme = RaceTheme.ALL.get(choice.nextInt(RaceTheme.ALL.size()));
            phone = world.phone(world.member(), theme).dice(() -> 1 + dice.nextInt(20));
            other = phone.twin(1).dice(() -> 1 + dice.nextInt(20));
            write(((ObjectNode) theme.forOracle()).put("game", number).put("seed", SEED).put("theme", theme.name));
        }

        void play() throws Exception {
            String[] pets = {"peng", "douya", "gudu", "mashu", "mian"};
            send(act("start", "pet", pets[choice.nextInt(5)]));
            int most = 24 + choice.nextInt(22);
            // 多数局走得完;走完、结尾也定了以后再乱点几下就收
            for (int i = 0, after = 0; i < most && after < 5; i++) {
                if ("DONE".equals(seen.path("phase").asText())) after++;
                Sent next = choice.nextInt(100) < 18 ? sent.get(Math.max(0, sent.size() - 1 - choice.nextInt(4))) : think();
                if (choice.nextInt(100) < 15) cut(next, choice.nextInt(100) < 25 ? next : think());
                else send(next);
            }
            phone.written();
            assertEquals(seen, phone.state().view(), "最后读到的和最后回的不一样");
        }

        // ---- 发 ----

        private void send(Sent one) throws Exception {
            Phone.Out done = one.send().apply(phone);
            write(line(one, done, "A", false));
            sent.add(one);
            look(done);
        }

        /** 正要登记时另一台手机抢先做完一件。那边先算,这边后算。 */
        private void cut(Sent mine, Sent theirs) throws Exception {
            Phone.Out[] first = new Phone.Out[1];
            Throwable[] broken = new Throwable[1];
            Thread rival = new Thread(() -> {
                try { first[0] = theirs.send().apply(other); } catch (Throwable wrong) { broken[0] = wrong; }
            });
            phone.when(Phone.At.BEFORE_ACTION, () -> {
                rival.start();
                try { rival.join(30_000); } catch (InterruptedException stop) { throw new IllegalStateException(stop); }
            });
            Phone.Out done = mine.send().apply(phone);
            phone.forget();
            if (broken[0] != null) throw new AssertionError(broken[0]);
            if (rival.getState() == Thread.State.TERMINATED) {
                write(line(theirs, first[0], "B", false));
                sent.add(theirs);
            }
            write(line(mine, done, "A", first[0] != null));
            sent.add(mine);
            look(done);
        }

        private void look(Phone.Out done) {
            RaceChecks.clean(done);
            seen = done.ok() && choice.nextInt(8) > 0 ? done.view() : phone.state().view();
            if (seen == null) throw new AssertionError("读不到状态");
        }

        private ObjectNode line(Sent one, Phone.Out done, String by, boolean cut) {
            ObjectNode out = RaceWorld.JSON.createObjectNode();
            out.set("op", one.op());
            ArrayNode thrown = out.putArray("dice");
            done.dice().forEach(thrown::add);
            out.put("code", done.code()).put("by", by);
            if (cut) out.put("cut", true);
            JsonNode view = done.ok() ? done.view() : "A".equals(by) ? phone.state().view() : null;
            if (view != null) out.set("view", view);
            return out;
        }

        private void write(ObjectNode line) throws java.io.IOException { out.write(line.toString()); out.write('\n'); }

        // ---- 想做什么:多半照手里的状态来,有时乱来 ----

        private Sent think() {
            String phase = seen.path("phase").asText();
            if (choice.nextInt(100) < 8) return silly();
            if ("POINTS".equals(phase)) return points();
            List<Sent> can = new ArrayList<>();
            JsonNode road = seen.path("road");
            int now = road.path("now").asInt();
            for (String at : new String[]{"mid", "end"}) {
                if (at.equals(seen.path("canRoll").asText())) for (int i = 0; i < 4; i++) can.add(act("roll", "at", at));
                if (seen.path(at).path("canNudge").asBoolean()) for (int i = 0; i < 2; i++) can.add(act("nudge", "at", at, "seq", seen.path(at).path("nudges").asInt()));
                if (seen.path(at).path("canReroll").asBoolean()) { for (int i = 0; i < 2; i++) can.add(act("reroll", "at", at, "seq", seen.path(at).path("rerolls").asInt())); can.add(act("accept", "at", at)); }
            }
            JsonNode heals = seen.path("heals");
            for (JsonNode zero : seen.path("zero")) can.add(act("heal", "what", zero.asText(), "seq", heals.path(zero.asText()).asInt()));
            if (seen.path("zero").size() > 0) can.add(act("heal", "what", "all", "seq", heals.path("hp").asInt() + heals.path("sta").asInt()));
            if (choice.nextInt(3) == 0) can.add(act("deed", "stop", now > 0 && choice.nextBoolean() ? now : 1 + choice.nextInt(RaceTheme.STOPS)));
            if (seen.path("canTouch").asBoolean()) for (int i = 0; i < 2; i++) can.add(act("touch", "stop", now));
            if (seen.path("leg").has("part")) for (int i = 0; i < 6; i++) can.add(act("take", "stop", now));
            // 挖零件的那种先攒着,背包满过才开始用和丢,不然「先等着」走不到
            boolean saving = phone.theme == RaceTheme.DIG && seen.path("items").size() < 7;
            for (JsonNode one : seen.path("items")) if (!saving && choice.nextInt(4) == 0) {
                String what = new String[]{"use", "use", "drop", "take"}[choice.nextInt(4)];
                can.add(one.has("from") ? act("item", "do", what, "stop", one.path("stop").asInt(), "from", one.path("from").asText())
                        : act("item", "do", what, "stop", one.path("stop").asInt()));
            }
            if (now > 0) {
                String kind = RaceTheme.KIND[now];
                for (int i = 0; i < 5; i++) can.add(arrive(now));
                can.add(act("hint", "stop", now, "seq", seen.path("swaps").asInt()));
                boolean solved = "solved".equals(seen.path("judges").path(String.valueOf(now)).path("result").asText());
                if (!"story".equals(kind) && !"other".equals(kind) && !solved) can.add(wrong(now));
                if (judged(kind)) { can.add(check(now, kind)); can.add(check(now, kind)); can.add(check(now, kind)); }
            }
            JsonNode side = seen.path("side");
            if (side.isObject() && !side.path("done").asBoolean()) {
                can.add(side(side)); can.add(side(side));
                if ("match".equals(phone.theme.sideKind())) { can.add(check(0, "match")); can.add(check(0, "match")); }
            }
            return can.isEmpty() ? silly() : can.get(choice.nextInt(can.size()));
        }

        /** 没轮到的、号不对的、比现在大的 seq。 */
        private Sent silly() {
            String at = choice.nextBoolean() ? "mid" : "end";
            switch (choice.nextInt(16)) {
                case 0: return act("roll", "at", at);
                case 1: return act("reroll", "at", at, "seq", choice.nextInt(3));
                case 2: return act("accept", "at", at);
                case 3: return act("heal", "what", new String[]{"hp", "sta", "all"}[choice.nextInt(3)], "seq", choice.nextInt(4));
                case 4: return act("deed", "stop", choice.nextInt(RaceTheme.STOPS + 2));
                case 5: return act("item", "do", new String[]{"use", "drop", "take", "eat"}[choice.nextInt(4)], "stop", 1 + choice.nextInt(RaceTheme.STOPS));
                case 6: return act("hint", "stop", 1 + choice.nextInt(RaceTheme.STOPS), "seq", seen.path("swaps").asInt() + choice.nextInt(3) );
                case 7: return points();
                case 8: return act("start", "pet", "mian");
                case 9: return act("roll", "at", "start");
                case 10: return act("nudge", "at", at, "seq", choice.nextInt(4));
                case 11: return act("touch", "stop", choice.nextInt(RaceTheme.STOPS + 2));
                case 12: return act("item", "do", "use", "stop", 1 + choice.nextInt(RaceTheme.STOPS), "from", "touch");
                case 13: return act("take", "stop", choice.nextInt(RaceTheme.STOPS + 2));
                case 14: return act("item", "do", new String[]{"use", "drop", "take"}[choice.nextInt(3)], "stop", 1 + choice.nextInt(RaceTheme.STOPS), "from", "part");
                default: return act("heal", "what", "luck", "seq", 0);
            }
        }

        private Sent points() {
            JsonNode suggest = seen.path("suggest");
            int base = seen.path("start").path("base").asInt();
            int hp = 1 + choice.nextInt(5), luck = choice.nextInt(6);
            if (choice.nextInt(3) == 0 && suggest.isObject()) return act("points", "hp", suggest.path("hp").asInt(), "sta", suggest.path("sta").asInt(), "luck", suggest.path("luck").asInt());
            return act("points", "hp", hp, "sta", base - hp - luck, "luck", luck);
        }

        private static boolean judged(String kind) { return List.of("match", "sorting", "order", "spell").contains(kind); }

        private Sent check(int stop, String kind) {
            JsonNode judge = seen.path("judges").path(String.valueOf(stop)), done = judge.path("done");
            boolean good = choice.nextInt(100) < 65;
            ObjectNode payload = RaceWorld.JSON.createObjectNode();
            switch (kind) {
                case "match": {
                    List<String> left = new ArrayList<>(List.of("a", "b", "c")), right = new ArrayList<>(List.of("1", "2", "3"));
                    for (JsonNode pair : done.path("pairs")) if (left.size() > 1) { left.remove(pair.get(0).asText()); right.remove(pair.get(1).asText()); }
                    int l = choice.nextInt(left.size());
                    payload.putArray("pair").add(left.get(l)).add(right.get(good ? l : choice.nextInt(right.size())));
                    break;
                }
                case "sorting": {
                    payload.put("cat", "x");
                    ArrayNode rows = payload.putArray("rows"), in = payload.putArray("in");
                    for (String row : List.of("i3", "i1", "i4", "i2")) {
                        rows.add(row);
                        if (good ? "x".equals(RaceTheme.SORTING.path("placement").path(row).asText()) : choice.nextBoolean()) in.add(row);
                    }
                    break;
                }
                case "order": {
                    List<String> all = new ArrayList<>(List.of("o1", "o2", "o3"));
                    if (!good) java.util.Collections.shuffle(all, choice);
                    all.forEach(payload.putArray("order")::add);
                    break;
                }
                default: payload.put("text", good ? RaceTheme.SPELL : List.of("等来她", "走她来", "别走来").get(choice.nextInt(3)));
            }
            int seq = Math.max(0, judge.path("seq").asInt() + (choice.nextInt(12) == 0 ? choice.nextInt(3) - 1 : 0));
            ObjectNode op = Phone.args("op", "check", "stop", stop, "seq", seq, "kind", kind);
            op.set("payload", payload);
            return new Sent(op, p -> p.act("check", "stop", stop, "seq", seq, "payload", payload.toString()));
        }

        private Sent side(JsonNode side) {
            int seq = Math.max(0, side.path("tries").asInt() + (choice.nextInt(12) == 0 ? choice.nextInt(3) - 1 : 0));
            boolean good = choice.nextInt(100) < 45;
            String payload, option = side.path("question").path("config").path("steps").path(0).path("options").path(0).path("id").asText("a");
            switch (phone.theme.sideKind()) {
                case "story": payload = "{'optionId':'" + option + "'}"; break;
                case "choice": payload = good ? "{'optionId':'a'}" : "{'optionId':'b'}"; break;
                default: payload = good ? "{'pairs':[['a','1'],['b','2'],['c','3']]}" : "{'pairs':[['a','2'],['b','1'],['c','3']]}";
            }
            return new Sent(Phone.args("op", "side", "seq", seq, "right", good, "option", option), p -> p.act("side", "seq", seq, "payload", RaceTheme.j(payload)));
        }

        private Sent wrong(int stop) {
            String id = "w" + ++serial;
            return new Sent(Phone.args("op", "wrong", "stop", stop, "kind", RaceTheme.KIND[stop], "id", id), p -> p.wrong(stop, id));
        }

        private Sent arrive(int stop) {
            String[] outcomes = RaceTheme.outcomes(stop);
            String outcome = outcomes[choice.nextInt(outcomes.length)], id = "go" + ++serial;
            boolean skip = choice.nextInt(100) < 15;
            // 多半是手里最新的版本号,有时是旧的
            int version = seen.path("stateVersion").asInt() - (choice.nextInt(12) == 0 ? 1 : 0), next = RaceTheme.next(stop, outcome);
            return new Sent(Phone.args("op", "stop", "stop", stop, "kind", RaceTheme.KIND[stop], "clean", !skip, "skip", skip, "next", next, "over", next == 0),
                    p -> p.arrive(stop, outcome, skip, id, version));
        }

        private static Sent act(String name, Object... args) {
            ObjectNode op = RaceWorld.JSON.createObjectNode().put("op", name);
            op.setAll(Phone.args(args));
            return new Sent(op, p -> p.act(name, args));
        }
    }
}
