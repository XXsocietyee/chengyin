package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 主题详情批量读取的等价与条数闸。
 *
 * <p>golden JSON 是用<b>改动前</b>(origin/master 8026a0c9)的 topicInfo 在同一份夹具上录下来的,
 * 改动后必须逐字节相同。2026-12-22 只补了 master 后来新增的三个字段(platformPassCovered / platformPassIncluded /
 * contactlessStart,来自 #505、#507、#509),其余逐项比对未变。重录:-Dtopicinfo.golden.write=true(只应在旧实现上做)。
 */
class TopicInfoReadEquivalenceTest {

    private static final Path GOLDEN = Paths.get("src/test/resources/perf/topic-info-golden");
    private static final String BRANCH_GRAPH = "{\"schemaVersion\":1}";

    private static CmsTopic branch(long id) {
        CmsTopic topic = TopicInfoReadFixture.topic(id, 1);
        topic.setRouteMode("BRANCH_GRAPH");
        topic.setPublishedRouteGraphJson(BRANCH_GRAPH);
        return topic;
    }

    @TestFactory
    List<DynamicTest> jsonIsByteIdenticalToTheOldImplementation() {
        List<DynamicTest> tests = new ArrayList<>();
        tests.add(scenario("linear-player", TopicInfoReadFixture.topic(1, 1), TopicInfoReadFixture.PLAYER));
        tests.add(scenario("linear-guest-locked", TopicInfoReadFixture.topic(1, 1), 0L));
        tests.add(scenario("linear-owner", TopicInfoReadFixture.topic(1, null), TopicInfoReadFixture.OWNER));
        tests.add(scenario("linear-session-player", TopicInfoReadFixture.topic(1, 1), TopicInfoReadFixture.SESSION_PLAYER));
        tests.add(scenario("linear-cancelled-session", TopicInfoReadFixture.topic(1, 1), 902L));
        tests.add(scenario("free-explore-player", TopicInfoReadFixture.topic(2, 2), TopicInfoReadFixture.PLAYER));
        tests.add(scenario("branch-player", branch(1), TopicInfoReadFixture.PLAYER));
        tests.add(scenario("branch-winner", branch(1), TopicInfoReadFixture.WINNER));
        tests.add(scenario("empty-topic", TopicInfoReadFixture.topic(3, 2), TopicInfoReadFixture.PLAYER));
        return tests;
    }

    private DynamicTest scenario(String name, CmsTopic topic, long viewer) {
        return DynamicTest.dynamicTest(name, () -> {
            try (TopicInfoReadFixture fixture = new TopicInfoReadFixture()) {
                fixture.seedTopic(1, 3, 9, 4, 5, false);
                fixture.seedTopic(2, 7, 2, 3, 2, true);
                fixture.win(1, 10_101);
                AjaxResult result = fixture.topicInfo(topic, viewer);
                assertEquals(200, result.get(AjaxResult.CODE_TAG), String.valueOf(result));
                // 库里存的是墙钟时间:按 JVM 时区读出、再按同一时区写回,任何时区下 JSON 都一样
                ObjectMapper json = new ObjectMapper().setTimeZone(TimeZone.getDefault());
                String actual = json.writeValueAsString(result.get(AjaxResult.DATA_TAG));
                assertFalse(actual.contains("SECRET"), "答案与提示不得下发");
                Path file = GOLDEN.resolve(name + ".json");
                if (Boolean.getBoolean("topicinfo.golden.write")) {
                    Files.createDirectories(GOLDEN);
                    Files.write(file, actual.getBytes(StandardCharsets.UTF_8));
                }
                assertEquals(new String(Files.readAllBytes(file), StandardCharsets.UTF_8), actual);
            }
        });
    }

    /** 章节、站点、票、场次都变多时,SQL 条数不变(小主题已含每一类明细,否则少读一类会让条数偏低)。 */
    @Test
    void statementCountDoesNotGrowWithItems() throws Exception {
        List<org.junit.jupiter.api.function.Executable> checks = new ArrayList<>();
        for (Integer productType : new Integer[]{1, 2}) {
            for (long viewer : new long[]{0L, TopicInfoReadFixture.PLAYER}) {
                int small = count(productType, viewer, 6, 3, 3, 3);
                int large = count(productType, viewer, 18, 9, 12, 20);
                checks.add(() -> assertEquals(small, large, "productType=" + productType + " viewer=" + viewer));
                checks.add(() -> assertTrue(large <= 25, "实际 " + large));
            }
        }
        org.junit.jupiter.api.Assertions.assertAll(checks);
    }

    private static int count(int productType, long viewer, int chapters, int nodes, int tickets, int sessions) throws Exception {
        try (TopicInfoReadFixture fixture = new TopicInfoReadFixture()) {
            fixture.seedTopic(1, chapters, nodes, tickets, sessions, productType == 2);
            fixture.topicInfo(TopicInfoReadFixture.topic(1, productType), viewer);
            System.out.println("[topic-info-sql] productType=" + productType + " viewer=" + viewer + " chapters=" + chapters + " nodes="
                    + chapters * nodes + " tickets=" + tickets + " sessions=" + sessions + " total=" + fixture.statementCount()
                    + " " + fixture.statements);
            return fixture.statementCount();
        }
    }
}
