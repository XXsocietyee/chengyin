package com.chengyinhub.business.service.support.reactive;

import com.chengyinhub.business.service.support.StoryVocabulary;
import com.fasterxml.jackson.databind.JsonNode;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

/**
 * 保存闸:{@code journeyStory.reactive} 的形状校验(fail-closed,一条不对整段拒)。
 *
 * <p>条件叶子沿用剧情条件的写法:比较类 {op, var, value};HAS_TAG {op, value};NODE_COMPLETED {op, nodeId};
 * 组合 / 新词汇(AND / OR / NOT / VISIT_COUNT / ENV_IN …)交给 {@link StoryVocabulary#validateCondition}。
 * var 必须落在 {@link ReactiveVocabulary#FACT_VAR} 的命名空间里;event./member./world./memory. 只认固定名单。
 * 效果只允许写 counter./relation.(SET/INC)与 tag.*(ADD_TAG):反应层只决定「怎么说」,不发奖、不改判定。
 */
public final class ReactiveRulesValidator {
    private ReactiveRulesValidator() {}

    private static final Set<String> COMPARE = new HashSet<String>(java.util.Arrays.asList("EQ", "NE", "GT", "GTE", "LT", "LTE"));

    /** @param nodeIds 本主题节点;null = 不核对归属(试检查) */
    public static void validate(JsonNode reactive, Set<Long> nodeIds) {
        if (reactive == null || reactive.isNull()) return;
        if (!reactive.isObject()) throw fail("reactive", "必须是对象");
        fields(reactive, "reactive", set("version", "rules"));
        if (reactive.path("version").asInt(-1) != ReactiveVocabulary.VERSION) throw fail("reactive.version", "只支持 1");
        JsonNode rules = reactive.get("rules");
        if (rules == null || !rules.isArray()) throw fail("reactive.rules", "必须是数组");
        if (rules.size() > ReactiveVocabulary.MAX_RULES) throw fail("reactive.rules", "最多 " + ReactiveVocabulary.MAX_RULES + " 条");
        Set<String> ids = new HashSet<String>();
        Map<String, Integer> perSlot = new HashMap<String, Integer>();
        for (int i = 0; i < rules.size(); i++) {
            String path = "reactive.rules[" + i + "]";
            JsonNode rule = rules.get(i);
            if (rule == null || !rule.isObject()) throw fail(path, "必须是对象");
            fields(rule, path, ReactiveVocabulary.RULE_FIELDS);
            String id = id(rule, "id", path);
            if (!ids.add(id)) throw fail(path + ".id", "规则 id 重复：" + id);
            String concept = rule.path("concept").asText("");
            if (!ReactiveVocabulary.CONCEPTS.contains(concept)) throw fail(path + ".concept", "不支持的触发点：" + concept);
            String channel = rule.path("channel").asText("");
            if (!ReactiveVocabulary.CHANNELS.contains(channel)) throw fail(path + ".channel", "不支持的出口：" + channel);
            String slot = concept + "/" + channel;
            int count = perSlot.merge(slot, 1, Integer::sum);
            if (count > ReactiveVocabulary.MAX_RULES_PER_SLOT) throw fail(path, slot + " 最多 " + ReactiveVocabulary.MAX_RULES_PER_SLOT + " 条");
            optionalText(rule, "speaker", ReactiveVocabulary.MAX_SPEAKER, path);
            optionalText(rule, "note", ReactiveVocabulary.MAX_NOTE, path);
            if (rule.has("nodeId")) {
                JsonNode node = rule.get("nodeId");
                if (!node.canConvertToLong() || !node.isIntegralNumber() || node.asLong() <= 0) throw fail(path + ".nodeId", "必须是正整数");
                if (nodeIds != null && !nodeIds.contains(node.asLong())) throw fail(path + ".nodeId", "不是本主题的节点：" + node.asLong());
            }
            optionalInt(rule, "priority", 0, ReactiveVocabulary.MAX_PRIORITY, path);
            optionalInt(rule, "weight", 1, ReactiveVocabulary.MAX_WEIGHT, path);
            optionalInt(rule, "cooldownSec", 0, ReactiveVocabulary.MAX_COOLDOWN_SEC, path);
            if (rule.has("once") && !ReactiveVocabulary.ONCE.contains(rule.path("once").asText(""))) {
                throw fail(path + ".once", "只能是 NONE、RUN 或 MEMBER");
            }
            validateCriteria(rule.get("criteria"), path + ".criteria", nodeIds);
            validateLines(rule.get("lines"), path + ".lines");
            validateEffects(rule.get("effects"), path + ".effects");
            if (hasClientEffects(rule)) throw fail(path + ".effects", CLIENT_EFFECT_MESSAGE);
        }
    }

    static final String CLIENT_EFFECT_MESSAGE = "只有答对、答错、要提示这三个触发点能带效果；到站、途中等触发点玩家可以反复触发";

    /** 客户端能反复触发的规则写了效果(保存闸与发布门共用)。 */
    static boolean hasClientEffects(JsonNode rule) {
        return rule.path("effects").size() > 0
                && !ReactiveVocabulary.EFFECT_CONCEPTS.contains(rule.path("concept").asText(""));
    }

    static void validateCriteria(JsonNode criteria, String path, Set<Long> nodeIds) {
        if (criteria == null || criteria.isNull()) return;
        if (!criteria.isArray()) throw fail(path, "必须是条件数组");
        if (criteria.size() > ReactiveVocabulary.MAX_CRITERIA) throw fail(path, "最多 " + ReactiveVocabulary.MAX_CRITERIA + " 条");
        for (int i = 0; i < criteria.size(); i++) leaf(criteria.get(i), path + "[" + i + "]", nodeIds);
    }

    private static void leaf(JsonNode condition, String path, Set<Long> nodeIds) {
        if (condition == null || !condition.isObject()) throw fail(path, "必须是条件对象");
        String op = condition.path("op").asText("");
        if (StoryVocabulary.isCondition(op)) {
            StoryVocabulary.validateCondition(condition, path, nodeIds, (childPath, child) -> leaf(child, childPath, nodeIds));
            return;
        }
        if ("HAS_TAG".equals(op)) {
            fields(condition, path, set("op", "value"));
            String tag = condition.path("value").asText("");
            if (!ReactiveVocabulary.AUTHOR_TAG.matcher(tag).matches() && !ReactiveVocabulary.FACT_TAGS.contains(tag)) {
                throw fail(path, "未知标签：" + tag);
            }
            return;
        }
        if ("NODE_COMPLETED".equals(op)) {
            fields(condition, path, set("op", "nodeId"));
            JsonNode node = condition.get("nodeId");
            if (node == null || !node.isIntegralNumber() || node.asLong() <= 0) throw fail(path, "nodeId 必须是正整数");
            if (nodeIds != null && !nodeIds.contains(node.asLong())) throw fail(path, "不是本主题的节点：" + node.asLong());
            return;
        }
        if (COMPARE.contains(op)) {
            fields(condition, path, set("op", "var", "value"));
            String var = condition.path("var").asText("");
            if (!ReactiveVocabulary.FACT_VAR.matcher(var).matches()) throw fail(path, "未知事实：" + var);
            if (!ReactiveVocabulary.knownComputedVar(var)) throw fail(path, "未知事实：" + var);
            if (var.contains(ReactiveVocabulary.NODE_PLACEHOLDER) && !var.startsWith("sys.")) {
                throw fail(path, "{node} 占位只能用在 sys.* 事实里");
            }
            JsonNode value = condition.get("value");
            if (value == null || !value.isNumber()) throw fail(path, "value 必须是数字");
            return;
        }
        throw fail(path, "op 不支持：" + op);
    }

    private static void validateLines(JsonNode lines, String path) {
        if (lines == null || !lines.isArray() || lines.size() < 1 || lines.size() > ReactiveVocabulary.MAX_LINES) {
            throw fail(path, "须为 1 至 " + ReactiveVocabulary.MAX_LINES + " 句");
        }
        Set<String> ids = new HashSet<String>();
        for (int i = 0; i < lines.size(); i++) {
            String linePath = path + "[" + i + "]";
            JsonNode line = lines.get(i);
            if (line == null || !line.isObject()) throw fail(linePath, "必须是对象");
            fields(line, linePath, ReactiveVocabulary.LINE_FIELDS);
            String id = id(line, "id", linePath);
            if (!ids.add(id)) throw fail(linePath + ".id", "台词 id 重复：" + id);
            JsonNode text = line.get("text");
            if (text == null || !text.isTextual() || text.asText().trim().isEmpty()) throw fail(linePath + ".text", "不能为空");
            if (text.asText().codePointCount(0, text.asText().length()) > ReactiveVocabulary.MAX_LINE_TEXT) {
                throw fail(linePath + ".text", "不能超过 " + ReactiveVocabulary.MAX_LINE_TEXT + " 字");
            }
            optionalInt(line, "weight", 1, ReactiveVocabulary.MAX_WEIGHT, linePath);
            optionalText(line, "voice", ReactiveVocabulary.MAX_VOICE, linePath);
        }
    }

    private static void validateEffects(JsonNode effects, String path) {
        if (effects == null || effects.isNull()) return;
        if (!effects.isArray() || effects.size() > ReactiveVocabulary.MAX_EFFECTS) {
            throw fail(path, "须为至多 " + ReactiveVocabulary.MAX_EFFECTS + " 条的数组");
        }
        for (int i = 0; i < effects.size(); i++) {
            String effectPath = path + "[" + i + "]";
            JsonNode effect = effects.get(i);
            if (effect == null || !effect.isObject()) throw fail(effectPath, "必须是对象");
            String op = effect.path("op").asText("");
            if ("ADD_TAG".equals(op)) {
                fields(effect, effectPath, set("op", "value"));
                if (!effect.path("value").asText("").matches("^tag\\.[a-z][a-z0-9_]{0,47}$")) throw fail(effectPath, "只能加 tag.* 标签");
                continue;
            }
            if ("SET".equals(op) || "INC".equals(op)) {
                fields(effect, effectPath, set("op", "var", "value"));
                if (!effect.path("var").asText("").matches("^(counter|relation)\\.[a-z][a-z0-9_]{0,47}$")) {
                    throw fail(effectPath, "只能写 counter.* 或 relation.*");
                }
                JsonNode value = effect.get("value");
                if (value == null || !value.isIntegralNumber() || Math.abs(value.asLong()) > 99) throw fail(effectPath, "value 须为 -99 至 99 的整数");
                continue;
            }
            throw fail(effectPath, "反应式规则只支持 SET、INC、ADD_TAG 效果");
        }
    }

    private static String id(JsonNode node, String field, String path) {
        String value = node.path(field).asText("");
        if (!node.path(field).isTextual() || !ReactiveVocabulary.ID.matcher(value).matches()) {
            throw fail(path + "." + field, "须为 1 至 32 位字母、数字、下划线或连字符");
        }
        return value;
    }

    private static void optionalText(JsonNode node, String field, int max, String path) {
        if (!node.has(field) || node.get(field).isNull()) return;
        JsonNode value = node.get(field);
        if (!value.isTextual() || value.asText().codePointCount(0, value.asText().length()) > max) {
            throw fail(path + "." + field, "须为不超过 " + max + " 字的文字");
        }
    }

    private static void optionalInt(JsonNode node, String field, int min, int max, String path) {
        if (!node.has(field) || node.get(field).isNull()) return;
        JsonNode value = node.get(field);
        if (!value.isIntegralNumber() || value.asLong() < min || value.asLong() > max) {
            throw fail(path + "." + field, "须为 " + min + " 至 " + max + " 的整数");
        }
    }

    private static void fields(JsonNode node, String path, Set<String> allowed) {
        Iterator<String> names = node.fieldNames();
        while (names.hasNext()) {
            String name = names.next();
            if (!allowed.contains(name)) throw fail(path, "不支持的字段：" + name);
        }
    }

    private static Set<String> set(String... values) { return new HashSet<String>(java.util.Arrays.asList(values)); }

    private static IllegalArgumentException fail(String path, String message) {
        return new IllegalArgumentException("反应式台词 " + path + " " + message);
    }
}
