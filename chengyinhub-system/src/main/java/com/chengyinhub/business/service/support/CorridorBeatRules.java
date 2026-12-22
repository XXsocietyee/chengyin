package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * r17-L10 定位触发语音(#11)的共用校验口径。
 *
 * <p>corridorBeats 新增的可选字段 nodeId / phase / cooldownSec / minAccuracyM / castId(以及 once、aiVoice 两个布尔)
 * 在节点模板 advanced_config_json 与主题 journey_story_json 两处用同一套规则;老数据不带这些键时行为不变。
 * 角色反应台词不在这里:统一走 L13 反应式内容系统(journeyStory.reactive{},见 docs/design/reactive-content-api.md),
 * 本类不另设台词表(自检 2026-12-22:避免与 L13 两套实现)。
 * phase 另认 L29 内容稿的叫法:approach = enroute(接近),arrival = station(到站)。
 */
public final class CorridorBeatRules {
    public static final int MAX_BEATS = 32;
    public static final Set<String> PHASES = Collections.unmodifiableSet(new HashSet<>(Arrays.asList("enroute", "station", "after", "approach", "arrival")));
    /**
     * 说话人 id:人物表 id(c_xxxxxx)或 L29 内容稿里还没有人物表时的提议 id(host / zhongbo …)。
     * 只是一个键:找不到对应 Cast 时客户端用 speaker 显示,不因此拒绝保存。
     */
    public static final Pattern BEAT_CAST_ID = Pattern.compile("^[a-z][a-z0-9_]{1,23}$");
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
            fail("corridorBeats.phase 只能是 enroute / station / after(或 approach / arrival)");
        }
        JsonNode castId = beat.get("castId");
        if (castId != null && !castId.isNull() && (!castId.isTextual() || !BEAT_CAST_ID.matcher(castId.asText().trim()).matches())) {
            fail("corridorBeats.castId 必须是小写字母开头的角色 id");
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

    /** 公开投影只下发三种规范值:approach → enroute,arrival → station;非法值 → null(不下发) */
    public static String canonicalPhase(JsonNode phase) {
        if (phase == null || !phase.isTextual()) return null;
        String p = phase.asText().trim();
        if (!PHASES.contains(p)) return null;
        return "approach".equals(p) ? "enroute" : ("arrival".equals(p) ? "station" : p);
    }

    private static void fail(String message) { throw new IllegalArgumentException(message); }

    /** 投影白名单(公开读口用):新增的数值 / 布尔键;phase 规范化、castId 只放合法值 */
    public static final String[] PROJECT_NUM = {"nodeId", "cooldownSec", "minAccuracyM"};
    public static final String[] PROJECT_BOOL = {"once", "aiVoice"};

    /** 公开投影后补上新字段(phase/castId 只放合法值) */
    public static void projectExtra(JsonNode beat, ObjectNode row) {
        String phase = canonicalPhase(beat.get("phase"));
        if (phase != null) row.put("phase", phase);
        JsonNode castId = beat.get("castId");
        if (castId != null && castId.isTextual() && BEAT_CAST_ID.matcher(castId.asText().trim()).matches()) row.put("castId", castId.asText().trim());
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
        String phase = canonicalPhase(beat.get("phase"));
        if (phase != null) row.put("phase", phase);
        JsonNode castId = beat.get("castId");
        if (castId != null && castId.isTextual() && BEAT_CAST_ID.matcher(castId.asText().trim()).matches()) row.put("castId", castId.asText().trim());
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
