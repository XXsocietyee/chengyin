package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * 没有掷骰的局逐项判题(合同第 9 节)。进度放在这一题玩法局的 state_json 里,没判过就没有这个键。
 *
 * <p>一道题错几步只算一次:头一次错换成一份整份交错的答案({@link Step#whole}),交回原来的判题动作去记次数和后果;
 * 全部做对或者重新来过以后再错,才再算。这里自己不记次数。那份答案里有对的内容,只在服务器里转手,不存、不回、不写日志。
 */
public final class StepCheck {
    /** 高级玩法动作名。 */
    public static final String ACTION = "CHECK_STEP";
    private static final String STATE = "stepCheck";
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;

    private StepCheck() { }

    /** 判完的一步。whole 是 null 就只存进度;不是 null 就照 action 当整份交错处理。 */
    public static final class Step {
        public final String kit;
        public final String action;
        public final ObjectNode whole;
        /** 这一步判错了。错了又不算次数的,whole 是 null。 */
        public final boolean wrong;

        private Step(String kit, boolean wrong, ObjectNode whole) {
            this.kit = kit;
            this.wrong = wrong;
            this.action = "SUBMIT_" + kit.toUpperCase(java.util.Locale.ROOT);
            this.whole = whole;
        }

        /** 连线、分类只交了一步,其余是补上的,「差几处」的提示没有意义。 */
        public boolean filledIn() { return "match".equals(kit) || "classify".equals(kit); }
    }

    /** 重新来过以前还要等几秒。 */
    public static final class Wait extends RuntimeException {
        private static final long serialVersionUID = 1L;
        public final int seconds;

        private Wait(int seconds) {
            super("再等 " + seconds + " 秒");
            this.seconds = seconds;
        }
    }

    /** 判一步,进度写进 state。command 是 {seq, payload}。 */
    public static Step judge(JsonNode config, ObjectNode state, JsonNode command, long now) {
        JsonNode payload = command.path("payload");
        JsonNode old = state.path(STATE);
        boolean again = again(payload);
        String kind = again ? old.path("kind").asText(null) : DiceRunJudge.kind(payload);
        String kit = kind == null ? null : DiceRunJudge.kit(config, kind);
        if (kit == null) throw DiceRunJudge.badRequest();
        if (over(state, kit)) throw new Refusal("DR_ENDED", "这一题已经结束");
        int seq = old.path("seq").asInt();
        if (!command.path("seq").isInt() || command.get("seq").asInt() != seq) throw DiceRunJudge.badRequest();
        if (again) {
            int wait = wait(config, kit, old, now);
            if (wait > 0) throw new Wait(wait);
            ObjectNode fresh = state.putObject(STATE).put("kind", kind).put("seq", seq + 1).put("result", "");
            fresh.putArray("bad");
            fresh.set("done", DiceRunJudge.nothingDone(kind));
            return new Step(kit, false, null);
        }

        boolean same = kind.equals(old.path("kind").asText());
        // 一站有两道题:先做完一道,另一道才从头记
        if (old.isObject() && !same && !over(state, DiceRunJudge.kit(config, old.path("kind").asText()))) throw DiceRunJudge.badRequest();
        ObjectNode done = same ? old.get("done").deepCopy() : DiceRunJudge.nothingDone(kind);
        JsonNode answer = DiceRunJudge.answer(config, kind, payload.path("text").asText());
        DiceRunJudge.Verdict v = DiceRunJudge.judge(kind, answer, done, payload);
        boolean wrong = !v.bad.isEmpty();
        // hitAt:这一遍已经算过一次,冷却从那时起
        boolean hit = same && old.has("hitAt");

        ObjectNode step = state.putObject(STATE).put("kind", kind).put("seq", seq + 1)
                .put("result", wrong ? "wrong" : v.solved ? "solved" : "step");
        step.set("bad", v.bad);
        step.set("done", done);
        if (v.peek != null) step.set("peek", v.peek);
        if (hit) step.set("hitAt", old.get("hitAt"));
        else if (wrong) step.put("hitAt", now);
        return new Step(kit, wrong, wrong && !hit ? whole(kind, config.path(kit), answer, done, payload) : null);
    }

    /** 判错以后作者写的那句,和整份交错时一样。没写就什么都不存。 */
    public static void say(ObjectNode state, String text) {
        if (!text.trim().isEmpty()) state.withObject("/" + STATE).put("text", DiceRunRules.text(text.trim(), null));
    }

    /** 这个 seq 已经判过,或者这一题已经全部做对:回存着的那一份,不再判。 */
    public static boolean settled(JsonNode state, int seq, JsonNode payload) {
        JsonNode old = state.path(STATE);
        return seq < old.path("seq").asInt() || "solved".equals(old.path("result").asText())
                && (again(payload) || old.path("kind").asText().equals(DiceRunJudge.kind(payload)));
    }

    private static boolean again(JsonNode payload) { return payload.path("again").asBoolean(); }

    /** 回给手机的那一份。没判过和不带 nodeId 时一样;排序填了大词、已经排对的多一个 words。 */
    public static ObjectNode view(Long nodeId, JsonNode config, JsonNode state) {
        ObjectNode out = DiceRunView.off();
        JsonNode old = state.path(STATE);
        String word = state.path("sort").path("passed").asBoolean()
                || DiceRunJudge.ORDER.equals(old.path("kind").asText()) && "solved".equals(old.path("result").asText())
                ? DiceRunRules.word(config.path("sort")) : null;
        if (word != null) out.putArray("words").addObject().put("nodeId", String.valueOf(nodeId)).put("text", word);
        if (!old.isObject()) return out;
        ObjectNode judge = out.putObject("judges").putObject(String.valueOf(nodeId)).put("nodeId", String.valueOf(nodeId));
        for (String key : new String[]{"kind", "seq", "result", "bad", "done"}) judge.set(key, old.get(key).deepCopy());
        judge.set("done", DiceRunJudge.shown(judge.get("done")));
        for (String key : new String[]{"peek", "text"}) if (old.has(key)) judge.set(key, old.get(key).deepCopy());
        String kit = DiceRunJudge.kit(config, old.path("kind").asText());
        int most = "sort".equals(kit) ? config.path(kit).path("maxAttempts").asInt()
                : "qa".equals(kit) ? AccusationTemplateSupport.allowedTries(config, config.path(kit)) : 0;
        if (most > 0) judge.put("left", Math.max(0, most - state.path(kit).path("attempts").asInt()));
        else judge.putNull("left");
        return out;
    }

    private static boolean over(JsonNode state, String kit) {
        if (kit == null) return false;
        JsonNode node = state.path("hangman".equals(kit) ? HangmanGameplay.STATE_KEY : kit);
        return node.path("finished").asBoolean() || node.path("passed").asBoolean() || node.path("solved").asBoolean();
    }

    /** 作者给这道题填的答错冷却,没填看整站的。 */
    private static int wait(JsonNode config, String kit, JsonNode old, long now) {
        if (!old.has("hitAt")) return 0;
        JsonNode own = config.path(kit).path("mistakeCooldownSec");
        int cooldown = Math.max(0, Math.min(15, (own.isInt() ? own : config.path("mistakeCooldownSec")).asInt()));
        long left = old.get("hitAt").asLong() + cooldown * 1000L - now;
        return left <= 0 ? 0 : (int) ((left + 999) / 1000);
    }

    // ---- 把错的一步补成整份 ----

    private static ObjectNode whole(String kind, JsonNode section, JsonNode answer, JsonNode done, JsonNode payload) {
        ObjectNode out = NODES.objectNode();
        switch (kind) {
            case DiceRunJudge.ORDER: out.set("order", payload.get("order")); return out;
            case DiceRunJudge.SPELL: out.set("input", payload.get("text")); return out;
            case DiceRunJudge.MATCH: pairs(section, out.putArray("pairs"), payload.get("pair")); return out;
            default: placement(answer, done, payload, out.putObject("placement")); return out;
        }
    }

    /** 错的那一对照交,别的左边连对的;右边被它占了的,换成它本来该连的那条。 */
    private static void pairs(JsonNode section, ArrayNode out, JsonNode wrong) {
        String left = wrong.get(0).asText();
        String right = wrong.get(1).asText();
        String freed = "";
        for (JsonNode one : section.path("pairs")) if (one.path(0).asText().equals(left)) freed = one.path(1).asText();
        for (JsonNode one : section.path("pairs")) {
            String mine = one.path(0).asText();
            String to = one.path(1).asText();
            out.addArray().add(mine).add(mine.equals(left) ? right : to.equals(right) ? freed : to);
        }
    }

    /** 划进来的都算这一类;没划进来却属于这一类的,放到别的类里;剩下的放对。 */
    private static void placement(JsonNode answer, JsonNode done, JsonNode payload, ObjectNode out) {
        String cat = payload.get("cat").asText();
        String other = "";
        for (JsonNode one : answer.get("cats")) if (!one.asText().equals(cat)) other = one.asText();
        for (java.util.Map.Entry<String, JsonNode> one : answer.get("placement").properties()) {
            String right = one.getValue().asText();
            out.put(one.getKey(), done.path("placement").has(one.getKey()) || !right.equals(cat) ? right : other);
        }
        for (JsonNode id : payload.get("in")) out.put(id.asText(), cat);
    }
}
