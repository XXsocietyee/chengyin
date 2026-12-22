package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * r17-L01:qa PICK 的提示 / 揭晓由高级配置派生(c3-P0-1),选项服务端洗牌 + 正确项位置 lint(c2-P0-1)。
 */
class QaContentAlignmentTest {

    private final ObjectMapper json = new ObjectMapper();

    private static final String PICK = "{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"title\":\"大鹏所城建于何时？\","
            + "\"options\":[{\"id\":\"opt_1\",\"label\":\"明洪武二十七年\",\"correct\":true,\"fb\":\"对\"},"
            + "{\"id\":\"opt_2\",\"label\":\"清乾隆年间\",\"fb\":\"错\"},"
            + "{\"id\":\"opt_3\",\"label\":\"清道光年间\"},{\"id\":\"opt_4\",\"label\":\"南宋末年\"}]},"
            + "\"hintLadder\":[{\"level\":2,\"type\":\"TEXT\",\"payload\":\"提示二：洪武年间\"},"
            + "{\"level\":1,\"type\":\"TEXT\",\"payload\":\"提示一：卫所制\"},"
            + "{\"level\":3,\"type\":\"ANSWER\",\"payload\":\"答案：明洪武二十七年\"}]}";

    /** r17-L01 自检:派生只给 20 条官方路线,其它作者(以及 topicId 缺失)保留自己写的模板列。 */
    @Test
    void derivationIsRestrictedToTheTwentyOfficialRoutes() {
        assertNotNull(QaContentAlignment.deriveForTopic(9913001L, PICK));
        assertNotNull(QaContentAlignment.deriveForTopic(9915101L, PICK));
        assertNull(QaContentAlignment.deriveForTopic(424242L, PICK), "普通作者的路线不派生");
        assertNull(QaContentAlignment.deriveForTopic(null, PICK));
    }

    @Test
    void officialRouteIdsMatchTheProductionSnapshotExactly() throws Exception {
        Set<Long> ids = new HashSet<>();
        for (JsonNode topic : snapshot()) ids.add(topic.path("id").asLong());
        assertEquals(20, ids.size());
        assertEquals(ids, QaContentAlignment.OFFICIAL_ROUTE_TOPIC_IDS);
    }

    @Test
    void picksDeriveHintsFromTheLadderAndRevealFromTheCorrectOption() {
        QaContentAlignment.Derived derived = QaContentAlignment.derive(PICK);
        assertNotNull(derived);
        assertEquals("卫所制", derived.hint1(), "按 level 排序并去掉「提示一：」前缀");
        assertEquals("洪武年间", derived.hint2());
        assertEquals("明洪武二十七年", derived.answerReveal());
    }

    @Test
    void ladderWithOneTextLevelClearsTheStaleSecondHint() throws Exception {
        ObjectNode root = (ObjectNode) json.readTree(PICK);
        ArrayNode ladder = root.putArray("hintLadder");
        ladder.addObject().put("level", 1).put("type", "TEXT").put("payload", "看门牌");
        ladder.addObject().put("level", 2).put("type", "ANSWER").put("payload", "答案");
        ladder.addObject().put("level", 3).put("type", "SKIP");
        QaContentAlignment.Derived derived = QaContentAlignment.derive(root);
        assertEquals("看门牌", derived.hint1());
        assertEquals("", derived.hint2(), "旧 hint2 必须被清空,而不是保留另一道题的提示");
    }

    @Test
    void nonPickOrUnjudgedOrBrokenConfigsDeriveNothing() throws Exception {
        assertNull(QaContentAlignment.derive("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"A\"}}"));
        ObjectNode unjudged = (ObjectNode) json.readTree(PICK);
        ((ObjectNode) unjudged.path("qa")).put("judge", false);
        assertNull(QaContentAlignment.derive(unjudged));
        assertNull(QaContentAlignment.derive("{not json"));
        assertNull(QaContentAlignment.derive((String) null));
        ObjectNode noLadderNoCorrect = (ObjectNode) json.readTree(PICK);
        noLadderNoCorrect.remove("hintLadder");
        for (JsonNode option : noLadderNoCorrect.path("qa").path("options")) ((ObjectNode) option).remove("correct");
        assertNull(QaContentAlignment.derive(noLadderNoCorrect));
    }

    @Test
    void multiPickRevealJoinsEveryCorrectLabelAndMissingLadderKeepsTemplateHints() throws Exception {
        ObjectNode root = (ObjectNode) json.readTree(PICK);
        root.remove("hintLadder");
        ((ObjectNode) root.path("qa").path("options").get(2)).put("correct", true);
        QaContentAlignment.Derived derived = QaContentAlignment.derive(root);
        assertEquals("明洪武二十七年；清道光年间", derived.answerReveal());
        assertNull(derived.hint1(), "没有 TEXT 级时不派生,调用方保留模板原值");
        assertNull(derived.hint2());
    }

    @Test
    void qaDisplayOrderIsStableAndIndependentOfAuthoredOrder() throws Exception {
        JsonNode qa = json.readTree(PICK).path("qa");
        List<String> first = ids(AdvancedGamePublicProjection.qaDisplayOrder(qa));
        assertEquals(first, ids(AdvancedGamePublicProjection.qaDisplayOrder(qa)), "同一份配置每次同一顺序");
        ObjectNode reversed = qa.deepCopy();
        ArrayNode options = reversed.putArray("options");
        for (int i = qa.path("options").size() - 1; i >= 0; i--) options.add(qa.path("options").get(i));
        assertEquals(first, ids(AdvancedGamePublicProjection.qaDisplayOrder(reversed)),
                "展示顺序只取决于选项集合,不泄露作者写入的先后");
        assertEquals(4, new HashSet<>(first).size());
    }

    @Test
    void stationsWithTheSameOptionIdsGetDifferentOrders() throws Exception {
        Set<List<String>> orders = new HashSet<>();
        for (int i = 0; i < 12; i++) {
            ObjectNode qa = (ObjectNode) json.readTree(PICK).path("qa");
            qa.put("title", "第 " + i + " 题");
            orders.add(ids(AdvancedGamePublicProjection.qaDisplayOrder(qa)));
        }
        assertTrue(orders.size() > 3, "opt_1..opt_4 命名的各站不能共用一个排列");
    }

    @Test
    void tableTypeAndExplicitOptOutKeepTheAuthoredOrder() throws Exception {
        List<String> authored = List.of("opt_1", "opt_2", "opt_3", "opt_4");
        ObjectNode optOut = (ObjectNode) json.readTree(PICK).path("qa");
        optOut.put("shuffle", false);
        assertEquals(authored, ids(AdvancedGamePublicProjection.qaDisplayOrder(optOut)));
        ObjectNode table = (ObjectNode) json.readTree(PICK).path("qa");
        table.putObject("table");
        assertEquals(authored, ids(AdvancedGamePublicProjection.qaDisplayOrder(table)), "证据表的选项与表行同序");
        ObjectNode type = (ObjectNode) json.readTree(PICK).path("qa");
        type.put("mode", "TYPE");
        assertEquals(authored, ids(AdvancedGamePublicProjection.qaDisplayOrder(type)));
    }

    @Test
    void publicProjectionSendsTheShuffledOrderWithoutSecrets() throws Exception {
        String config = "{\"schemaVersion\":1," + PICK.substring(1);
        JsonNode projected = json.readTree(AdvancedGamePublicProjection.safeConfigJson(config)).path("qa").path("options");
        List<String> expected = ids(AdvancedGamePublicProjection.qaDisplayOrder(json.readTree(PICK).path("qa")));
        assertEquals(expected, ids(projected));
        for (JsonNode option : projected) {
            assertTrue(!option.has("correct") && !option.has("fb"), "correct / fb 仍一字不下发");
        }
    }

    @Test
    void positionLintFlagsMoreThanSixtyPercentInOneSlot() throws Exception {
        List<JsonNode> roots = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            ObjectNode root = (ObjectNode) json.readTree(PICK);
            ((ObjectNode) root.path("qa")).put("shuffle", false).put("title", "题 " + i);
            roots.add(root);
        }
        String message = QaContentAlignment.positionSkew(roots);
        assertNotNull(message);
        assertTrue(message.contains("3/3") && message.contains("第 1 个"), message);
        assertNull(QaContentAlignment.positionSkew(roots.subList(0, 2)), "少于 3 道不统计");
        roots.add(null);
        roots.add(json.readTree("{\"photoCheck\":{\"enabled\":true}}"));
        assertNotNull(QaContentAlignment.positionSkew(roots), "非问答站跳过");
    }

    @Test
    void pinnedOptionOrderWinsOnlyWhenItIsAFullPermutation() throws Exception {
        ObjectNode qa = (ObjectNode) json.readTree(PICK).path("qa");
        qa.putArray("optionOrder").add("opt_3").add("opt_1").add("opt_4").add("opt_2");
        assertEquals(List.of("opt_3", "opt_1", "opt_4", "opt_2"), ids(AdvancedGamePublicProjection.qaDisplayOrder(qa)));
        ObjectNode partial = (ObjectNode) json.readTree(PICK).path("qa");
        partial.putArray("optionOrder").add("opt_3").add("opt_1");
        List<String> seeded = ids(AdvancedGamePublicProjection.qaDisplayOrder((ObjectNode) json.readTree(PICK).path("qa")));
        assertEquals(seeded, ids(AdvancedGamePublicProjection.qaDisplayOrder(partial)), "不完整的顺序当没写");
        ObjectNode optOut = qa.deepCopy();
        optOut.put("shuffle", false);
        assertEquals(List.of("opt_1", "opt_2", "opt_3", "opt_4"), ids(AdvancedGamePublicProjection.qaDisplayOrder(optOut)));
        String projected = AdvancedGamePublicProjection.safeConfigJson("{\"schemaVersion\":1,\"qa\":" + qa + "}");
        assertTrue(!projected.contains("optionOrder"), "固定顺序只留服务端");
    }

    @Test
    void validatorAcceptsOnlyBooleanShuffleAndPermutationOptionOrder() throws Exception {
        AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();
        ObjectNode ok = (ObjectNode) json.readTree("{\"schemaVersion\":1,\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"title\":\"题\","
                + "\"options\":[{\"id\":\"a\",\"label\":\"甲\",\"correct\":true},{\"id\":\"b\",\"label\":\"乙\"}]}}");
        ((ObjectNode) ok.path("qa")).put("shuffle", false).putArray("optionOrder").add("b").add("a");
        validator.validateAndNormalize(ok.toString());
        ObjectNode badShuffle = ok.deepCopy();
        ((ObjectNode) badShuffle.path("qa")).put("shuffle", "no");
        org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(badShuffle.toString()));
        ObjectNode badOrder = ok.deepCopy();
        ((ObjectNode) badOrder.path("qa")).putArray("optionOrder").add("a").add("a");
        org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(badOrder.toString()));
    }

    /**
     * 线上 20 条官方路线(生产导出快照):派生值与题目一致;单靠种子洗牌第一格不再是 99/100;
     * 套上内容草稿生成的 optionOrder(scripts/content/r17_option_order.json)后,每条路线都过 60% 位置 lint。
     */
    @Test
    void officialRoutesAlignAndPassThePositionLintAfterShuffle() throws Exception {
        JsonNode topics = snapshot();
        JsonNode pinned = repoJson("scripts/content/r17_option_order.json");
        Set<String> draftIds = draftUpdateIds();
        int pick = 0;
        int firstSlot = 0;
        for (JsonNode topic : topics) {
            List<JsonNode> roots = new ArrayList<>();
            for (JsonNode node : topic.path("nodes")) {
                JsonNode adv = node.path("adv");
                roots.add(adv);
                QaContentAlignment.Derived derived = QaContentAlignment.derive(adv);
                Integer position = QaContentAlignment.displayedCorrectPosition(adv.path("qa"));
                if (derived == null || position == null) continue;
                pick++;
                if (position == 0) firstSlot++;
                String correct = null;
                for (JsonNode option : adv.path("qa").path("options")) {
                    if (option.path("correct").asBoolean()) correct = option.path("label").asText();
                }
                assertEquals(correct, derived.answerReveal(), node.path("tplId").asText());
                assertNotNull(derived.hint1(), node.path("tplId").asText());
                assertTrue(!derived.hint1().startsWith("提示"), node.path("tplId").asText());
            }
            List<JsonNode> withOrder = new ArrayList<>();
            for (JsonNode node : topic.path("nodes")) {
                // L02 整段重写的站(草稿里没有它的 UPDATE)不按旧快照统计:它们执行 L02 后已不是这份配置
                if (QaContentAlignment.derive(node.path("adv")) != null
                        && !draftIds.contains(node.path("tplId").asText())) continue;
                ObjectNode adv = node.path("adv").deepCopy();
                if (pinned.has(node.path("tplId").asText())) {
                    ((ObjectNode) adv.path("qa")).set("optionOrder", pinned.path(node.path("tplId").asText()));
                }
                withOrder.add(adv);
            }
            assertNull(QaContentAlignment.positionSkew(withOrder), topic.path("name").asText());
        }
        assertEquals(100, pick);
        assertTrue(firstSlot <= 40, "洗牌后落在第一格的不应再是 99/100,实际 " + firstSlot);
    }

    /**
     * r17-L01 自检(审阅意见):本草稿只能在 L02 两份草稿之后执行 —— 每条 UPDATE 都带闸门,闸门数 L02 两个标记行;
     * L02 整段重写配置的模板不在本草稿里(不互相覆盖)。
     */
    @Test
    void contentDraftRunsOnlyAfterL02AndLeavesL02RowsAlone() throws Exception {
        String draft = repoText("sql/draft_r17_content_align.sql");
        String l02 = repoText("sql/draft_20261222_r17_l02_weak5_onsite.sql", "")
                + repoText("sql/draft_20261222_r17_l02_stopgames_reviewed.sql", "");
        java.util.regex.Matcher gate = java.util.regex.Pattern.compile("SET @r17_l02_applied := \\(SELECT COUNT\\(\\*\\) FROM cms_member_template WHERE (.*)\\);").matcher(draft);
        assertTrue(gate.find(), "缺少 L02 执行闸门");
        assertEquals(2, gate.group(1).split(" OR ").length);
        assertTrue(draft.indexOf("SET @r17_l02_applied") < draft.indexOf("START TRANSACTION"));
        int updates = 0;
        for (String line : draft.split("\n")) {
            if (line.startsWith("WHERE id = ")) {
                updates++;
                assertTrue(line.endsWith("AND @r17_l02_applied = 2;"), line);
            }
        }
        assertEquals(draftUpdateIds().size(), updates);
        assertTrue(updates > 0);
        if (!l02.isEmpty()) {
            // 合流后两份 L02 草稿都在仓库里:标记题面必须真的出自 L02,L02 改配置的模板不得出现在本草稿
            java.util.regex.Matcher marker = java.util.regex.Pattern.compile("question_name = '([^']+)'").matcher(gate.group(1));
            while (marker.find()) assertTrue(l02.contains(marker.group(1)), marker.group(1));
            java.util.regex.Matcher l02Row = java.util.regex.Pattern.compile("UPDATE cms_member_template SET ([^\\n]*)\\nWHERE id = (\\d+)").matcher(l02);
            while (l02Row.find()) {
                if (l02Row.group(1).contains("advanced_config_json")) {
                    assertTrue(!draftUpdateIds().contains(l02Row.group(2)), "L02 已重写 " + l02Row.group(2));
                }
            }
        }
    }

    private Set<String> draftUpdateIds() throws Exception {
        Set<String> ids = new HashSet<>();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?m)^WHERE id = (\\d+) ").matcher(repoText("sql/draft_r17_content_align.sql"));
        while (m.find()) ids.add(m.group(1));
        return ids;
    }

    private String repoText(String relative) throws Exception {
        String text = repoText(relative, null);
        if (text == null) throw new IllegalStateException(relative + " not found");
        return text;
    }

    private String repoText(String relative, String fallback) throws Exception {
        for (String candidate : new String[]{"../" + relative, relative}) {
            Path path = Paths.get(candidate);
            if (Files.exists(path)) return new String(Files.readAllBytes(path), java.nio.charset.StandardCharsets.UTF_8);
        }
        return fallback;
    }

    private JsonNode snapshot() throws Exception {
        return repoJson("docs/handoff/official-20-topics-snapshot.json");
    }

    private JsonNode repoJson(String relative) throws Exception {
        for (String candidate : new String[]{"../" + relative, relative}) {
            Path path = Paths.get(candidate);
            if (Files.exists(path)) return json.readTree(path.toFile());
        }
        throw new IllegalStateException(relative + " not found");
    }

    private static List<String> ids(Iterable<JsonNode> options) {
        List<String> ids = new ArrayList<>();
        for (JsonNode option : options) ids.add(option.path("id").asText());
        return ids;
    }
}
