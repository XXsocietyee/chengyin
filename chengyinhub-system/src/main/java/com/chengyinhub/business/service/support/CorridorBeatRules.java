package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * r17-L10 定位触发语音(#11)与角色台词表(#15)的共用校验口径。
 *
 * <p>corridorBeats 新增的可选字段 nodeId / phase / cooldownSec / minAccuracyM / castId(以及 once、aiVoice 两个布尔)
 * 在节点模板 advanced_config_json 与主题 journey_story_json 两处用同一套规则;老数据不带这些键时行为不变。
 * lines 是 journey_story_json.lines[castId][slot],companionLine 在主题开了 Cast 时优先读它。
 */
public final class CorridorBeatRules {
    public static final int MAX_BEATS = 32;
    public static final Set<String> PHASES = Collections.unmodifiableSet(new HashSet<>(Arrays.asList("enroute", "station", "after")));
    /** 途中进度三档沿用 npc_line_cache 的 explore_*;六档反应只认服务端已下发的事实(见 cast-moments.js) */
    public static final List<String> SLOTS = Collections.unmodifiableList(Arrays.asList(
            "explore_first", "explore_middle", "explore_last", "near", "dwell", "wrong1", "wrong2", "trust", "offroute"));
    public static final int MAX_LINE_CASTS = CastConfigSupport.MAX_CAST;
    public static final int MAX_VARIANTS = 8;
    public static final int MAX_LINE_TEXT = 120;
    private static final String[] TEXT_FIELDS = {"title", "text", "content", "line", "prompt", "fallbackText", "subtitle", "speaker"};
    private static final String[] NUM_FIELDS = {"distanceMeters", "distance", "progress", "triggerMeters", "lat", "lng",
            "radiusM", "bearing", "bearingTolerance", "dwellSec", "progressMin", "nodeId", "cooldownSec", "minAccuracyM"};

    private CorridorBeatRules() { }

    /** 新增字段的取值校验(两处共用);数值字段先保证是数字 */
    public static void validateBeatFields(JsonNode beat) {
        for (String f : NUM_FIELDS) {
            JsonNode v = beat.get(f);
            if (v != null && !v.isNull() && !v.isNumber()) fail("corridorBeats." + f + " 必须是数字");
        }
        JsonNode nodeId = beat.get("nodeId");
        if (nodeId != null && !nodeId.isNull() && (!nodeId.isIntegralNumber() || nodeId.asLong() <= 0)) fail("corridorBeats.nodeId 必须是正整数");
        range(beat, "cooldownSec", 0, 3600);
        range(beat, "minAccuracyM", 5, 500);
        range(beat, "radiusM", 5, 1000);
        JsonNode phase = beat.get("phase");
        if (phase != null && !phase.isNull() && (!phase.isTextual() || !PHASES.contains(phase.asText().trim()))) {
            fail("corridorBeats.phase 只能是 enroute / station / after");
        }
        JsonNode castId = beat.get("castId");
        if (castId != null && !castId.isNull() && (!castId.isTextual() || !CastConfigSupport.CAST_ID.matcher(castId.asText().trim()).matches())) {
            fail("corridorBeats.castId 必须是人物表里的角色 id");
        }
        for (String f : new String[]{"once", "aiVoice"}) {
            JsonNode v = beat.get(f);
            if (v != null && !v.isNull() && !v.isBoolean()) fail("corridorBeats." + f + " 必须是布尔值");
        }
    }

    /** journey_story_json.corridorBeats 全量校验(节点模板那份走 AdvancedGameConfigValidator,口径一致) */
    public static void validateBeats(JsonNode beats) {
        if (beats == null || beats.isNull()) return;
        if (!beats.isArray() || beats.size() > MAX_BEATS) fail("corridorBeats 必须是数组且最多 32 条");
        for (JsonNode beat : beats) {
            if (beat == null || !beat.isObject()) fail("corridorBeats 条目必须是对象");
            for (String f : TEXT_FIELDS) {
                JsonNode v = beat.get(f);
                if (v == null || v.isNull()) continue;
                if (!v.isTextual()) fail("corridorBeats." + f + " 必须是文字");
                if (v.asText().length() > (f.equals("title") || f.equals("speaker") ? 80 : 500)) fail("corridorBeats." + f + " 太长");
            }
            for (String f : new String[]{"audioUrl", "voice"}) media(beat.get(f), "corridorBeats." + f);
            validateBeatFields(beat);
        }
    }

    /** journey_story_json.lines:{ castId: { slot: 文本 | [文本 | {text, audioUrl?, as?, ai?}] } } */
    public static void validateLines(JsonNode lines) {
        if (lines == null || lines.isNull()) return;
        if (!lines.isObject() || lines.size() > MAX_LINE_CASTS) fail("lines 必须是对象且最多 " + MAX_LINE_CASTS + " 个角色");
        Iterator<Map.Entry<String, JsonNode>> casts = lines.fields();
        while (casts.hasNext()) {
            Map.Entry<String, JsonNode> cast = casts.next();
            if (!CastConfigSupport.CAST_ID.matcher(cast.getKey()).matches()) fail("lines 的键必须是角色 id:" + cast.getKey());
            JsonNode slots = cast.getValue();
            if (slots == null || !slots.isObject()) fail("lines." + cast.getKey() + " 必须是对象");
            Iterator<Map.Entry<String, JsonNode>> it = slots.fields();
            while (it.hasNext()) {
                Map.Entry<String, JsonNode> slot = it.next();
                String path = "lines." + cast.getKey() + "." + slot.getKey();
                if (!SLOTS.contains(slot.getKey())) fail(path + " 不是支持的时机");
                JsonNode v = slot.getValue();
                if (v != null && v.isTextual()) { lineText(v, path); continue; }
                if (v == null || !v.isArray() || v.size() == 0 || v.size() > MAX_VARIANTS) fail(path + " 须是 1–" + MAX_VARIANTS + " 句");
                for (JsonNode one : v) {
                    if (one != null && one.isTextual()) { lineText(one, path); continue; }
                    if (one == null || !one.isObject()) fail(path + " 每句须是文字或对象");
                    lineText(one.get("text"), path);
                    media(one.get("audioUrl"), path + ".audioUrl");
                    JsonNode as = one.get("as");
                    if (as != null && !as.isNull() && !(as.isTextual() && ("msg".equals(as.asText()) || "call".equals(as.asText())))) fail(path + ".as 只能是 msg / call");
                    JsonNode ai = one.get("ai");
                    if (ai != null && !ai.isNull() && !ai.isBoolean()) fail(path + ".ai 必须是布尔值");
                }
            }
        }
    }

    private static void lineText(JsonNode v, String path) {
        if (v == null || !v.isTextual() || v.asText().trim().isEmpty()) fail(path + " 台词不能为空");
        if (v.asText().length() > MAX_LINE_TEXT) fail(path + " 台词不能超过 " + MAX_LINE_TEXT + " 字");
    }

    private static void media(JsonNode v, String path) {
        if (v == null || v.isNull()) return;
        if (!v.isTextual()) fail(path + " 必须是 https 链接或站内路径");
        String value = v.asText().trim();
        if (value.isEmpty()) return;
        if (value.length() > 512) fail(path + " 不能超过 512 字");
        boolean localPath = value.startsWith("/") && !value.startsWith("//") && value.indexOf('\\') < 0;
        if (!localPath && !value.startsWith("https://") && !value.matches("media-asset:[1-9][0-9]{0,18}")) fail(path + " 必须是 https 链接或站内路径");
    }

    private static void range(JsonNode beat, String field, double min, double max) {
        JsonNode v = beat.get(field);
        if (v == null || v.isNull()) return;
        if (v.asDouble() < min || v.asDouble() > max) fail("corridorBeats." + field + " 须在 " + (long) min + "–" + (long) max + " 之间");
    }

    private static void fail(String message) { throw new IllegalArgumentException(message); }

    /** 投影白名单(公开读口用):新增的数值 / 布尔键;phase / castId 只放合法值 */
    public static final String[] PROJECT_NUM = {"nodeId", "cooldownSec", "minAccuracyM"};
    public static final String[] PROJECT_BOOL = {"once", "aiVoice"};

    /** 公开投影后补上新字段(phase/castId 只放合法值) */
    public static void projectExtra(JsonNode beat, ObjectNode row) {
        JsonNode phase = beat.get("phase");
        if (phase != null && phase.isTextual() && PHASES.contains(phase.asText().trim())) row.put("phase", phase.asText().trim());
        JsonNode castId = beat.get("castId");
        if (castId != null && castId.isTextual() && CastConfigSupport.CAST_ID.matcher(castId.asText().trim()).matches()) row.put("castId", castId.asText().trim());
        for (String f : PROJECT_NUM) {
            JsonNode v = beat.get(f);
            if (v != null && v.isNumber()) { if (v.isIntegralNumber()) row.put(f, v.asLong()); else row.put(f, v.asDouble()); }
        }
        for (String f : PROJECT_BOOL) {
            JsonNode v = beat.get(f);
            if (v != null && v.isBoolean()) row.put(f, v.asBoolean());
        }
    }

    /** 同上,给 Map 形状的投影(AdvancedGameRuntimeServiceImpl) */
    public static void projectExtra(JsonNode beat, Map<String, Object> row) {
        JsonNode phase = beat.get("phase");
        if (phase != null && phase.isTextual() && PHASES.contains(phase.asText().trim())) row.put("phase", phase.asText().trim());
        JsonNode castId = beat.get("castId");
        if (castId != null && castId.isTextual() && CastConfigSupport.CAST_ID.matcher(castId.asText().trim()).matches()) row.put("castId", castId.asText().trim());
        for (String f : PROJECT_NUM) {
            JsonNode v = beat.get(f);
            if (v != null && v.isNumber()) { if (v.isIntegralNumber()) row.put(f, v.asLong()); else row.put(f, v.asDouble()); }
        }
        for (String f : PROJECT_BOOL) {
            JsonNode v = beat.get(f);
            if (v != null && v.isBoolean()) row.put(f, v.asBoolean());
        }
    }
}
