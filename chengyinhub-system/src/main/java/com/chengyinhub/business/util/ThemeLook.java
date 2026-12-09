package com.chengyinhub.business.util;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * 主题画面风格（cms_topic.look_json）：风格 + 该风格自己的参数 + 转场 + 故事流字体，全部是固定枚举。
 *
 * <p>⚠️ 取值域与小程序 {@code pages/play/utils/theme-look.js}（及 publish 分包的同名副本）是同一份口径，
 * 改一边必须改另一边。写入时严格校验、规范成紧凑 JSON；空串表示“用默认风格”。</p>
 */
public final class ThemeLook
{
    private static final ObjectMapper JSON = new ObjectMapper();
    /** 每章时间段 + 每章天气各最多 60 章,放宽到 4096(proto-1208 theme 车道)。 */
    private static final int MAX_LENGTH = 4096;

    /** 风格 → 参数 → 可选值。顺序即规范输出顺序。 */
    private static final Map<String, Map<String, Set<String>>> STYLES;
    static
    {
        Map<String, Map<String, Set<String>>> s = new LinkedHashMap<>();
        s.put("STARDUST", params(
                "density", set("SPARSE", "NORMAL", "DENSE"),
                "drift", set("SLOW", "NORMAL", "FAST"),
                "tone", set("WHITE", "WARM", "COOL")));
        s.put("PAPER", params(
                "paper", set("KRAFT", "XUAN", "CARD"),
                "grain", set("LIGHT", "MEDIUM", "HEAVY"),
                "stamp", set("VERIFIED", "VISITED", "SEAL")));
        s.put("SURVIVAL", params(
                "climate", set("CLEAR", "RAIN", "STORM", "SAND", "SNOW", "FOG"),
                "volatility", set("CALM", "SHIFTING", "VIOLENT"),
                "edge", set("HP", "FIXED", "OFF")));
        s.put("CYBER", params(
                "neon", set("YELLOW_CYAN", "CYAN_PINK", "RED_CYAN"),
                "current", set("LOW", "MID", "HIGH"),
                "glitch", set("TRANSITION", "OFF")));
        STYLES = Collections.unmodifiableMap(s);
    }
    private static final Set<String> TRANSITIONS = set("AUTO", "FADE", "IRIS", "PAGE", "WIPE", "SHUTTER", "PIXEL", "WARP",
            "GUST", "STATIC", "GLITCH", "SURGE", "INK", "CURTAIN", "ZOOM");
    private static final Set<String> STORY_FONTS = set("HAND", "SONG", "KAI", "HEI", "BOLD");
    /** 主题配色:与章节配色同一套五档;不传 = 各章沿用自己的章节配色(老主题外观不变)。
     *  XMAS = 第 5 种外观「圣诞」(星尘 + XMAS,业主 2026-12-06 决定 4),只允许配在星尘上。 */
    private static final Set<String> PALETTES = set("DEFAULT", "BLUE", "RED", "YELLOW", "WHITE", "XMAS");
    private static final String XMAS = "XMAS";
    /** 每章的时间段,按章节顺序;空串 = 该章跟随主题时段(tod)。proto-1208 theme 车道起所有风格可配(原先只有末世)。 */
    private static final Set<String> TIMES = set("DAWN", "NOON", "DUSK", "NIGHT");
    private static final int MAX_TIMES = 60;
    /** 故事文字动效:作者选一种;不传 = 跟随风格(按风格的池子逐段轮换)。取值小写,与小程序 theme-look.js TEXT_FX 同口径。 */
    private static final Set<String> TEXT_FX = new HashSet<>(Arrays.asList("rise", "type", "ink", "gather", "glow", "wipe",
            "drop", "wind", "signal", "fog", "neon", "scan", "decode"));
    /** 底图:作者单独选一套,覆盖按风格推的底图;取值小写,与小程序 theme-look.js MAPS / utils/map-style.js KINDS 同口径。不传 = 按风格。 */
    private static final Set<String> MAPS = set("white", "black", "paper", "2077");
    /** 通用外观项(xfer-20261207,任何主题可配):章节开场 / 弹窗 / 背包 / 答对记号各选一种外观的那一款;不传 = 跟随风格。顺序即输出顺序。 */
    private static final List<String> SKIN_KEYS = Arrays.asList("gate", "pop", "bag", "answer");
    /** 全主题天气(末世用自己的 climate 参数,不收这一项)。 */
    private static final Set<String> WEATHERS = set("CLEAR", "RAIN", "STORM", "SNOW", "FOG");
    private static final Set<String> PRESS = set("SPRING", "PLAIN");
    private static final Set<String> INTRO = set("ON", "OFF");
    /** 陪伴角色,与小程序 play-companion.js KINDS 同口径(存大写);NONE = 不要;不传 = 跟随主题。 */
    private static final Set<String> COMPANIONS = set("NONE", "CAT", "POSTMAN", "CLOCK", "GRANDPA", "METER");
    private static final List<String> ROOT = Arrays.asList("style", "params", "transition", "storyFont", "palette", "map", "times", "textFx", "story",
            "gate", "pop", "bag", "answer", "weather", "tod", "press", "intro", "companion", "weathers");

    private ThemeLook()
    {
    }

    /**
     * 写入前规范化。null = 本次没传（调用方保持原值）；空白 = 恢复默认，存空串；否则严格校验后返回规范 JSON。
     *
     * @throws IllegalArgumentException 任何未知字段或取值
     */
    public static String normalize(String raw)
    {
        if (raw == null)
        {
            return null;
        }
        if (raw.trim().isEmpty())
        {
            return "";
        }
        if (raw.length() > MAX_LENGTH)
        {
            throw new IllegalArgumentException("画面风格配置过长");
        }
        JsonNode node;
        try
        {
            node = JSON.readTree(raw);
        }
        catch (Exception e)
        {
            throw new IllegalArgumentException("画面风格配置格式不正确");
        }
        if (node == null || !node.isObject())
        {
            throw new IllegalArgumentException("画面风格配置格式不正确");
        }
        for (Iterator<String> it = node.fieldNames(); it.hasNext(); )
        {
            String field = it.next();
            if (!ROOT.contains(field))
            {
                throw new IllegalArgumentException("画面风格不支持字段:" + field);
            }
        }
        String style = upper(node.path("style"));
        Map<String, Set<String>> spec = STYLES.get(style);
        if (spec == null)
        {
            throw new IllegalArgumentException("画面风格不合法:" + style);
        }
        ObjectNode out = JSON.createObjectNode();
        out.put("style", style);
        ObjectNode params = out.putObject("params");
        JsonNode given = node.path("params");
        if (!given.isMissingNode() && !given.isNull() && !given.isObject())
        {
            throw new IllegalArgumentException("画面风格参数格式不正确");
        }
        for (Iterator<String> it = given.fieldNames(); it.hasNext(); )
        {
            String key = it.next();
            if (!spec.containsKey(key))
            {
                throw new IllegalArgumentException("该风格不支持参数:" + key);
            }
        }
        for (Map.Entry<String, Set<String>> p : spec.entrySet())
        {
            JsonNode v = given.path(p.getKey());
            if (v.isMissingNode() || v.isNull())
            {
                continue;
            }
            String value = upper(v);
            if (!p.getValue().contains(value))
            {
                throw new IllegalArgumentException("画面风格参数不合法:" + p.getKey() + "=" + value);
            }
            params.put(p.getKey(), value);
        }
        out.put("transition", option(node.path("transition"), TRANSITIONS, "AUTO", "转场"));
        out.put("storyFont", option(node.path("storyFont"), STORY_FONTS, "HAND", "故事字体"));
        JsonNode palette = node.path("palette");
        if (!palette.isMissingNode() && !palette.isNull() && !upper(palette).isEmpty())
        {
            String pal = option(palette, PALETTES, "DEFAULT", "主题配色");
            if (XMAS.equals(pal) && !"STARDUST".equals(style))
            {
                throw new IllegalArgumentException("圣诞配色只能用在星尘风格");
            }
            out.put("palette", pal);
        }
        JsonNode map = node.path("map");
        if (!map.isMissingNode() && !map.isNull())
        {
            // 小程序端 String(src.map) 后比对,数字 2077 与 "2077" 等价;其余非文本一律拒绝。
            if (!map.isTextual() && !map.isIntegralNumber())
            {
                throw new IllegalArgumentException("画面风格取值必须是文本");
            }
            String kind = map.asText().trim().toLowerCase(Locale.ROOT);
            if (!kind.isEmpty())
            {
                if (!MAPS.contains(kind))
                {
                    throw new IllegalArgumentException("底图不合法:" + kind);
                }
                out.put("map", kind);
            }
        }
        JsonNode textFx = node.path("textFx");
        if (!textFx.isMissingNode() && !textFx.isNull())
        {
            if (!textFx.isTextual())
            {
                throw new IllegalArgumentException("画面风格取值必须是文本");
            }
            String fx = textFx.asText().trim().toLowerCase(Locale.ROOT);
            if (!fx.isEmpty())
            {
                if (!TEXT_FX.contains(fx))
                {
                    throw new IllegalArgumentException("文字动效不合法:" + fx);
                }
                out.put("textFx", fx);
            }
        }
        JsonNode times = node.path("times");
        if (!times.isMissingNode() && !times.isNull())
        {
            chapterList(out, times, "times", TIMES, "章节时间段");
        }
        for (String key : SKIN_KEYS)
        {
            optional(out, node.path(key), key, STYLES.keySet(), "外观项");
        }
        if (optional(out, node.path("weather"), "weather", WEATHERS, "天气") && "SURVIVAL".equals(style))
        {
            throw new IllegalArgumentException("末世用自己的天气参数");
        }
        optional(out, node.path("tod"), "tod", TIMES, "时段");
        optional(out, node.path("press"), "press", PRESS, "按压效果");
        optional(out, node.path("intro"), "intro", INTRO, "开场云层");
        optional(out, node.path("companion"), "companion", COMPANIONS, "陪伴角色");
        JsonNode weathers = node.path("weathers");
        if (!weathers.isMissingNode() && !weathers.isNull())
        {
            // 每章天气:所有风格可配(末世按章覆盖配色的天气);与小程序 theme-look.js chapterLook 同口径
            chapterList(out, weathers, "weathers", WEATHERS, "章节天气");
        }
        JsonNode story = node.path("story");
        if (!story.isMissingNode() && !story.isNull())
        {
            ObjectNode s = story(story);
            if (s.size() > 0)
            {
                out.set("story", s);
            }
        }
        return out.toString();
    }

    /**
     * 出发前页的故事读数(原型 web/src/world/data.js EXTRA / POV,parity2 2026-12-07):故事年份、领路角色名与开场白、
     * 多视角人物名。全部可选;未知子字段 / 非文本拒收。
     * audit AU-X11(proto-1208 theme):长度与小程序 theme-look.js storyOf 同口径 —— 去首尾空白后截断(领路角色 12、开场白 80、
     * 视角人物最多 6 个各 8 字),空的视角人物丢掉,整段都空就不写 story;不再因为超长拒收。
     */
    private static ObjectNode story(JsonNode node)
    {
        if (!node.isObject())
        {
            throw new IllegalArgumentException("故事读数格式不正确");
        }
        ObjectNode out = JSON.createObjectNode();
        for (Iterator<String> it = node.fieldNames(); it.hasNext(); )
        {
            String f = it.next();
            if (!Arrays.asList("year", "guide", "open", "povs", "keep", "mark").contains(f))
            {
                throw new IllegalArgumentException("故事读数不支持字段:" + f);
            }
        }
        JsonNode year = node.path("year");
        if (!year.isMissingNode() && !year.isNull())
        {
            if (!year.canConvertToInt() || year.asInt() < 1 || year.asInt() > 9999)
            {
                throw new IllegalArgumentException("故事年份不合法");
            }
            out.put("year", year.asInt());
        }
        out.put("guide", text(node.path("guide"), 12, "领路角色"));
        out.put("open", text(node.path("open"), 80, "开场白"));
        // proto/finale-r7 原型 finale.js THEME_REWARD:通关页「收下……」一句与纪念卡编号前的印记;与小程序 theme-look.js storyOf 同口径
        out.put("keep", text(node.path("keep"), 20, "通关收下的物件"));
        out.put("mark", text(node.path("mark"), 6, "纪念卡印记"));
        JsonNode povs = node.path("povs");
        if (!povs.isMissingNode() && !povs.isNull())
        {
            if (!povs.isArray())
            {
                throw new IllegalArgumentException("视角人物格式不正确");
            }
            ArrayNode list = JSON.createArrayNode();
            for (int i = 0; i < povs.size() && i < 6; i++)
            {
                String p = text(povs.get(i), 8, "视角人物");
                if (!p.isEmpty())
                {
                    list.add(p);
                }
            }
            if (list.size() > 0)
            {
                out.set("povs", list);
            }
        }
        if (out.path("guide").asText().isEmpty())
        {
            out.remove("guide");
        }
        if (out.path("open").asText().isEmpty())
        {
            out.remove("open");
        }
        if (out.path("keep").asText().isEmpty())
        {
            out.remove("keep");
        }
        if (out.path("mark").asText().isEmpty())
        {
            out.remove("mark");
        }
        return out;
    }

    private static String text(JsonNode v, int max, String label)
    {
        if (v.isMissingNode() || v.isNull())
        {
            return "";
        }
        if (!v.isTextual())
        {
            throw new IllegalArgumentException(label + "不合法");
        }
        String t = v.asText().strip();
        return t.length() > max ? t.substring(0, max) : t;
    }

    /**
     * 创作者提交(新建 / 编辑主题)用:在 {@link #normalize} 之上再挡一条 —— 圣诞(palette XMAS)只属于官方 SQL 写入的
     * 圣诞寻树主题,作者不能自己选上。库里这条主题已经是圣诞的(storedLookJson 带 XMAS)才允许继续保存圣诞。
     *
     * @param raw            本次上送的 look(null = 不改)
     * @param storedLookJson 库里现有的 look_json;新建传 null
     */
    public static String normalizeForCreator(String raw, String storedLookJson)
    {
        String out = normalize(raw);
        if (out != null && !out.isEmpty() && XMAS.equals(paletteOf(out)) && !XMAS.equals(paletteOf(storedLookJson)))
        {
            throw new IllegalArgumentException("圣诞外观只用于圣诞寻树主题");
        }
        return out;
    }

    /** look_json 里的 palette(大写);读不懂 / 没有 = 空串。 */
    static String paletteOf(String lookJson)
    {
        if (lookJson == null || lookJson.trim().isEmpty())
        {
            return "";
        }
        try
        {
            JsonNode p = JSON.readTree(lookJson).path("palette");
            return p.isTextual() ? p.asText().trim().toUpperCase(Locale.ROOT) : "";
        }
        catch (Exception e)
        {
            return "";
        }
    }

    /** 按章节顺序的枚举数组(时间段 / 天气):空串 = 该章跟随主题;去掉末尾空串,全空则不写。 */
    private static void chapterList(ObjectNode out, JsonNode arr, String key, Set<String> allowed, String label)
    {
        if (!arr.isArray() || arr.size() > MAX_TIMES)
        {
            throw new IllegalArgumentException(label + "格式不正确");
        }
        int last = -1;
        for (int i = 0; i < arr.size(); i++)
        {
            String t = upper(arr.get(i));
            if (!t.isEmpty() && !allowed.contains(t))
            {
                throw new IllegalArgumentException(label + "不合法:" + t);
            }
            if (!t.isEmpty())
            {
                last = i;
            }
        }
        if (last >= 0)
        {
            ArrayNode list = out.putArray(key);
            for (int i = 0; i <= last; i++)
            {
                list.add(upper(arr.get(i)));
            }
        }
    }

    /** 可选枚举项:没传 / 空串不写;否则校验后按大写写入 out。返回是否写入。 */
    private static boolean optional(ObjectNode out, JsonNode v, String key, Set<String> allowed, String label)
    {
        if (v.isMissingNode() || v.isNull() || upper(v).isEmpty())
        {
            return false;
        }
        out.put(key, option(v, allowed, "", label + ":" + key));
        return true;
    }

    private static String option(JsonNode v, Set<String> allowed, String fallback, String label)
    {
        if (v.isMissingNode() || v.isNull())
        {
            return fallback;
        }
        String value = upper(v);
        if (!allowed.contains(value))
        {
            throw new IllegalArgumentException(label + "不合法:" + value);
        }
        return value;
    }

    private static String upper(JsonNode v)
    {
        if (!v.isTextual())
        {
            throw new IllegalArgumentException("画面风格取值必须是文本");
        }
        return v.asText().trim().toUpperCase(Locale.ROOT);
    }

    private static Set<String> set(String... values)
    {
        return Collections.unmodifiableSet(new HashSet<>(Arrays.asList(values)));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Set<String>> params(Object... kv)
    {
        Map<String, Set<String>> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2)
        {
            m.put((String) kv[i], (Set<String>) kv[i + 1]);
        }
        return Collections.unmodifiableMap(m);
    }
}
