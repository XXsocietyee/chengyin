package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * 支线那道题:去掉答案再下发,加上剧情选择怎么往下走。纯函数。
 *
 * <p>下发格式全部借现有玩法的安全投影,这里不列第二份白名单。有对错的题由服务层用现有判题判。
 */
public final class DiceRunSide {
    public static final String STORY_KIT = "branch";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;

    private DiceRunSide() { }

    /** 剧情选择走了一步。 */
    public static final class Step {
        /** 从哪一步选的。 */
        public final String from;
        /** 选完看到的那段,就是下一步的正文。 */
        public final String body;
        public final String next;
        /** 走到头了。 */
        public final boolean last;

        private Step(String from, String body, String next, boolean last) {
            this.from = from;
            this.body = body;
            this.next = next;
            this.last = last;
        }
    }

    /** 现有判题要的样子:一份玩法配置里只有这一段。别名政策在现有配置里是根层的,跟着提上去。 */
    public static ObjectNode config(JsonNode question) {
        String kit = question.path("kit").asText();
        if (kit.isEmpty() || !question.path("config").isObject()) throw badRequest();
        ObjectNode section = question.get("config").deepCopy();
        JsonNode policy = section.remove(AnswerPolicy.FIELD);
        ObjectNode out = NODES.objectNode();
        out.set(kit, section.put("enabled", true));
        if (policy != null) out.set(AnswerPolicy.FIELD, policy);
        return out;
    }

    /** 下发给玩家的题。side 是存着的进度,只有剧情选择要看走到哪一步。seed 是这一局的种子,字池和主线一样按它打乱。 */
    static ObjectNode question(JsonNode question, JsonNode side, long seed) {
        String kit = question.path("kit").asText();
        ObjectNode safe;
        if (STORY_KIT.equals(kit)) {
            safe = NODES.objectNode().put("enabled", true);
            safe.putArray("steps").add(step(question.path("config"), at(question, side)));
        } else {
            ObjectNode config = config(question);
            if (HangmanGameplay.STATE_KEY.equals(kit)) safe = HangmanGameplay.publicProjection(config.get(kit), NODES.objectNode().put(HangmanGameplay.POOL_SEED, seed));
            // 进入支线时才有进度。没有进度的预览仍使用与答案无关的模板顺序。
            else safe = projected(config, kit, side.has("tries") ? seed : null);
            if ("sort".equals(kit) && DiceRunRules.hasWord(config.get(kit))) safe.put("hasWord", true);
        }
        ObjectNode out = NODES.objectNode().put("kind", question.path("kind").asText()).put("kit", kit);
        out.set("config", safe);
        if (question.hasNonNull("q")) out.set("q", question.get("q"));
        return out;
    }

    /** 交完说的那句,没写是空串。选项自己写了 fb 就先用它。 */
    public static String reply(JsonNode question, JsonNode payload, boolean right) {
        JsonNode picked = byId(question.path("config").path("options"), payload.path("optionId").asText());
        String own = picked == null ? "" : picked.path("fb").asText("");
        return own.isEmpty() ? question.path(right ? "ok" : "no").asText("") : own;
    }

    /** 答错说的那句:作者给这个错答单写了就用那句,没写用 {@link #reply}。 */
    public static String wrong(JsonNode question, JsonNode payload, DiceRunJudge.WrongReply authored) {
        String typed = payload.path("input").asText(payload.path("text").asText(""));
        String own = authored.of(config(question), question.path("kit").asText(), typed);
        return own.isEmpty() ? reply(question, payload, false) : own;
    }

    /** 选了一项。选项不在现在这一步里,就是没认出来。 */
    public static Step choose(JsonNode question, JsonNode side, JsonNode payload) {
        String from = at(question, side);
        JsonNode option = byId(find(question.path("config"), from).path("options"), payload.path("optionId").asText());
        if (option == null) throw badRequest();
        String next = option.path("nextStepId").asText();
        JsonNode to = find(question.path("config"), next);
        return new Step(from, to.path("body").asText(), next,
                to.path("terminal").asBoolean() || to.path("options").isEmpty());
    }

    private static String at(JsonNode question, JsonNode side) {
        return side.path("step").asText(question.path("config").path("startStepId").asText());
    }

    /** 和现有玩法一样只给现在这一步:去哪、值几分都不给。 */
    private static ObjectNode step(JsonNode config, String id) {
        JsonNode from = find(config, id);
        ObjectNode out = NODES.objectNode().put("id", from.path("id").asText()).put("title", from.path("title").asText())
                .put("body", from.path("body").asText()).put("terminal", from.path("terminal").asBoolean());
        ArrayNode options = out.putArray("options");
        for (JsonNode one : from.path("options")) {
            options.addObject().put("id", one.path("id").asText()).put("label", one.path("label").asText());
        }
        return out;
    }

    private static JsonNode find(JsonNode config, String id) {
        JsonNode step = byId(config.path("steps"), id);
        if (step == null) throw new IllegalStateException("支线的剧情少了一步");
        return step;
    }

    private static JsonNode byId(JsonNode rows, String id) {
        for (JsonNode one : rows) if (!id.isEmpty() && id.equals(one.path("id").asText())) return one;
        return null;
    }

    private static ObjectNode projected(ObjectNode config, String kit, Long openingSeed) {
        try {
            JsonNode safe = JSON.readTree(AdvancedGamePublicProjection.safeConfigJson(config.toString(), false, openingSeed)).path(kit);
            if (safe.isObject()) return (ObjectNode) safe;
        } catch (com.fasterxml.jackson.core.JsonProcessingException | IllegalArgumentException broken) {
            // 原因里可能带着题的内容,不往外说
        }
        throw new IllegalStateException("支线的题读不出来");
    }

    private static Refusal badRequest() { return new Refusal("DR_BAD_REQUEST", "这一步没认出来，再试一次"); }
}
