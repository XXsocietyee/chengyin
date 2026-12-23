package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.util.PuzzleScorePolicy;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 有掷骰的一局里,走站、答题、结局这三处要用的那些「取」和「记」:题型、玩家交了什么、选过哪句、收尾是哪一版。
 *
 * <p>只看这一局冻住的快照和 State.diceRun,不查库。往 run 里加 {@code answers}(到站以后的)、{@code echo}(选过的话)、
 * {@code words}(大词),DiceRunView 原样下发;{@code given} 是答过还没到站的,只给自己看。
 */
public final class DiceRunStory {
    private static final int MAX_PAYLOAD = 2000;
    private static final String STORY = "story";
    private static final ObjectMapper JSON = new ObjectMapper();
    /** 一站开了几种玩法时先认有对错的。左边是玩法段,右边是题型;qa 要看它自己的设置。 */
    private static final String[][] KITS = {
            {"hangman", "spell"}, {"qa", null}, {"pricePair", "image"}, {"sort", "order"}, {"match", "match"},
            {"classify", "sorting"}, {"estimate", "estimate"}, {"branch", STORY}, {"photoCheck", "photo"}, {"note", "note"}};

    private DiceRunStory() { }

    /** 玩家的一次作答。right 为 null = 没有对错(剧情、拍照、留言)。 */
    public static final class Answer {
        public final String kind;
        public final Boolean right;
        final JsonNode payload;
        final String step;

        Answer(String kind, Boolean right, JsonNode payload, String step) {
            this.kind = kind;
            this.right = right;
            this.payload = payload;
            this.step = step;
        }
    }

    // ---- 这一局掷不掷 ----

    /** 这一局的掷骰配置;没有、没开、急停都是 null。没有掷骰的局只看一眼文字,不解析也不查库。 */
    public static DiceRunRules rules(TopicRouteSession session, ISysConfigService configs) {
        DiceRunRules rules = frozen(session);
        return rules == null || bypassed(configs) ? null : rules;
    }

    public static DiceRunRules frozen(TopicRouteSession session) {
        String snapshot = session == null ? null : session.getConfigSnapshotJson();
        return snapshot == null || !snapshot.contains(DiceRunRules.KEY) ? null : DiceRunRules.frozen(snapshot);
    }

    /** 急停。读不出来当没开。 */
    private static boolean bypassed(ISysConfigService configs) {
        if (configs == null) return false;
        try {
            return "true".equalsIgnoreCase(configs.selectConfigByKey(DiceRunHints.BYPASS_KEY));
        } catch (RuntimeException unreadable) {
            return false;
        }
    }

    /** 这一站的站号:在 run.order 里的位置,从 1 数。不在里面是 0。 */
    public static int stop(ObjectNode run, Long nodeId) {
        JsonNode order = run.path("order");
        for (int i = 0; nodeId != null && i < order.size(); i++) if (order.get(i).asLong() == nodeId) return i + 1;
        return 0;
    }

    // ---- 记 ----

    /**
     * 高级玩法的一次提交算不算作答、对没对。play 是判完以后的玩法状态。null = 不算作答,什么都不记。
     * 对错只从服务器判完的状态里取。找东西、对照、以物易物、调配、卷宗、比价这些不在合同题型里,不算。
     */
    public static Answer answer(TopicRouteSession session, Long nodeId, String action, JsonNode play, Map<String, Object> payload) {
        JsonNode said = JSON.valueToTree(payload == null ? Collections.emptyMap() : payload);
        JsonNode block = block(read(session.getConfigSnapshotJson()), nodeId);
        switch (action) {
            case "SUBMIT_QA": case "SUBMIT_ACCUSATION": {
                JsonNode qa = play.path("qa");
                // 「接着走」的中间答案不是答错,和现有判题一个口径
                if ("SUBMIT_QA".equals(action) && qa.path(WrongReplies.STATE_KEEP_GOING).asBoolean(false)
                        && !qa.path("passed").asBoolean(false) && !qa.path("finished").asBoolean(false)) return null;
                String kind = kind("qa", block.path("qa"));
                if (STORY.equals(kind)) return new Answer(kind, null, said, "qa");
                if ("photo".equals(kind)) return has(qa.path("lastCorrect").asBoolean(false), kind);
                return judged(kind, qa.path("lastCorrect"), said);
            }
            case "SUBMIT_SORT": return judged("order", play.path("sort").path("lastCorrect"), said);
            case "SUBMIT_MATCH": return judged("match", play.path("match").path("lastCorrect"), said);
            case "SUBMIT_CLASSIFY": return judged("sorting", play.path("classify").path("lastCorrect"), said);
            case "SUBMIT_PRICE_PAIR": return judged("image", play.path("pricePair").path("lastCorrect"), said);
            case "SUBMIT_HANGMAN": {
                JsonNode word = play.path(HangmanGameplay.STATE_KEY);
                if (word.path("solved").asBoolean(false)) return new Answer("spell", true, said, null);
                return HangmanGameplay.VERDICT_WRONG.equals(word.path("lastVerdict").asText()) ? new Answer("spell", false, null, null) : null;
            }
            case "SUBMIT_ESTIMATE": {
                String tier = play.path("estimate").path("tier").asText("");
                return tier.isEmpty() ? null : new Answer("estimate", "HIT".equals(tier), said, null);
            }
            case "CHOOSE": {
                JsonNode visited = play.path("branch").path("visitedStepIds");
                return visited.size() < 2 ? null : new Answer(STORY, null, said, visited.get(visited.size() - 2).asText());
            }
            case "SUBMIT_PHOTO_CHECK": case "SUBMIT_PHOTO_RECORD": {
                String verdict = play.path("photoCheck").path("verdict").asText();
                return has("PASS".equals(verdict) || "RECORDED".equals(verdict), "photo");
            }
            case "SUBMIT_NOTE": return has(play.path("note").path("done").asBoolean(false), "note");
            // 普通问答站(没有玩法模板)只有答错会来;答对的那份到站时补
            case "BASIC_TEXT": return new Answer("spell", false, null, null);
            case "BASIC_OPTION": return new Answer("choice", false, null, null);
            default: return null;
        }
    }

    private static Answer judged(String kind, JsonNode right, JsonNode said) {
        return right.isBoolean() ? new Answer(kind, right.asBoolean(), said, null) : null;
    }

    /** 照片和留言只记有没有。 */
    private static Answer has(boolean done, String kind) {
        return done ? new Answer(kind, null, JSON.createObjectNode().put("has", true), null) : null;
    }

    /** 逐项判题已经全对:接着把整份交上来的那一次,不再算错。 */
    public static boolean solved(ObjectNode run, int stop) {
        return "solved".equals(run.path("judges").path(String.valueOf(stop)).path("result").asText());
    }

    /** 记下答对或选过的一次,到站时再搬进 answers。一站几道题时留有对错的那道。 */
    public static void keep(TopicRouteSession session, ObjectNode run, int stop, Long nodeId, Answer answer) {
        JsonNode block = block(read(session.getConfigSnapshotJson()), nodeId);
        if (answer.step != null) echo(run, stop, block, answer);
        String word = "order".equals(answer.kind) ? DiceRunRules.word(block.path("sort")) : null;
        if (word != null) run.withArray("words").addObject().put("stop", stop).put("text", word);
        ObjectNode given = run.path("given").isObject() ? (ObjectNode) run.get("given") : run.putObject("given");
        String key = String.valueOf(stop);
        if (answer.right == null && given.path(key).path("graded").asBoolean(false)) return;
        ObjectNode one = given.putObject(key).put("kind", answer.kind);
        if (answer.right != null) one.put("graded", true);
        one.set("payload", small(answer.payload));
    }

    /** 到站:这一站是什么题型。先看答的时候记下的,没有再看冻住的题。 */
    public static String kindAt(TopicRouteSession session, ObjectNode run, int stop, Long nodeId) {
        String said = run.path("given").path(String.valueOf(stop)).path("kind").asText("");
        if (!said.isEmpty()) return said;
        JsonNode snapshot = read(session.getConfigSnapshotJson());
        JsonNode block = block(snapshot, nodeId);
        for (String[] kit : KITS) if (block.path(kit[0]).path("enabled").asBoolean(false)) return kind(kit[0], block.path(kit[0]));
        switch (method(basic(snapshot, nodeId))) {
            case 1: return "spell";
            case 3: return "choice";
            default: return "other";
        }
    }

    /** 到站:把玩家交的那份搬进 answers,每站一条。跳过的、没存到的 payload 是 null。 */
    public static void arrived(TopicRouteSession session, ObjectNode run, int stop, Long nodeId, String kind, String mode) {
        JsonNode given = run.path("given").isObject() ? ((ObjectNode) run.get("given")).remove(String.valueOf(stop)) : null;
        if (run.path("given").isObject() && run.get("given").isEmpty()) run.remove("given");
        for (JsonNode old : run.path("answers")) if (old.path("stop").asInt() == stop) return;
        JsonNode payload = given == null ? null : given.get("payload");
        if (PuzzleScorePolicy.COMPLETION_SKIPPED.equals(mode)) payload = null;
        else if (payload == null && PuzzleScorePolicy.COMPLETION_SOLVED.equals(mode)) {
            payload = basicAnswer(basic(read(session.getConfigSnapshotJson()), nodeId));
        }
        ArrayNode answers = run.path("answers").isArray() ? (ArrayNode) run.get("answers") : run.putArray("answers");
        answers.addObject().put("stop", stop).put("nodeId", String.valueOf(nodeId)).put("kind", kind)
                .set("payload", payload == null ? JSON.nullNode() : payload);
    }

    /** 普通问答站答对时不另写一笔(会撞上紧接着的到站版本号),交的那份就是标准答案,到站时从快照补。 */
    private static JsonNode basicAnswer(JsonNode answer) {
        String text = method(answer) == 3 ? answer.path("correctAnswer").asText("") : method(answer) == 1 ? answer.path("questionAnswer").asText("").split("[、,，]")[0] : "";
        return text.trim().isEmpty() ? null : small(JSON.createObjectNode().put("answer", text.trim()));
    }

    /** 普通问答站怎么验:1 是文字,3 是选项。新快照放在 templatePresentation 里。 */
    private static int method(JsonNode answer) {
        return answer.path("templatePresentation").path("validationMethod").asInt(answer.path("validationMethod").asInt());
    }

    private static JsonNode small(JsonNode payload) {
        return payload == null || payload.toString().length() > MAX_PAYLOAD ? JSON.nullNode() : payload;
    }

    // ---- 取 ----

    /** 玩家选的那句,和选完以后给他看的那段。只记走到的,没走到的分支不在里面。 */
    private static void echo(ObjectNode run, int stop, JsonNode block, Answer answer) {
        boolean qa = "qa".equals(answer.step);
        JsonNode steps = block.path("branch").path("steps");
        JsonNode option = find(qa ? block.path("qa").path("options") : find(steps, answer.step).path("options"),
                answer.payload.path("optionId").asText());
        String text = option.path("label").asText("").trim();
        if (text.isEmpty()) return;
        String shown = (qa ? option.path("fb") : find(steps, option.path("nextStepId").asText()).path("body")).asText("").trim();
        ArrayNode after = run.withArray("echo").addObject().put("stop", stop).put("text", text).putArray("after");
        if (!shown.isEmpty()) after.add(shown);
    }

    /** 结局接口:结尾还没掷完,只回这个。 */
    public static Map<String, Object> pendingEnding() {
        return Collections.<String, Object>singletonMap("dice", Collections.singletonMap("version", "pending"));
    }

    /** 结局接口:原来的返回加上 dice;整段换掉时把原来的文字拿走,图和数字照给。 */
    public static Map<String, Object> close(Map<String, Object> ending, ObjectNode dice) {
        Map<String, Object> out = new LinkedHashMap<String, Object>(ending);
        if (dice.path("replace").asBoolean(false)) {
            wordless(out);
            if (out.get("story") instanceof Map) {
                Map<String, Object> story = copy(out.get("story"));
                wordless(story);
                out.put("story", story);
            }
        }
        out.put("dice", dice);
        return out;
    }

    private static void wordless(Map<String, Object> ending) {
        for (String key : new String[]{"title", "summary"}) if (ending.containsKey(key)) ending.put(key, null);
        for (String key : new String[]{"epilogues", "exhibits"}) if (ending.containsKey(key)) ending.put(key, new ArrayList<Object>());
        if (!(ending.get("chapter") instanceof Map)) return;
        Map<String, Object> chapter = copy(ending.get("chapter"));
        chapter.put("name", null);
        // 章节音频是念正文的
        chapter.put("audioUrl", null);
        ArrayNode kept = JSON.createArrayNode();
        JsonNode blocks = JSON.valueToTree(chapter.get("blocks"));
        for (JsonNode block : blocks) {
            String type = block.path("type").asText();
            if (!"image".equals(type) && !"gallery".equals(type) && !"dream".equals(type)) continue;
            ObjectNode picture = block.deepCopy();
            picture.remove("altText");
            picture.remove("title");
            for (JsonNode image : picture.path("images")) if (image.isObject()) ((ObjectNode) image).remove("line");
            kept.add(picture);
        }
        chapter.put("blocks", JSON.convertValue(kept, List.class));
        ending.put("chapter", chapter);
    }

    // ---- 里面用的 ----

    private static Map<String, Object> copy(Object map) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        for (Map.Entry<?, ?> one : ((Map<?, ?>) map).entrySet()) out.put(String.valueOf(one.getKey()), one.getValue());
        return out;
    }

    private static String kind(String kit, JsonNode section) {
        for (String[] one : KITS) if (one[0].equals(kit) && one[1] != null) return one[1];
        String mode = section.path("mode").asText("");
        if ("TYPE".equals(mode)) return "spell";
        if ("SHOT".equals(mode)) return "photo";
        if (!section.path("judge").asBoolean(true)) return STORY;
        for (JsonNode option : section.path("options")) {
            if (!option.path(QaOptionMediaSupport.FIELD_IMAGE).asText("").trim().isEmpty()) return "image";
        }
        return "choice";
    }

    private static JsonNode block(JsonNode snapshot, Long nodeId) {
        return NodeJourneySnapshot.nodeContentSource(snapshot, nodeId).path("nodeConfigs").path(String.valueOf(nodeId));
    }

    private static JsonNode basic(JsonNode snapshot, Long nodeId) {
        return NodeJourneySnapshot.nodeContentSource(snapshot, nodeId).path(NodeJourneySnapshot.NODE_ANSWERS_KEY).path(String.valueOf(nodeId));
    }

    private static JsonNode find(JsonNode list, String id) {
        for (JsonNode one : list) if (id.equals(one.path("id").asText())) return one;
        return JSON.missingNode();
    }

    private static JsonNode read(String json) {
        try {
            return JSON.readTree(json);
        } catch (JsonProcessingException broken) {
            // 原文里有答案,不带出去
            throw new IllegalStateException("本局快照不可用");
        }
    }
}
