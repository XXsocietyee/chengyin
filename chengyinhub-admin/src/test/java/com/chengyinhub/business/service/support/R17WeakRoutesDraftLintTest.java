package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * r17 L02 内容草稿的发布前检查:把两份 SQL 草稿里写入的每一份 advanced_config_json
 * 交给真正的 {@link AdvancedGameConfigValidator},再把 5 条最弱路线按站点顺序拼成整条线跑 {@link RouteContentLint}。
 *
 * <p>分支终局站与 9913221 只同步三列提示、不写配置,整条线检查时取 docs/handoff/official-20-topics-snapshot.json 里的线上配置。
 */
class R17WeakRoutesDraftLintTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String WEAK5 = "draft_20261222_r17_l02_weak5_onsite.sql";
    private static final String STOPGAMES = "draft_20261222_r17_l02_stopgames_reviewed.sql";
    private static final Set<Long> WEAK5_TOPICS = Set.of(9915101L, 9914501L, 9914801L, 9913201L, 9914701L);
    private static final Pattern UPDATE = Pattern.compile(
            "UPDATE cms_member_template SET (.*?)\\nWHERE id = (\\d+) AND question_name IN \\((.*?)\\)\\n"
                    + "  AND EXISTS \\(SELECT 1 FROM cms_topic_node WHERE id = (\\d+) AND template_id = (\\d+)\\);",
            Pattern.DOTALL);
    private static final Pattern ASSIGN = Pattern.compile("(\\w+) = (?:'((?:[^']|'')*)'|NOW\\(\\))");

    private record Row(long templateId, long nodeId, Map<String, String> sets) {
    }

    private static Path repo(String... parts) {
        for (Path base : new Path[]{Paths.get(".."), Paths.get(".")}) {
            Path p = base.resolve(Paths.get("", parts));
            if (Files.exists(p)) return p;
        }
        throw new IllegalStateException("找不到 " + String.join("/", parts));
    }

    private static List<Row> rows(String draft) throws IOException {
        String sql = Files.readString(repo("sql", draft), StandardCharsets.UTF_8);
        List<Row> out = new ArrayList<>();
        Matcher m = UPDATE.matcher(sql);
        while (m.find()) {
            assertEquals(m.group(2), m.group(5), "守卫里的模板 id 必须与被改的行一致");
            Map<String, String> sets = new LinkedHashMap<>();
            Matcher a = ASSIGN.matcher(m.group(1));
            while (a.find()) sets.put(a.group(1), a.group(2) == null ? null : a.group(2).replace("''", "'"));
            out.add(new Row(Long.parseLong(m.group(2)), Long.parseLong(m.group(4)), sets));
        }
        return out;
    }

    private static List<String> ladder(JsonNode cfg) {
        List<String> texts = new ArrayList<>();
        for (JsonNode h : cfg.path("hintLadder")) texts.add(h.path("payload").asText(""));
        return texts;
    }

    @Test
    void weakRouteDraftPassesValidatorAndRouteLint() throws IOException {
        List<Row> rows = rows(WEAK5);
        assertEquals(53, rows.size(), "5 条线 53 站全部覆盖(D4 音乐站只修提示)");
        AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();
        Map<Long, Row> byTemplate = new LinkedHashMap<>();
        for (Row row : rows) {
            assertTrue(byTemplate.put(row.templateId(), row) == null, "同一模板只改一次:" + row.templateId());
            String adv = row.sets().get("advanced_config_json");
            if (adv == null) {
                // 分支终局站与 9913221:只同步三列提示,不动配置
                assertFalse(row.sets().containsKey("question_name"));
                continue;
            }
            String normalized;
            try {
                normalized = validator.validateAndNormalize(adv);
            } catch (IllegalArgumentException e) {
                throw new AssertionError("#" + row.templateId() + " 校验失败:" + e.getMessage(), e);
            }
            JsonNode cfg = JSON.readTree(normalized);
            assertEquals(JSON.readTree(adv).path("onSite"), cfg.path("onSite"), "onSite 必须原样透传");
            List<String> texts = ladder(cfg);
            assertEquals(3, texts.size(), "#" + row.templateId());
            assertEquals(texts.get(0), row.sets().get("hint1"), "hint1 与阶梯 L1 一致 #" + row.templateId());
            assertEquals(texts.get(1), row.sets().get("hint2"), "hint2 与阶梯 L2 一致 #" + row.templateId());
            assertEquals(texts.get(2), row.sets().get("answer_reveal"), "揭晓与 ANSWER 一致 #" + row.templateId());
        }

        JsonNode snapshot = JSON.readTree(repo("docs", "handoff", "official-20-topics-snapshot.json").toFile());
        int routes = 0;
        for (JsonNode topic : snapshot) {
            long topicId = topic.path("id").asLong();
            if (!WEAK5_TOPICS.contains(topicId)) continue;
            routes++;
            Map<Long, JsonNode> nodes = new LinkedHashMap<>();
            for (JsonNode node : topic.path("nodes")) nodes.put(node.path("id").asLong(), node);
            List<RouteContentLint.Station> route = new ArrayList<>();
            for (JsonNode chapter : topic.path("chapters")) {
                for (JsonNode block : chapter.path("blocks")) {
                    if (!"node".equals(block.path("type").asText())) continue;
                    JsonNode node = nodes.get(block.path("nodeId").asLong());
                    assertNotNull(node);
                    long tpl = node.path("tplId").asLong();
                    Row row = byTemplate.get(tpl);
                    if (row != null) assertEquals(node.path("id").asLong(), row.nodeId(), "节点守卫 #" + tpl);
                    JsonNode cfg = row != null && row.sets().get("advanced_config_json") != null
                            ? JSON.readTree(row.sets().get("advanced_config_json")) : node.path("adv");
                    route.add(new RouteContentLint.Station(tpl, node.path("name").asText(), cfg));
                }
            }
            List<RouteContentLint.Finding> findings = RouteContentLint.lint(route);
            assertEquals(List.of(), findings, topic.path("name").asText() + " " + findings);
        }
        assertEquals(5, routes);
    }

    @Test
    void reviewedStopgamesDraftPassesValidatorAndHintRules() throws IOException {
        List<Row> rows = rows(STOPGAMES);
        assertEquals(14, rows.size());
        AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();
        for (Row row : rows) {
            JsonNode cfg;
            try {
                cfg = JSON.readTree(validator.validateAndNormalize(row.sets().get("advanced_config_json")));
            } catch (IllegalArgumentException e) {
                throw new AssertionError("#" + row.templateId() + " 校验失败:" + e.getMessage(), e);
            }
            List<String> texts = ladder(cfg);
            assertEquals(texts.get(0), row.sets().get("hint1"));
            assertEquals(texts.get(1), row.sets().get("hint2"));
            assertEquals(texts.get(2), row.sets().get("answer_reveal"));
            // 单站规则:这 14 站不是整条路线,只看 L2 / 罗盘 L1 / 答错回复。
            ObjectNode marked = ((ObjectNode) cfg.deepCopy()).set("onSite", JSON.readTree("{\"kind\":\"read\",\"target\":\"-\"}"));
            List<RouteContentLint.Finding> findings = new ArrayList<>(RouteContentLint.lint(List.of(new RouteContentLint.Station(row.templateId(), "", marked))));
            findings.removeIf(f -> f.templateId() == null);
            assertEquals(List.of(), findings, "#" + row.templateId() + " " + findings);
        }
    }
    /**
     * 业主决策 D5(自检复核):站点回复里的故事句一个字都不能新增或改动。
     * 答对回复(outcomeRules.pass.reply)、仍是问答站的正确选项回复必须与线上快照逐字一致;
     * 新玩法自带的到点 / 复原后文字只能是中性的机制说明;线上不是留言站的,不得新增预设短句。
     */
    @Test
    void draftsKeepLiveStoryRepliesVerbatim() throws IOException {
        JsonNode snapshot = JSON.readTree(repo("docs", "handoff", "official-20-topics-snapshot.json").toFile());
        Map<Long, JsonNode> live = new LinkedHashMap<>();
        for (JsonNode topic : snapshot) {
            for (JsonNode node : topic.path("nodes")) live.put(node.path("tplId").asLong(), node.path("adv"));
        }
        int checked = 0;
        for (String draft : List.of(WEAK5, STOPGAMES)) {
            for (Row row : rows(draft)) {
                String adv = row.sets().get("advanced_config_json");
                JsonNode was = live.get(row.templateId());
                if (adv == null || was == null) continue;
                JsonNode cfg = JSON.readTree(adv);
                String id = draft + " #" + row.templateId();
                JsonNode livePass = was.path("outcomeRules").path("pass").path("reply");
                if (livePass.isTextual() && !livePass.asText().isBlank()) {
                    assertEquals(livePass.asText(), cfg.path("outcomeRules").path("pass").path("reply").asText(null),
                            "D5:答对回复必须是线上原文 " + id);
                    checked++;
                }
                if (cfg.has("qa") && was.has("qa")) {
                    String liveCorrect = null;
                    for (JsonNode o : was.path("qa").path("options")) {
                        if (o.path("correct").asBoolean() && o.hasNonNull("fb")) { liveCorrect = o.path("fb").asText(); break; }
                    }
                    for (JsonNode o : cfg.path("qa").path("options")) {
                        if (liveCorrect != null && o.path("correct").asBoolean() && o.has("fb")) {
                            assertEquals(liveCorrect, o.path("fb").asText(), "D5:正确选项回复必须是线上原文 " + id);
                        }
                    }
                }
                if (cfg.has("countdown")) {
                    assertEquals("倒计时结束，可以继续了。", cfg.path("countdown").path("doneText").asText(), "D5:到点文字只写机制 " + id);
                }
                if (cfg.has("mixer")) {
                    for (String k : List.of("captionBefore", "captionAfter")) {
                        String v = cfg.path("mixer").path(k).asText("");
                        assertTrue(v.length() <= 8, "D5:调音台说明只写轨道名,不写故事句 " + id + " " + v);
                    }
                }
                if (cfg.path("note").has("presets") && !was.has("note")) {
                    throw new AssertionError("D5:新增留言预设短句等于新增故事句 " + id);
                }
            }
        }
        assertEquals(60, checked, "两份草稿里有线上答对回复的 60 站全部逐字保留");
    }

    /** 对照组:线上(快照)这 5 条线本身过不了 lint —— 证明这几条规则真能拦住改造前的内容。 */
    @Test
    void liveRoutesBeforeTheDraftFailTheLint() throws IOException {
        JsonNode snapshot = JSON.readTree(repo("docs", "handoff", "official-20-topics-snapshot.json").toFile());
        int failing = 0;
        for (JsonNode topic : snapshot) {
            if (!WEAK5_TOPICS.contains(topic.path("id").asLong())) continue;
            List<RouteContentLint.Station> route = new ArrayList<>();
            for (JsonNode node : topic.path("nodes")) {
                route.add(new RouteContentLint.Station(node.path("tplId").asLong(), node.path("name").asText(), node.path("adv")));
            }
            List<RouteContentLint.Finding> findings = RouteContentLint.lint(route);
            System.out.println("[before] " + topic.path("name").asText() + " " + findings.size() + " findings: "
                    + findings.stream().map(RouteContentLint.Finding::code).distinct().toList());
            if (!findings.isEmpty()) failing++;
        }
        assertEquals(5, failing, "改造前 5 条线都应该过不了");
    }
}
