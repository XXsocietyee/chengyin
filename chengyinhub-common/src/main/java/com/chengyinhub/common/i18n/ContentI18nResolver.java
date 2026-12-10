package com.chengyinhub.common.i18n;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * 内容多语言（cms_* 表的 {@code i18n} 列）纯解析：不碰库、不碰请求。
 *
 * <p>列格式：{@code {"en": {"name": "...", "advanced_config_json": {...}}, "zhHash": {"name": "1a2b3c4d"}}}。
 * <ul>
 *   <li>键 = 列名（snake_case）；文本列给字符串，JSON 列给与原 JSON 同形的「只含文字」覆盖层。</li>
 *   <li>{@code zhHash}：翻译时那一版中文的 {@link #hash8}。中文后来改了、对不上 ⇒ 该字段回退中文（不显示过期英文）。</li>
 *   <li>JSON 覆盖层只替换「原值也是字符串」的叶子；判题 / 标识用的键（答案、字池、id、code、条件、效果…）永不覆盖，
 *       所以英文只影响展示，服务端判定与路线状态不变。</li>
 *   <li>对象数组按 id / key / code / level 对齐（玩家侧投影会过滤块，下标会错位），没有这些键才按下标。</li>
 * </ul>
 */
public final class ContentI18nResolver
{
    public static final String EN = "en";
    public static final String ZH = "zh";

    /** 服务端判题或当标识用的 JSON 键：覆盖层里出现也不生效。 */
    public static final Set<String> PROTECTED_KEYS = Set.of("answer", "answers", "answerText", "acceptedAnswers",
            "pool", "format", "correct", "correctAnswer", "id", "code", "key", "op", "value", "when", "effects",
            "nextStepId", "type", "mode", "url", "voice", "avatar", "image", "corkboardImage", "relationKey",
            "tag", "tags", "chapterId", "nodeId", "level");

    /** 文本列里服务端判题用的列：永不覆盖。 */
    public static final Set<String> PROTECTED_COLUMNS = Set.of("question_answer", "correct_answer");

    private static final String[] MATCH_KEYS = { "id", "key", "code", "level" };

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private ContentI18nResolver()
    {
    }

    /** 一行内容在某语言下的覆盖：列名 → 覆盖值（文本 / JSON 覆盖层），以及翻译时的中文指纹。 */
    public static final class Overlay
    {
        private final Map<String, JsonNode> fields;
        private final Map<String, String> zhHash;

        Overlay(Map<String, JsonNode> fields, Map<String, String> zhHash)
        {
            this.fields = fields;
            this.zhHash = zhHash;
        }

        public Map<String, JsonNode> fields()
        {
            return fields;
        }

        public boolean isEmpty()
        {
            return fields.isEmpty();
        }

        /**
         * 文本列的译文；该列没有译文、或中文已改过（指纹不符）返回 null。
         *
         * @param column 列名
         * @param currentZh 当前中文值（用于过期判断）
         */
        public String text(String column, String currentZh)
        {
            if (PROTECTED_COLUMNS.contains(column)) return null;
            JsonNode v = fields.get(column);
            if (v == null || !v.isTextual() || v.asText().isEmpty()) return null;
            String expected = zhHash.get(column);
            if (expected != null && currentZh != null && !expected.equalsIgnoreCase(hash8(currentZh))) return null;
            if (expected != null && currentZh == null) return null;
            return v.asText();
        }

        /** JSON 列的覆盖层（对象或数组）；没有返回 null。 */
        public JsonNode json(String column)
        {
            JsonNode v = fields.get(column);
            return v != null && (v.isObject() || v.isArray()) ? v : null;
        }
    }

    private static final Overlay EMPTY = new Overlay(Collections.emptyMap(), Collections.emptyMap());

    /**
     * 解析 i18n 列。lang 不是英文、列为空或坏 JSON ⇒ 空覆盖（调用方保持中文）。
     */
    public static Overlay parse(String i18nJson, String lang)
    {
        if (!EN.equals(lang) || i18nJson == null || i18nJson.isBlank()) return EMPTY;
        JsonNode root;
        try
        {
            root = MAPPER.readTree(i18nJson);
        }
        catch (Exception e)
        {
            return EMPTY;
        }
        if (root == null || !root.isObject() || !root.path(lang).isObject()) return EMPTY;
        Map<String, JsonNode> fields = new LinkedHashMap<>();
        Iterator<Map.Entry<String, JsonNode>> it = root.path(lang).fields();
        while (it.hasNext())
        {
            Map.Entry<String, JsonNode> e = it.next();
            fields.put(e.getKey(), e.getValue());
        }
        Map<String, String> hashes = new HashMap<>();
        JsonNode h = root.path("zhHash");
        if (h.isObject())
        {
            Iterator<Map.Entry<String, JsonNode>> hi = h.fields();
            while (hi.hasNext())
            {
                Map.Entry<String, JsonNode> e = hi.next();
                if (e.getValue().isTextual()) hashes.put(e.getKey(), e.getValue().asText());
            }
        }
        return new Overlay(fields, hashes);
    }

    /**
     * 把覆盖层合进原 JSON 文本，返回新文本；原文不是 JSON 或没有覆盖时原样返回。
     */
    public static String mergeJsonText(String sourceJson, JsonNode overlay)
    {
        if (sourceJson == null || sourceJson.isBlank() || overlay == null) return sourceJson;
        try
        {
            JsonNode src = MAPPER.readTree(sourceJson);
            if (src == null || !(src.isObject() || src.isArray())) return sourceJson;
            return MAPPER.writeValueAsString(merge(src.deepCopy(), overlay));
        }
        catch (Exception e)
        {
            return sourceJson;
        }
    }

    /**
     * 结构化合并：返回合并后的节点（可能就是传入的 source 被原地修改）。只替换原值为字符串的叶子。
     */
    public static JsonNode merge(JsonNode source, JsonNode overlay)
    {
        if (source == null || overlay == null) return source;
        if (source.isObject() && overlay.isObject())
        {
            ObjectNode target = (ObjectNode) source;
            Iterator<Map.Entry<String, JsonNode>> it = overlay.fields();
            while (it.hasNext())
            {
                Map.Entry<String, JsonNode> e = it.next();
                String k = e.getKey();
                if (PROTECTED_KEYS.contains(k)) continue;
                JsonNode cur = target.get(k);
                if (cur == null) continue;
                if (cur.isTextual())
                {
                    if (e.getValue().isTextual() && !e.getValue().asText().isEmpty()) target.put(k, e.getValue().asText());
                }
                else if (cur.isContainerNode())
                {
                    target.set(k, merge(cur, e.getValue()));
                }
            }
            return target;
        }
        if (source.isArray() && overlay.isArray())
        {
            ArrayNode target = (ArrayNode) source;
            for (int i = 0; i < overlay.size(); i++)
            {
                JsonNode ov = overlay.get(i);
                if (ov == null || ov.isNull()) continue;
                int idx = matchIndex(target, ov, i);
                if (idx < 0) continue;
                JsonNode cur = target.get(idx);
                if (cur.isTextual())
                {
                    if (ov.isTextual() && !ov.asText().isEmpty()) target.set(idx, MAPPER.getNodeFactory().textNode(ov.asText()));
                }
                else if (cur.isContainerNode())
                {
                    target.set(idx, merge(cur, ov));
                }
            }
            return target;
        }
        return source;
    }

    private static int matchIndex(ArrayNode target, JsonNode ov, int fallback)
    {
        if (ov.isObject())
        {
            for (String mk : MATCH_KEYS)
            {
                JsonNode want = ov.get(mk);
                if (want == null || want.isNull() || want.isContainerNode()) continue;
                for (int j = 0; j < target.size(); j++)
                {
                    JsonNode have = target.get(j).get(mk);
                    if (have != null && have.asText().equals(want.asText())) return j;
                }
                // 覆盖层带了对齐键却找不到：该块在玩家侧被过滤掉了，不要按下标错贴到别的块上。
                return -1;
            }
        }
        return fallback < target.size() ? fallback : -1;
    }

    /** 中文指纹：UTF-8 的 SHA-1 前 8 位十六进制（与 scripts/i18n/build_content_en_sql.py 同口径）。 */
    public static String hash8(String text)
    {
        try
        {
            byte[] d = MessageDigest.getInstance("SHA-1").digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 4; i++) sb.append(String.format("%02x", d[i]));
            return sb.toString();
        }
        catch (NoSuchAlgorithmException e)
        {
            throw new IllegalStateException(e);
        }
    }

    /** snake_case 列名 → Java 属性名。 */
    public static String camel(String column)
    {
        StringBuilder sb = new StringBuilder();
        boolean up = false;
        for (char c : column.toCharArray())
        {
            if (c == '_') { up = true; continue; }
            sb.append(up ? Character.toUpperCase(c) : c);
            up = false;
        }
        return sb.toString();
    }
}
