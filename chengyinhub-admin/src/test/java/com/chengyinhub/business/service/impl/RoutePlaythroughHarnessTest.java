package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.JourneyStory;
import com.chengyinhub.business.domain.route.NodeOutcome;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Action;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Input;
import com.chengyinhub.business.service.impl.AdvancedActionJudgement.Plan;
import com.chengyinhub.business.service.support.AccusationTemplateSupport;
import com.chengyinhub.business.service.support.AdvancedGameConfigValidator;
import com.chengyinhub.business.service.support.AnswerPolicy;
import com.chengyinhub.business.service.support.GameplayOutcomeRules;
import com.chengyinhub.business.service.support.RoutePlayOrder;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * r17-L26 路线走查(后端):把 sql/ 种子与迁移重放出来的每一条城市路线和圣诞颂歌路线
 * (ci/route-playthrough/routes.fixture.json,由 build-fixture.js 生成)装进生产路由内核,把每条路径走到底。
 *
 * <p>只调生产代码,不另写一套规则:
 * 游玩顺序 {@link RoutePlayOrder#sort}、线性快照 {@code TopicRoutePublicationCompiler#linearSnapshot}、
 * 起点 / 终点 {@link TopicRouteEngine#initial} / {@link TopicRouteEngine#advance}、下一站
 * {@code TopicRouteRuntimeServiceImpl#nextLinearNodeId}、判题 {@link AdvancedActionJudgement#evaluate}
 * (每站先错一次再对)、拍照 / 罗盘的跳过 {@code AdvancedActionJudgement#canSkip}、分支选项的效果
 * {@link TopicRouteEngine#applyEffects}、结局 {@code PlayJourneyStoryServiceImpl#pickEnding}。
 *
 * <p>断言:每个状态恰好有一个可达的下一步(当前站唯一、答错后仍停在这一站可重答或有保底 / 跳过);
 * 块流里的站与站点表一一对应;每条分支组合都走到终点并落到恰好一个结局;覆盖写到
 * target/route-playthrough/backend-coverage.json(docs/delivery/r17/L26.md 的表从这里来)。
 */
class RoutePlaythroughHarnessTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long MEMBER = 7L;
    private static final int MAX_FULL_PATHS = 256;
    private static final Map<Long, Map<String, Object>> COVERAGE = new TreeMap<>();

    /** 判题只用到 objectMapper;时钟 / 随机 / attempt 只有传感器挑战开局才用,这里给固定值 */
    /** 服务端时钟:限时类玩法(安静挑战)要真的「过去」那么多秒,走查自己拨表(r17-L34)。 */
    private final long[] clockMs = { 1_766_000_000_000L };
    private final AdvancedActionJudgement judge = new AdvancedActionJudgement(JSON, () -> new Date(clockMs[0]), bound -> 0, () -> 1L);
    private final TopicRouteEngine engine = new TopicRouteEngine();
    private final TopicRoutePublicationCompiler compiler =
            new TopicRoutePublicationCompiler(null, null, null, null, Clock.systemUTC(), JSON, null, null);

    /** 负对照:结果规则跳进分支的 nextStepId 写错 / 指向出不去的步骤 / 本站没分支,走查必须红;写对时放行并从那一步进分支 */
    @Test
    void outcomeJumpIntoBranchMustLandOnAFinishableStep() throws Exception {
        String branch = "\"branch\":{\"enabled\":true,\"startStepId\":\"a\",\"steps\":["
                + "{\"id\":\"a\",\"options\":[{\"id\":\"o1\",\"nextStepId\":\"end\"}]},"
                + "{\"id\":\"loop\",\"options\":[{\"id\":\"o2\",\"nextStepId\":\"loop\"}]},"
                + "{\"id\":\"end\",\"terminal\":true,\"outcomeCode\":\"E1\"}]}";
        java.util.function.Function<String, JsonNode> cfg = (jump) -> {
            try { return JSON.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"x\"}," + branch
                    + ",\"outcomeRules\":{\"version\":1,\"pass\":{\"nextStepId\":\"" + jump + "\"},\"fail\":{\"reply\":\"再想想\"}}}"); }
            catch (Exception e) { throw new IllegalStateException(e); }
        };
        assertOutcomeJumps(cfg.apply("a"), "ok");
        assertEquals("a", entryBranch(cfg.apply("a")).path("startStepId").asText());
        assertEquals("end", entryBranch(cfg.apply("end")).path("startStepId").asText());
        assertThrows(AssertionError.class, () -> assertOutcomeJumps(cfg.apply("nope"), "typo"));
        assertThrows(AssertionError.class, () -> assertOutcomeJumps(cfg.apply("loop"), "stuck"));
        JsonNode noBranch = JSON.readTree("{\"qa\":{\"enabled\":true},\"outcomeRules\":{\"pass\":{\"nextStepId\":\"a\"}}}");
        assertThrows(AssertionError.class, () -> assertOutcomeJumps(noBranch, "no-branch"));
    }

    /** 负对照:限次问答一直答错收成没通过时,本站没有没通过之后的去处 → 走查红;配了 outcomeRules.fail → 放行并记一站 */
    @Test
    void triesExhaustedMustLeadSomewhere() throws Exception {
        String qa = "\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"multi\":false,\"maxTries\":2,\"options\":["
                + "{\"id\":\"a\",\"text\":\"甲\",\"correct\":true},{\"id\":\"b\",\"text\":\"乙\"},{\"id\":\"c\",\"text\":\"丙\"}]}";
        JsonNode withFail = JSON.readTree("{" + qa + ",\"outcomeRules\":{\"version\":1,\"pass\":{\"reply\":\"对\"},\"fail\":{\"reply\":\"错\"}}}");
        exhaustedToFail.clear();
        assertEquals(1, playQa(withFail, withFail.path("qa"), "ok"));
        assertEquals(1, exhaustedToFail.size(), "答错两次次数用完那一支要被走到");
        JsonNode noFail = JSON.readTree("{" + qa + ",\"outcomeRules\":{\"version\":1,\"pass\":{\"reply\":\"对\"}}}");
        assertThrows(AssertionError.class, () -> playQa(noFail, noFail.path("qa"), "dead"));
        exhaustedToFail.clear();
    }

    @TestFactory
    Stream<DynamicTest> everyRouteHasExactlyOneNextActionAndReachesAnEnding() throws Exception {
        JsonNode fixture = JSON.readTree(Files.readString(fixturePath(), StandardCharsets.UTF_8));
        assertEquals("route-playthrough/1", fixture.path("schema").asText(), "夹具版本");
        List<DynamicTest> tests = new ArrayList<>();
        for (JsonNode route : fixture.path("routes")) {
            String name = route.path("topicId").asLong() + " " + route.path("kind").asText() + " " + route.path("name").asText()
                    + " " + route.path("subtitle").asText();
            tests.add(DynamicTest.dynamicTest(name.trim(), () -> walkRoute(route)));
        }
        assertTrue(tests.size() >= 37, "夹具里应有 20 条城市路线 + 17 条圣诞颂歌路线");
        return tests.stream();
    }

    @AfterAll
    static void writeCoverage() throws Exception {
        Path out = Paths.get("target", "route-playthrough", "backend-coverage.json");
        Files.createDirectories(out.getParent());
        Files.writeString(out, JSON.writerWithDefaultPrettyPrinter().writeValueAsString(COVERAGE), StandardCharsets.UTF_8);
    }

    // ------------------------------------------------------------------ 一条路线

    /** 本条路线里「一直答错 → 次数用完收成没通过」的站(按站去重;各分支组合重复走到同一站只记一次) */
    private final Set<String> exhaustedToFail = new LinkedHashSet<>();

    private void walkRoute(JsonNode route) throws Exception {
        exhaustedToFail.clear();
        long topicId = route.path("topicId").asLong();
        List<CmsTopicChapter> chapters = new ArrayList<>();
        Map<Long, JsonNode> chapterById = new LinkedHashMap<>();
        for (JsonNode c : route.path("chapters")) {
            CmsTopicChapter chapter = new CmsTopicChapter();
            chapter.setId(c.path("id").asLong()); chapter.setTopicId(topicId);
            chapter.setSortId(c.path("sortId").isNull() ? null : c.path("sortId").asLong());
            chapters.add(chapter); chapterById.put(chapter.getId(), c);
        }
        List<CmsTopicNode> nodes = new ArrayList<>();
        Map<Long, JsonNode> nodeById = new LinkedHashMap<>();
        for (JsonNode n : route.path("nodes")) {
            CmsTopicNode node = new CmsTopicNode();
            node.setId(n.path("id").asLong()); node.setTopicId(topicId); node.setStatus(1L);
            node.setChapterId(n.path("chapterId").isNull() ? null : n.path("chapterId").asLong());
            node.setSortId(n.path("sortId").isNull() ? null : n.path("sortId").asLong());
            nodes.add(node); nodeById.put(node.getId(), n);
        }
        String where = topicId + " " + route.path("subtitle").asText();
        assertFalse(nodes.isEmpty(), where + ":路线没有可玩的站");

        // 1) 块流与站点表一一对应:块流引用的站必须在本章且在架;在架的站必须出现在本章块流里(否则故事流永远不会停在它那里)
        Map<Long, Long> blockChapterOfNode = new LinkedHashMap<>();
        for (JsonNode c : route.path("chapters")) {
            for (JsonNode b : c.path("blocks")) {
                if (!"node".equals(b.path("type").asText())) continue;
                long nodeId = b.path("nodeId").asLong();
                JsonNode n = nodeById.get(nodeId);
                assertNotNull(n, where + ":第 " + c.path("sortId").asText() + " 章块流引用了不在架的站 " + nodeId + "(故事流会在这里截断且没有站卡)");
                assertEquals(c.path("id").asLong(), n.path("chapterId").asLong(), where + ":站 " + nodeId + " 的块在别的章里");
                assertTrue(blockChapterOfNode.put(nodeId, c.path("id").asLong()) == null, where + ":站 " + nodeId + " 在块流里出现了两次");
            }
        }
        for (CmsTopicNode node : nodes) {
            assertTrue(chapterById.containsKey(node.getChapterId()), where + ":站 " + node.getId() + " 的章 " + node.getChapterId() + " 不存在");
            assertTrue(blockChapterOfNode.containsKey(node.getId()), where + ":站 " + node.getId() + " 不在本章块流里");
        }

        // 2) 生产游玩顺序 + 线性快照 + 引擎起点
        List<CmsTopicNode> ordered = RoutePlayOrder.sort(nodes, chapters);
        String snapshot = compiler.linearSnapshot(ordered);
        TopicRouteEngine.State initial = engine.initial(snapshot);
        assertEquals(ordered.get(0).getId(), initial.getCurrentNodeId(), where + ":引擎起点不是游玩顺序第一站");

        // 3) 分支组合:每个分支站的每个终点都要走到;组合数不大就全组合
        List<Long> branchNodes = new ArrayList<>();
        Map<Long, List<BranchPath>> branchPaths = new LinkedHashMap<>();
        for (CmsTopicNode node : ordered) {
            JsonNode gameplay = nodeById.get(node.getId()).path("gameplay");
            JsonNode branch = gameplay.path("branch");
            assertOutcomeJumps(gameplay, where + " 站 " + node.getId());
            if (enabled(branch)) {
                List<BranchPath> paths = branchPaths(entryBranch(gameplay), where + " 站 " + node.getId());
                assertFalse(paths.isEmpty(), where + ":站 " + node.getId() + " 的分支一条终点都走不到");
                branchNodes.add(node.getId()); branchPaths.put(node.getId(), paths);
            }
        }
        long combos = 1; int widest = 1;
        for (List<BranchPath> p : branchPaths.values()) { combos *= p.size(); widest = Math.max(widest, p.size()); }
        boolean full = combos <= MAX_FULL_PATHS;
        int runs = (int) (full ? combos : widest);

        Map<String, Object> cov = new LinkedHashMap<>();
        Set<String> endingsReached = new LinkedHashSet<>();
        Set<String> kitsCovered = new LinkedHashSet<>();
        int wrongThenRight = 0; int skips = 0; int freeInputs = 0; int chapterChanges = 0;
        List<Long> chapterOrderFirstRun = new ArrayList<>();
        for (int run = 0; run < runs; run++) {
            Map<Long, BranchPath> choice = new LinkedHashMap<>();
            long rest = run;
            for (Long id : branchNodes) {
                List<BranchPath> p = branchPaths.get(id);
                int pick = full ? (int) (rest % p.size()) : run % p.size();
                if (full) rest /= p.size();
                choice.put(id, p.get(pick));
            }
            TopicRouteEngine.State state = initial.copy();
            Set<Long> completed = new LinkedHashSet<>();
            Long previousChapter = null; int previousChapterRank = -1;
            List<Long> chapterIds = new ArrayList<>(chapterById.keySet());
            for (int step = 0; step <= ordered.size(); step++) {
                Long next = TopicRouteRuntimeServiceImpl.nextLinearNodeId(ordered, completed);
                if (next == null) break;
                // 恰好一个下一步:引擎当前站 == 生产「下一站」,且这一站在架
                assertEquals(next, state.getCurrentNodeId(), where + ":第 " + (step + 1) + " 步引擎当前站与下一站不一致");
                assertEquals("ACTIVE", state.getStatus(), where + ":还有站没走,本局却不是进行中");
                JsonNode n = nodeById.get(next);
                long chapterId = n.path("chapterId").asLong();
                int rank = chapterIds.indexOf(chapterId);
                assertTrue(rank >= previousChapterRank, where + ":游玩顺序倒回了前面的章(站 " + next + ")");
                if (previousChapter != null && previousChapter != chapterId) chapterChanges += run == 0 ? 1 : 0;
                if (run == 0 && (previousChapter == null || previousChapter != chapterId)) chapterOrderFirstRun.add(chapterId);
                previousChapter = chapterId; previousChapterRank = rank;

                StationResult r = playStation(n, choice.get(next), state, where);
                wrongThenRight += run == 0 ? r.wrongThenRight : 0; skips += run == 0 ? r.skips : 0; freeInputs += run == 0 ? r.freeInputs : 0;
                kitsCovered.addAll(r.kits);
                completed.add(next);

                Long after = TopicRouteRuntimeServiceImpl.nextLinearNodeId(ordered, completed);
                if (after == null) {
                    // 终点:生产引擎按线性快照的 terminalNodeIds 收局
                    TopicRouteEngine.Decision d = engine.advance(snapshot, state, "CHOICE", new NodeOutcome(next, "COMPLETED", "walk-" + run), 1L);
                    state = d.getState();
                    assertEquals("COMPLETED", state.getStatus(), where + ":最后一站走完本局没有完成");
                } else {
                    state.getCompletedNodeIds().add(next);
                    state.getNodeStates().put(next, "COMPLETED");
                    state.setCurrentNodeId(after); state.setRecommendedNodeId(after);
                    state.getNodeStates().put(after, "PLAYABLE");
                }
            }
            assertEquals(ordered.size(), completed.size(), where + ":没走完所有站就停了(死路)");
            assertEquals("COMPLETED", state.getStatus(), where + ":走完所有站,本局仍未完成");
            endingsReached.add(ending(route, state, chapterById, where));
        }

        // 4) 作者配了的结局都要能走到
        List<String> declared = new ArrayList<>();
        for (JsonNode e : route.path("ending").path("endings")) declared.add(e.path("code").asText());
        List<String> unreachable = new ArrayList<>();
        for (String code : declared) if (!endingsReached.contains(code)) unreachable.add(code);
        assertTrue(unreachable.isEmpty(), where + ":这些结局任何分支组合都走不到:" + unreachable);

        // 最后一站所在章之后、又不是结局章的章:走查记下来(读完最后一站后的收尾)
        List<Long> afterLast = new ArrayList<>();
        long lastChapter = nodeById.get(ordered.get(ordered.size() - 1).getId()).path("chapterId").asLong();
        boolean past = false;
        for (JsonNode c : route.path("chapters")) {
            if (past && !c.path("ending").asBoolean(false)) afterLast.add(c.path("id").asLong());
            if (c.path("id").asLong() == lastChapter) past = true;
        }
        List<Long> noStop = new ArrayList<>();
        for (JsonNode c : route.path("chapters")) {
            boolean hasNode = false; for (JsonNode b : c.path("blocks")) if ("node".equals(b.path("type").asText())) hasNode = true;
            if (!hasNode && !c.path("ending").asBoolean(false) && !afterLast.contains(c.path("id").asLong())) noStop.add(c.path("id").asLong());
        }

        cov.put("kind", route.path("kind").asText());
        cov.put("name", route.path("name").asText());
        cov.put("subtitle", route.path("subtitle").asText());
        cov.put("chapters", chapterById.size());
        cov.put("stations", ordered.size());
        cov.put("chapterChanges", chapterChanges);
        cov.put("branchStations", branchNodes.size());
        cov.put("paths", runs);
        cov.put("pathsExhaustive", full);
        cov.put("wrongThenRight", wrongThenRight);
        cov.put("skipOrFallbackStations", skips);
        cov.put("freeInputStations", freeInputs);
        cov.put("triesExhaustedToFail", exhaustedToFail.size());
        cov.put("kits", new ArrayList<>(kitsCovered));
        cov.put("endingsDeclared", declared);
        cov.put("endingsReached", new ArrayList<>(endingsReached));
        cov.put("noStopChaptersBetween", noStop);
        cov.put("chaptersAfterLastStop", afterLast);
        synchronized (COVERAGE) { COVERAGE.put(topicId, cov); }
    }

    private String ending(JsonNode route, TopicRouteEngine.State state, Map<Long, JsonNode> chapterById, String where) throws Exception {
        JsonNode ending = route.path("ending");
        if (ending.isMissingNode() || ending.isNull() || !ending.path("endings").isArray() || ending.path("endings").isEmpty()) {
            return "完成页";   // 没配剧情结局:本局完成即结束(客户端出完成 / 结算页)
        }
        ObjectNode story = JSON.createObjectNode();
        story.put("schemaVersion", 1);
        story.set("ending", ending.deepCopy());
        JourneyStory parsed = JourneyStory.parse(JSON.writeValueAsString(story));   // 生产校验器同一把尺
        assertNotNull(parsed, where + ":结局配置解析为空");
        JourneyStory.EndingCase chosen = PlayJourneyStoryServiceImpl.pickEnding(parsed.getEnding().getEndings(), state);
        assertNotNull(chosen, where + ":走完了却挑不出结局(没有 fallback)");
        if (chosen.getChapterId() != null) {
            JsonNode chapter = chapterById.get(chosen.getChapterId());
            assertNotNull(chapter, where + ":结局 " + chosen.getCode() + " 指向的章 " + chosen.getChapterId() + " 不存在");
            assertTrue(chapter.path("ending").asBoolean(false), where + ":结局章 " + chosen.getChapterId() + " 未标为结局章");
            boolean readable = false;
            for (JsonNode b : chapter.path("blocks")) if (!"node".equals(b.path("type").asText())) readable = true;
            assertTrue(readable, where + ":结局章 " + chosen.getChapterId() + " 没有可读内容");
        }
        return chosen.getCode();
    }

    // ------------------------------------------------------------------ 一站

    private static final class StationResult {
        int wrongThenRight; int skips; int freeInputs; final List<String> kits = new ArrayList<>();
    }

    private static final Set<String> IGNORED_SECTIONS = Set.of("schemaVersion", "hintLadder", "outcomeRules", "mistakeCooldownSec",
            "backgroundMusic", "present", "answerPolicy", "xp", "accusation", "branchOutcomes",
            // r17-L02 现场题标记 onSite = {kind, target}:作者声明,只给 RouteContentLint 数,公开投影不下发,不是玩法(r17-L34 集成 QA 补)
            "onSite");

    private StationResult playStation(JsonNode node, BranchPath branchChoice, TopicRouteEngine.State routeState, String where) {
        String at = where + " 站 " + node.path("id").asLong() + "「" + node.path("name").asText() + "」";
        StationResult r = new StationResult();
        JsonNode config = node.path("gameplay");
        if (config.isMissingNode() || config.isNull() || !config.isObject() || config.isEmpty()) {
            r.kits.add("arrive");   // 无玩法:到达即完成,下一步就是「我已到达」
            return r;
        }
        int playable = 0;
        var fields = config.fields();
        while (fields.hasNext()) {
            var f = fields.next();
            String kind = f.getKey();
            JsonNode section = f.getValue();
            if (IGNORED_SECTIONS.contains(kind) || !section.isObject() || !enabled(section)) continue;
            playable++;
            r.kits.add(kind + ("qa".equals(kind) ? ":" + section.path("mode").asText() : ""));
            switch (kind) {
                case "qa" -> r.wrongThenRight += playQa(config, section, at);
                case "sort" -> r.wrongThenRight += playSort(config, section, at);
                case "match" -> r.wrongThenRight += playMatch(config, section, at);
                case "classify" -> r.wrongThenRight += playClassify(config, section, at);
                case "hangman" -> r.wrongThenRight += playHangman(config, section, at);
                case "photoCheck", "compass" -> r.skips += escape(config, kind, at);
                // r17-L34:L02 草稿(weak5 / stopgames)上路线的三种玩法
                case "estimate" -> r.wrongThenRight += playEstimate(config, section, at);
                case "barter" -> r.wrongThenRight += playBarter(config, section, at);
                case "quietHold" -> r.skips += playSensorChallenge(config, "quietHold", Action.SUBMIT_QUIET_HOLD, section.path("seconds").asLong(0), at);
                case "ballShake" -> r.skips += playSensorChallenge(config, "ballShake", Action.SUBMIT_BALL_SHAKE, section.path("goal").asLong(0), at);
                case "mixer" -> r.wrongThenRight += playMixer(config, section, at);
                case "countdown" -> playCountdown(config, section, at);
                case "note" -> r.freeInputs++;   // 留一句话:没有对错,提交即过
                case "branch" -> {
                    assertNotNull(branchChoice, at + ":分支站没有分到走法");
                    for (JsonNode effects : branchChoice.effects) engine.applyEffects(effects, routeState);
                }
                default -> fail(at + ":走查还不认识玩法「" + kind + "」—— 在 RoutePlaythroughHarnessTest 补上它的错答 / 正答 / 跳过规则");
            }
        }
        assertTrue(playable > 0, at + ":玩法配置里没有一个开着的玩法(到站后无事可做也没有到达打卡)");
        return r;
    }

    /** 问答:PICK 先点一个错项再点对的;TYPE 先写错再写对;不判对错的选择题每个选项都能过 */
    private int playQa(JsonNode config, JsonNode qa, String at) {
        String mode = qa.path("mode").asText();
        if ("PICK".equals(mode) && !qa.path("judge").asBoolean(true)) {
            for (JsonNode option : qa.path("options")) {
                Plan p = submit(Action.SUBMIT_QA, config, empty(), Map.of("optionId", option.path("id").asText()));
                assertTrue(p.state().path("qa").path("passed").asBoolean(false), at + ":不判对错的选项 " + option.path("id").asText() + " 没过");
            }
            return 0;
        }
        Map<String, Object> wrong; Map<String, Object> right;
        if ("PICK".equals(mode)) {
            List<String> correct = new ArrayList<>(); String wrongId = null;
            for (JsonNode o : qa.path("options")) { if (o.path("correct").asBoolean(false)) correct.add(o.path("id").asText()); else if (wrongId == null) wrongId = o.path("id").asText(); }
            assertFalse(correct.isEmpty(), at + ":选择题没有正确选项(答不过去 = 死路)");
            if (qa.path("multi").asBoolean(false)) { right = Map.of("optionIds", correct); wrong = wrongId == null ? null : Map.of("optionIds", List.of(wrongId)); }
            else { right = Map.of("optionId", correct.get(0)); wrong = wrongId == null ? null : Map.of("optionId", wrongId); }
        } else if ("TYPE".equals(mode)) {
            List<String> answers = AnswerPolicy.answerTextCandidates(qa.path("answerText").asText(""));
            assertFalse(answers.isEmpty(), at + ":填空题没有答案");
            right = Map.of("input", answers.get(0));
            wrong = Map.of("input", wrongText(qa, answers.get(0)));
        } else {
            fail(at + ":走查还不认识问答模式 " + mode);
            return 0;
        }
        return wrongThenRight(Action.SUBMIT_QA, "qa", config, wrong, right, qa, at);
    }

    private int playSort(JsonNode config, JsonNode sort, String at) {
        List<String> right = texts(sort.path("answerOrder"));
        assertFalse(right.isEmpty(), at + ":排序题没有正确顺序");
        List<String> wrong = new ArrayList<>(right); Collections.reverse(wrong);
        if (wrong.equals(right)) wrong = null;
        return wrongThenRight(Action.SUBMIT_SORT, "sort", config, wrong == null ? null : Map.of("order", wrong), Map.of("order", right), sort, at);
    }

    private int playMatch(JsonNode config, JsonNode match, String at) {
        List<List<String>> right = new ArrayList<>();
        for (JsonNode p : match.path("pairs")) right.add(List.of(p.get(0).asText(), p.get(1).asText()));
        assertFalse(right.isEmpty(), at + ":连线题没有正确连线");
        List<List<String>> wrong = null;
        if (right.size() > 1) {   // 右侧整体错一位
            wrong = new ArrayList<>();
            for (int i = 0; i < right.size(); i++) wrong.add(List.of(right.get(i).get(0), right.get((i + 1) % right.size()).get(1)));
        }
        return wrongThenRight(Action.SUBMIT_MATCH, "match", config, wrong == null ? null : Map.of("pairs", wrong), Map.of("pairs", right), match, at);
    }

    private int playClassify(JsonNode config, JsonNode classify, String at) {
        List<String> bins = new ArrayList<>(); for (JsonNode b : classify.path("bins")) bins.add(b.path("id").asText());
        Map<String, Object> right = new LinkedHashMap<>(); Map<String, Object> wrong = new LinkedHashMap<>();
        for (JsonNode item : classify.path("items")) {
            String id = item.path("id").asText(); String bin = classify.path("answer").path(id).asText("");
            assertTrue(bins.contains(bin), at + ":分类题卡片 " + id + " 的答案不在分类里");
            right.put(id, bin); wrong.put(id, bins.get((bins.indexOf(bin) + 1) % bins.size()));
        }
        return wrongThenRight(Action.SUBMIT_CLASSIFY, "classify", config, bins.size() > 1 ? Map.of("placement", wrong) : null,
                Map.of("placement", right), classify, at);
    }

    private int playHangman(JsonNode config, JsonNode hangman, String at) {
        String answer = hangman.path("answer").asText("");
        assertFalse(answer.isEmpty(), at + ":逐字猜词没有答案");
        // 题面已给出的槽(format 里不是 "_" 的字)错答也得照抄,只把空槽里的字倒过来
        List<Integer> blanks = new ArrayList<>();
        JsonNode format = hangman.path("format");
        int[] cps = answer.codePoints().toArray();
        for (int i = 0; i < cps.length; i++) if (!format.isArray() || i >= format.size() || "_".equals(format.get(i).asText())) blanks.add(i);
        int[] w = cps.clone();
        for (int i = 0; i < blanks.size(); i++) w[blanks.get(i)] = cps[blanks.get(blanks.size() - 1 - i)];
        String wrong = new String(w, 0, w.length);
        if (wrong.equals(answer)) wrong = null;
        ObjectNode state = empty();
        int counted = 0;
        if (wrong != null) {
            Plan miss = submit(Action.SUBMIT_HANGMAN, config, state, Map.of("input", wrong));
            assertFalse(Boolean.TRUE.equals(AdvancedActionJudgement.passedFact("SUBMIT_HANGMAN", miss.state())), at + ":逐字猜词写错也过了");
            state = miss.state(); counted = 1;
        }
        Plan hit = submit(Action.SUBMIT_HANGMAN, config, state, Map.of("input", answer));
        assertEquals(Boolean.TRUE, AdvancedActionJudgement.passedFact("SUBMIT_HANGMAN", hit.state()), at + ":逐字猜词写对了没过(答错之后就再也过不去 = 死路)");
        return counted;
    }

    /**
     * 估数(r17-L34):先报一个偏差超出容差的数 —— 不判中;作者没设次数时还能接着猜(不收摊、不写事实),
     * 设了次数就一直报错直到收摊,收摊后判「没过」且本站算走完(猜数字与挑战类同口径,不卡人);再从头报准数必须判过。
     */
    private int playEstimate(JsonNode config, JsonNode est, String at) {
        double answer = est.path("answer").asDouble(); double tol = est.path("tolerance").asDouble();
        double min = est.path("min").asDouble(); double max = est.path("max").asDouble();
        assertTrue(answer >= min && answer <= max, at + ":估数正确答案不在可报范围 [" + min + ", " + max + "] 里(报不出来 = 死路)");
        Double wrong = null;
        for (double cand : new double[] { answer + tol * 3 + 1, answer - tol * 3 - 1, answer + tol + 1, answer - tol - 1, max, min }) {
            if (cand >= min && cand <= max && Math.abs(cand - answer) > tol) { wrong = cand; break; }
        }
        ObjectNode state = empty();
        int counted = 0;
        if (wrong != null) {
            int maxTries = Math.max(0, est.path("maxTries").asInt(0));
            Plan miss = submit(Action.SUBMIT_ESTIMATE, config, state, Map.of("value", wrong));
            assertNotEquals("HIT", miss.state().path("estimate").path("tier").asText(), at + ":估数报错也判中了");
            if (maxTries == 1) {
                assertTrue(miss.state().path("estimate").path("finished").asBoolean(false), at + ":估数只给 1 次,报错后却没收摊");
                assertEquals(Boolean.FALSE, AdvancedActionJudgement.passedFact("SUBMIT_ESTIMATE", miss.state()), at + ":估数收摊后没有落成「没过」");
                exhaustedToFail.add(at + "/estimate");
            } else {
                assertFalse(miss.state().path("estimate").path("finished").asBoolean(false), at + ":估数还有机会却收摊了(不能重答)");
                Plan hit = submit(Action.SUBMIT_ESTIMATE, config, miss.state(), Map.of("value", answer));
                assertEquals(Boolean.TRUE, AdvancedActionJudgement.passedFact("SUBMIT_ESTIMATE", hit.state()), at + ":估数报错一次之后报准数判不过(死路)");
                ObjectNode probe = empty();
                for (int i = 1; i <= EXHAUST_PROBE; i++) {
                    probe = submit(Action.SUBMIT_ESTIMATE, config, probe, Map.of("value", wrong)).state();
                    if (probe.path("estimate").path("finished").asBoolean(false)) {
                        assertEquals(Boolean.FALSE, AdvancedActionJudgement.passedFact("SUBMIT_ESTIMATE", probe), at + ":估数次数用完没有落成「没过」");
                        assertTrue(probe.path("estimate").path("submitted").asBoolean(false), at + ":估数次数用完本站没算走完(会卡住)");
                        exhaustedToFail.add(at + "/estimate");
                        break;
                    }
                }
            }
            counted = 1;
        }
        Plan hit = submit(Action.SUBMIT_ESTIMATE, config, empty(), Map.of("value", answer));
        assertEquals(Boolean.TRUE, AdvancedActionJudgement.passedFact("SUBMIT_ESTIMATE", hit.state()), at + ":估数报准数判不过");
        return counted;
    }

    /**
     * 以物换物(r17-L34):穷举换法(最多 6 条,≤ 1956 种顺序)找一条满足全部目标的 —— 一条都没有就是死路;
     * 错答 = 一步合法但不达标的换法,交上去必须判错且还能再交(或作者设了次数);再交对的必须判过。
     */
    private int playBarter(JsonNode config, JsonNode barter, String at) {
        List<String> start = texts(barter.path("start"));
        Map<String, JsonNode> offers = new LinkedHashMap<>();
        for (JsonNode o : barter.path("offers")) offers.put(o.path("id").asText(), o);
        List<String> right = barterSolve(barter, start, offers, new ArrayList<>());
        assertNotNull(right, at + ":以物换物没有任何一条换法能满足全部目标(死路)");
        List<String> wrong = null;
        for (String id : offers.keySet()) {
            List<String> bag = new ArrayList<>(start);
            if (!bag.remove(offers.get(id).path("give").asText())) continue;
            bag.add(offers.get(id).path("get").asText());
            if (!barterMet(barter, bag)) { wrong = List.of(id); break; }
        }
        return wrongThenRight(Action.SUBMIT_BARTER, "barter", config, wrong == null ? null : Map.of("order", wrong), Map.of("order", right), barter, at);
    }

    private static List<String> barterSolve(JsonNode barter, List<String> bag, Map<String, JsonNode> offers, List<String> used) {
        if (!used.isEmpty() && barterMet(barter, bag)) return new ArrayList<>(used);
        if (used.size() >= 6) return null;
        for (Map.Entry<String, JsonNode> e : offers.entrySet()) {
            if (used.contains(e.getKey())) continue;
            List<String> next = new ArrayList<>(bag);
            if (!next.remove(e.getValue().path("give").asText())) continue;
            next.add(e.getValue().path("get").asText());
            used.add(e.getKey());
            List<String> found = barterSolve(barter, next, offers, used);
            used.remove(used.size() - 1);
            if (found != null) return found;
        }
        return null;
    }

    private static boolean barterMet(JsonNode barter, List<String> bag) {
        for (JsonNode goal : barter.path("goals")) {
            String want = goal.path("need").isTextual() ? goal.path("need").asText() : goal.path("keep").asText("");
            if (!bag.contains(want)) return false;
        }
        return true;
    }

    /**
     * 安静挑战 / 弹球(r17-L34):服务端开表 → 撑满秒数 / 摇够次数 → 判过;不够 → 判没过,但这一局「交了」本站就算走完
     * (挑战类口径:没过也不卡人,AdvancedActionJudgement 收尾判定看 submitted);传感器读不出 / 拒权限时必须能跳过。
     */
    private int playSensorChallenge(JsonNode config, String game, Action submit, long goal, String at) {
        assertTrue(goal > 0, at + ":" + game + " 没有配目标(永远达不到)");
        boolean quiet = "quietHold".equals(game);
        long needMs = quiet ? goal * 1000L : (goal * 1000L + 11) / 12 + 1000L;   // 弹球:服务端按每秒最多 12 下复核
        ObjectNode state = submit(Action.START_CHALLENGE, config, empty(), Map.of("game", game)).state();
        clockMs[0] += needMs;
        Plan pass = submit(submit, config, state, quiet ? Map.of("heldMs", goal * 1000L) : Map.of("hits", goal));
        assertTrue(pass.state().path(game).path("passed").asBoolean(false), at + ":" + game + " 达标了没判过");
        state = submit(Action.START_CHALLENGE, config, empty(), Map.of("game", game)).state();
        clockMs[0] += 2000L;
        Plan low = submit(submit, config, state, quiet ? Map.of("heldMs", 1000L) : Map.of("hits", Math.max(0L, goal - 1)));
        assertFalse(low.state().path(game).path("passed").asBoolean(true), at + ":" + game + " 没达标也判过了");
        assertTrue(low.state().path(game).path("submitted").asBoolean(false), at + ":" + game + " 没达标后这一局没交上(本站走不完)");
        exhaustedToFail.add(at + "/" + game);
        // 拒权限 / 读不出:作者允许就当场跳;没勾 allowSkip 时走生产的自玩口径(建局记 soloNoLead,拒权一次到门槛)
        // —— 组队局由队长放行(LEADER),走查不模拟队长。
        if (AdvancedActionJudgement.canSkip(config, empty(), game, MEMBER)) return escape(config, game, at);
        ObjectNode solo = empty(); solo.with(game).put("soloNoLead", true);
        solo = submit(Action.REPORT_SENSOR_FAILURE, config, solo, Map.of("game", game, "denied", true)).state();
        assertTrue(AdvancedActionJudgement.canSkip(config, solo, game, MEMBER), at + ":" + game + " 拒了权限也跳不过(自玩会卡死)");
        Plan skipped = submit(Action.SKIP_SENSOR_STATION, config, solo, Map.of("game", game));
        assertEquals(Boolean.FALSE, AdvancedActionJudgement.passedFact("SKIP_SENSOR_STATION", skipped.state()), at + ":跳过没有落成「跳过」");
        return 1;
    }

    /** 调音台(r17-L34):选错轨判错且可再交(或作者设了次数),选对轨并打开它判过。 */
    private int playMixer(JsonNode config, JsonNode mixer, String at) {
        String answer = mixer.path("answer").asText("");
        String wrongTrack = null;
        for (JsonNode t : mixer.path("tracks")) if (!answer.equals(t.path("id").asText())) { wrongTrack = t.path("id").asText(); break; }
        assertFalse(answer.isEmpty(), at + ":调音台没有答案轨");
        return wrongThenRight(Action.SUBMIT_MIXER, "mixer", config,
                wrongTrack == null ? null : Map.of("trackId", wrongTrack, "unmuted", List.of(wrongTrack)),
                Map.of("trackId", answer, "unmuted", List.of(answer)), mixer, at);
    }

    /** 倒计时(r17-L34):没到点交被拒(不算一次、还能再交),到点再交必须判过 —— 没有失败分支,等够就走。 */
    private void playCountdown(JsonNode config, JsonNode countdown, String at) {
        long seconds = countdown.path("seconds").asLong(0);
        ObjectNode state = submit(Action.START_CHALLENGE, config, empty(), Map.of("game", "countdown")).state();
        if (seconds > 2) {
            ObjectNode early = state;
            assertThrows(IllegalStateException.class, () -> judge.evaluate(Action.SUBMIT_COUNTDOWN, new Input(config, early, Map.of(), 0, MEMBER)),
                    at + ":倒计时没到点也交上了");
            assertFalse(state.path("countdown").path("submitted").asBoolean(false), at + ":倒计时提前交被拒后这一局却记成交过了(再也交不上)");
        }
        clockMs[0] += seconds * 1000L;
        Plan done = submit(Action.SUBMIT_COUNTDOWN, config, state, Map.of());
        assertTrue(done.state().path("countdown").path("passed").asBoolean(false), at + ":倒计时到点交了没判过");
    }

    /** 先错一次:必须没过且还能再答(或作者配了保底);再对一次:必须过 */
    private int wrongThenRight(Action action, String kit, JsonNode config, Map<String, Object> wrong, Map<String, Object> right,
                               JsonNode section, String at) {
        ObjectNode state = empty();
        int counted = 0;
        if (wrong != null) {
            Plan miss = submit(action, config, state, wrong);
            Boolean outcome = AdvancedActionJudgement.judgedOutcome(action.name(), miss.state());
            assertEquals(Boolean.FALSE, outcome, at + ":" + kit + " 答错也判过了");
            boolean finished = miss.state().path(kit).path("finished").asBoolean(false) || miss.state().path(kit).path("passed").asBoolean(false);
            if (finished) {
                // 次数用完:必须是作者明说的上限(maxTries>0)或生产固定的指认机会(r17 L09:指认 1–2 次),
                // 且收成「没通过」后本站有去处,不然答错一次就没有下一步
                assertTrue(section.path("maxTries").asInt(0) > 0 || AccusationTemplateSupport.isEnabled(config),
                        at + ":" + kit + " 答错一次就结束了,却没有配次数上限 / 保底");
                assertFailLeadsOn(config, miss.state(), kit, at);
                exhaustedToFail.add(at + "/" + kit);
                return 1;
            }
            state = miss.state(); counted = 1;
        }
        Plan hit = submit(action, config, state, right);
        assertEquals(Boolean.TRUE, AdvancedActionJudgement.judgedOutcome(action.name(), hit.state()),
                at + ":" + kit + (wrong == null ? " 正确答案判不过" : " 答错一次之后正确答案判不过(死路)"));
        if (wrong != null) exhaust(action, kit, config, wrong, at);
        return counted;
    }

    /** 一直答错的探针上限:超过这么多次还能再答 = 不限次(作者 maxTries 0),不是死路 */
    private static final int EXHAUST_PROBE = 12;

    /**
     * 次数用完那一支(「能过 / 能不过 / 能重答」里的「能不过」):从头一直交错答,生产判题要么一直允许重答,
     * 要么在有限次数内收成「没通过」(作者 maxTries、r17 L09 指认固定 1–2 次),收尾时本站必须有没通过之后的去处。
     */
    private void exhaust(Action action, String kit, JsonNode config, Map<String, Object> wrong, String at) {
        ObjectNode state = empty();
        for (int i = 1; i <= EXHAUST_PROBE; i++) {
            Plan miss = submit(action, config, state, wrong);
            assertEquals(Boolean.FALSE, AdvancedActionJudgement.judgedOutcome(action.name(), miss.state()), at + ":" + kit + " 第 " + i + " 次答错判过了");
            if (miss.state().path(kit).path("finished").asBoolean(false)) {
                assertFailLeadsOn(config, miss.state(), kit, at + "(答错 " + i + " 次次数用完)");
                exhaustedToFail.add(at + "/" + kit);
                return;
            }
            state = miss.state();
        }
    }

    /** 收成「没通过」:passed 必须是假,且作者写了没通过之后(outcomeRules.fail)或指认的「指认错误」画面(accusation.loseScreen) */
    private static void assertFailLeadsOn(JsonNode config, JsonNode state, String kit, String at) {
        assertFalse(state.path(kit).path("passed").asBoolean(false), at + ":" + kit + " 次数用完却记成通过");
        boolean failRule = config.path("outcomeRules").has("fail");
        boolean lose = AccusationTemplateSupport.isEnabled(config) && !config.path("accusation").path("loseScreen").asText("").isBlank();
        assertTrue(failRule || lose || !config.path("outcomeRules").isObject(),
                at + ":" + kit + " 次数用完收成没通过,但没有配没通过之后的去处(outcomeRules.fail / accusation.loseScreen)—— 死路");
    }

    /** 拍照 / 罗盘:真机上可能读不出、拍不过 —— 必须能跳过(生产 canSkip + 真跑一次 SKIP_SENSOR_STATION),拍照还可以是次数用完保底通过 */
    private int escape(JsonNode config, String kind, String at) {
        ObjectNode state = empty();
        boolean canSkip = AdvancedActionJudgement.canSkip(config, state, kind, MEMBER);
        boolean fallbackPass = "photoCheck".equals(kind) && "pass".equals(config.path(kind).path("fallback").asText(""))
                && config.path(kind).path("maxTries").asInt(0) > 0;
        assertTrue(canSkip || fallbackPass, at + ":" + kind + " 拍不过 / 读不出时既不能跳过也没有保底通过(真机上会卡死)");
        if (canSkip) {
            Plan skipped = submit(Action.SKIP_SENSOR_STATION, config, state, Map.of("game", kind));
            assertEquals(Boolean.FALSE, AdvancedActionJudgement.passedFact("SKIP_SENSOR_STATION", skipped.state()), at + ":跳过没有落成「跳过」");
        }
        return 1;
    }

    private Plan submit(Action action, JsonNode config, ObjectNode state, Map<String, Object> payload) {
        try {
            return judge.evaluate(action, new Input(config, state, payload, 0, MEMBER));
        } catch (RuntimeException e) {
            throw new AssertionError(action + " 被拒:" + e.getMessage() + " payload=" + payload, e);
        }
    }

    private static String wrongText(JsonNode qa, String answer) {
        // 有字符池时错答也只能用池里的字(池外的字直接拒收、不算一次作答)
        StringBuilder pool = new StringBuilder();
        for (JsonNode c : qa.path("pool")) pool.append(c.asText());
        for (JsonNode c : qa.path("letterPool")) pool.append(c.asText());
        if (pool.length() > 0) {
            String reversed = new StringBuilder(answer).reverse().toString();
            if (!reversed.equals(answer)) return reversed;
            return String.valueOf(pool.charAt(0)).repeat(Math.max(1, answer.length()));
        }
        return "走查错答" + answer.length();
    }

    // ------------------------------------------------------------------ 分支

    private static final class BranchPath {
        final List<JsonNode> effects = new ArrayList<>(); String outcome;
    }

    /**
     * 分支步骤图:不能有悬空 nextStepId、不能有无选项的非终点;「再看一次」这类回到前面步骤的选项是重答,允许,
     * 但从起点能到的每一步都必须还能走到某个终点(否则选进去就出不来)。终点走法按简单路径枚举(回头的选项不展开)。
     */
    private List<BranchPath> branchPaths(JsonNode branch, String at) {
        Map<String, JsonNode> steps = new LinkedHashMap<>();
        for (JsonNode s : branch.path("steps")) steps.put(s.path("id").asText(), s);
        String start = branch.path("startStepId").asText();
        // 可达的步骤
        Set<String> reachable = new LinkedHashSet<>(); List<String> queue = new ArrayList<>(List.of(start));
        while (!queue.isEmpty()) {
            String id = queue.remove(0);
            if (!reachable.add(id)) continue;
            JsonNode step = steps.get(id);
            assertNotNull(step, at + ":分支指向不存在的步骤 " + id);
            if (!step.path("terminal").asBoolean(false)) {
                assertTrue(step.path("options").size() > 0, at + ":分支步骤 " + id + " 不是终点却没有选项(死路)");
                for (JsonNode o : step.path("options")) queue.add(o.path("nextStepId").asText());
            }
        }
        // 每个可达步骤都能走到终点(反向不动点)
        Set<String> canFinish = new LinkedHashSet<>();
        for (boolean grew = true; grew; ) {
            grew = false;
            for (String id : reachable) {
                if (canFinish.contains(id)) continue;
                JsonNode step = steps.get(id);
                boolean ok = step.path("terminal").asBoolean(false);
                for (JsonNode o : step.path("options")) ok |= canFinish.contains(o.path("nextStepId").asText());
                if (ok) { canFinish.add(id); grew = true; }
            }
        }
        for (String id : reachable) assertTrue(canFinish.contains(id), at + ":分支步骤 " + id + " 选进去就再也走不到终点(死循环)");
        List<BranchPath> out = new ArrayList<>();
        walkBranch(branch, steps, start, new ArrayList<>(), new LinkedHashSet<>(), out, at);
        return out;
    }

    /**
     * 结果规则跳进分支(outcomeRules.pass / fail / 选项 after 的 nextStepId,运行期 GameplayOutcomeEngine 结算后由它定分支当前步):
     * 目标必须是本站分支里真有的一步,且从那一步还能走到某个终点 —— 例如 r17 L11 终局站先过 typein 汇总谜题、
     * 答对后 pass.nextStepId 进原分支起点;写错一个 id 就是「答对了却进不去结局」。只读生产的 GameplayOutcomeRules.visit。
     */
    private void assertOutcomeJumps(JsonNode gameplay, String at) {
        if (gameplay == null || !gameplay.isObject()) return;
        GameplayOutcomeRules.visit(gameplay, (path, row) -> {
            if (!row.has("nextStepId")) return;
            String target = row.path("nextStepId").asText();
            JsonNode branch = gameplay.path("branch");
            assertTrue(enabled(branch), at + ":" + path + ".nextStepId=" + target + " 但本站没有开分支(死路)");
            boolean exists = false;
            for (JsonNode s : branch.path("steps")) exists |= target.equals(s.path("id").asText());
            assertTrue(exists, at + ":" + path + ".nextStepId=" + target + " 不是本站分支里的步骤(死路)");
            ObjectNode from = branch.deepCopy(); from.put("startStepId", target);
            assertFalse(branchPaths(from, at + " · " + path).isEmpty(), at + ":" + path + " 进分支后一条终点都走不到");
        });
    }

    /** 分支实际入口:配了 outcomeRules.pass.nextStepId 的站,答对后从那一步进分支,不是 startStepId */
    private static JsonNode entryBranch(JsonNode gameplay) {
        JsonNode branch = gameplay.path("branch");
        JsonNode jump = gameplay.path("outcomeRules").path("pass").path("nextStepId");
        if (!jump.isTextual() || jump.asText().equals(branch.path("startStepId").asText())) return branch;
        ObjectNode from = branch.deepCopy(); from.put("startStepId", jump.asText());
        return from;
    }

    private void walkBranch(JsonNode branch, Map<String, JsonNode> steps, String stepId, List<JsonNode> effects, Set<String> seen,
                            List<BranchPath> out, String at) {
        JsonNode step = steps.get(stepId);
        if (!seen.add(stepId)) return;   // 回到走过的步骤 = 重答,上面已证明它能走到终点
        if (step.path("terminal").asBoolean(false)) {
            String code = AdvancedGameConfigValidator.resolveBranchOutcomeCode(branch, step);
            assertFalse(code == null || code.isEmpty(), at + ":分支终点 " + stepId + " 没有 outcomeCode");
            BranchPath p = new BranchPath(); p.effects.addAll(effects); p.outcome = code; out.add(p);
        } else {
            assertTrue(step.path("options").size() > 0, at + ":分支步骤 " + stepId + " 不是终点却没有选项(死路)");
            for (JsonNode option : step.path("options")) {
                List<JsonNode> next = new ArrayList<>(effects);
                if (option.path("effects").isArray()) next.add(option.path("effects"));
                walkBranch(branch, steps, option.path("nextStepId").asText(), next, new LinkedHashSet<>(seen), out, at);
            }
        }
    }

    // ------------------------------------------------------------------ 杂项

    private static boolean enabled(JsonNode section) {
        return section != null && section.isObject() && section.path("enabled").asBoolean(true);
    }

    private static List<String> texts(JsonNode array) { List<String> out = new ArrayList<>(); for (JsonNode x : array) out.add(x.asText()); return out; }

    private static ObjectNode empty() { return JSON.createObjectNode(); }

    private static Path fixturePath() {
        Path dir = Paths.get("").toAbsolutePath();
        for (int i = 0; i < 4 && dir != null; i++, dir = dir.getParent()) {
            Path p = dir.resolve("ci").resolve("route-playthrough").resolve("routes.fixture.json");
            if (Files.exists(p)) return p;
        }
        throw new AssertionError("找不到 ci/route-playthrough/routes.fixture.json(先跑 node ci/route-playthrough/build-fixture.js)");
    }

    @SuppressWarnings("unused")
    private static ArrayNode array(JsonNode... items) { ArrayNode a = JSON.createArrayNode(); for (JsonNode x : items) a.add(x); return a; }
}
