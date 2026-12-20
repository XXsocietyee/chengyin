package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class StudioPreviewServiceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final StudioPreviewService service = new StudioPreviewService();

    private static ObjectNode scene(String game, String items, String route) {
        return JSON.createObjectNode().put("id", UUID.randomUUID().toString()).put("game", game)
                .put("prompt", "看图找出船上的标记。").put("items", items).put("route", route)
                .put("payoff", "纸鹤飞回了家。").put("hint", "看折痕。").put("clueA", "").put("clueB", "");
    }

    private static ObjectNode story(ObjectNode... scenes) {
        ObjectNode root = JSON.createObjectNode().put("format", "chein.studio/1");
        var array = root.putObject("story").put("title", "一封信").put("style", "paper").putArray("scenes");
        for (ObjectNode scene : scenes) array.add(scene);
        return root;
    }

    private StudioPreviewService.Report inspect(ObjectNode root) {
        return service.inspect(root.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static void rejected(StudioPreviewService.Report report, String code) {
        assertFalse(report.playable());
        assertTrue(report.paths().isEmpty());
        assertTrue(report.issues().stream().anyMatch(issue -> code.equals(issue.code())), report.toString());
    }

    @Test void simulatesBothRoutesWithRejoinsWithoutReturningCluesOrAnswers() {
        var doc = story(scene("scratch", "一只纸鹤", "both"), scene("fork", "船上\n岸上", "both"),
                scene("order", "离岸\n靠岸", "first"), scene("find", "独有答案\n纸船", "second"),
                scene("partners", "甲\n乙", "both").put("clueA", "密封档案").put("clueB", "便签"));
        var report = inspect(doc);
        assertTrue(report.playable(), report.toString());
        assertEquals(List.of(new StudioPreviewService.Path("first", List.of(1, 2, 3, 5)),
                new StudioPreviewService.Path("second", List.of(1, 2, 4, 5))), report.paths());
        assertTrue(report.issues().isEmpty());
        String serialized = JSON.valueToTree(report).toString();
        assertFalse(serialized.contains("密封档案"));
        assertFalse(serialized.contains("独有答案"));
        assertFalse(serialized.contains("一封信"));
    }

    @Test void disallowsUnreachableScenesEmptyBranchesAndDuplicateForks() {
        var fork = scene("fork", "甲\n乙", "both");
        var left = scene("shake", "", "first");
        var right = scene("shake", "", "second");
        rejected(inspect(story(left, fork, right)), "EARLY_ROUTE");
        rejected(inspect(story(fork, left)), "EMPTY_ROUTE");
        rejected(inspect(story(fork, left, scene("fork", "东\n西", "both"), right)), "FORK");
        rejected(inspect(story(scene("shake", "", "third"))), "ROUTE");
        rejected(inspect(story(fork.put("route", "second"), left, right)), "FORK");
    }

    @Test void requiresNativeActionKeysAndUsableFieldEvidence() {
        var site = scene("field", "site", "both").put("clueA", "示例城 虚构码头")
                .put("clueB", "虚构档案\r\n甲连乙，乙连丙。\r\n答案：三|３｜三座");
        var director = scene("field", "director", "both").put("clueA", "看人物").put("clueB", "看物证");
        var doc = story(site, director, scene("field", "sound", "both"), scene("field", "dial", "both"),
                scene("field", "beacon", "both"), scene("field", "walk", "both"), scene("field", "filter", "both"),
                scene("field", "tape", "both"), scene("field", "duet", "both"));
        assertEquals(List.of(new StudioPreviewService.Path("both", List.of(1, 2, 3, 4, 5, 6, 7, 8, 9))),
                inspect(doc).paths());
        rejected(inspect(story(site.deepCopy().put("clueA", "地点\n第二行"))), "SITE");
        for (String invalid : List.of("答案：三", "档案", "档案\n答案：3|", "档案\n答案:2\n答案：3")) {
            rejected(inspect(story(site.deepCopy().put("clueB", invalid))), "SITE");
        }
        rejected(inspect(story(director.put("clueB", " "))), "DIRECTOR");
        rejected(inspect(story(scene("field", "script", "both"))), "FIELD");
        rejected(inspect(story(scene("partners", "甲\n乙", "both"))), "PARTNERS");
        rejected(inspect(story(scene("scratch", "　", "both"))), "SCRATCH");
    }

    @Test void schemaTypesIdsAndChoicesMatchSwift() {
        var node = scene("quiz", "甲\n乙", "both");
        rejected(inspect(story(node, node.deepCopy().put("id", node.get("id").textValue().toUpperCase()))), "ID");
        rejected(inspect(story(node.deepCopy().put("id", "1-1-1-1-1"))), "ID");
        rejected(inspect(story(node.deepCopy().put("payoff", " "))), "PASSAGE");
        rejected(inspect(story(node.deepCopy().put("items", "é\ne\u0301"))), "CHOICES");
        rejected(inspect(story(node.deepCopy().put("items", "1\n2\n3\n4\n5\n6\n7\n8\n9"))), "CHOICES");
        rejected(inspect(story(node.deepCopy().put("game", "execute"))), "GAME");
        rejected(inspect(story(node.deepCopy().put("items", 1))), "SCHEMA");
        for (String key : List.of("score", "script", "playerId", "token", "passed", "receipt", "reward")) {
            rejected(inspect(story(node.deepCopy().put(key, "unknown"))), "SCHEMA");
        }
        rejected(inspect(story(node).put("run", true)), "FORMAT");
    }

    @Test void rejectsActiveContentAndPrivateContactsWithoutEcho() {
        for (String value : List.of("x://asset", "//example.invalid/game", "JavaScript:alert(1)", "function f(){}",
                "<script>bad()</script>", "姓名" + (char) 0, "guest@example.invalid", "手机号：私有信息")) {
            var report = inspect(story(scene("shake", "", "both").put("hint", value)));
            rejected(report, "TEXT");
            assertFalse(report.toString().contains(value));
        }
    }

    @Test void validatesUtf8DocumentBoundariesAndUnicodeScalars() {
        var node = scene("shake", "", "both").put("prompt", "🚢".repeat(4096));
        var doc = story(node);
        ((ObjectNode) doc.get("story")).put("title", "🚢".repeat(96));
        assertTrue(inspect(doc).playable());
        ((ObjectNode) doc.get("story")).put("title", "🚢".repeat(97));
        rejected(inspect(doc), "TITLE");
        rejected(inspect(story(node.put("prompt", "泊".repeat(4097)))), "LENGTH");
        rejected(service.inspect(new byte[] { (byte) 0xFF }), "JSON");
        rejected(service.inspect(new byte[512 * 1024 + 1]), "SIZE");
        String json = story(scene("shake", "", "both")).toString();
        rejected(service.inspect((json + "{}").getBytes(StandardCharsets.UTF_8)), "JSON");
        rejected(service.inspect(("{\"story\":{}," + json.substring(1)).getBytes(StandardCharsets.UTF_8)), "JSON");
        rejected(service.inspect(("[[[[[[[[0]]]]]]]]").getBytes(StandardCharsets.UTF_8)), "JSON");
        rejected(inspect(story()), "COUNT");
        ObjectNode[] scenes = new ObjectNode[128];
        for (int i = 0; i < scenes.length; i++) scenes[i] = scene("shake", "", "both");
        assertTrue(inspect(story(scenes)).playable());
        var tooMany = story(scenes);
        ((com.fasterxml.jackson.databind.node.ArrayNode) tooMany.path("story").path("scenes")).add(scene("shake", "", "both"));
        rejected(inspect(tooMany), "COUNT");
    }
}
