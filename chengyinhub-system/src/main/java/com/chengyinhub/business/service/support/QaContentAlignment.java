package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 选项问答(qa PICK)的「提示 / 揭晓」与题目对齐(r17-L01,c3-P0-1:76/100 站的提示和揭晓答的是另一道题)。
 *
 * <p>根因:模板列 {@code hint1 / hint2 / answer_reveal} 与高级配置 {@code qa + hintLadder} 是两套来源,
 * 内容改写只改了后者。发布时以高级配置为准派生前者,两处永远一致:
 * <ul>
 *   <li>{@code hint1 / hint2} = hintLadder 里按 level 排序的第 1 / 第 2 个 TEXT 级(去掉「提示一：」这类前缀);
 *       阶梯只有 1 个 TEXT 级时 {@code hint2} 派生为空串 —— 旧的 hint2 一定是另一道题的,宁缺勿错;</li>
 *   <li>{@code answerReveal} = 正确选项文案(多选按作者顺序用「；」连接)。</li>
 * </ul>
 * 没有 qa PICK、不判对错、或阶梯里没有 TEXT 级的部分返回 null,调用方保留模板原值。
 *
 * <p>同一个类还给出发布试检查用的「正确项位置」lint:按服务端实际下发顺序
 * ({@link AdvancedGamePublicProjection#qaDisplayOrder})统计,同一主题里正确项落在同一格超过 60% 即提示。
 */
public final class QaContentAlignment {

    /** 同一格占比上限(不含):超过即提示。 */
    public static final double MAX_SAME_POSITION_SHARE = 0.6;
    /** 少于这么多道单选题不统计:两道题必有 50%,一道必是 100%,没有意义。 */
    public static final int MIN_QUESTIONS_FOR_POSITION_LINT = 3;

    /**
     * 只有这 20 条官方城市路线在发布时派生提示 / 揭晓(r17-L01 自检:审阅意见「派生对所有作者的路线都生效」)。
     * 其它作者的模板列是作者本人写的,发布时原样冻结,不被高级配置覆盖。名单 = docs/handoff/official-20-topics-snapshot.json。
     */
    public static final Set<Long> OFFICIAL_ROUTE_TOPIC_IDS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
            9913001L, 9913101L, 9913201L, 9913301L, 9913401L, 9913501L, 9913601L, 9913701L, 9913801L, 9913901L,
            9914001L, 9914101L, 9914201L, 9914301L, 9914401L, 9914501L, 9914601L, 9914701L, 9914801L, 9915101L)));

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern HINT_PREFIX = Pattern.compile("^\\s*提示\\s*[一二三四五1-5]\\s*[：:]\\s*");

    private QaContentAlignment() {
    }

    /** 派生结果:字段为 null 表示「这一项派生不出来,保留原值」。 */
    public static final class Derived {
        private final String hint1;
        private final String hint2;
        private final String answerReveal;

        Derived(String hint1, String hint2, String answerReveal) {
            this.hint1 = hint1;
            this.hint2 = hint2;
            this.answerReveal = answerReveal;
        }

        public String hint1() { return hint1; }
        public String hint2() { return hint2; }
        public String answerReveal() { return answerReveal; }
    }

    /** 只对 20 条官方路线派生;其它主题(含 topicId 为 null)一律返回 null,调用方保留模板原值。 */
    public static Derived deriveForTopic(Long topicId, String advancedConfigJson) {
        if (topicId == null || !OFFICIAL_ROUTE_TOPIC_IDS.contains(topicId)) return null;
        return derive(advancedConfigJson);
    }

    /** 由模板私有高级配置派生;坏 JSON / 没有可派生内容返回 null。 */
    public static Derived derive(String advancedConfigJson) {
        if (advancedConfigJson == null || advancedConfigJson.trim().isEmpty()) return null;
        JsonNode root;
        try {
            root = JSON.readTree(advancedConfigJson);
        } catch (Exception unreadable) {
            return null;
        }
        return derive(root);
    }

    public static Derived derive(JsonNode root) {
        if (root == null || !root.isObject()) return null;
        JsonNode qa = root.path("qa");
        if (!qa.path("enabled").asBoolean(false) || !"PICK".equals(qa.path("mode").asText(""))
                || !qa.path("judge").asBoolean(true)) return null;
        List<String> correct = new ArrayList<>();
        for (JsonNode option : qa.path("options")) {
            String label = option.path("label").asText("").trim();
            if (option.path("correct").asBoolean(false) && !label.isEmpty()) correct.add(label);
        }
        String reveal = correct.isEmpty() ? null : String.join("；", correct);

        List<JsonNode> texts = new ArrayList<>();
        for (JsonNode level : root.path("hintLadder")) {
            if (!"TEXT".equals(level.path("type").asText(""))) continue;
            if (stripPrefix(level.path("payload").asText("")).isEmpty()) continue;
            texts.add(level);
        }
        texts.sort((a, b) -> Integer.compare(a.path("level").asInt(Integer.MAX_VALUE), b.path("level").asInt(Integer.MAX_VALUE)));
        String hint1 = texts.isEmpty() ? null : stripPrefix(texts.get(0).path("payload").asText(""));
        String hint2 = texts.isEmpty() ? null : texts.size() > 1 ? stripPrefix(texts.get(1).path("payload").asText("")) : "";
        if (reveal == null && hint1 == null) return null;
        return new Derived(hint1, hint2, reveal);
    }

    static String stripPrefix(String payload) {
        return payload == null ? "" : HINT_PREFIX.matcher(payload).replaceFirst("").trim();
    }

    /**
     * 正确项展示位置 lint。入参是同一主题各站的高级配置根(可含 null / 非问答站,自动跳过)。
     *
     * @return 超标时给一句人话(第几个选项占了几道里的几道);不超标或题数不足返回 null
     */
    public static String positionSkew(List<JsonNode> advancedConfigRoots) {
        List<Integer> positions = new ArrayList<>();
        for (JsonNode root : advancedConfigRoots) {
            Integer position = displayedCorrectPosition(root == null ? null : root.path("qa"));
            if (position != null) positions.add(position);
        }
        if (positions.size() < MIN_QUESTIONS_FOR_POSITION_LINT) return null;
        int[] counts = new int[16];
        int worst = 0;
        for (int position : positions) {
            if (position < counts.length && ++counts[position] > counts[worst]) worst = position;
        }
        if (counts[worst] <= MAX_SAME_POSITION_SHARE * positions.size()) return null;
        return "选项问答的正确答案有 " + counts[worst] + "/" + positions.size() + " 道落在第 " + (worst + 1)
                + " 个位置(上限 60%),玩家容易摸出规律;请调整选项文案或题干";
    }

    /** 单选判对错的 PICK 题,正确项在服务端下发顺序里的下标(从 0 起);其它题返回 null。 */
    public static Integer displayedCorrectPosition(JsonNode qa) {
        if (qa == null || !qa.path("enabled").asBoolean(false) || !"PICK".equals(qa.path("mode").asText(""))
                || !qa.path("judge").asBoolean(true) || qa.path("multi").asBoolean(false)) return null;
        List<JsonNode> shown = AdvancedGamePublicProjection.qaDisplayOrder(qa);
        for (int index = 0; index < shown.size(); index++) {
            if (shown.get(index).path("correct").asBoolean(false)) return index;
        }
        return null;
    }
}
