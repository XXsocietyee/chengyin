package com.chengyinhub.business.dicerun.race;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.route.NodeOutcome;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.function.IntSupplier;

/** 一台手机。同一个会员可以有好几台。每台自己有一颗骰子,这样谁掷的看得出来。 */
final class Phone {
    enum At { BEFORE_ACTION, AFTER_ACTION, AFTER_SAVE }

    /** 一次请求的结果。code 空着是成功;view 是回的整份状态;dice 是这一次掷出来的。 */
    record Out(String code, JsonNode view, List<Integer> dice) {
        boolean ok() { return code.isEmpty(); }
        boolean conflict() { return RaceWorld.CONFLICTS.contains(code); }
    }

    final RaceWorld world;
    final long member;
    final RaceTheme theme;
    /** 带不带局号。带着就只认那一局。 */
    Long sessionId;
    private IntSupplier d20 = () -> { throw new AssertionError("不该掷骰子"); };
    private final List<Integer> thrown = new ArrayList<>();
    private final Map<At, Runnable> stops = new EnumMap<>(At.class);

    Phone(RaceWorld world, long member, RaceTheme theme) { this.world = world; this.member = member; this.theme = theme; }

    /** 同一个会员的另一台。 */
    Phone twin(int always) { Phone out = new Phone(world, member, theme).dice(always); out.sessionId = sessionId; return out; }

    Phone dice(int always) { d20 = () -> always; return this; }

    Phone dice(IntSupplier from) { d20 = from; return this; }

    int die() { int n = d20.getAsInt(); thrown.add(n); return n; }

    /** 走到那里时做一次。 */
    Phone when(At at, Runnable then) { stops.put(at, then); return this; }

    void reach(At at) { Runnable then = stops.remove(at); if (then != null) then.run(); }

    void forget() { stops.clear(); }

    // ---- 发请求 ----

    Out act(String op, Object... args) {
        ObjectNode body = args(args);
        if (world.broken != RaceWorld.Broken.REPLIES_BEFORE_SAVING) return call(() -> world.runtime.diceRunAct(member, theme.id, null, sessionId, op, body));
        // 写坏的第三种:照样算,先把结果回给手机,过一会儿才存
        Out shown = call(() -> world.tx.execute(open -> {
            open.setRollbackOnly();
            return world.runtime.diceRunAct(member, theme.id, null, sessionId, op, body);
        }));
        if (shown.ok()) {
            List<Integer> same = new ArrayList<>(shown.dice());
            world.unsaved.add(() -> {
                Phone later = new Phone(world, member, theme);
                later.sessionId = sessionId;
                later.dice(() -> same.isEmpty() ? 1 : same.remove(0)).call(() -> world.runtime.diceRunAct(member, theme.id, null, sessionId, op, body));
            });
        }
        return shown;
    }

    Out state() { return call(() -> world.runtime.diceRunState(member, theme.id, null, sessionId, null)); }

    /** 主线上答错一次。actionId 是手机那一次提交的编号,重发不变。 */
    Out wrong(int stop, String actionId) {
        return then(() -> {
            if (RaceWorld.DICE_ANSWER == null) { ArrivalStandIn.wrong(world, member, theme, stop, actionId); return; }
            try {
                String[] real = wrongAnswer(RaceTheme.KIND[stop]);
                RaceWorld.DICE_ANSWER.invoke(world.runtime, member, theme.id, null, RaceTheme.node(stop), actionId, real[0], RaceWorld.read(real[1]), Map.of());
            } catch (java.lang.reflect.InvocationTargetException failed) {
                if (failed.getCause() instanceof RuntimeException) throw (RuntimeException) failed.getCause();
                throw new IllegalStateException(failed.getCause());
            } catch (IllegalAccessException never) {
                throw new IllegalStateException(never);
            }
        });
    }

    /** 走完一站。version 是手机手里那一份的 stateVersion。 */
    Out arrive(int stop, String outcome, boolean skip, String actionId, int version) {
        world.finish(member, RaceTheme.node(stop), skip);
        return then(() -> {
            if (RaceWorld.DICE_ANSWER == null) ArrivalStandIn.arrive(world, member, theme, stop, outcome, skip, actionId, version);
            else world.runtime.advance(member, theme.id, null, version, actionId, "CHOICE", new NodeOutcome(RaceTheme.node(stop), outcome, "r:" + stop));
        });
    }

    /** 再玩一次。 */
    Out restart(long finishedSession) {
        return then(() -> world.runtime.replayTheme(member, finishedSession));
    }

    /** 判完以后的玩法状态,和 AdvancedGameRuntimeServiceImpl 交给 diceAnswer 的一样。 */
    private static String[] wrongAnswer(String kind) {
        String[] out = switch (kind) {
            case "choice" -> new String[]{"SUBMIT_QA", "{'qa':{'lastCorrect':false}}"};
            case "match" -> new String[]{"SUBMIT_MATCH", "{'match':{'lastCorrect':false}}"};
            case "sorting" -> new String[]{"SUBMIT_CLASSIFY", "{'classify':{'lastCorrect':false}}"};
            case "order" -> new String[]{"SUBMIT_SORT", "{'sort':{'lastCorrect':false}}"};
            case "spell" -> new String[]{"SUBMIT_HANGMAN", "{'hangman':{'solved':false,'lastVerdict':'WRONG'}}"};
            default -> throw new IllegalArgumentException(kind + " 没有对错");
        };
        return new String[]{out[0], RaceTheme.j(out[1])};
    }

    /** 旧接口不回掷骰状态,做完以后手机会再读一次。 */
    private Out then(Runnable step) {
        Out done = call(() -> { step.run(); return null; });
        return done.ok() ? new Out("", state().view(), done.dice()) : done;
    }

    private Out call(java.util.function.Supplier<JsonNode> request) {
        thrown.clear();
        JsonNode[] view = new JsonNode[1];
        String[] code = {""};
        world.on(this, () -> {
            try {
                view[0] = request.get();
            } catch (ServiceException refused) {
                String detail = refused.getDetailMessage();
                code[0] = detail != null && detail.startsWith("DR_") ? detail
                        : Integer.valueOf(409).equals(refused.getCode()) ? "ROUTE_CONFLICT" : "拒绝 " + refused.getCode() + " " + refused.getMessage();
            } catch (RaceWorld.PowerCut cut) {
                code[0] = "断电";
            } catch (RuntimeException broken) {
                code[0] = "500 " + broken.getClass().getSimpleName() + ": " + broken.getMessage();
            }
        });
        return new Out(code[0], view[0], List.copyOf(thrown));
    }

    // ---- 铺垫:一定要成的几步 ----

    JsonNode must(Out done) {
        if (!done.ok()) throw new AssertionError("铺垫没走通:" + done.code());
        return done.view();
    }

    Phone start(int n) { dice(n); must(act("start", "pet", "peng")); return this; }

    Phone rolled(String at, int n) { dice(n); must(act("roll", "at", at)); return this; }

    Phone walk(int stop, String outcome) {
        must(arrive(stop, outcome, false, "walk-" + stop, state().view().path("stateVersion").asInt()));
        return this;
    }

    // ---- 看库 ----

    TopicRouteSession row() {
        return sessionId == null ? world.table.selectCurrentByOwner(0L, theme.id, member) : world.table.selectById(sessionId);
    }

    int actions(long session) {
        return world.jdbc.queryForObject("select count(*) from topic_route_action where session_id=?", Integer.class, session);
    }

    /** 几局加起来登记了几行、写了几次。每登记一行正好写回一次,两个数永远一样。 */
    int written() {
        int actions = 0, versions = 0;
        for (TopicRouteSession row : rows()) { actions += actions(row.getId()); versions += row.getVersion(); }
        if (actions != versions) throw new AssertionError("登记了 " + actions + " 行动作,状态写了 " + versions + " 次,应该一样多");
        return actions;
    }

    /** 这一局真正存下来的东西,去掉版本号和时间。拿来比「先 A 后 B」和「先 B 后 A」。 */
    String stored() {
        StringBuilder out = new StringBuilder();
        for (TopicRouteSession row : rows()) out.append(out.length() == 0 ? "" : "\n").append(stored(row));
        return out.length() == 0 ? "没有局" : out.toString();
    }

    /** 这个人在这个主题的每一局,旧的在前。 */
    List<TopicRouteSession> rows() {
        List<TopicRouteSession> all = new ArrayList<>(world.table.selectHistory(member, theme.id));
        java.util.Collections.reverse(all);
        return all;
    }

    private static String stored(TopicRouteSession row) {
        JsonNode state = RaceWorld.read(row.getStateJson());
        TreeSet<Long> done = new TreeSet<>();
        state.path("completedNodeIds").forEach(one -> done.add(one.asLong()));
        return "status=" + row.getStatus() + " now=" + row.getCurrentNodeId() + " done=" + done + " run=" + sorted(state.path("diceRun"));
    }

    /** 键按字母排:MySQL 的 JSON 列会自己换键的先后。 */
    static JsonNode sorted(JsonNode value) {
        if (value.isArray()) {
            ArrayNode out = RaceWorld.JSON.createArrayNode();
            value.forEach(one -> out.add(sorted(one)));
            return out;
        }
        if (!value.isObject()) return value;
        ObjectNode out = RaceWorld.JSON.createObjectNode();
        new java.util.TreeMap<>(RaceWorld.JSON.convertValue(value, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() { }))
                .keySet().forEach(key -> out.set(key, sorted(value.get(key))));
        return out;
    }

    static ObjectNode args(Object... pairs) {
        ObjectNode out = RaceWorld.JSON.createObjectNode();
        for (int i = 0; i < pairs.length; i += 2) out.set((String) pairs[i], RaceWorld.JSON.valueToTree(pairs[i + 1]));
        return out;
    }
}
