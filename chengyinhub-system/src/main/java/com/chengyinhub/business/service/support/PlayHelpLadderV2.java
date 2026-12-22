package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.PuzzleScorePolicy;
import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * r17 #10 提示梯 v2 的纯策略(无 IO):
 * <ul>
 *   <li>固定四级:去哪看(WHERE)→ 怎么做(HOW)→ 部分答案(PARTIAL,LETTER/DIGIT)→ 答案(ANSWER);</li>
 *   <li>每级一个方面分类 {@code topic}:人物 PERSON / 地点 PLACE / 动机 MOTIVE / 操作 ACTION;</li>
 *   <li>{@code hintReadyAfter{wrong:2, idleSec:90}}:到了就让入口脉动,但从不自动打开;</li>
 *   <li>每到一站送一次免费提示(本站第一层首次解锁不收费、不占整局免费次数);</li>
 *   <li>「找不到地方」(方向,免费)与「解不出」(提示,有代价)分开:方向不走提示阶梯,不扣分不扣积分。</li>
 * </ul>
 * 旧阶梯(未声明 {@code hintLadderVersion:2})照常可用:kind 按类型推导,保存闸不强制四级。
 */
public final class PlayHelpLadderV2 {
    public static final String KIND_WHERE = "WHERE";
    public static final String KIND_HOW = "HOW";
    public static final String KIND_PARTIAL = "PARTIAL";
    public static final String KIND_ANSWER = "ANSWER";
    public static final List<String> KINDS = List.of(KIND_WHERE, KIND_HOW, KIND_PARTIAL, KIND_ANSWER);
    public static final Set<String> TOPICS = Set.of("PERSON", "PLACE", "MOTIVE", "ACTION");
    /** 根层声明:{@code hintLadderVersion: 2} 时保存闸要求固定四级。 */
    public static final String VERSION_FIELD = "hintLadderVersion";
    public static final String FREE_REASON_ARRIVAL = "ARRIVAL";
    public static final int READY_WRONG = 2;
    public static final int READY_IDLE_SEC = 90;

    private PlayHelpLadderV2() {
    }

    /** 本层的级别:作者显式写的 {@code kind} 优先;否则按类型与位置推导。SKIP 没有级别。 */
    public static String kindOf(JsonNode entry, int textPosition) {
        String explicit = entry == null ? "" : entry.path("kind").asText("").trim().toUpperCase(Locale.ROOT);
        if (KINDS.contains(explicit)) return explicit;
        String type = entry == null ? "" : entry.path("type").asText("").trim().toUpperCase(Locale.ROOT);
        switch (type) {
            case PlayHelpUsagePolicy.TYPE_LETTER:
            case PlayHelpUsagePolicy.TYPE_DIGIT:
            case PlayHelpUsagePolicy.TYPE_POOL_TRIM:
                return KIND_PARTIAL;
            case PlayHelpUsagePolicy.TYPE_ANSWER:
                return KIND_ANSWER;
            case PlayHelpUsagePolicy.TYPE_LOCATION:
                return KIND_WHERE;
            case PlayHelpUsagePolicy.TYPE_TEXT:
            case PlayHelpUsagePolicy.TYPE_IMAGE:
                return textPosition <= 0 ? KIND_WHERE : KIND_HOW;
            default:
                return null;
        }
    }

    /** 本层方面分类;没写或写错返回 {@code null}(不猜)。 */
    public static String topicOf(JsonNode entry) {
        String topic = entry == null ? "" : entry.path("topic").asText("").trim().toUpperCase(Locale.ROOT);
        return TOPICS.contains(topic) ? topic : null;
    }

    /** 阶梯里第一层非跳过提示的层号;没有返回 -1。「到站送一次」就落在这一层上(逐级解锁保证它最先被用)。 */
    public static int firstHintLevel(JsonNode ladder) {
        int first = -1;
        if (ladder == null || !ladder.isArray()) return first;
        for (JsonNode entry : ladder) {
            String type = entry.path("type").asText("").trim().toUpperCase(Locale.ROOT);
            if (PlayHelpUsagePolicy.TYPE_SKIP.equals(type)) continue;
            int level = entry.path("level").asInt(0);
            if (level > 0 && (first < 0 || level < first)) first = level;
        }
        return first;
    }

    /**
     * 本层首次解锁是否享受「到站送一次」:是本站第一层提示、尚未解锁过。已解锁的重看沿用原事实,
     * 不改代价(否则同一层前后代价不同会撞上既有代价指纹)。
     *
     * <p>r17 R3A:只送线索({@link #giftable});第一层就是答案或部分答案的阶梯没有免费层,后面的层也不顺延。
     */
    public static boolean arrivalFree(JsonNode ladder, int level, Set<Integer> unlocked) {
        if (level <= 0 || level != firstHintLevel(ladder) || unlocked != null && unlocked.contains(level)) return false;
        for (JsonNode entry : ladder) if (entry.path("level").asInt(0) == level) return giftable(entry);
        return false;
    }

    /** 能不能白送:类型必须是文字 / 图片 / 位置线索,且作者没把它标成部分答案或答案级。 */
    private static boolean giftable(JsonNode entry) {
        String type = entry.path("type").asText("").trim().toUpperCase(Locale.ROOT);
        if (!PlayHelpUsagePolicy.TYPE_TEXT.equals(type) && !PlayHelpUsagePolicy.TYPE_IMAGE.equals(type)
                && !PlayHelpUsagePolicy.TYPE_LOCATION.equals(type)) return false;
        String kind = kindOf(entry, 0);
        return !KIND_PARTIAL.equals(kind) && !KIND_ANSWER.equals(kind);
    }

    /**
     * 给服务端层视图补上 kind / topic / 到站免费 / ANSWER 门槛。不改 usable / reason 判定。
     *
     * @param answerGate   ANSWER 级门槛;{@code null} = 不加门槛
     * @param arrivalOffer 本局有没有「到站送一次」(只有带计分版本号的局有,见 {@link RunScoringVersion})
     */
    public static List<PlayHelpUsagePolicy.LevelView> annotate(List<PlayHelpUsagePolicy.LevelView> views,
            JsonNode ladder, Set<Integer> unlocked, AnswerGate answerGate, boolean arrivalOffer) {
        if (views == null || views.isEmpty()) return views;
        Map<Integer, JsonNode> entries = new LinkedHashMap<>();
        Map<Integer, Integer> textPositions = new LinkedHashMap<>();
        if (ladder != null && ladder.isArray()) {
            int text = 0;
            for (JsonNode entry : ladder) {
                int level = entry.path("level").asInt(0);
                entries.put(level, entry);
                String type = entry.path("type").asText("").trim().toUpperCase(Locale.ROOT);
                if (PlayHelpUsagePolicy.TYPE_TEXT.equals(type) || PlayHelpUsagePolicy.TYPE_IMAGE.equals(type)) {
                    textPositions.put(level, text++);
                }
            }
        }
        List<PlayHelpUsagePolicy.LevelView> out = new ArrayList<>(views.size());
        for (PlayHelpUsagePolicy.LevelView v : views) {
            if (v == null) { out.add(null); continue; }
            JsonNode entry = entries.get(v.level());
            String kind = kindOf(entry, textPositions.getOrDefault(v.level(), 0));
            String topic = topicOf(entry);
            boolean free = v.free();
            int cost = v.costPoints();
            String freeReason = v.freeReason();
            if (arrivalOffer && v.usable() && !v.unlocked() && arrivalFree(ladder, v.level(), unlocked)) {
                free = true;
                cost = 0;
                freeReason = FREE_REASON_ARRIVAL;
            }
            Boolean locked = v.locked();
            Integer unlockIn = v.unlockInSec();
            if (answerGate != null && PlayHelpUsagePolicy.TYPE_ANSWER.equals(v.type()) && !v.unlocked()) {
                locked = !answerGate.unlocked();
                unlockIn = answerGate.unlocked() ? Integer.valueOf(0) : answerGate.unlockInSec();
            }
            String lockText = Boolean.TRUE.equals(locked)
                    ? "先试一次" + (unlockIn != null && unlockIn > 0 ? "或 " + unlockIn + " 秒后" : "") : null;
            out.add(new PlayHelpUsagePolicy.LevelView(v.level(), v.type(), v.usable(), v.unlocked(), free,
                    cost, v.freeQuota(), v.reason(), v.hintChallenge(), kind, topic, freeReason, locked, unlockIn,
                    tag(kind, topic), lockText));
        }
        return out;
    }

    /**
     * ANSWER 级门槛:先作答过 1 次,或到站满 90 秒。到站时间未知时只认作答次数,{@code unlockInSec = null}
     * (客户端写「先试一次」,不显示倒计时,不把未知当 0)。
     */
    public record AnswerGate(boolean unlocked, Integer unlockInSec, int attempts) {
        public static AnswerGate of(int attempts, Long arrivedAtMillis, long nowMillis) {
            long since = arrivedAtMillis == null ? -1L : Math.max(0L, (nowMillis - arrivedAtMillis) / 1000L);
            boolean open = PuzzleScorePolicy.answerHintUnlocked(attempts, since);
            Integer wait = open ? Integer.valueOf(0)
                    : since < 0 ? null : Integer.valueOf(PuzzleScorePolicy.answerHintUnlockInSec(attempts, since));
            return new AnswerGate(open, wait, Math.max(0, attempts));
        }

        /** 下发面:{@code {unlocked, unlockInSec?, minAttempts, idleSec, confirmText}}。 */
        public Map<String, Object> view() {
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("unlocked", unlocked);
            if (unlockInSec != null) view.put("unlockInSec", unlockInSec);
            view.put("minAttempts", PuzzleScorePolicy.ANSWER_UNLOCK_ATTEMPTS);
            view.put("idleSec", PuzzleScorePolicy.ANSWER_UNLOCK_IDLE_SEC);
            view.put("confirmText", "这一站记 0 分");
            return view;
        }
    }

    /**
     * {@code hintReadyAfter}:答错满 {@code wrong} 次或到站满 {@code idleSec} 秒时 {@code ready=true}。
     * 客户端只让入口脉动,从不自动打开面板。作者可在节点配置写 {@code hintReadyAfter:{wrong,idleSec}} 覆盖。
     */
    public static Map<String, Object> hintReady(JsonNode override, int wrongCount, Long arrivedAtMillis, long nowMillis) {
        int wrong = READY_WRONG;
        int idle = READY_IDLE_SEC;
        if (override != null && override.isObject()) {
            if (override.path("wrong").canConvertToInt() && override.path("wrong").asInt() > 0) wrong = override.path("wrong").asInt();
            if (override.path("idleSec").canConvertToInt() && override.path("idleSec").asInt() > 0) idle = override.path("idleSec").asInt();
        }
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("wrong", wrong);
        view.put("idleSec", idle);
        view.put("wrongCount", Math.max(0, wrongCount));
        boolean ready = wrongCount >= wrong;
        if (arrivedAtMillis != null) {
            long since = Math.max(0L, (nowMillis - arrivedAtMillis) / 1000L);
            view.put("sinceArrivalSec", since);
            ready = ready || since >= idle;
        }
        view.put("ready", ready);
        view.put("autoOpen", false);
        return view;
    }

    /**
     * 「找不到地方」入口(方向):免费,不走提示阶梯、不扣分、不扣积分。只告诉客户端有没有坐标可导航。
     */
    public static Map<String, Object> direction(boolean located) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("available", located);
        view.put("free", true);
        return view;
    }

    /**
     * {@code hintLadderVersion:2} 的保存闸:恰好四级非跳过提示,依次为 WHERE、HOW、PARTIAL(LETTER/DIGIT)、ANSWER,
     * 每级都写了合法 {@code topic}。可以另带一层 SKIP(不计入四级)。
     *
     * @return 问题描述;空表 = 通过
     */
    public static List<String> problems(JsonNode ladder) {
        List<String> problems = new ArrayList<>();
        if (ladder == null || !ladder.isArray()) {
            problems.add("提示梯 v2 须配置 hintLadder");
            return problems;
        }
        List<JsonNode> hints = new ArrayList<>();
        for (JsonNode entry : ladder) {
            String type = entry.path("type").asText("").trim().toUpperCase(Locale.ROOT);
            if (!PlayHelpUsagePolicy.TYPE_SKIP.equals(type)) hints.add(entry);
        }
        hints.sort((a, b) -> Integer.compare(a.path("level").asInt(0), b.path("level").asInt(0)));
        if (hints.size() != KINDS.size()) {
            problems.add("提示梯 v2 固定四级：去哪看、怎么做、部分答案、答案");
            return problems;
        }
        int text = 0;
        for (int i = 0; i < hints.size(); i++) {
            JsonNode entry = hints.get(i);
            String type = entry.path("type").asText("").trim().toUpperCase(Locale.ROOT);
            boolean textual = PlayHelpUsagePolicy.TYPE_TEXT.equals(type) || PlayHelpUsagePolicy.TYPE_IMAGE.equals(type);
            String kind = kindOf(entry, textual ? text : 0);
            if (textual) text++;
            String expected = KINDS.get(i);
            if (!expected.equals(kind)) problems.add("第 " + (i + 1) + " 级应为 " + label(expected));
            if (KIND_PARTIAL.equals(expected) && !PlayHelpUsagePolicy.TYPE_LETTER.equals(type)
                    && !PlayHelpUsagePolicy.TYPE_DIGIT.equals(type)) {
                problems.add("部分答案只能是首字（LETTER）或一个数字（DIGIT）");
            }
            if (KIND_ANSWER.equals(expected) && !PlayHelpUsagePolicy.TYPE_ANSWER.equals(type)) {
                problems.add("第 4 级须为答案（ANSWER）");
            }
            if (topicOf(entry) == null) problems.add("第 " + (i + 1) + " 级缺少分类（人物/地点/动机/操作）");
        }
        return problems;
    }

    /** 提示层标签「去哪看 · 地点」;没有级别也没有分类时为 {@code null}。 */
    public static String tag(String kind, String topic) {
        String k = kind == null ? null : label(kind);
        String t = topic == null ? null : topicLabel(topic);
        if (k == null && t == null) return null;
        if (k == null) return t;
        return t == null ? k : k + " · " + t;
    }

    static String topicLabel(String topic) {
        switch (topic) {
            case "PERSON": return "人物";
            case "PLACE": return "地点";
            case "MOTIVE": return "动机";
            case "ACTION": return "操作";
            default: return null;
        }
    }

    static String label(String kind) {
        switch (kind) {
            case KIND_WHERE: return "去哪看";
            case KIND_HOW: return "怎么做";
            case KIND_PARTIAL: return "部分答案";
            case KIND_ANSWER: return "答案";
            default: return kind;
        }
    }
}
