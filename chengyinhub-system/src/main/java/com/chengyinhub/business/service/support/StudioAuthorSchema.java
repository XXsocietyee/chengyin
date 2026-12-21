package com.chengyinhub.business.service.support;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Offline structural contract for the author file. Never a runtime package or evidence of approval. */
public final class StudioAuthorSchema {
    private StudioAuthorSchema() {}

    private static final String UUID = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$";
    private static final String BREAKS = "\\r\\n\\u000b\\f\\u0085\\u2028\\u2029";
    private static final String SPACE = " \\t\\u001c-\\u001f\\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u3000";
    private static final String NONBLANK = "[^" + BREAKS + SPACE + "]";
    // Portable ECMA-262 patterns. Compatibility normalization and cross-field checks stay in inspect().
    private static final String PRIVATE = "\\u0000|://|(?:[aA][uU][dD][iI][oO]|[vV][iI][dD][eE][oO])"
            + ":[0-9]{1,19}:[0-9]{1,19}:[0-9a-fA-F]{64}";

    public static Map<String, Object> document(int version) {
        String format = switch (version) {
            case 1 -> StudioPreviewService.FORMAT_1;
            case 2 -> StudioPreviewService.FORMAT_2;
            default -> throw new IllegalArgumentException("Unsupported studio format");
        };
        var keys = StudioCapability.catalog().stream().map(StudioCapability::key).sorted().toList();
        var games = keys.stream().map(key -> key.split("\\.", 2)[0]).distinct().sorted().toList();
        var defs = new TreeMap<String, Object>();
        defs.put("field", choices(kinds(keys, "field.")));
        defs.put("kit", choices(kinds(keys, "kit.")));
        defs.put("scene", scene(games, version == 2));
        var scenes = new TreeMap<String, Object>();
        scenes.put("type", "array");
        scenes.put("minItems", 1);
        scenes.put("maxItems", 128);
        scenes.put("items", Map.of("$ref", "#/$defs/scene"));
        if (version == 2) {
            defs.put("echo", echo());
            scenes.put("contains", Map.of("type", "object", "required", List.of("echo")));
            scenes.put("minContains", 1);
        }
        var story = closed(Map.of("title", text(1, 96), "style", choices(StudioPreviewService.STYLES.stream().sorted().toList()),
                "scenes", scenes));
        var schema = closed(Map.of("format", fixed(format), "story", story));
        schema.put("$schema", "https://json-schema.org/draft/2020-12/schema");
        schema.put("$id", "urn:chein:studio:" + version);
        schema.put("$defs", defs);
        schema.put("x-chein-capabilities", keys);
        schema.put("x-chein-maxBytes", StudioPreviewService.MAX_BYTES);
        schema.put("$comment", "结构检查后仍须由已登录会员提交原始 UTF-8 文件至 POST /api/studio/preview。"
                + "服务端核验字节上限、重复键、文本安全、编号唯一、分支顺序和覆盖、回应来源及差异、选项去重、"
                + "玩法参数、地点档案、组合字数、片段编号范围和私有回执隔离。预检不授予素材使用权或发布许可。");
        return schema;
    }

    private static Map<String, Object> scene(List<String> games, boolean withEcho) {
        var properties = new TreeMap<String, Object>();
        properties.put("id", uuid());
        properties.put("game", choices(games));
        properties.put("route", choices(StudioPreviewService.ROUTES.stream().sorted().toList()));
        for (String key : List.of("prompt", "payoff")) properties.put(key, text(1, 4096));
        for (String key : List.of("items", "hint", "clueB")) properties.put(key, text(0, 4096));
        properties.put("clueA", Map.of("type", "string", "maxLength", 4096));
        if (!properties.keySet().equals(StudioPreviewService.SCENE_KEYS)) throw new IllegalStateException("Scene fields");
        if (withEcho) properties.put("echo", Map.of("$ref", "#/$defs/echo"));
        var scene = closed(properties);
        scene.put("required", StudioPreviewService.SCENE_KEYS.stream().sorted().toList());
        if (withEcho) scene.put("dependentSchemas", Map.of("echo", Map.of("properties",
                Map.of("route", fixed("both"), "game", Map.of("not", fixed("fork"))))));
        var bothClues = Map.of("clueA", text(1, 4096), "clueB", text(1, 4096));
        var clip = Map.of("type", "string", "minLength", 74, "maxLength", 110,
                "pattern", "^" + StudioPreviewService.CLIP_KEY + "(?![\\s\\S])",
                "description", "仅限作者选取的本人已审片段。编号及版本不得超过有符号 64 位整数上限。");
        scene.put("allOf", List.of(
                when(Map.of("game", fixed("field")), Map.of("items", Map.of("$ref", "#/$defs/field"))),
                when(Map.of("game", fixed("kit")), Map.of("items", Map.of("$ref", "#/$defs/kit"))),
                when(Map.of("game", fixed("scratch")), Map.of("items", text(1, 4096))),
                when(Map.of("game", choices(List.of("quiz", "order", "find", "partners"))), Map.of("items", lines(8))),
                when(Map.of("game", fixed("fork")), Map.of("route", fixed("both"), "items", lines(2))),
                when(Map.of("game", fixed("partners")), bothClues),
                when(Map.of("game", fixed("field"), "items", choices(List.of("director", "site"))), bothClues),
                Map.of("if", Map.of("properties", Map.of("game", fixed("field"), "items", fixed("clip"))),
                        "then", Map.of("properties", Map.of("clueA", clip, "clueB", text(1, 4096))),
                        "else", Map.of("properties", Map.of("clueA", text(0, 4096))))));
        return scene;
    }

    private static Map<String, Object> echo() {
        var line = text(1, 300);
        line.put("not", Map.of("pattern", PRIVATE + "|[\\u0000-\\u001f\\u007f-\\u009f\\u061c\\u200e\\u200f"
                + "\\u2028-\\u202e\\u2066-\\u2069]"));
        var echo = closed(Map.of("source", uuid(), "first", line, "second", line));
        echo.put("description", "source 指向更早的共同分支场编号。两段单行回应须不同，不含链接。");
        return echo;
    }

    // Ignore blank lines just like StudioPreviewService.lines. A CRLF pair is one break plus an empty row.
    private static Map<String, String> lines(int max) {
        String blank = "(?:[" + SPACE + "]*[" + BREAKS + "])*";
        String line = blank + "[" + SPACE + "]*" + NONBLANK + "[^" + BREAKS + "]*";
        return Map.of("pattern", "^" + line + "(?:[" + BREAKS + "]" + line + "){1," + (max - 1)
                + "}[" + SPACE + BREAKS + "]*$");
    }

    private static Map<String, Object> closed(Map<String, ?> properties) {
        var schema = new TreeMap<String, Object>();
        schema.put("type", "object");
        schema.put("properties", properties);
        schema.put("required", properties.keySet().stream().sorted().toList());
        schema.put("additionalProperties", false);
        return schema;
    }

    private static Map<String, Object> text(int min, int max) {
        var schema = new TreeMap<String, Object>();
        schema.put("type", "string");
        schema.put("minLength", min);
        schema.put("maxLength", max);
        if (min > 0) schema.put("pattern", NONBLANK);
        schema.put("not", Map.of("pattern", PRIVATE));
        return schema;
    }

    private static List<String> kinds(List<String> keys, String prefix) {
        return keys.stream().filter(key -> key.startsWith(prefix)).map(key -> key.substring(prefix.length())).toList();
    }

    private static Map<String, String> fixed(String value) { return Map.of("const", value); }
    private static Map<String, Object> choices(List<String> keys) { return Map.of("type", "string", "enum", keys); }
    private static Map<String, Object> uuid() {
        return Map.of("type", "string", "minLength", 36, "maxLength", 36, "pattern", UUID);
    }

    private static Map<String, Object> when(Map<String, ?> condition, Map<String, ?> requirements) {
        return Map.of("if", Map.of("properties", condition), "then", Map.of("properties", requirements));
    }
}
