package com.chengyinhub.business.dicerun.regress;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 「同意的变化」清单 agreed.json:合同写明要变的那几处,比以前先从现在这份里扣掉,别的地方照旧一个字节都不许动。
 * added = 多出来的字段(原来有的不算);order = 只是顺序不同;cleared = 原来有值,现在是 null(字段还在)。
 */
final class Agreed {

    /** 小数照原样留着(0.00 不变成 0.0),这样读进来再写出去还是同一段字。 */
    private static final ObjectMapper EXACT = new ObjectMapper().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
            .setNodeFactory(JsonNodeFactory.withExactBigDecimals(true));

    private final JsonNode list;

    private final String theme;

    Agreed(JsonNode list, String theme) { this.list = list; this.theme = theme; }

    /** 扣掉以后的那段字;没有可扣的,或者这段字读进来写不回原样,就原样还回去照常比。 */
    String without(String step, String golden, String now) {
        int a = Difference.body(golden), b = Difference.body(now);
        List<JsonNode> rules = new ArrayList<>();
        for (JsonNode r : list) {
            if ((!r.has("theme") || r.path("theme").asText().equals(theme)) && (!r.has("step") || step.matches(r.path("step").asText()))) rules.add(r);
        }
        String out = strip(rules, "$", golden.substring(a), now.substring(b));
        return out == null ? now : now.substring(0, b) + out;
    }

    private static String strip(List<JsonNode> rules, String at, String golden, String now) {
        if (golden.equals(now)) return null;
        try {
            JsonNode was = EXACT.readTree(golden), is = EXACT.readTree(now);
            // 接口按字节写(表情写成 反斜杠 uD83D 这样),库里的按字写:哪一种写得回原样就用哪一种
            boolean bytes = !EXACT.writeValueAsString(is).equals(now);
            if (bytes && !text(is, true).equals(now)) return null;
            return walk(rules, at, was, is) ? text(is, bytes) : null;
        } catch (Exception notJson) { return null; }
    }

    private static String text(JsonNode node, boolean bytes) throws Exception {
        return bytes ? new String(EXACT.writeValueAsBytes(node), StandardCharsets.UTF_8) : EXACT.writeValueAsString(node);
    }

    private static boolean walk(List<JsonNode> rules, String at, JsonNode was, JsonNode is) {
        boolean changed = false;
        if (was.isObject() && is.isObject()) {
            ObjectNode now = (ObjectNode) is;
            List<String> names = new ArrayList<>();
            now.fieldNames().forEachRemaining(names::add);
            for (String k : names) {
                String path = at + "." + k;
                JsonNode x = was.get(k), y = now.get(k);
                if (x == null) {
                    if (rules.stream().anyMatch(r -> fits(r, "added", path) && holds(r.path("only"), now) && holds(r.path("value"), y))) { now.remove(k); changed = true; }
                } else if (y.isNull() && !x.isNull() && rules.stream().anyMatch(r -> fits(r, "cleared", path))) { now.set(k, x); changed = true;
                } else if (y.isTextual() && x.isTextual() && y.asText().startsWith("{")) {
                    String inner = strip(rules, path, x.asText(), y.asText());
                    if (inner != null) { now.put(k, inner); changed = true; }
                } else changed |= walk(rules, path, x, y);
            }
            if (rules.stream().anyMatch(r -> fits(r, "order", at)) && was.equals(now)) {
                now.removeAll();
                now.setAll((ObjectNode) was);
                changed = true;
            }
        } else if (was.isArray() && is.isArray()) {
            ArrayNode now = (ArrayNode) is;
            for (int i = 0; i < Math.min(was.size(), now.size()); i++) {
                String path = at + "[*]";
                if (now.get(i).isTextual() && was.get(i).isTextual() && now.get(i).asText().startsWith("{")) {
                    String inner = strip(rules, path, was.get(i).asText(), now.get(i).asText());
                    if (inner != null) { now.set(i, now.textNode(inner)); changed = true; }
                } else changed |= walk(rules, path, was.get(i), now.get(i));
            }
        }
        return changed;
    }

    private static boolean fits(JsonNode rule, String kind, String path) {
        String want = rule.path("path").asText();
        return kind.equals(rule.path("kind").asText()) && (want.startsWith("$") ? path.equals(want) : path.endsWith(want));
    }

    private static boolean holds(JsonNode want, JsonNode row) {
        for (Map.Entry<String, JsonNode> e : want.properties()) if (!e.getValue().equals(row.get(e.getKey()))) return false;
        return true;
    }
}
