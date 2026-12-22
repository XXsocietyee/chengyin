package com.chengyinhub.business.service.support.reactive;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 作者端「台词表」的服务端实现(L13):CSV 导入 / 导出、表格行投影、检查。
 *
 * <p>放在服务端而不是小程序里:一是小程序包体棘轮只剩几 KB;二是检查与发布门用的是同一个 {@link ReactiveLint}
 * 与 {@link ReactiveRulesValidator},作者看到的问题与发布时拦下的问题一字不差,没有第二份实现可以漂移。
 * 纯计算,不查库、不写库。
 *
 * <p>CSV 一行一句台词,同一个规则 id 的多行合成一条规则。条件 / 效果用一格短语写:
 * <pre>
 *   条件:  event.mistakes&gt;=2 &amp; has tag.met_li &amp; not has member.first &amp; env weather=rain|snow &amp; done 501
 *   效果:  counter.help+=1; relation.laozhang=1; tag tag.heard
 * </pre>
 * 短语表达不了的组合(OR / 嵌套 NOT)整格写成 {@code json:[...]}。
 */
public final class ReactiveLinesTable {
    private ReactiveLinesTable() {}

    private static final ObjectMapper JSON = new ObjectMapper();
    public static final String[] COLUMNS = { "id", "concept", "channel", "speaker", "nodeId", "priority", "once",
            "cooldownSec", "weight", "conditions", "effects", "lineId", "text", "lineWeight", "voice", "note" };
    public static final int MAX_CSV_CHARS = 64 * 1024;
    private static final String[][] OPS = { { ">=", "GTE" }, { "<=", "LTE" }, { "!=", "NE" }, { ">", "GT" }, { "<", "LT" }, { "=", "EQ" } };
    private static final Map<String, String> CONCEPT_LABEL = labels("ARRIVE", "到站", "NAV_PROGRESS", "途中", "KIT_PASS", "答对",
            "KIT_FAIL", "答错", "HINT_REQUEST", "要提示", "IDLE", "发呆", "RUN_END", "结束", "RETURN_HOME", "回到主题页", "SHARE", "分享");
    private static final Map<String, String> CHANNEL_LABEL = labels("npc", "NPC", "companion", "陪伴", "hint", "提示",
            "wrongReply", "答错回复", "finale", "终章", "share", "分享文案");

    /** 中文标签(作者端显示);未登记的原样返回。 */
    public static String conceptLabel(String concept) { return CONCEPT_LABEL.getOrDefault(concept, concept); }
    public static String channelLabel(String channel) { return CHANNEL_LABEL.getOrDefault(channel, channel); }

    // ---------------- CSV ----------------

    public static List<List<String>> parseCsv(String text) {
        List<List<String>> rows = new ArrayList<List<String>>();
        List<String> row = new ArrayList<String>();
        StringBuilder field = new StringBuilder();
        boolean quoted = false;
        String src = text == null ? "" : (text.startsWith("\uFEFF") ? text.substring(1) : text);
        for (int i = 0; i < src.length(); i++) {
            char c = src.charAt(i);
            if (quoted) {
                if (c == '"' && i + 1 < src.length() && src.charAt(i + 1) == '"') { field.append('"'); i++; }
                else if (c == '"') quoted = false;
                else field.append(c);
            } else if (c == '"') quoted = true;
            else if (c == ',') { row.add(field.toString()); field.setLength(0); }
            else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < src.length() && src.charAt(i + 1) == '\n') i++;
                row.add(field.toString()); field.setLength(0);
                if (row.stream().anyMatch(s -> !s.isEmpty())) rows.add(row);
                row = new ArrayList<String>();
            } else field.append(c);
        }
        row.add(field.toString());
        if (row.stream().anyMatch(s -> !s.isEmpty())) rows.add(row);
        return rows;
    }

    private static String cell(JsonNode value) {
        if (value == null || value.isNull() || value.isMissingNode()) return "";
        return cell(value.isTextual() ? value.asText() : value.toString());
    }

    private static String cell(String s) {
        if (s == null) return "";
        return s.matches("(?s).*[\",\n\r].*") ? "\"" + s.replace("\"", "\"\"") + "\"" : s;
    }

    /** reactive{} → CSV(带 BOM,Excel / WPS 直接认中文)。 */
    public static String toCsv(JsonNode reactive) {
        StringBuilder out = new StringBuilder("\uFEFF").append(String.join(",", COLUMNS)).append('\n');
        for (JsonNode rule : ReactiveLineEngine.rules(reactive)) {
            JsonNode lines = rule.path("lines");
            for (int i = 0; i < lines.size(); i++) {
                JsonNode line = lines.get(i);
                boolean head = i == 0;
                String[] cells = {
                        cell(rule.get("id")), cell(rule.get("concept")), cell(rule.get("channel")), cell(rule.get("speaker")),
                        cell(rule.get("nodeId")), head ? cell(rule.get("priority")) : "", head ? cell(rule.get("once")) : "",
                        head ? cell(rule.get("cooldownSec")) : "", head ? cell(rule.get("weight")) : "",
                        head ? cell(formatConditions(rule.path("criteria"))) : "", head ? cell(formatEffects(rule.path("effects"))) : "",
                        cell(line.get("id")), cell(line.get("text")), cell(line.get("weight")), cell(line.get("voice")),
                        head ? cell(rule.get("note")) : "" };
                out.append(String.join(",", cells)).append('\n');
            }
        }
        return out.toString();
    }

    /** CSV → reactive{}。看不懂就抛 IllegalArgumentException(带行号);形状由 {@link ReactiveRulesValidator} 再查。 */
    public static ObjectNode fromCsv(String text) {
        if (text != null && text.length() > MAX_CSV_CHARS) throw new IllegalArgumentException("表格太大(上限 64K 字)");
        List<List<String>> rows = parseCsv(text);
        ObjectNode reactive = JSON.createObjectNode().put("version", ReactiveVocabulary.VERSION);
        ArrayNode rules = reactive.putArray("rules");
        if (rows.isEmpty()) return reactive;
        Map<String, Integer> idx = new LinkedHashMap<String, Integer>();
        List<String> header = rows.get(0);
        for (String column : COLUMNS) {
            idx.put(column, -1);
            for (int h = 0; h < header.size(); h++) if (header.get(h).trim().equals(column)) { idx.put(column, h); break; }
        }
        for (String required : new String[] { "id", "concept", "channel", "text" }) {
            if (idx.get(required) == null || idx.get(required) < 0) throw new IllegalArgumentException("缺少列:" + required);
        }
        Map<String, ObjectNode> byId = new LinkedHashMap<String, ObjectNode>();
        for (int r = 1; r < rows.size(); r++) {
            List<String> row = rows.get(r);
            int at = r + 1;
            String id = get(row, idx, "id");
            if (id.isEmpty()) throw new IllegalArgumentException("第 " + at + " 行:缺少规则 id");
            ObjectNode rule = byId.get(id);
            if (rule == null) {
                rule = rules.addObject().put("id", id).put("concept", get(row, idx, "concept")).put("channel", get(row, idx, "channel"));
                if (!get(row, idx, "speaker").isEmpty()) rule.put("speaker", get(row, idx, "speaker"));
                Integer nodeId = integer(get(row, idx, "nodeId"), "nodeId", at);
                if (nodeId != null) rule.put("nodeId", nodeId);
                Integer priority = integer(get(row, idx, "priority"), "优先级", at);
                if (priority != null && priority != 0) rule.put("priority", priority);
                String once = get(row, idx, "once");
                if (!once.isEmpty() && !ReactiveVocabulary.ONCE_NONE.equals(once)) rule.put("once", once);
                Integer cooldown = integer(get(row, idx, "cooldownSec"), "冷却秒数", at);
                if (cooldown != null && cooldown != 0) rule.put("cooldownSec", cooldown);
                Integer weight = integer(get(row, idx, "weight"), "权重", at);
                if (weight != null && weight != 1) rule.put("weight", weight);
                try {
                    ArrayNode criteria = parseConditions(get(row, idx, "conditions"));
                    if (criteria.size() > 0) rule.set("criteria", criteria);
                    ArrayNode effects = parseEffects(get(row, idx, "effects"));
                    if (effects.size() > 0) rule.set("effects", effects);
                } catch (IllegalArgumentException e) {
                    throw new IllegalArgumentException("第 " + at + " 行:" + e.getMessage());
                }
                if (!get(row, idx, "note").isEmpty()) rule.put("note", get(row, idx, "note"));
                rule.putArray("lines");
                byId.put(id, rule);
            }
            ArrayNode lines = (ArrayNode) rule.get("lines");
            String lineId = get(row, idx, "lineId");
            ObjectNode line = lines.addObject().put("id", lineId.isEmpty() ? String.valueOf((char) ('a' + lines.size() - 1)) : lineId)
                    .put("text", get(row, idx, "text"));
            Integer lineWeight = integer(get(row, idx, "lineWeight"), "台词权重", at);
            if (lineWeight != null && lineWeight != 1) line.put("weight", lineWeight);
            if (!get(row, idx, "voice").isEmpty()) line.put("voice", get(row, idx, "voice"));
        }
        return reactive;
    }

    private static String get(List<String> row, Map<String, Integer> idx, String column) {
        Integer i = idx.get(column);
        return i == null || i < 0 || i >= row.size() || row.get(i) == null ? "" : row.get(i).trim();
    }

    private static Integer integer(String raw, String label, int at) {
        if (raw.isEmpty()) return null;
        try { return Integer.valueOf(raw); }
        catch (NumberFormatException e) { throw new IllegalArgumentException("第 " + at + " 行:" + label + "必须是整数"); }
    }

    // ---------------- 条件 / 效果短语 ----------------

    private static final Pattern NOT_HAS = Pattern.compile("^not\\s+has\\s+(\\S+)$");
    private static final Pattern HAS = Pattern.compile("^has\\s+(\\S+)$");
    private static final Pattern DONE = Pattern.compile("^done\\s+(\\d+)$");
    private static final Pattern ENV = Pattern.compile("^env\\s+([a-z]+)\\s*=\\s*([a-z0-9_|]+)$");
    private static final Pattern TAG_EFFECT = Pattern.compile("^tag\\s+(\\S+)$");
    private static final Pattern INC_EFFECT = Pattern.compile("^(\\S+?)\\s*\\+=\\s*(-?\\d+)$");
    private static final Pattern SET_EFFECT = Pattern.compile("^(\\S+?)\\s*=\\s*(-?\\d+)$");

    /** 数字按 JSON 自然类型解析(小整数 → int),与作者手写 JSON 逐字节一致;不是数字返回 null。 */
    private static JsonNode number(String raw) {
        try {
            JsonNode n = JSON.readTree(raw.trim());
            return n != null && n.isNumber() ? n : null;
        } catch (Exception notNumber) {
            return null;
        }
    }

    public static ArrayNode parseConditions(String text) {
        String s = text == null ? "" : text.trim();
        if (s.isEmpty()) return JSON.createArrayNode();
        if (s.startsWith("json:")) {
            try {
                JsonNode parsed = JSON.readTree(s.substring(5));
                if (parsed.isArray()) return (ArrayNode) parsed;
            } catch (Exception ignored) { /* fall through */ }
            throw new IllegalArgumentException("json: 后面必须是条件数组");
        }
        ArrayNode out = JSON.createArrayNode();
        for (String raw : s.split("&")) {
            String p = raw.trim();
            Matcher m;
            if ((m = NOT_HAS.matcher(p)).matches()) { out.addObject().put("op", "NOT").putObject("condition").put("op", "HAS_TAG").put("value", m.group(1)); continue; }
            if ((m = HAS.matcher(p)).matches()) { out.addObject().put("op", "HAS_TAG").put("value", m.group(1)); continue; }
            if ((m = DONE.matcher(p)).matches()) { out.addObject().put("op", "NODE_COMPLETED").set("nodeId", number(m.group(1))); continue; }
            if ((m = ENV.matcher(p)).matches()) {
                ArrayNode values = out.addObject().put("op", "ENV_IN").put("key", m.group(1)).putArray("values");
                for (String v : m.group(2).split("\\|")) if (!v.isEmpty()) values.add(v);
                continue;
            }
            boolean matched = false;
            for (String[] op : OPS) {
                int at = p.indexOf(op[0]);
                if (at > 0) {
                    String value = p.substring(at + op[0].length()).trim();
                    JsonNode parsed = number(value);
                    if (parsed == null) throw new IllegalArgumentException("条件「" + p + "」的值必须是数字");
                    out.addObject().put("op", op[1]).put("var", p.substring(0, at).trim()).set("value", parsed);
                    matched = true;
                    break;
                }
            }
            if (!matched) throw new IllegalArgumentException("看不懂的条件:" + p);
        }
        return out;
    }

    public static String formatConditions(JsonNode criteria) {
        if (criteria == null || !criteria.isArray() || criteria.size() == 0) return "";
        List<String> parts = new ArrayList<String>();
        for (JsonNode c : criteria) {
            String part = conditionText(c);
            if (part == null) return "json:" + criteria.toString();
            parts.add(part);
        }
        return String.join(" & ", parts);
    }

    private static String conditionText(JsonNode c) {
        String op = c.path("op").asText("");
        if ("HAS_TAG".equals(op)) return "has " + c.path("value").asText();
        if ("NOT".equals(op) && "HAS_TAG".equals(c.path("condition").path("op").asText())) return "not has " + c.path("condition").path("value").asText();
        if ("NODE_COMPLETED".equals(op)) return "done " + c.path("nodeId").asLong();
        if ("ENV_IN".equals(op)) {
            List<String> values = new ArrayList<String>();
            for (JsonNode v : c.path("values")) values.add(v.asText());
            return "env " + c.path("key").asText() + "=" + String.join("|", values);
        }
        for (String[] sym : OPS) {
            if (sym[1].equals(op) && c.has("var") && c.path("value").isNumber()) return c.path("var").asText() + sym[0] + c.path("value").numberValue();
        }
        return null;
    }

    public static ArrayNode parseEffects(String text) {
        ArrayNode out = JSON.createArrayNode();
        String s = text == null ? "" : text.trim();
        if (s.isEmpty()) return out;
        for (String raw : s.split(";")) {
            String p = raw.trim();
            if (p.isEmpty()) continue;
            Matcher m;
            if ((m = TAG_EFFECT.matcher(p)).matches()) out.addObject().put("op", "ADD_TAG").put("value", m.group(1));
            else if ((m = INC_EFFECT.matcher(p)).matches()) out.addObject().put("op", "INC").put("var", m.group(1)).set("value", number(m.group(2)));
            else if ((m = SET_EFFECT.matcher(p)).matches()) out.addObject().put("op", "SET").put("var", m.group(1)).set("value", number(m.group(2)));
            else throw new IllegalArgumentException("看不懂的效果:" + p);
        }
        return out;
    }

    public static String formatEffects(JsonNode effects) {
        if (effects == null || !effects.isArray() || effects.size() == 0) return "";
        List<String> parts = new ArrayList<String>();
        for (JsonNode e : effects) {
            String op = e.path("op").asText();
            if ("ADD_TAG".equals(op)) parts.add("tag " + e.path("value").asText());
            else if ("INC".equals(op)) parts.add(e.path("var").asText() + "+=" + e.path("value").numberValue());
            else parts.add(e.path("var").asText() + "=" + e.path("value").numberValue());
        }
        return String.join("; ", parts);
    }

    // ---------------- 表格投影 ----------------

    /**
     * 作者端一次拿全:规则(原样回传,导入时就是解析结果)、表格行、检查问题、保存闸问题、导出 CSV。
     * 保存闸问题(shapeError)非空时作者端不让「完成」—— 那样的配置服务端保存时也会拒。
     */
    public static Map<String, Object> view(JsonNode reactive) {
        JsonNode safe = reactive == null || !reactive.isObject() ? JSON.createObjectNode().put("version", 1).set("rules", JSON.createArrayNode()) : reactive;
        String shapeError = "";
        try {
            ReactiveRulesValidator.validate(safe, null);
        } catch (IllegalArgumentException invalid) {
            shapeError = invalid.getMessage();
        }
        List<ReactiveLint.Issue> issues = ReactiveLint.lint(safe, java.util.Collections.<Long, java.util.Set<String>>emptyMap());
        Map<String, String> flags = new LinkedHashMap<String, String>();
        List<Map<String, Object>> issueRows = new ArrayList<Map<String, Object>>();
        int errors = 0;
        for (ReactiveLint.Issue issue : issues) {
            if (issue.isError()) errors++;
            if (issue.getRuleId() != null) flags.merge(issue.getRuleId(), issue.getLevel(), (a, b) -> "error".equals(a) || "error".equals(b) ? "error" : "warn");
            Map<String, Object> row = new LinkedHashMap<String, Object>();
            row.put("level", issue.getLevel());
            row.put("code", issue.getCode());
            row.put("text", (issue.getRuleId() == null ? "" : issue.getRuleId() + " · ") + issue.getMessage());
            issueRows.add(row);
        }
        List<Map<String, Object>> rows = new ArrayList<Map<String, Object>>();
        for (JsonNode rule : ReactiveLineEngine.rules(safe)) {
            Map<String, Object> row = new LinkedHashMap<String, Object>();
            String id = rule.path("id").asText();
            String when = formatConditions(rule.path("criteria"));
            row.put("id", id);
            row.put("slot", conceptLabel(rule.path("concept").asText()) + " · " + channelLabel(rule.path("channel").asText())
                    + " · " + (when.isEmpty() ? "兜底" : when));
            row.put("text", rule.path("lines").path(0).path("text").asText(""));
            row.put("more", Math.max(0, rule.path("lines").size() - 1));
            row.put("flag", flags.getOrDefault(id, ""));
            rows.add(row);
        }
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("reactive", safe);
        out.put("rows", rows);
        out.put("issues", issueRows);
        out.put("errors", errors);
        out.put("shapeError", shapeError);
        out.put("csv", toCsv(safe));
        return out;
    }

    private static Map<String, String> labels(String... pairs) {
        Map<String, String> out = new LinkedHashMap<String, String>();
        for (int i = 0; i + 1 < pairs.length; i += 2) out.put(pairs[i], pairs[i + 1]);
        return java.util.Collections.unmodifiableMap(out);
    }
}
