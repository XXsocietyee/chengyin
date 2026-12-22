package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** chein.studio/3 optional display fields. Places and coordinates are invented. */
class StudioDisplayTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final StudioPreviewService service = new StudioPreviewService();
    private static final String PROMPT = "第一章\n“灯塔还亮着吗？”守塔人问。";   // 18 scalars incl. newline
    private static final String PAYOFF = "灯亮了，信纸背面写着：明早出发。";

    private static ObjectNode scene() {
        return JSON.createObjectNode().put("id", UUID.randomUUID().toString()).put("game", "shake")
                .put("prompt", PROMPT).put("items", "").put("payoff", PAYOFF).put("route", "both")
                .put("hint", "").put("clueA", "").put("clueB", "");
    }

    private static ObjectNode doc(String format, ObjectNode... scenes) {
        ObjectNode root = JSON.createObjectNode().put("format", format);
        var array = root.putObject("story").put("title", "灯塔来信").put("style", "paper").putArray("scenes");
        for (var s : scenes) array.add(s);
        return root;
    }

    private static ObjectNode v3(ObjectNode... scenes) { return doc("chein.studio/3", scenes); }

    private StudioPreviewService.Report inspect(ObjectNode root) {
        return service.inspect(root.toString().getBytes(StandardCharsets.UTF_8));
    }

    private StudioPreviewService.Report inspectRaw(String raw) {
        return service.inspect(raw.getBytes(StandardCharsets.UTF_8));
    }

    private static void refused(StudioPreviewService.Report report, String code) {
        assertFalse(report.playable(), report.toString());
        assertEquals(1, report.issues().size(), report.toString());
        assertEquals(code, report.issues().getFirst().code(), report.toString());
    }

    static ObjectNode chapter(int number, String title) {
        return JSON.createObjectNode().put("number", number).put("title", title);
    }

    static ObjectNode place() {
        return JSON.createObjectNode().put("name", "示例码头").put("latitude", 30.5).put("longitude", 121.25).put("radius", 80);
    }

    static ObjectNode style(String in, int from, int length, String style) {
        return JSON.createObjectNode().put("in", in).put("from", from).put("length", length).put("style", style);
    }

    static ObjectNode line(String in, int from, int length, String speaker) {
        return JSON.createObjectNode().put("in", in).put("from", from).put("length", length).put("speaker", speaker);
    }

    static ObjectNode clue(String in, String title, String body) {
        return JSON.createObjectNode().put("in", in).put("title", title).put("body", body);
    }

    static ObjectNode full() {
        var s = scene();
        s.set("chapter", chapter(1, "灯塔"));
        s.set("place", place());
        s.putArray("styles").add(style("prompt", 0, 3, "heading")).add(style("prompt", 4, 11, "bold"))
                .add(style("payoff", 0, 4, "narration")).add(style("payoff", 4, 12, "letter"));
        s.putArray("lines").add(line("prompt", 4, 10, "守塔人"));
        s.putArray("clues").add(clue("prompt", "旧船票", "票根上印着三号码头。")).add(clue("payoff", "信纸", "明早出发。"));
        s.putArray("pictures");
        return s;
    }

    @Test void fullSceneIsPlayableAndReportCarriesNoDisplayText() {
        var report = inspect(v3(full()));
        assertTrue(report.playable(), report.toString());
        String serialized = JSON.valueToTree(report).toString();
        for (String secret : List.of("旧船票", "信纸", "灯塔", "示例码头", "守塔人", "明早出发"))
            assertFalse(serialized.contains(secret), secret);
    }

    @Test void plainThirdFormatNeedsNoEchoAndMatchesSecond() {
        var plain = inspect(v3(scene()));
        assertTrue(plain.playable());
        // /2 still demands an echo; /3 does not, and otherwise rehearses the same paths and profile.
        refused(inspect(doc("chein.studio/2", scene())), "FORMAT");
        var first = scene();
        var copy = (ObjectNode) first.deepCopy();
        assertEquals(inspect(doc("chein.studio/1", first)).paths(), inspect(v3(copy)).paths());
        assertEquals(inspect(doc("chein.studio/1", first)).complexity(), inspect(v3(copy)).complexity());
    }

    @Test void olderFormatsStillRefuseEveryNewField() {
        var full = full();
        for (String key : StudioDisplay.KEYS) {
            var s = scene();
            s.set(key, full.get(key));
            for (String format : List.of("chein.studio/1", "chein.studio/2"))
                assertTrue(inspect(doc(format, s)).issues().stream().anyMatch(i -> "SCHEMA".equals(i.code())), format + key);
            assertTrue(inspect(v3(s)).playable(), key);
        }
    }

    @Test void unknownKeysAreRefused() {
        refused(inspect(v3(scene().put("chapterTitle", "灯塔"))), "SCHEMA");
        var s = scene();
        ((ObjectNode) s.putObject("chapter").setAll(chapter(1, "灯塔"))).put("color", "red");
        refused(inspect(v3(s)), "DISPLAY_CHAPTER");
        s = scene();
        s.set("place", place().put("address", "某路 1 号"));
        refused(inspect(v3(s)), "DISPLAY_PLACE");
        s = scene();
        s.putArray("styles").add(style("prompt", 0, 1, "bold").put("color", "red"));
        refused(inspect(v3(s)), "DISPLAY_STYLE");
        s = scene();
        s.putArray("lines").add(line("prompt", 0, 1, "甲").put("voice", "低"));
        refused(inspect(v3(s)), "DISPLAY_LINE");
        s = scene();
        s.putArray("clues").add(clue("prompt", "票", "票根").put("image", 1));
        refused(inspect(v3(s)), "DISPLAY_CLUE");
    }

    @Test void chapterRules() {
        for (var bad : List.<Object>of(0, 129, "1", 1.0, 2.5, 1e2, 4294967297L)) {
            var s = scene();
            var c = s.putObject("chapter").put("title", "灯塔");
            c.set("number", JSON.valueToTree(bad));
            refused(inspect(v3(s)), "DISPLAY_CHAPTER");
        }
        for (String title : List.of("", " ", " 灯塔", "灯\n塔", "灯".repeat(97), "见 https://example.invalid", "\u202e塔"))
            refused(inspect(v3((ObjectNode) scene().set("chapter", chapter(1, title)))), "DISPLAY_CHAPTER");
        assertTrue(inspect(v3((ObjectNode) scene().set("chapter", chapter(128, "灯".repeat(96))))).playable());
        assertTrue(inspect(v3((ObjectNode) scene().set("chapter", chapter(1, "😀".repeat(96))))).playable());
        refused(inspect(v3((ObjectNode) scene().set("chapter", JSON.createArrayNode()))), "DISPLAY_CHAPTER");
        // One chapter, one title. The refusal names the later scene and no manuscript text.
        var a = (ObjectNode) scene().set("chapter", chapter(2, "雾港"));
        var b = (ObjectNode) scene().set("chapter", chapter(2, "雾港"));
        var c = (ObjectNode) scene().set("chapter", chapter(3, "雾港"));
        assertTrue(inspect(v3(a, b, c)).playable());
        var report = inspect(v3(a, (ObjectNode) scene().set("chapter", chapter(2, "灯塔"))));
        refused(report, "DISPLAY_CHAPTER");
        assertEquals(2, report.issues().getFirst().scene());
        assertFalse(report.issues().getFirst().message().contains("灯塔"));
    }

    @Test void placeRules() {
        assertTrue(inspect(v3((ObjectNode) scene().set("place", place().put("latitude", 31).put("radius", 20)))).playable());
        assertTrue(inspect(v3((ObjectNode) scene().set("place", place().put("radius", 200)))).playable());
        for (var bad : List.of(place().put("radius", 19), place().put("radius", 201), place().put("radius", 50.0),
                place().put("radius", "50"), place().put("latitude", "30.5"), place().put("latitude", 91.0),
                place().put("latitude", 0.5), place().put("longitude", 140.0), place().put("longitude", -121.25),
                place().put("name", ""), place().put("name", "码".repeat(65)), place().put("name", "码头\n二号"),
                place().put("name", "联系 13800000000"), place().putNull("latitude")))
            refused(inspect(v3((ObjectNode) scene().set("place", bad))), "DISPLAY_PLACE");
        // NaN and infinities are not JSON; a huge exponent parses as infinity and is refused per scene.
        String raw = v3((ObjectNode) scene().set("place", place())).toString().replace("30.5", "1e999");
        refused(inspectRaw(raw), "DISPLAY_PLACE");
        assertFalse(inspectRaw(raw.replace("1e999", "NaN")).playable());
    }

    @Test void placeNeverGatesPlay() {
        var withPlace = (ObjectNode) scene().set("place", place());
        var report = inspect(v3(withPlace));
        assertTrue(report.playable());
        assertEquals(inspect(v3(scene())).paths(), report.paths());
        assertEquals(inspect(v3(scene())).requiredGames(), report.requiredGames());
    }

    @Test void styleRules() {
        int promptLength = PROMPT.codePointCount(0, PROMPT.length());
        var ok = scene();
        ok.putArray("styles").add(style("prompt", 0, promptLength, "narration")).add(style("prompt", 0, 3, "bold"))
                .add(style("prompt", 1, 2, "italic")).add(style("prompt", 0, promptLength, "underline"))
                .add(style("payoff", 0, 1, "title")).add(style("payoff", 1, 1, "heading"));
        assertTrue(inspect(v3(ok)).playable());
        // Same range on prompt and payoff is not an overlap.
        var sides = scene();
        sides.putArray("styles").add(style("prompt", 0, 2, "title")).add(style("payoff", 0, 2, "title"));
        assertTrue(inspect(v3(sides)).playable());
        for (var bad : List.of(style("prompt", 0, 0, "title"), style("prompt", 0, 0, "bold"),
                style("prompt", promptLength, 1, "title"), style("prompt", 0, promptLength + 1, "letter"),
                style("prompt", -1, 2, "bold"), style("hint", 0, 1, "bold"), style("prompt", 0, 1, "red"),
                style("prompt", 0, 1, "Bold"), style("prompt", Integer.MAX_VALUE, Integer.MAX_VALUE, "bold"))) {
            var s = scene();
            s.putArray("styles").add(bad);
            refused(inspect(v3(s)), "DISPLAY_STYLE");
        }
        var fraction = scene();
        fraction.putArray("styles").addObject().put("in", "prompt").put("from", 1.0).put("length", 1).put("style", "bold");
        refused(inspect(v3(fraction)), "DISPLAY_STYLE");
        var text = scene();
        text.putArray("styles").addObject().put("in", "prompt").put("from", "1").put("length", 1).put("style", "bold");
        refused(inspect(v3(text)), "DISPLAY_STYLE");
        var overlap = scene();
        overlap.putArray("styles").add(style("prompt", 0, 4, "heading")).add(style("prompt", 3, 2, "letter"));
        refused(inspect(v3(overlap)), "DISPLAY_STYLE");
        var touching = scene();
        touching.putArray("styles").add(style("prompt", 0, 3, "heading")).add(style("prompt", 3, 2, "letter"));
        assertTrue(inspect(v3(touching)).playable());
        var many = scene();
        ArrayNode list = many.putArray("styles");
        for (int i = 0; i < 64; i++) list.add(style("prompt", 0, 1, "bold"));
        assertTrue(inspect(v3(many)).playable());
        list.add(style("prompt", 0, 1, "bold"));
        refused(inspect(v3(many)), "DISPLAY_STYLE");
        refused(inspect(v3((ObjectNode) scene().set("styles", JSON.createObjectNode()))), "DISPLAY_STYLE");
    }

    @Test void rangesCountScalarsAsSent() {
        // 😀 is one scalar but two UTF-16 units; é composed by a combining mark is two scalars.
        var s = scene().put("prompt", "😀e\u0301灯");
        s.putArray("styles").add(style("prompt", 3, 1, "title"));
        assertTrue(inspect(v3(s)).playable());
        s.putArray("styles").add(style("prompt", 3, 2, "title"));
        refused(inspect(v3(s)), "DISPLAY_STYLE");
    }

    @Test void lineRules() {
        var ok = scene();
        ok.putArray("lines").add(line("prompt", 4, 10, "守塔人")).add(line("prompt", 14, 2, "旁白"))
                .add(line("payoff", 0, 3, "守塔人"));
        ok.putArray("styles").add(style("prompt", 0, 18, "narration"));
        assertTrue(inspect(v3(ok)).playable());
        var overlap = scene();
        overlap.putArray("lines").add(line("prompt", 4, 10, "甲")).add(line("prompt", 13, 2, "乙"));
        refused(inspect(v3(overlap)), "DISPLAY_LINE");
        for (var bad : List.of(line("prompt", 0, 0, "甲"), line("prompt", 0, 99, "甲"), line("both", 0, 1, "甲"),
                line("prompt", 0, 1, ""), line("prompt", 0, 1, "甲".repeat(17)), line("prompt", 0, 1, "甲\n乙"),
                line("prompt", 0, 1, "<script"))) {
            var s = scene();
            s.putArray("lines").add(bad);
            refused(inspect(v3(s)), "DISPLAY_LINE");
        }
        var many = scene();
        ArrayNode list = many.putArray("lines");
        for (int i = 0; i < 16; i++) list.add(line("prompt", i, 1, "甲"));
        assertTrue(inspect(v3(many)).playable());
        list.add(line("prompt", 16, 1, "甲"));
        refused(inspect(v3(many)), "DISPLAY_LINE");
    }

    @Test void picturesAreNotSupportedOnThisBranch() {
        var empty = scene();
        empty.putArray("pictures");
        assertTrue(inspect(v3(empty)).playable());
        var one = scene();
        one.putArray("pictures").addObject().put("in", "prompt").put("at", 0).put("picture", 12).put("caption", "码头");
        var report = inspect(v3(one));
        refused(report, "DISPLAY_PICTURE");
        assertFalse(report.toString().contains("码头"));
        refused(inspect(v3((ObjectNode) scene().put("pictures", "image:1"))), "DISPLAY_PICTURE");
    }

    @Test void clueRules() {
        var ok = scene();
        ok.putArray("clues").add(clue("prompt", "票".repeat(48), "第一行\n第二行")).add(clue("payoff", "信", "字".repeat(300)))
                .add(clue("payoff", "信", "同名可以")).add(clue("prompt", "图", "四张"));
        assertTrue(inspect(v3(ok)).playable());
        ok.withArray("clues").add(clue("prompt", "五", "第五张"));
        refused(inspect(v3(ok)), "DISPLAY_CLUE");
        for (var bad : List.of(clue("prompt", "", "正文"), clue("prompt", "标题", " "), clue("prompt", "标\n题", "正文"),
                clue("prompt", "标".repeat(49), "正文"), clue("prompt", "标题", "字".repeat(301)), clue("solved", "标题", "正文"),
                clue("payoff", "标题", "加微信号: abc"), clue("payoff", "标题", "www.example.invalid"),
                clue("payoff", "标题", "正文\t缩进"), clue("payoff", "标题", "audio:1:0:" + "ab".repeat(32)))) {
            var s = scene();
            s.putArray("clues").add(bad);
            var report = inspect(v3(s));
            refused(report, "DISPLAY_CLUE");
            assertFalse(report.issues().getFirst().message().contains("example"));
        }
        var receipt = "cd".repeat(32);
        var clip = scene().put("game", "field").put("items", "clip").put("clueA", "audio:3:0:" + receipt).put("clueB", "钟声两下");
        var leak = scene();
        leak.putArray("clues").add(clue("payoff", "回执", receipt));
        refused(inspect(v3(clip, leak)), "DISPLAY_CLUE");
    }

    @Test void oneIssuePerSceneEvenWithSeveralBadFields() {
        var s = scene();
        s.set("chapter", chapter(0, ""));
        s.set("place", place().put("radius", 1));
        s.putArray("styles").add(style("prompt", 0, 0, "x"));
        var report = inspect(v3(s, (ObjectNode) scene().set("place", place().put("radius", 5))));
        assertEquals(2, report.issues().size());
        assertEquals(List.of(1, 2), report.issues().stream().map(StudioPreviewService.Issue::scene).toList());
    }

    @Test void parserLimitsFitTheDeepestShape() {
        // root > story > scenes > scene > styles > style is depth 6, the existing limit.
        var s = full();
        assertTrue(inspect(v3(s)).playable());
        s.withArray("styles").add(JSON.createObjectNode().put("in", "prompt").put("from", 0).put("length", 1)
                .put("style", "bold"));
        ((ObjectNode) s.withArray("styles").get(0)).putObject("deeper").putArray("x");
        refused(inspect(v3(s)), "JSON");
        // A 33-digit number exceeds the existing number limit and fails as JSON, before any scene check.
        String raw = v3((ObjectNode) scene().set("chapter", chapter(1, "灯塔"))).toString()
                .replace("\"number\":1", "\"number\":" + "1".repeat(33));
        refused(inspectRaw(raw), "JSON");
    }

    @Test void worstCaseManuscriptIsReadQuickly() {
        // 128 scenes with every list near its maximum. The 512 KiB cap binds before the per-scene counts do.
        byte[] bytes = null;
        for (int count = 64; count > 0; count -= 4) {
            bytes = worstCase(count);
            if (bytes.length <= StudioPreviewService.MAX_BYTES) break;
        }
        assertTrue(bytes.length > 400 * 1024 && bytes.length <= StudioPreviewService.MAX_BYTES, "size " + bytes.length);
        service.inspect(bytes);
        long start = System.nanoTime();
        var report = service.inspect(bytes);
        long elapsed = (System.nanoTime() - start) / 1_000_000;
        assertTrue(report.playable(), report.toString());
        assertTrue(elapsed < 1000, "inspect took " + elapsed + " ms");
        // One more byte of text past the cap is refused as SIZE, not parsed.
        var over = java.util.Arrays.copyOf(bytes, StudioPreviewService.MAX_BYTES + 1);
        refused(service.inspect(over), "SIZE");
    }

    private static byte[] worstCase(int styles) {
        String text = "灯".repeat(200);
        var scenes = new ObjectNode[128];
        for (int i = 0; i < 128; i++) {
            var s = scene().put("prompt", text).put("payoff", text);
            s.set("chapter", chapter(1 + i / 8, "第" + (1 + i / 8) + "章"));
            s.set("place", place());
            ArrayNode list = s.putArray("styles");
            for (int j = 0; j < styles; j++)
                list.add(style(j % 2 == 0 ? "prompt" : "payoff", (j / 2) * 3, 2, "letter"));
            ArrayNode lines = s.putArray("lines");
            for (int j = 0; j < 16; j++) lines.add(line(j % 2 == 0 ? "prompt" : "payoff", (j / 2) * 12, 10, "守塔人"));
            ArrayNode clues = s.putArray("clues");
            for (int j = 0; j < 4; j++) clues.add(clue(j % 2 == 0 ? "prompt" : "payoff", "线索" + j, "字".repeat(40)));
            scenes[i] = s;
        }
        return v3(scenes).toString().getBytes(StandardCharsets.UTF_8);
    }

    @Test void authorSchemaStillOnlyProducesTheFirstTwoFormats() {
        assertDoesNotThrow(() -> StudioAuthorSchema.document(1));
        assertDoesNotThrow(() -> StudioAuthorSchema.document(2));
        assertThrows(IllegalArgumentException.class, () -> StudioAuthorSchema.document(3));
        assertFalse(JSON.valueToTree(StudioAuthorSchema.document(2)).toString().contains("chein.studio/3"));
    }

    @Test void projectionHidesPayoffEntriesUntilSolved() throws Exception {
        var s = full();
        var before = StudioDisplay.before(s);
        String text = before.toString();
        for (String secret : List.of("信纸", "明早出发", "narration", "letter")) assertFalse(text.contains(secret), secret);
        assertTrue(text.contains("旧船票") && text.contains("示例码头") && text.contains("守塔人"));
        // Removing every payoff entry leaves the open view byte for byte identical.
        var stripped = s.deepCopy();
        for (String key : List.of("styles", "lines", "clues")) {
            var kept = JSON.createArrayNode();
            for (var e : stripped.withArray(key)) if ("prompt".equals(e.path("in").asText())) kept.add(e);
            stripped.set(key, kept);
        }
        assertEquals(text, StudioDisplay.before(stripped).toString());
        var payoffOnly = scene();
        payoffOnly.putArray("clues").add(clue("payoff", "信纸", "明早出发。"));
        assertNull(StudioDisplay.before(payoffOnly));
        var after = StudioDisplay.after(s, 7);
        assertEquals(7, after.path("scene").asInt());
        assertEquals("信纸", after.at("/clues/0/title").asText());
        assertFalse(after.toString().contains("旧船票"));
        assertNull(StudioDisplay.after(scene(), 1));
    }
}
