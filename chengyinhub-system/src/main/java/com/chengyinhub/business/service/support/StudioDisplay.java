package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Optional chein.studio/3 display fields: chapter, place, styles, lines, pictures and clues.
 * They never open, pass or block a scene. Entries marked in:"payoff" are as secret as the payoff:
 * {@link #before} never reads them, so a player's view cannot reveal their existence, count or size.
 * Ranges count Unicode scalars of the author's prompt or payoff exactly as sent; text the server
 * appends later (clip clue, echo line, kit outcome) comes after the author's text and never shifts them.
 */
final class StudioDisplay {
    private static final ObjectMapper JSON = new ObjectMapper();
    static final List<String> KEYS = List.of("chapter", "place", "styles", "lines", "pictures", "clues");
    static final Set<String> SIDES = Set.of("prompt", "payoff");
    static final Set<String> BLOCK = Set.of("title", "heading", "narration", "letter");
    static final Set<String> INLINE = Set.of("bold", "italic", "underline", "strike");
    static final int MAX_STYLES = 64, MAX_LINES = 16, MAX_PICTURES = 4, MAX_CLUES = 4;
    // GCJ-02 is only defined inside this box. Outside it the offset is the identity and the pair is WGS-84.
    static final double MIN_LAT = 0.8293, MAX_LAT = 55.8271, MIN_LON = 72.004, MAX_LON = 137.8347;

    private StudioDisplay() {}

    interface Unsafe { boolean test(String text); }

    static int present(JsonNode scene) {
        int count = 0;
        for (String key : KEYS) if (scene.has(key)) count++;
        return count;
    }

    /** One issue per scene, or null. Messages never quote manuscript text. */
    static StudioPreviewService.Issue issue(JsonNode scene, int number, Map<Integer, String> chapters, Unsafe unsafe) {
        if (scene.has("chapter")) {
            String problem = chapter(scene.get("chapter"), chapters, unsafe);
            if (problem != null) return new StudioPreviewService.Issue(number, "DISPLAY_CHAPTER", problem);
        }
        if (scene.has("place")) {
            String problem = place(scene.get("place"), unsafe);
            if (problem != null) return new StudioPreviewService.Issue(number, "DISPLAY_PLACE", problem);
        }
        if (scene.has("styles")) {
            String problem = styles(scene, unsafe);
            if (problem != null) return new StudioPreviewService.Issue(number, "DISPLAY_STYLE", problem);
        }
        if (scene.has("lines")) {
            String problem = lines(scene, unsafe);
            if (problem != null) return new StudioPreviewService.Issue(number, "DISPLAY_LINE", problem);
        }
        if (scene.has("pictures")) {
            // No reviewed, player-deliverable picture store exists for studio stories yet. Only an empty list passes.
            var pictures = scene.get("pictures");
            if (!pictures.isArray() || !pictures.isEmpty())
                return new StudioPreviewService.Issue(number, "DISPLAY_PICTURE", "暂不支持插图，请删除插图设置");
        }
        if (scene.has("clues")) {
            String problem = clues(scene, unsafe);
            if (problem != null) return new StudioPreviewService.Issue(number, "DISPLAY_CLUE", problem);
        }
        return null;
    }

    private static final int OK = 0, SHAPE = 1, UNSAFE = 2;

    // Trimmed, not empty, bounded in scalars, no control or direction characters, and the same unsafe(...) check.
    private static int text(JsonNode value, int max, boolean oneLine, Unsafe unsafe) {
        if (value == null || !value.isTextual()) return SHAPE;
        String text = value.textValue();
        if (text.isEmpty() || !text.equals(StudioPreviewService.trim(text))
                || text.codePointCount(0, text.length()) > max) return SHAPE;
        if (text.codePoints().anyMatch(c -> (Character.isISOControl(c) && (oneLine || c != '\n')) || c == 0x061c
                || c == 0x200e || c == 0x200f || c >= 0x2028 && c <= 0x202e || c >= 0x2066 && c <= 0x2069))
            return SHAPE;
        return unsafe.test(text) ? UNSAFE : OK;
    }

    private static boolean exact(JsonNode node, String... keys) {
        if (node == null || !node.isObject() || node.size() != keys.length) return false;
        for (String key : keys) if (!node.has(key)) return false;
        return true;
    }

    // Only a JSON integer token. "3", 3.0, 3e0 and values outside int are refused.
    private static boolean integer(JsonNode value, int min, int max) {
        return value != null && value.isInt() && value.intValue() >= min && value.intValue() <= max;
    }

    private static String chapter(JsonNode chapter, Map<Integer, String> chapters, Unsafe unsafe) {
        if (!exact(chapter, "number", "title") || !integer(chapter.get("number"), 1, 128))
            return "章节只能包含 1 至 128 的整数编号和标题";
        int result = text(chapter.get("title"), 96, true, unsafe);
        if (result == UNSAFE) return "请从章节标题移除链接、脚本、私人联系方式和音视频引用";
        if (result != OK) return "章节标题须为一行，去掉首尾空白后不能为空，最多 96 字";
        String title = chapter.get("title").textValue();
        String prior = chapters.putIfAbsent(chapter.get("number").intValue(), title);
        if (prior != null && !prior.equals(title)) return "同一章节编号的标题必须一致";
        return null;
    }

    private static String place(JsonNode place, Unsafe unsafe) {
        if (!exact(place, "name", "latitude", "longitude", "radius"))
            return "地点只能包含名称、纬度、经度和半径";
        int result = text(place.get("name"), 64, true, unsafe);
        if (result == UNSAFE) return "请从地点名称移除链接、脚本、私人联系方式和音视频引用";
        if (result != OK) return "地点名称须为一行，去掉首尾空白后不能为空，最多 64 字";
        if (!coordinate(place.get("latitude"), MIN_LAT, MAX_LAT) || !coordinate(place.get("longitude"), MIN_LON, MAX_LON))
            return "请填写中国境内的 GCJ-02 经纬度数字";
        if (!integer(place.get("radius"), 20, 200)) return "地点半径须为 20 至 200 的整数米";
        return null;
    }

    private static boolean coordinate(JsonNode value, double min, double max) {
        if (value == null || !value.isNumber()) return false;
        double number = value.doubleValue();
        return Double.isFinite(number) && number >= min && number <= max;
    }

    private record Range(String side, int from, int length) {
        int end() { return from + length; }
    }

    // A range must lie inside the author's own text for that side, counted in scalars as sent.
    private static Range range(JsonNode scene, JsonNode entry) {
        JsonNode side = entry.get("in");
        if (side == null || !side.isTextual() || !SIDES.contains(side.textValue())) return null;
        String text = scene.path(side.textValue()).textValue();
        int scalars = text.codePointCount(0, text.length());
        if (!integer(entry.get("from"), 0, scalars - 1) || !integer(entry.get("length"), 1, scalars)) return null;
        int from = entry.get("from").intValue(), length = entry.get("length").intValue();
        if ((long) from + length > scalars) return null;
        return new Range(side.textValue(), from, length);
    }

    private static boolean overlapping(List<Range> ranges) {
        var sorted = new ArrayList<>(ranges);
        sorted.sort(Comparator.comparing(Range::side).thenComparingInt(Range::from));
        for (int i = 1; i < sorted.size(); i++) {
            Range before = sorted.get(i - 1), next = sorted.get(i);
            if (before.side().equals(next.side()) && next.from() < before.end()) return true;
        }
        return false;
    }

    private static String styles(JsonNode scene, Unsafe unsafe) {
        JsonNode styles = scene.get("styles");
        String shape = "排版最多 64 处，每处只能包含位置、起点、长度和样式，范围须落在剧情或回应文字内";
        if (!styles.isArray() || styles.size() > MAX_STYLES) return shape;
        var blocks = new ArrayList<Range>();
        for (JsonNode entry : styles) {
            if (!exact(entry, "in", "from", "length", "style") || !entry.get("style").isTextual()) return shape;
            String style = entry.get("style").textValue();
            if (!BLOCK.contains(style) && !INLINE.contains(style)) return "不支持此排版样式";
            Range range = range(scene, entry);
            if (range == null) return shape;
            if (BLOCK.contains(style)) blocks.add(range);
        }
        if (overlapping(blocks)) return "标题、小标题、旁白和信件等段落样式不能互相重叠";
        return null;
    }

    private static String lines(JsonNode scene, Unsafe unsafe) {
        JsonNode lines = scene.get("lines");
        String shape = "对白最多 16 处，每处只能包含位置、起点、长度和说话人，范围须落在剧情或回应文字内";
        if (!lines.isArray() || lines.size() > MAX_LINES) return shape;
        var ranges = new ArrayList<Range>();
        for (JsonNode entry : lines) {
            if (!exact(entry, "in", "from", "length", "speaker")) return shape;
            Range range = range(scene, entry);
            if (range == null) return shape;
            int result = text(entry.get("speaker"), 16, true, unsafe);
            if (result == UNSAFE) return "请从说话人移除链接、脚本、私人联系方式和音视频引用";
            if (result != OK) return "说话人须为一行，去掉首尾空白后不能为空，最多 16 字";
            ranges.add(range);
        }
        if (overlapping(ranges)) return "同一段文字里的对白范围不能互相重叠";
        return null;
    }

    private static String clues(JsonNode scene, Unsafe unsafe) {
        JsonNode clues = scene.get("clues");
        String shape = "线索卡最多 4 张，每张只能包含位置、标题和正文";
        if (!clues.isArray() || clues.size() > MAX_CLUES) return shape;
        for (JsonNode entry : clues) {
            if (!exact(entry, "in", "title", "body") || !entry.get("in").isTextual()
                    || !SIDES.contains(entry.get("in").textValue())) return shape;
            int title = text(entry.get("title"), 48, true, unsafe);
            int body = text(entry.get("body"), 300, false, unsafe);
            if (title == UNSAFE || body == UNSAFE) return "请从线索卡移除链接、脚本、私人联系方式和音视频引用";
            if (title != OK) return "线索卡标题须为一行，去掉首尾空白后不能为空，最多 48 字";
            if (body != OK) return "线索卡正文去掉首尾空白后不能为空，最多 300 字";
        }
        return null;
    }

    /**
     * What a player may see while this scene is open: chapter, place and in:"prompt" entries only.
     * The result depends on nothing marked in:"payoff", so it is the same whether or not such entries exist.
     */
    static ObjectNode before(JsonNode scene) {
        if (scene == null || !scene.isObject()) return null;
        ObjectNode view = JSON.createObjectNode();
        if (scene.path("chapter").isObject()) view.set("chapter", scene.get("chapter").deepCopy());
        if (scene.path("place").isObject()) view.set("place", scene.get("place").deepCopy());
        side(view, scene, "prompt");
        return view.isEmpty() ? null : view;
    }

    /** Released together with the payoff of the solved scene {@code number}, and only for that scene. */
    static ObjectNode after(JsonNode scene, int number) {
        if (scene == null || !scene.isObject()) return null;
        ObjectNode view = JSON.createObjectNode();
        side(view, scene, "payoff");
        if (view.isEmpty()) return null;
        ObjectNode result = JSON.createObjectNode().put("scene", number);
        result.setAll(view);
        return result;
    }

    private static void side(ObjectNode view, JsonNode scene, String side) {
        copy(view, scene, side, "styles", "from", "length", "style");
        copy(view, scene, side, "lines", "from", "length", "speaker");
        copy(view, scene, side, "clues", "title", "body");
        // Pictures are refused at inspection; nothing is projected for them.
    }

    private static void copy(ObjectNode view, JsonNode scene, String side, String key, String... fields) {
        ArrayNode out = null;
        for (JsonNode entry : scene.path(key)) {
            if (!side.equals(entry.path("in").textValue())) continue;
            if (out == null) out = view.putArray(key);
            ObjectNode item = out.addObject();
            for (String field : fields) item.set(field, entry.path(field).deepCopy());
        }
    }
}
