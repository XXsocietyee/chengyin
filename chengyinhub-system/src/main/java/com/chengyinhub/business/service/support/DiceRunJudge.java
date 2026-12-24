package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.chengyinhub.business.service.support.DiceRunEngine.Road;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 掷骰局的逐项判题(合同第 9 节):连线、分类、排序、选字,rules.js 里 JUDGE 的 Java 版;
 * 外加从这一局冻住的题里取答案。纯函数,不查库,快照里没有就是没有,不读实时主题。
 *
 * <p>答案只在这个类里转手:不存进状态,不写日志,出错只说「没认出来」,不带原因。
 */
public final class DiceRunJudge {
    static final String MATCH = "match";
    static final String SORTING = "sorting";
    static final String ORDER = "order";
    static final String SPELL = "spell";

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final JsonNodeFactory NODES = JsonNodeFactory.instance;

    private DiceRunJudge() { }

    /** 只有服务器知道的几样,手机传的一概不进这里。 */
    public interface Answers {
        /** 现在走到哪了。 */
        Road road();

        /** 现在该去的那一站,题还有没有没看过的提示(DiceRunHints.available)。路走完了填 false。 */
        boolean hint();

        /** 这一站(0 是支线)的答案,rules.js 里 answer 的样子;没有这种题抛 DR_BAD_REQUEST。text 是玩家写的,只有选字用。 */
        JsonNode answer(ObjectNode run, int stop, String kind, String text);

        /** 判错以后作者写的那句,和整份交错时一样;没写是空串。{pet} 还没换。 */
        String wrong(ObjectNode run, int stop, String kind, String text);
    }

    /** 一站的题判错时回哪一句:和整份交错同一套规则,由答题那边给。 */
    public interface WrongReply {
        String of(JsonNode block, String kit, String text);
    }

    /** 从这一局冻住的快照取答案。站号按 run.order 换成站。 */
    public static Answers frozen(String configSnapshotJson, Road road, boolean hint, WrongReply reply) {
        return new Answers() {
            @Override public Road road() { return road; }

            @Override public boolean hint() { return hint; }

            @Override public JsonNode answer(ObjectNode run, int stop, String kind, String text) {
                try {
                    JsonNode snapshot = JSON.readTree(configSnapshotJson);
                    JsonNode answer = stop == 0 ? sideAnswer(snapshot, kind, text)
                            : stationAnswer(snapshot, run.path("order").path(stop - 1).asLong(), kind, text);
                    if (answer != null) return answer;
                } catch (com.fasterxml.jackson.core.JsonProcessingException | IllegalArgumentException | IllegalStateException unusable) {
                    // 快照或题的配置坏了。原因里可能带着题的内容,不往外说
                }
                throw badRequest();
            }

            @Override public String wrong(ObjectNode run, int stop, String kind, String text) {
                // 答案刚从同一份快照里取过,这里一定读得出来
                JsonNode snapshot = DiceRunRules.tree(configSnapshotJson);
                if (stop == 0) return DiceRunSide.wrong(sideQuestion(snapshot), JSON.createObjectNode().put("text", text), reply);
                JsonNode block = stationBlock(snapshot, run.path("order").path(stop - 1).asLong());
                return reply.of(block, kit(block, kind), text);
            }
        };
    }

    // ---- 从冻住的题里取答案 ----

    private static JsonNode stationAnswer(JsonNode snapshot, long nodeId, String kind, String text) {
        if (nodeId <= 0) return null;
        return blockAnswer(stationBlock(snapshot, nodeId), kind, text);
    }

    private static JsonNode stationBlock(JsonNode snapshot, long nodeId) {
        return NodeJourneySnapshot.nodeContentSource(snapshot, nodeId).path("nodeConfigs").path(String.valueOf(nodeId));
    }

    private static JsonNode blockAnswer(JsonNode block, String kind, String text) {
        for (String kit : kits(kind)) {
            JsonNode section = block.path(kit);
            if (!section.path("enabled").asBoolean(false)) continue;
            JsonNode answer = answer(kit, section, block.path(AnswerPolicy.FIELD), text);
            if (answer != null) return answer;
        }
        return null;
    }

    /** 没有掷骰的局:block 是这一站玩法局冻住的配置。没有这种题、配置坏了抛 DR_BAD_REQUEST。 */
    static JsonNode answer(JsonNode block, String kind, String text) {
        try {
            JsonNode answer = blockAnswer(block, kind, text);
            if (answer != null) return answer;
        } catch (IllegalArgumentException | IllegalStateException unusable) {
            // 同 frozen:原因里可能带着题的内容,不往外说
        }
        throw badRequest();
    }

    /** 这种题在这一站是哪个玩法段;没有是 null。 */
    static String kit(JsonNode block, String kind) {
        for (String kit : kits(kind)) {
            JsonNode section = block.path(kit);
            if (section.path("enabled").asBoolean(false) && (!"qa".equals(kit) || LetterPoolSupport.qaPool(section))) return kit;
        }
        return null;
    }

    private static JsonNode sideQuestion(JsonNode snapshot) {
        JsonNode rules = snapshot.path(NodeJourneySnapshot.JOURNEY_RULES_KEY);
        return (rules.isTextual() ? DiceRunRules.tree(rules.asText()) : rules).path("diceRun").path("side").path("question");
    }

    /** 支线的题只有一个玩法段,可以没写 enabled。 */
    private static JsonNode sideAnswer(JsonNode snapshot, String kind, String text) {
        JsonNode question = sideQuestion(snapshot);
        String kit = question.path("kit").asText();
        if (!kits(kind).contains(kit) || !question.path("config").isObject()) return null;
        ObjectNode section = question.get("config").deepCopy();
        return answer(kit, section.put("enabled", true), section.path(AnswerPolicy.FIELD), text);
    }

    private static List<String> kits(String kind) {
        switch (kind) {
            case MATCH: return List.of("match");
            case SORTING: return List.of("classify");
            case ORDER: return List.of("sort");
            case SPELL: return List.of("hangman", "qa");
            default: return List.of();
        }
    }

    private static JsonNode answer(String kit, JsonNode section, JsonNode policy, String text) {
        switch (kit) {
            case "match": {
                JsonNode pairs = filled(section.path("pairs"));
                if (pairs == null || section.path("extra").isEmpty()) return pairs;
                ObjectNode out = NODES.objectNode();
                out.set("pairs", pairs);
                ArrayNode extra = out.putArray("extra");
                for (JsonNode one : section.path("extra")) extra.add(one.path("id").asText());
                return out;
            }
            case "sort": {
                JsonNode order = filled(section.path("answerOrder"));
                String word = DiceRunRules.word(section);
                if (order == null || word == null) return order;
                ObjectNode out = NODES.objectNode().put("word", word);
                out.set("order", order);
                return out;
            }
            case "classify": {
                ArrayNode cats = NODES.arrayNode();
                for (JsonNode bin : section.path("bins")) cats.add(bin.path("id").asText());
                if (cats.size() < 2 || filled(section.path("answer")) == null) return null;
                ObjectNode out = NODES.objectNode();
                out.set("cats", cats);
                out.set("placement", section.get("answer"));
                return out;
            }
            case "hangman": return NODES.textNode(hangman(section, text));
            case "qa": return LetterPoolSupport.qaPool(section) ? NODES.textNode(qa(section, policy, text)) : null;
            default: return null;
        }
    }

    private static JsonNode filled(JsonNode value) { return value.isContainerNode() && !value.isEmpty() ? value : null; }

    /**
     * 逐字猜词。整个词一格一个,写好的字和间隔符也占格。和现有判题一样:间隔符写成什么都行,
     * 写好的字被改了、用了没给的字,都不算作答。
     */
    private static String hangman(JsonNode section, String text) {
        String answer = section.path("answer").asText();
        int[] want = answer.codePoints().toArray();
        int[] got = text.codePoints().toArray();
        if (got.length != want.length) return answer;
        boolean sensitive = section.path("caseSensitive").asBoolean(false);
        JsonNode slots = HangmanGameplay.publicProjection(section, null).get("slots");
        StringBuilder typed = new StringBuilder();
        for (int i = 0; i < got.length; i++) {
            String slot = slots.get(i).get("kind").asText();
            boolean separator = "SEPARATOR".equals(slot);
            if (separator == Character.isLetterOrDigit(got[i])) throw badRequest();
            if ("PREFILLED".equals(slot) && !same(got[i], want[i], sensitive)) throw badRequest();
            if ("BLANK".equals(slot)) typed.appendCodePoint(got[i]);
        }
        if (HangmanGameplay.acceptsWord(section, text)) return text;
        if (LetterPoolSupport.hangmanPool(section)
                && !LetterPoolSupport.spellable(LetterPoolSupport.hangmanChars(section), typed.toString(), sensitive)) throw badRequest();
        List<int[]> all = new ArrayList<>();
        all.add(want);
        for (JsonNode alias : section.path("aliases")) {
            // 别名不写间隔符也算,放回格子里再比
            int[] letters = letters(alias.asText());
            int[] cells = want.clone();
            int next = 0;
            for (int i = 0; i < cells.length && next <= letters.length; i++) {
                if ("SEPARATOR".equals(slots.get(i).get("kind").asText())) continue;
                if (next < letters.length) cells[i] = letters[next];
                next++;
            }
            if (next == letters.length) all.add(cells);
        }
        for (int[] one : all) {
            for (int i = 0; i < one.length; i++) if ("SEPARATOR".equals(slots.get(i).get("kind").asText())) one[i] = got[i];
        }
        return nearest(all, got, sensitive);
    }

    /** 带候选字的打字问答。答案里的标点空格不占格,和下发的 answerLength 一样数。 */
    private static String qa(JsonNode section, JsonNode policyConfig, String text) {
        String answerText = section.path("answerText").asText();
        AnswerPolicy policy = AnswerPolicy.of(policyConfig);
        if (policy.isEmpty() ? AnswerPolicy.matchesAdvancedType(answerText, text)
                : policy.matchesAny(AnswerPolicy.answerTextCandidates(answerText), text)) return text;
        LetterPoolSupport.requireQaChars(section, null, text);
        List<String> written = new ArrayList<>(AnswerNormalizer.split(answerText));
        written.addAll(policy.acceptedAliases());
        List<int[]> all = new ArrayList<>();
        for (String one : written) all.add(letters(one));
        return nearest(all, text.codePoints().toArray(), false);
    }

    /** 几个答案都算对的,取和玩家写的差得最少的;看着一样的字换成玩家写的那个,好让后面逐字比。字数都对不上就回一个对不上的。 */
    private static String nearest(List<int[]> all, int[] got, boolean sensitive) {
        String best = "";
        int least = Integer.MAX_VALUE;
        for (int[] one : all) {
            if (one.length != got.length) continue;
            StringBuilder cells = new StringBuilder();
            int wrong = 0;
            for (int i = 0; i < got.length; i++) {
                boolean same = same(got[i], one[i], sensitive);
                if (!same) wrong++;
                cells.appendCodePoint(same ? got[i] : one[i]);
            }
            if (wrong < least) { least = wrong; best = cells.toString(); }
        }
        return best;
    }

    private static int[] letters(String text) { return text.codePoints().filter(Character::isLetterOrDigit).toArray(); }

    private static boolean same(int a, int b, boolean sensitive) {
        String left = Normalizer.normalize(Character.toString(a), Normalizer.Form.NFKC);
        String right = Normalizer.normalize(Character.toString(b), Normalizer.Form.NFKC);
        return sensitive ? left.equals(right) : left.equalsIgnoreCase(right);
    }

    // ---- 判一步 ----

    /** 玩家交的是哪一种,看样子认;认不出是 null。 */
    static String kind(JsonNode payload) {
        if (payload.has("pair")) return MATCH;
        if (payload.has("rows")) return SORTING;
        if (payload.has("text")) return SPELL;
        return payload.has("order") ? ORDER : null;
    }

    /** 下发的那一份:分类只说做完了几类,不说是哪几类;空的一类也算做完,手机靠它接着往下做。 */
    static ObjectNode shown(JsonNode done) {
        ObjectNode out = done.deepCopy();
        JsonNode cats = out.remove("cats");
        if (cats != null) out.put("rounds", cats.size());
        return out;
    }

    static ObjectNode nothingDone(String kind) {
        ObjectNode done = NODES.objectNode();
        switch (kind) {
            case MATCH: done.putArray("pairs"); break;
            case SORTING: done.putObject("placement"); done.putObject("cats"); break;
            case SPELL: done.put("text", ""); break;
            default: done.putArray("order");
        }
        return done;
    }

    /** 判完的一步:bad 空着就是对;solved 是全部做完。 */
    static final class Verdict {
        final ArrayNode bad = NODES.arrayNode();
        /** 排序填了大词、这一次又排错了,才有:大词,和每一截头一条该在第几条。 */
        ObjectNode peek;
        boolean solved;
    }

    /** done 是已经判对的,对了就往里加;不能交的抛 DR_BAD_REQUEST。 */
    static Verdict judge(String kind, JsonNode answer, ObjectNode done, JsonNode payload) {
        switch (kind) {
            case MATCH: return match(answer, done, payload);
            case SORTING: return sorting(answer, done, payload);
            case SPELL: return spell(answer.asText(), done, payload);
            default: return order(answer, done, payload);
        }
    }

    /** 一次一对。右边有多出来的,answer 是 {pairs, extra};左边全对上就算完。 */
    private static Verdict match(JsonNode whole, ObjectNode done, JsonNode payload) {
        JsonNode answer = whole.isArray() ? whole : whole.path("pairs");
        List<String> extra = whole.has("extra") ? ids(whole.get("extra")) : List.of();
        List<String> pair = ids(payload.get("pair"));
        ArrayNode pairs = (ArrayNode) done.get("pairs");
        if (pair.size() != 2 || !hasSide(answer, 0, pair.get(0)) || !hasSide(answer, 1, pair.get(1)) && !extra.contains(pair.get(1))
                || hasSide(pairs, 0, pair.get(0)) || hasSide(pairs, 1, pair.get(1))) throw badRequest();
        Verdict v = new Verdict();
        for (JsonNode one : answer) {
            if (!one.path(0).asText().equals(pair.get(0)) || !one.path(1).asText().equals(pair.get(1))) continue;
            pairs.addArray().add(pair.get(0)).add(pair.get(1));
            v.solved = pairs.size() == answer.size();
            return v;
        }
        v.bad.add(pair.get(0)).add(pair.get(1));
        return v;
    }

    private static boolean hasSide(JsonNode pairs, int side, String id) {
        for (JsonNode one : pairs) if (one.path(side).asText().equals(id)) return true;
        return false;
    }

    /** 一次一类,按类的顺序;只回第一条分错的。剩最后两类时,这一类对了另一类也就对了。 */
    private static Verdict sorting(JsonNode answer, ObjectNode done, JsonNode payload) {
        JsonNode right = answer.get("placement");
        JsonNode cats = answer.get("cats");
        ObjectNode placement = (ObjectNode) done.get("placement");
        ObjectNode finished = (ObjectNode) done.get("cats");
        int round = finished.size();
        Set<String> left = new LinkedHashSet<>();
        right.fieldNames().forEachRemaining(id -> { if (!placement.has(id)) left.add(id); });
        String cat = cats.path(round).asText();
        List<String> rows = ids(payload.get("rows"));
        List<String> in = ids(payload.get("in"));
        if (!payload.path("cat").isTextual() || !payload.get("cat").asText().equals(cat)
                || rows.size() != left.size() || !new LinkedHashSet<>(rows).equals(left) || !left.containsAll(in)) throw badRequest();
        Verdict v = new Verdict();
        for (String id : rows) {
            if (right.get(id).asText().equals(cat) != in.contains(id)) { v.bad.add(id); return v; }
        }
        for (String id : in) placement.put(id, cat);
        finished.put(cat, 1);
        v.solved = round == cats.size() - 2;
        if (v.solved) {
            String last = cats.get(round + 1).asText();
            for (String id : rows) if (!placement.has(id)) placement.put(id, last);
            finished.put(last, 1);
        }
        return v;
    }

    /** 回每一条接不上的缝,用缝下面那一条。填了大词的,answer 是 {order, word}。 */
    private static Verdict order(JsonNode whole, ObjectNode done, JsonNode payload) {
        JsonNode answer = whole.isArray() ? whole : whole.path("order");
        List<String> order = ids(payload.get("order"));
        List<String> right = ids(answer);
        if (order.size() != right.size() || !new LinkedHashSet<>(order).equals(new LinkedHashSet<>(right))) throw badRequest();
        Verdict v = new Verdict();
        for (int i = 1; i < order.size(); i++) {
            if (right.indexOf(order.get(i)) != right.indexOf(order.get(i - 1)) + 1) v.bad.add(order.get(i));
        }
        if (!v.bad.isEmpty()) {
            if (!whole.has("word")) return v;
            v.peek = NODES.objectNode();
            v.peek.set("text", whole.get("word"));
            ObjectNode at = v.peek.putObject("at").put(order.get(0), right.indexOf(order.get(0)));
            for (JsonNode one : v.bad) at.put(one.asText(), right.indexOf(one.asText()));
            return v;
        }
        ArrayNode kept = done.putArray("order");
        for (String id : order) kept.add(id);
        v.solved = true;
        return v;
    }

    /** 回错在第几个字,从 0 数。 */
    private static Verdict spell(String answer, ObjectNode done, JsonNode payload) {
        int[] want = answer.codePoints().toArray();
        int[] got = payload.path("text").isTextual() ? payload.get("text").asText().codePoints().toArray() : new int[0];
        if (got.length == 0 || got.length != want.length) throw badRequest();
        Verdict v = new Verdict();
        for (int i = 0; i < got.length; i++) if (got[i] != want[i]) v.bad.add(i);
        if (!v.bad.isEmpty()) return v;
        done.put("text", payload.get("text").asText());
        v.solved = true;
        return v;
    }

    /** 一串 id;不是数组、里面不是文字,都不能交。 */
    private static List<String> ids(JsonNode list) {
        if (list == null || !list.isArray()) throw badRequest();
        List<String> out = new ArrayList<>();
        for (JsonNode one : list) {
            if (!one.isTextual()) throw badRequest();
            out.add(one.asText());
        }
        return out;
    }

    static Refusal badRequest() { return new Refusal("DR_BAD_REQUEST", "这一步没认出来，再试一次"); }
}
