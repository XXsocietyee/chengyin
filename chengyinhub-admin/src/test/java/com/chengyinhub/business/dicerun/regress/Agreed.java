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
 * added = 多出来的字段(原来有的不算);shuffled = 数组里还是那几行、只换了先后;order = 只是顺序不同;cleared = 原来有值,现在是 null(字段还在)。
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
        return withoutPair(step, golden, now)[1];
    }

    String[] withoutPair(String step, String golden, String now) {
        int a = Difference.body(golden), b = Difference.body(now);
        List<JsonNode> rules = new ArrayList<>();
        for (JsonNode r : list) {
            if ((!r.has("theme") || r.path("theme").asText().equals(theme)) && (!r.has("step") || step.matches(r.path("step").asText()))) rules.add(r);
        }
        String[] out = stripPair(rules, "$", golden.substring(a), now.substring(b));
        return out == null ? new String[] { golden, now }
                : new String[] { golden.substring(0, a) + out[0], now.substring(0, b) + out[1] };
    }

    private static String[] stripPair(List<JsonNode> rules, String at, String golden, String now) {
        if (golden.equals(now)) return null;
        try {
            JsonNode was = EXACT.readTree(golden), is = EXACT.readTree(now);
            boolean bytesWas = !EXACT.writeValueAsString(was).equals(golden);
            boolean bytesNow = !EXACT.writeValueAsString(is).equals(now);
            if (bytesNow && !text(is, true).equals(now)) return null;
            return walk(rules, at, was, is) ? new String[] { text(was, bytesWas), text(is, bytesNow) } : null;
        } catch (Exception notJson) { return null; }
    }

    private static String strip(List<JsonNode> rules, String at, String golden, String now) {
        String[] pair = stripPair(rules, at, golden, now);
        return pair == null ? null : pair[1];
    }

    private static String text(JsonNode node, boolean bytes) throws Exception {
        return bytes ? new String(EXACT.writeValueAsBytes(node), StandardCharsets.UTF_8) : EXACT.writeValueAsString(node);
    }

    private static boolean walk(List<JsonNode> rules, String at, JsonNode was, JsonNode is) {
        boolean changed = false;
        if (was.isObject() && is.isObject()) {
            ObjectNode old = (ObjectNode) was;
            ObjectNode now = (ObjectNode) is;
            List<String> oldNames = new ArrayList<>();
            old.fieldNames().forEachRemaining(oldNames::add);
            for (String k : oldNames) {
                String path = at + "." + k;
                if (now.get(k) == null && rules.stream().anyMatch(r -> fits(r, "removed", path))) {
                    old.remove(k);
                    changed = true;
                }
            }
            List<String> names = new ArrayList<>();
            now.fieldNames().forEachRemaining(names::add);
            for (String k : names) {
                String path = at + "." + k;
                JsonNode x = old.get(k), y = now.get(k);
                if (x == null) {
                    if (rules.stream().anyMatch(r -> fits(r, "added", path) && holds(r.path("only"), now) && holds(r.path("value"), y))) { now.remove(k); changed = true; }
                } else if (y.isNull() && !x.isNull() && rules.stream().anyMatch(r -> fits(r, "cleared", path))) { now.set(k, x); changed = true;
                } else if (!x.equals(y) && rules.stream().anyMatch(r -> fits(r, "replaced", path) && holds(r.path("from"), x) && holds(r.path("value"), y))) { now.set(k, x); changed = true;
                } else if (y.isTextual() && x.isTextual() && y.asText().startsWith("{")) {
                    String[] inner = stripPair(rules, path, x.asText(), y.asText());
                    if (inner != null) { old.put(k, inner[0]); now.put(k, inner[1]); changed = true; }
                } else changed |= walk(rules, path, x, y);
            }
            if (rules.stream().anyMatch(r -> fits(r, "order", at)) && old.equals(now)) {
                now.removeAll();
                now.setAll(old);
                changed = true;
            }
        } else if (was.isArray() && is.isArray()) {
            ArrayNode old = (ArrayNode) was;
            ArrayNode now = (ArrayNode) is;
            if (!old.equals(now) && sameRows(old, now) && rules.stream().anyMatch(r -> fits(r, "shuffled", at))) {
                now.removeAll();
                now.addAll(old);
                return true;
            }
            List<Long> droppedIds = new ArrayList<>();
            for (int i = now.size() - 1; i >= 0; i--) {
                JsonNode row = now.get(i);
                if (row.isObject() && rules.stream().anyMatch(r -> fits(r, "addedRow", at) && holds(r.path("only"), row) && holdsPrefix(r.path("prefix"), row))) {
                    JsonNode id = row.get("id");
                    if (id != null && id.isTextual() && id.asText().matches("[1-9][0-9]*")) {
                        droppedIds.add(Long.parseLong(id.asText()));
                    }
                    now.remove(i);
                    changed = true;
                }
            }
            if (!droppedIds.isEmpty() && old.size() == now.size()) {
                for (int i = 0; i < now.size(); i++) {
                    if (old.get(i).isObject() && now.get(i).isObject()) {
                        JsonNode oldId = old.get(i).get("id");
                        JsonNode nowId = now.get(i).get("id");
                        if (oldId != null && nowId != null && oldId.isTextual() && nowId.isTextual()
                                && oldId.asText().matches("[1-9][0-9]*") && nowId.asText().matches("[1-9][0-9]*")) {
                            long n = Long.parseLong(nowId.asText());
                            long o = Long.parseLong(oldId.asText());
                            long before = droppedIds.stream().filter(d -> d < n).count();
                            if (n - before == o) {
                                ((ObjectNode) now.get(i)).put("id", oldId.asText());
                            }
                        }
                    }
                }
            }
            for (int i = 0; i < Math.min(old.size(), now.size()); i++) {
                String path = at + "[*]";
                if (now.get(i).isTextual() && old.get(i).isTextual() && now.get(i).asText().startsWith("{")) {
                    String[] inner = stripPair(rules, path, old.get(i).asText(), now.get(i).asText());
                    if (inner != null) { old.set(i, old.textNode(inner[0])); now.set(i, now.textNode(inner[1])); changed = true; }
                } else changed |= walk(rules, path, old.get(i), now.get(i));
            }
        }
        return changed;
    }

    /** 一行不多、一行不少、每行一个字不差,只是先后不同。 */
    private static boolean sameRows(ArrayNode was, ArrayNode is) {
        if (was.size() != is.size()) return false;
        List<JsonNode> left = new ArrayList<>();
        is.forEach(left::add);
        for (JsonNode row : was) if (!left.remove(row)) return false;
        return true;
    }

    private static boolean fits(JsonNode rule, String kind, String path) {
        String want = rule.path("path").asText();
        return kind.equals(rule.path("kind").asText()) && (want.startsWith("$") ? path.equals(want) : path.endsWith(want));
    }

    private static boolean holds(JsonNode want, JsonNode row) {
        if (want == null || want.isMissingNode()) return true;
        if (!want.isObject()) return want.equals(row);
        for (Map.Entry<String, JsonNode> e : want.properties()) if (!e.getValue().equals(row.get(e.getKey()))) return false;
        return true;
    }

    private static boolean holdsPrefix(JsonNode want, JsonNode row) {
        for (Map.Entry<String, JsonNode> e : want.properties()) {
            JsonNode actual = row.get(e.getKey());
            if (actual == null || !actual.isTextual() || !actual.asText().startsWith(e.getValue().asText())) return false;
        }
        return true;
    }
}
