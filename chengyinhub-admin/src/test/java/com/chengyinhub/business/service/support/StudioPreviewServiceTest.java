package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.chengyinhub.business.mapper.StudioDirectoryMapper.Rehearsal;
import com.chengyinhub.common.exception.ServiceException;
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
        assertTrue(report.suggestions().isEmpty());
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

    @Test void importedClipReferenceMustNeverBeReusedAsATextField() {
        String receipt = "ba".repeat(32);
        String key = "audio:1:0:" + receipt;
        var field = scene("field", "clip", "both").put("clueA", key).put("clueB", "门响了两下");
        var valid = inspect(story(field));
        assertTrue(valid.playable());
        assertFalse(JSON.valueToTree(valid).toString().contains(receipt));
        rejected(inspect(story(field.deepCopy().put("items", "director"))), "TEXT");
        rejected(inspect(story(field.deepCopy().put("game", "partners").put("items", "脚步\n敲门"))), "TEXT");
        for (String name : List.of("prompt", "items", "payoff", "hint", "clueA", "clueB")) {
            var result = inspect(story(scene("shake", "", "both").put(name, "前文🔔" + key + "后文")));
            rejected(result, "TEXT");
            assertEquals(1, result.issues().getFirst().scene());
            assertFalse(JSON.valueToTree(result).toString().contains(receipt));
        }
        for (String value : List.of(key, key.toUpperCase(java.util.Locale.ROOT), "ｖｉｄｅｏ：１：０：" + receipt, key + "\u0301")) {
            var doc = story(scene("shake", "", "both"));
            ((ObjectNode) doc.get("story")).put("title", value);
            rejected(inspect(doc), "TEXT");
        }
        var titled = story(field);
        ((ObjectNode) titled.get("story")).put("title", receipt);
        rejected(inspect(titled), "TEXT");
        for (String name : List.of("prompt", "payoff", "hint", "clueB")) {
            rejected(inspect(story(field.deepCopy().put(name, "旁白" + receipt))), "TEXT");
        }
    }

    @Test void onlyPublicTranscriptAndSelectedEchoSurviveProjection() {
        String receipt = "ab".repeat(32);
        String key = "video:" + Long.MAX_VALUE + ":" + Long.MAX_VALUE + ":" + receipt;
        var fork = scene("fork", "左\n右", "both");
        var clip = scene("field", "clip", "both").put("prompt", "看窗外").put("payoff", "雨停了")
                .put("hint", "d".repeat(64)).put("clueA", key).put("clueB", "窗边有两只鸟");
        var echo = clip.putObject("echo").put("source", fork.path("id").asText())
                .put("first", "左侧的树").put("second", "右侧的灯");
        var doc = story(fork, scene("shake", "", "first"), scene("shake", "", "second"), clip)
                .put("format", "chein.studio/2");
        var valid = inspect(doc);
        assertTrue(valid.playable());
        assertFalse(JSON.valueToTree(valid).toString().contains(receipt));
        assertEquals("看窗外\n窗边有两只鸟", StudioPreviewService.publicPrompt(clip));
        var room = JSON.createObjectNode().put("index", 3).put("route", "second");
        room.set("story", doc.get("story"));
        room.putArray("forkChoices").add("second");
        assertEquals("雨停了\n右侧的灯", StudioChannelService.feedback(room, clip));

        fork.put("hint", receipt.toUpperCase(java.util.Locale.ROOT));
        rejected(inspect(doc), "TEXT");
        fork.put("hint", "");
        for (String name : List.of("first", "second")) {
            String old = echo.get(name).asText();
            for (String value : List.of(key, receipt)) {
                echo.put(name, "选择回应 " + value);
                var result = inspect(doc);
                rejected(result, "ECHO_TEXT");
                assertEquals(4, result.issues().getFirst().scene());
                assertFalse(JSON.valueToTree(result).toString().contains(receipt));
            }
            echo.put(name, old);
        }
        assertTrue(inspect(doc).playable());
    }

    @Test void rehearsalUsesTheLiveCursorAndRejectsDriftBeforeListing() throws Exception {
        var plain = story(scene("shake", "", "both"));
        assertEquals(new Rehearsal(2, 1, 1, 1, 1, 0, 0),
                StudioChannelService.rehearse(plain.toString(), inspect(plain), 2));
        var report = inspect(plain);
        var wrong = new StudioPreviewService.Report(true, List.of(),
                List.of(new StudioPreviewService.Path("both", List.of(2))), List.of(), report.complexity());
        assertEquals(409, assertThrows(ServiceException.class,
                () -> StudioChannelService.rehearse(plain.toString(), wrong, 2)).getCode());
        for (String name : List.of("lowtide", "wintergarden", "shadowstage")) {
            try (var input = getClass().getResourceAsStream("/fixtures/studio24/" + name + ".json")) {
                assertNotNull(input);
                var bytes = input.readAllBytes();
                assertEquals(new Rehearsal(8, 24, 4, 80, 88, 8, 36), StudioChannelService.rehearse(
                        new String(bytes, StandardCharsets.UTF_8), service.inspect(bytes), 8), name);
            }
        }
    }

    @Test void laterCommonScenesUseTheNamedEarlierChoiceEvenAfterAnotherFork() throws Exception {
        var first = scene("fork", "找风\n听声", "both");
        var second = scene("fork", "留在岸上\n随船", "both");
        var finalScene = scene("shake", "", "both");
        var echo = finalScene.putObject("echo").put("source", first.get("id").asText().toUpperCase(java.util.Locale.ROOT))
                .put("first", "风从袖口钻过。").put("second", "汽笛喊了两声。");
        var doc = story(first, scene("shake", "", "first"), scene("shake", "", "second"), second,
                scene("shake", "", "first"), scene("shake", "", "second"), finalScene);
        rejected(inspect(doc), "SCHEMA");
        doc.put("format", "chein.studio/2");
        var report = inspect(doc);
        assertTrue(report.playable(), report.toString());
        assertFalse(JSON.writeValueAsString(report).contains("袖口"));
        assertEquals(new Rehearsal(2, 7, 4, 20, 20, 0, 0),
                StudioChannelService.rehearse(doc.toString(), report, 2));
        var room = JSON.createObjectNode().put("index", 6).put("route", "second");
        room.set("story", doc.get("story"));
        assertThrows(ServiceException.class, () -> StudioChannelService.feedback(room, finalScene));
        room.putArray("forkChoices").add("first").add("second");
        assertEquals("纸鹤飞回了家。\n风从袖口钻过。", StudioChannelService.feedback(room, finalScene));
        var before = service.layout(JSON.writeValueAsBytes(doc));
        first.put("id", UUID.randomUUID().toString());
        echo.put("source", first.get("id").asText());
        assertEquals(before, service.layout(JSON.writeValueAsBytes(doc)));
        echo.put("source", second.get("id").asText());
        assertNotEquals(before, service.layout(JSON.writeValueAsBytes(doc)));
        assertEquals("纸鹤飞回了家。\n汽笛喊了两声。", StudioChannelService.feedback(room, finalScene));
        room.putArray("forkChoices").add("first").add("both");
        assertThrows(ServiceException.class, () -> StudioChannelService.feedback(room, finalScene));
    }

    @Test void rejectsAmbiguousUnsafeOrDanglingChoiceReferencesAtTheirScene() {
        var fork = scene("fork", "甲\n乙", "both");
        var last = scene("shake", "", "both");
        var doc = story(fork, scene("shake", "", "first"), scene("shake", "", "second"), last)
                .put("format", "chein.studio/2");
        rejected(inspect(doc), "FORMAT");
        last.putNull("echo");
        rejected(inspect(doc), "ECHO_SOURCE");
        var echo = last.putObject("echo").put("source", last.get("id").asText()).put("first", "Café").put("second", "另一项");
        rejected(inspect(doc), "ECHO_SOURCE");
        echo.put("source", fork.get("id").asText()).put("run", "x");
        rejected(inspect(doc), "ECHO_SOURCE");
        echo.remove("run");
        last.put("route", "second");
        rejected(inspect(doc), "ECHO_SOURCE");
        last.put("route", "both");
        for (String bad : List.of("  ", " Cafe\u0301 ", "甲\n乙", "\u202e倒序", "https://invalid.example",
                "www.invalid.example", "example.org", "x@y.invalid", "鲸".repeat(301))) {
            echo.put("second", bad);
            var response = inspect(doc);
            rejected(response, "ECHO_TEXT");
            assertEquals(4, response.issues().getFirst().scene());
        }
        echo.put("second", "鲸".repeat(300));
        last.put("payoff", "风".repeat(3795));
        assertTrue(inspect(doc).playable());
        last.put("payoff", "风".repeat(3796));
        rejected(inspect(doc), "LENGTH");
        last.put("game", "kit").put("items", "branch").put("clueA", "选甲\n选乙").put("clueB", "走甲\n走乙")
                .put("payoff", "风".repeat(3494));
        assertTrue(inspect(doc).playable());
        last.put("payoff", "风".repeat(3495));
        rejected(inspect(doc), "LENGTH");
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

    @Test void eachForkResetsOnlyItsOwnSegmentAndSharedScenesKeepTheirOriginalNumbers() {
        var doc = story(scene("fork", "甲\n乙", "both"), scene("shake", "", "first"),
                scene("shake", "", "both"), scene("shake", "", "second"),
                scene("fork", "东\n西", "both").put("clueA", "studio.directed.v1"),
                scene("shake", "", "second"), scene("shake", "", "first"), scene("shake", "", "both"));
        var report = inspect(doc);
        assertTrue(report.playable(), report.toString());
        assertEquals(List.of(
                new StudioPreviewService.Path("first/first", List.of(1,2,3,5,7,8)),
                new StudioPreviewService.Path("first/second", List.of(1,2,3,5,6,8)),
                new StudioPreviewService.Path("second/first", List.of(1,3,4,5,7,8)),
                new StudioPreviewService.Path("second/second", List.of(1,3,4,5,6,8))), report.paths());
        assertEquals(report.paths().stream().map(StudioPreviewService.Path::route).toList(),
                report.complexity().paths().stream().map(StudioComplexity.Path::route).toList());
        ((ObjectNode)doc.at("/story/scenes/6")).put("route", "both");
        rejected(inspect(doc), "EMPTY_ROUTE");
    }

    @Test void segmentAdviceDoesNotCancelOppositeImbalancesAndFifthForkIsRejected() {
        var doc = story();
        var scenes = (com.fasterxml.jackson.databind.node.ArrayNode)doc.at("/story/scenes");
        for (int segment = 0; segment < 5; segment++) {
            scenes.add(scene("fork", "甲\n乙", "both"));
            scenes.add(scene("shake", "", "first"));
            scenes.add(scene("shake", "", "second"));
            if (segment < 2) {
                String longer = segment == 0 ? "first" : "second";
                scenes.add(scene("shake", "", longer));
                scenes.add(scene("shake", "", longer));
            }
            if (segment == 3) {
                var report = inspect(doc);
                assertEquals(16, report.paths().size());
                assertEquals(new Rehearsal(3, 16, 16, 160, 160, 0, 0),
                        StudioChannelService.rehearse(doc.toString(), report, 3));
                assertEquals("first/first/first/first", report.paths().getFirst().route());
                assertEquals("second/second/second/second", report.paths().getLast().route());
                assertEquals(List.of(1, 6), report.suggestions().stream().filter(i -> "ROUTE_LENGTH".equals(i.code()))
                        .map(StudioPreviewService.Issue::scene).toList());
            }
        }
        rejected(inspect(doc), "FORK");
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

    @Test void supportsOnlyTheFourStudioLooksWithoutChangingTheRoute() {
        var doc = story(scene("shake", "", "both"));
        var body = (ObjectNode) doc.get("story");
        var original = inspect(doc);
        assertTrue(original.playable());
        for (String style : List.of("paper", "cyber", "stardust", "survival")) {
            body.put("style", style);
            assertEquals(original, inspect(doc));
        }
        body.put("style", "unregistered");
        rejected(inspect(doc), "STYLE");
    }

    private static List<String> advice(StudioPreviewService.Report report) {
        assertTrue(report.playable(), report.toString());
        assertTrue(report.issues().isEmpty());
        assertFalse(report.paths().isEmpty());
        return report.suggestions().stream().map(issue -> issue.scene() + ":" + issue.code()).toList();
    }

    @Test void suggestionsIdentifyConcreteEditingOpportunitiesWithoutBlockingOrEchoingSecrets() {
        var doc = story(scene("quiz", "专属选项\n乙\n丙\n丁\n戊\n己", "both")
                        .put("prompt", "请选择正确答案。").put("hint", ""),
                scene("partners", "甲\n乙", "both").put("clueA", "秘密线索").put("clueB", " 秘密线索 "),
                scene("field", "director", "both").put("clueA", "观察门锁").put("clueB", "观察门锁"),
                scene("field", "site", "both").put("clueA", "示例城")
                        .put("clueB", "虚构档案\n待补充。\n答案：闸门背面|背面").put("hint", "答案是闸门背面。"),
                scene("order", "甲\n乙\n丙\n丁", "both").put("hint", " ").put("payoff", "完成！"));
        var report = inspect(doc);
        assertEquals(List.of("1:OPENING", "1:MISSING_HINT", "2:TEAM_REQUIRED", "2:SAME_CLUES",
                "3:SAME_DIRECTION", "4:SITE_FALLBACK", "4:SITE_ARCHIVE_ONLY", "4:ANSWER_VISIBLE",
                "5:MISSING_HINT", "5:PAYOFF"), advice(report));
        assertEquals(List.of(new StudioPreviewService.Path("both", List.of(1, 2, 3, 4, 5))), report.paths());
        String result = JSON.valueToTree(report).toString();
        assertFalse(result.contains("闸门背面"));
        assertFalse(result.contains("秘密线索"));
        assertFalse(result.contains("示例城"));
        assertTrue(report.suggestions().getLast().message().contains("结尾"));
        assertEquals(report, inspect(doc));
    }

    @Test void routeLengthCountsOnlyExclusiveScenesAndDoesNotAssumeElapsedTime() {
        var report = inspect(story(scene("shake", "", "both"), scene("fork", "甲\n乙", "both"),
                scene("shake", "", "first"), scene("shake", "", "second"), scene("shake", "", "first"),
                scene("shake", "", "both"), scene("shake", "", "first"), scene("shake", "", "both")));
        assertEquals(List.of("2:ROUTE_LENGTH"), advice(report));
        assertTrue(report.suggestions().getFirst().message().contains("3 和 1"));
        assertEquals(List.of(1, 2, 3, 5, 6, 7, 8), report.paths().getFirst().scenes());
        assertEquals(List.of(1, 2, 4, 6, 8), report.paths().getLast().scenes());
        var balanced = inspect(story(scene("fork", "甲\n乙", "both"), scene("shake", "", "first"),
                scene("shake", "", "second"), scene("shake", "", "first")));
        assertTrue(advice(balanced).isEmpty());
    }

    @Test void hintsCanMentionOptionsWithoutBeingFlaggedAsDirectAnswers() {
        var quiz = scene("quiz", "甲\n乙", "both").put("prompt", "甲和乙，谁能先靠岸？").put("hint", "看看甲船的帆。");
        var site = scene("field", "site", "both").put("clueA", "仅查档 · 示例城")
                .put("clueB", "虚构档案\n甲连乙，乙连丙。\n答案：三|3").put("hint", "从首尾两点开始数。");
        var order = scene("order", "离岸\n抵岸", "both").put("hint", "记得先离岸。");
        assertTrue(advice(inspect(story(quiz, site, order))).isEmpty());
        quiz.put("hint", "正确答案：甲");
        order.put("hint", "离岸\n抵岸");
        assertEquals(List.of("1:ANSWER_VISIBLE", "3:ANSWER_VISIBLE"), advice(inspect(story(quiz, site, order))));
    }

    private static ObjectNode site(String label) {
        return scene("field", "site", "both").put("clueA", label)
                .put("clueB", "首尾各刻一枚灯笼。\n答案：两枚|二");
    }

    @Test void indoorTeachingSitesRemainPlayableAndNeverReceiveTravelAdvice() {
        for (String label : List.of("虚构车站", "仅查档 · 模型站")) {
            assertTrue(advice(inspect(story(site(label)))).isEmpty());
        }
        for (String label : List.of("示例城 · 虚构渡口", "某城 · 虚 构车站", "某城 · 虚\u200B构地点",
                "站台（仅查档）", "公园 · 待绑定", "展台 · 未核验", "Station (FICTIONAL)", "Archive only · Pier",
                "ＰＬＡＣＥＨＯＬＤＥＲ")) {
            var report = inspect(story(site(label).put("prompt", "沿台阶寻找影子。")));
            assertEquals(List.of("1:SITE_ARCHIVE_ONLY"), advice(report));
            assertFalse(report.toString().contains(label));
        }
        assertEquals(List.of("1:SITE_ARCHIVE_ONLY"), advice(inspect(story(
                site("仅查档 · 车站").put("prompt", "必须到场查看。")))));
    }

    @Test void visibleSiteChecksPointToTheRightSceneWithoutEchoingEvidenceOrGrantingAccess() {
        var visit = site("广场东侧的钟楼").put("prompt", "沿台阶观察夕阳下的影子。");
        var report = inspect(story(scene("shake", "", "both"), visit));
        assertEquals(List.of("2:SITE_REVIEW", "2:SITE_ACCESS", "2:SITE_WEATHER"), advice(report));
        assertEquals(List.of(new StudioPreviewService.Path("both", List.of(1, 2))), report.paths());
        for (String content : List.of("钟楼", "首尾各刻", "两枚", "沿台阶")) assertFalse(report.toString().contains(content));
        visit.put("hint", "先确认开放时间，站在公共区域观察。可走平路，天气不好或看不清时直接查档。");
        assertTrue(advice(inspect(story(visit))).isEmpty());
    }

    @Test void archiveWithOnlyAReferenceCannotStandInForIndependentEvidence() {
        for (String instruction : List.of("见附件", "以现场为准", "请扫描现场二维码", "进馆后查看")) {
            var report = inspect(story(site("仅查档 · 站台").put("clueB", instruction + "。\n答案：两枚")));
            assertEquals(List.of("1:SITE_FALLBACK"), advice(report));
        }
        rejected(inspect(story(site("虚构车站").put("clueB", "答案：两枚"))), "SITE");
    }

    @Test void structuralProfileCountsReachableMechanicsWithoutDisclosingContent() throws Exception {
        try (var input = getClass().getResourceAsStream("/fixtures/studio-platform.json")) {
            assertNotNull(input);
            var draft = JSON.readTree(input);
            var expected = service.inspect(JSON.writeValueAsBytes(draft)).complexity();
            assertEquals(14, expected.scenes());
            assertEquals(2, expected.paths().size());
            assertEquals(List.of(2, 1), expected.paths().stream().map(StudioComplexity.Path::partners).toList());
            for (var path : expected.paths()) {
                assertEquals(12, path.scenes());
                assertEquals(2, path.site());
                assertEquals(2, path.sound());
                assertEquals(1, path.space());
                assertEquals(1, path.director());
            }
            var story = (ObjectNode) draft.path("story");
            story.put("title", "博物馆里的鲸鱼");
            for (var scene : story.path("scenes")) {
                ((ObjectNode) scene).put("id", UUID.randomUUID().toString()).put("prompt", "另一段完全不同的对白");
            }
            assertEquals(expected, service.inspect(JSON.writeValueAsBytes(draft)).complexity());
            assertFalse(JSON.writeValueAsString(expected).contains("另一段"));
            ((ObjectNode)story.path("scenes").get(0)).put("game", "unregistered");
            assertNull(service.inspect(JSON.writeValueAsBytes(draft)).complexity());
        }
    }
}
