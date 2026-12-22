package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.dto.ChapterBlockDTO;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.domain.dto.NodeDTO;
import com.chengyinhub.business.exception.ChapterFlowValidationException;
import com.chengyinhub.business.service.support.AdvancedGameConfigValidator;
import com.chengyinhub.business.service.support.BranchChoiceLint;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.chengyinhub.business.util.ChapterBlockReadSupport;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** r17 #13 选择可见化:remember、章节 when 完整故事词汇、发布 lint。 */
class StoryChoiceEchoR17Test {
    private final ObjectMapper json = new ObjectMapper();

    private ChapterDTO chapter(ChapterBlockDTO conditional) {
        ChapterDTO chapter = new ChapterDTO();
        chapter.setSchemaVersion(1);
        chapter.setRequired(1);
        chapter.setNodes(Collections.singletonList(new NodeDTO()));
        ChapterBlockDTO text = new ChapterBlockDTO();
        text.setType("text");
        text.setContent("正文一");
        ChapterBlockDTO node = new ChapterBlockDTO();
        node.setType("node");
        node.setNodeIndex(0);
        chapter.setBlocks(Arrays.asList(text, conditional, node));
        return chapter;
    }

    private ChapterBlockDTO when(String content, String condition) throws Exception {
        ChapterBlockDTO text = new ChapterBlockDTO();
        text.setType("text");
        text.setContent(content);
        text.setWhen(json.readTree(condition));
        return text;
    }

    @Test void chapterWhenAcceptsFullVocabularyAndProjectsByState() throws Exception {
        String condition = "{\"op\":\"AND\",\"conditions:\":[]}";
        assertThrows(ChapterFlowValidationException.class, () -> ChapterFlowCompiler.compileChapterFlow(
                Collections.singletonList(chapter(when("坏", condition)))));
        ChapterBlockDTO callback = when("老周还记得你借过的伞。",
                "{\"op\":\"AND\",\"conditions\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.lent_umbrella\"},"
                        + "{\"op\":\"ENV_IN\",\"key\":\"weather\",\"values\":[\"rain\"]}]}");
        String blocks = ChapterFlowCompiler.compileChapterFlow(Collections.singletonList(chapter(callback)))
                .getChapters().get(0).materializeBlocks(Collections.singletonList(99L));
        List<Object> rows = json.readValue(blocks, new TypeReference<List<Object>>() { });

        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getTags().add("tag.lent_umbrella");
        assertFalse(String.valueOf(ChapterBlockReadSupport.projectForPlayer(rows, Collections.<Long>emptySet(), state))
                .contains("借过的伞"), "没下雨:条件不成立");
        state.getEnvironment().put("weather", "rain");
        assertTrue(String.valueOf(ChapterBlockReadSupport.projectForPlayer(rows, Collections.<Long>emptySet(), state))
                .contains("借过的伞"), "隔章回收 + 环境键");
        assertFalse(String.valueOf(ChapterBlockReadSupport.projectForPlayer(rows, Collections.<Long>emptySet(),
                Collections.singleton("tag.lent_umbrella"))).contains("借过的伞"), "只有标签时复合条件不下发");

        ChapterBlockDTO counter = when("你已经第三次来了。", "{\"op\":\"GTE\",\"var\":\"counter.visits\",\"value\":3}");
        ChapterFlowCompiler.compileChapterFlow(Collections.singletonList(chapter(counter)));
    }

    @Test void legacyHasTagWhenStillWorksWithTagsOnly() throws Exception {
        String blocks = ChapterFlowCompiler.compileChapterFlow(Collections.singletonList(chapter(
                when("你本来想当画师。", "{\"op\":\"HAS_TAG\",\"value\":\"tag.m_painter\"}"))))
                .getChapters().get(0).materializeBlocks(Collections.singletonList(99L));
        List<Object> rows = json.readValue(blocks, new TypeReference<List<Object>>() { });
        assertTrue(String.valueOf(ChapterBlockReadSupport.projectForPlayer(rows, Collections.<Long>emptySet(),
                Collections.singleton("tag.m_painter"))).contains("画师"));
    }

    @Test void branchRememberIsValidatedButOptional() throws Exception {
        String base = "{\"schemaVersion\":1,\"branch\":{\"enabled\":true,\"startStepId\":\"s1\",\"steps\":["
                + "{\"id\":\"s1\",\"options\":[{\"id\":\"a\",\"label\":\"帮他\",\"nextStepId\":\"end\",\"remember\":\"%s\"}]},"
                + "{\"id\":\"end\",\"terminal\":true,\"options\":[]}]}}";
        new AdvancedGameConfigValidator().validateAndNormalize(String.format(base, "老周"));
        assertThrows(IllegalArgumentException.class, () -> new AdvancedGameConfigValidator()
                .validateAndNormalize(String.format(base, "一个名字特别特别长的角色叫什么呢")));
    }

    private JsonNode branch(String effects) throws Exception {
        return json.readTree("{\"branch\":{\"enabled\":true,\"startStepId\":\"s1\",\"steps\":["
                + "{\"id\":\"s1\",\"options\":[{\"id\":\"a\",\"label\":\"A\",\"nextStepId\":\"end\"" + effects + "},"
                + "{\"id\":\"b\",\"label\":\"B\",\"nextStepId\":\"end\"}]},"
                + "{\"id\":\"end\",\"terminal\":true,\"outcomeCode\":\"DONE\",\"options\":[]}]}}");
    }

    @Test void publishLintIsOffUntilOwnerFlipsTheSwitch() throws Exception {
        // 自检 #2:默认关;只有 sys_config 写 true 才拦
        assertFalse(BranchChoiceLint.enabled(null));
        assertFalse(BranchChoiceLint.enabled(""));
        assertFalse(BranchChoiceLint.enabled("1"));
        assertFalse(BranchChoiceLint.enabled("false"));
        assertTrue(BranchChoiceLint.enabled(" TRUE "));
        String compiler = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(
                "../chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/TopicRoutePublicationCompiler.java")),
                java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(compiler.contains("private java.util.function.BooleanSupplier branchChoiceLintOn = () -> false;"));
        assertTrue(compiler.contains("if (branchChoiceLintOn.getAsBoolean()) assertBranchChoicesEcho("));
        String sql = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(
                "../sql/draft_20261222_r17_branch_choice_lint_on.sql")), java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(sql.contains(BranchChoiceLint.CONFIG_KEY));
    }

    @Test void publishLintBlocksSilentChoices() throws Exception {
        JsonNode quiet = branch("");
        JsonNode tagged = branch(",\"effects\":[{\"op\":\"ADD_TAG\",\"value\":\"tag.helped\"}]");
        String endingReads = "{\"ending\":{\"endings\":[{\"id\":\"good\",\"when\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.helped\"}]}]}}";
        JsonNode chapterCallback = json.readTree("{\"thoughtChapters\":[{\"blocks\":[{\"type\":\"text\",\"when\":{\"op\":\"HAS_TAG\",\"value\":\"tag.helped\"}}]}]}");

        List<String> silent = BranchChoiceLint.problems(Arrays.asList(new BranchChoiceLint.Station(1L, quiet),
                new BranchChoiceLint.Station(2L, null)), List.of(), endingReads);
        assertEquals(1, silent.size());
        assertTrue(silent.get(0).contains("没有任何效果"));

        List<String> uncalled = BranchChoiceLint.problems(Arrays.asList(new BranchChoiceLint.Station(1L, tagged),
                new BranchChoiceLint.Station(2L, null)), List.of(), "");
        assertTrue(uncalled.get(0).contains("回收"), String.valueOf(uncalled));
        assertTrue(BranchChoiceLint.problems(Arrays.asList(new BranchChoiceLint.Station(1L, tagged),
                new BranchChoiceLint.Station(2L, null)), List.of(chapterCallback), "").isEmpty(), "中途分支被章节回收");

        List<String> finalNoEnding = BranchChoiceLint.problems(List.of(new BranchChoiceLint.Station(9L, tagged)),
                List.of(chapterCallback), "");
        assertTrue(finalNoEnding.get(0).contains("终局分支"), "终局分支必须被结局读,章节回收不算");
        assertTrue(BranchChoiceLint.problems(List.of(new BranchChoiceLint.Station(9L, tagged)), List.of(), endingReads).isEmpty());
        assertThrows(IllegalArgumentException.class, () -> BranchChoiceLint.assertPublishable(
                List.of(new BranchChoiceLint.Station(9L, quiet)), List.of(), endingReads));
    }

    @Test void branchThatRoutesToDifferentOutcomesIsNotSilentButStillNeedsCallback() throws Exception {
        JsonNode routing = json.readTree("{\"branch\":{\"enabled\":true,\"startStepId\":\"s1\",\"steps\":["
                + "{\"id\":\"s1\",\"options\":[{\"id\":\"a\",\"label\":\"A\",\"nextStepId\":\"x\"},{\"id\":\"b\",\"label\":\"B\",\"nextStepId\":\"y\"}]},"
                + "{\"id\":\"x\",\"terminal\":true,\"outcomeCode\":\"X\",\"options\":[]},"
                + "{\"id\":\"y\",\"terminal\":true,\"outcomeCode\":\"Y\",\"options\":[]}]}}");
        List<String> problems = BranchChoiceLint.problems(Arrays.asList(new BranchChoiceLint.Station(1L, routing),
                new BranchChoiceLint.Station(2L, null)), List.of(), "");
        assertEquals(1, problems.size());
        assertFalse(problems.get(0).contains("没有任何效果"));
    }
}
