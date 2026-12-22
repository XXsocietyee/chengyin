package com.chengyinhub.business.service.support.reactive;

import com.chengyinhub.business.service.support.StoryVocabulary;
import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * 发布门 lint(作者端「台词表」的同一套规则,客户端 reactive-lint.js 是镜像):
 * <ul>
 *   <li>{@code MISSING_FALLBACK}(error):用到的每个 concept×channel 都要有一条无条件、全主题、不限次、无冷却的兜底;</li>
 *   <li>{@code SHADOWED}(error):被更高优先级、条件是其子集、且总能说的规则挡住,永远轮不到;</li>
 *   <li>{@code ANSWER_LEAK}(error):台词里出现了某站的答案(结算后的 RUN_END / SHARE 除外;KIT_PASS 只豁免本站);</li>
 *   <li>{@code UNKNOWN_FACT}(error):条件读了不存在的事实(保存闸也会拦,这里给作者端同一句话);</li>
 *   <li>{@code CLIENT_EFFECT}(error):客户端能反复触发的触发点写了效果(保存闸也会拦,这里挡住早先存下的);</li>
 *   <li>{@code BUBBLE_TRUNCATED}(warn):companion 出口超过气泡显示长度。</li>
 * </ul>
 */
public final class ReactiveLint {
    private ReactiveLint() {}

    public static final String MISSING_FALLBACK = "MISSING_FALLBACK";
    public static final String SHADOWED = "SHADOWED";
    public static final String ANSWER_LEAK = "ANSWER_LEAK";
    public static final String UNKNOWN_FACT = "UNKNOWN_FACT";
    public static final String BUBBLE_TRUNCATED = "BUBBLE_TRUNCATED";
    public static final String CLIENT_EFFECT = "CLIENT_EFFECT";

    public static final class Issue {
        private final String level;
        private final String code;
        private final String ruleId;
        private final String message;

        Issue(String level, String code, String ruleId, String message) {
            this.level = level; this.code = code; this.ruleId = ruleId; this.message = message;
        }
        public String getLevel() { return level; }
        public String getCode() { return code; }
        public String getRuleId() { return ruleId; }
        public String getMessage() { return message; }
        public boolean isError() { return "error".equals(level); }
        @Override public String toString() { return level + " " + code + (ruleId == null ? "" : " [" + ruleId + "]") + " " + message; }
    }

    /**
     * @param answersByNode 各站答案原文(答案、别名、正确选项文字);不知道就传空表
     */
    public static List<Issue> lint(JsonNode storyOrReactive, Map<Long, Set<String>> answersByNode) {
        JsonNode rules = ReactiveLineEngine.rules(storyOrReactive);
        List<Issue> issues = new ArrayList<Issue>();
        if (rules.size() == 0) return issues;
        Map<String, Boolean> slots = new LinkedHashMap<String, Boolean>();
        for (JsonNode rule : rules) {
            String slot = slot(rule);
            boolean fallback = isFallback(rule);
            slots.merge(slot, fallback, (a, b) -> a || b);
        }
        for (Map.Entry<String, Boolean> slot : slots.entrySet()) {
            if (!slot.getValue()) {
                issues.add(new Issue("error", MISSING_FALLBACK, null,
                        slot.getKey() + " 缺少兜底规则(无条件、全主题、不限次、无冷却)"));
            }
        }
        for (JsonNode rule : rules) {
            String id = rule.path("id").asText();
            unknownFacts(rule.path("criteria"), id, issues);
            if (ReactiveRulesValidator.hasClientEffects(rule)) {
                issues.add(new Issue("error", CLIENT_EFFECT, id, ReactiveRulesValidator.CLIENT_EFFECT_MESSAGE));
            }
            for (JsonNode other : rules) {
                if (other == rule || !slot(other).equals(slot(rule))) continue;
                if (shadows(other, rule)) {
                    issues.add(new Issue("error", SHADOWED, id, "永远轮不到:被规则 " + other.path("id").asText()
                            + " 挡住(优先级更高、条件更少且总能说)"));
                    break;
                }
            }
            leaks(rule, answersByNode == null ? Collections.<Long, Set<String>>emptyMap() : answersByNode, issues);
            if (ReactiveVocabulary.CH_COMPANION.equals(rule.path("channel").asText())) {
                for (JsonNode line : rule.path("lines")) {
                    String text = line.path("text").asText("");
                    if (text.codePointCount(0, text.length()) > ReactiveVocabulary.COMPANION_BUBBLE_CHARS) {
                        issues.add(new Issue("warn", BUBBLE_TRUNCATED, id, "台词 " + line.path("id").asText()
                                + " 超过 " + ReactiveVocabulary.COMPANION_BUBBLE_CHARS + " 字,途中气泡会截断"));
                    }
                }
            }
        }
        return issues;
    }

    public static List<Issue> errors(List<Issue> issues) {
        List<Issue> out = new ArrayList<Issue>();
        for (Issue issue : issues) if (issue.isError()) out.add(issue);
        return out;
    }

    static String slot(JsonNode rule) {
        return rule.path("concept").asText() + "/" + rule.path("channel").asText();
    }

    /** 总能说:不限次、无冷却。 */
    static boolean alwaysAvailable(JsonNode rule) {
        return ReactiveVocabulary.ONCE_NONE.equals(rule.path("once").asText(ReactiveVocabulary.ONCE_NONE))
                && rule.path("cooldownSec").asInt(0) == 0;
    }

    static boolean isFallback(JsonNode rule) {
        JsonNode criteria = rule.path("criteria");
        boolean empty = !criteria.isArray() || criteria.size() == 0;
        return empty && !rule.has("nodeId") && alwaysAvailable(rule);
    }

    /** S 挡住 R:S 总能说、作用域覆盖 R、S 的顶层条件是 R 顶层条件的子集、且 S 排名严格更高。 */
    static boolean shadows(JsonNode s, JsonNode r) {
        if (!alwaysAvailable(s)) return false;
        if (s.has("nodeId") && (!r.has("nodeId") || s.path("nodeId").asLong() != r.path("nodeId").asLong())) return false;
        if (!topLevel(r.path("criteria")).containsAll(topLevel(s.path("criteria")))) return false;
        return ReactiveLineEngine.compare(ReactiveLineEngine.rank(s), ReactiveLineEngine.rank(r)) > 0;
    }

    private static Set<String> topLevel(JsonNode criteria) {
        Set<String> out = new LinkedHashSet<String>();
        if (criteria.isArray()) for (JsonNode item : criteria) out.add(item.toString());
        return out;
    }

    private static void unknownFacts(JsonNode criteria, String ruleId, List<Issue> issues) {
        if (criteria == null || criteria.isMissingNode() || criteria.isNull()) return;
        if (criteria.isArray()) {
            for (JsonNode item : criteria) unknownFacts(item, ruleId, issues);
            return;
        }
        String op = criteria.path("op").asText("");
        if (StoryVocabulary.AND.equals(op) || StoryVocabulary.OR.equals(op)) { unknownFacts(criteria.path("conditions"), ruleId, issues); return; }
        if (StoryVocabulary.NOT.equals(op)) { unknownFacts(criteria.path("condition"), ruleId, issues); return; }
        if ("HAS_TAG".equals(op)) {
            String tag = criteria.path("value").asText("");
            if (!ReactiveVocabulary.AUTHOR_TAG.matcher(tag).matches() && !ReactiveVocabulary.FACT_TAGS.contains(tag)) {
                issues.add(new Issue("error", UNKNOWN_FACT, ruleId, "未知标签:" + tag));
            }
            return;
        }
        if (criteria.has("var")) {
            String var = criteria.path("var").asText("");
            if (!ReactiveVocabulary.FACT_VAR.matcher(var).matches() || !ReactiveVocabulary.knownComputedVar(var)) {
                issues.add(new Issue("error", UNKNOWN_FACT, ruleId, "未知事实:" + var));
            }
        }
    }

    private static void leaks(JsonNode rule, Map<Long, Set<String>> answersByNode, List<Issue> issues) {
        String concept = rule.path("concept").asText();
        if (ReactiveVocabulary.POST_RUN_CONCEPTS.contains(concept)) return;
        Long own = rule.has("nodeId") ? rule.path("nodeId").asLong() : null;
        for (JsonNode line : rule.path("lines")) {
            String text = normalize(line.path("text").asText(""));
            for (Map.Entry<Long, Set<String>> node : answersByNode.entrySet()) {
                if (ReactiveVocabulary.KIT_PASS.equals(concept) && own != null && own.equals(node.getKey())) continue;
                for (String answer : node.getValue()) {
                    String a = normalize(answer);
                    if (a.length() >= 2 && text.contains(a)) {
                        issues.add(new Issue("error", ANSWER_LEAK, rule.path("id").asText(), "台词 "
                                + line.path("id").asText() + " 含有节点 " + node.getKey() + " 的答案"));
                        return;
                    }
                }
            }
        }
    }

    static String normalize(String raw) {
        StringBuilder out = new StringBuilder();
        for (char c : raw.toLowerCase(Locale.ROOT).toCharArray()) if (Character.isLetterOrDigit(c)) out.append(c);
        return out.toString();
    }

    /**
     * 从一份块配置(advancedConfigJson)里收答案原文:任何名为 answer / answers / aliases / answerKey /
     * correctAnswer 的字段;以及 options[] 里 correct=true 的 text/label。只用于 lint,不外传。
     */
    public static Set<String> answersOf(JsonNode blockConfig) {
        Set<String> out = new LinkedHashSet<String>();
        collectAnswers(blockConfig, out, 0);
        return out;
    }

    private static void collectAnswers(JsonNode node, Set<String> out, int depth) {
        if (node == null || depth > 6) return;
        if (node.isArray()) { for (JsonNode child : node) collectAnswers(child, out, depth + 1); return; }
        if (!node.isObject()) return;
        if (node.path("correct").asBoolean(false) || node.path("isCorrect").asBoolean(false)) {
            for (String field : new String[] { "text", "label", "title" }) addText(node.get(field), out);
        }
        java.util.Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
        while (fields.hasNext()) {
            Map.Entry<String, JsonNode> field = fields.next();
            String name = field.getKey();
            if ("answer".equals(name) || "answers".equals(name) || "aliases".equals(name)
                    || "answerKey".equals(name) || "correctAnswer".equals(name)) {
                addText(field.getValue(), out);
            } else {
                collectAnswers(field.getValue(), out, depth + 1);
            }
        }
    }

    private static void addText(JsonNode value, Set<String> out) {
        if (value == null) return;
        if (value.isTextual() && !value.asText().trim().isEmpty()) out.add(value.asText().trim());
        else if (value.isArray()) for (JsonNode item : value) addText(item, out);
    }
}
