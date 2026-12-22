package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17 #14 路线内容 lint 的四条规则(加答错回复带答案)各自的正反例。 */
class RouteContentLintTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private static JsonNode cfg(String json) {
        try {
            return JSON.readTree(json);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String ladder(String l1, String l2, String ans) {
        return "\"hintLadder\":[{\"level\":1,\"type\":\"TEXT\",\"payload\":\"" + l1 + "\"},"
                + "{\"level\":2,\"type\":\"TEXT\",\"payload\":\"" + l2 + "\"},"
                + "{\"level\":3,\"type\":\"ANSWER\",\"payload\":\"" + ans + "\"}]";
    }

    private static RouteContentLint.Station pick(long id, String correct, String l2, String fail, boolean onSite) {
        return new RouteContentLint.Station(id, "站" + id, cfg("{\"schemaVersion\":1,\"qa\":{\"enabled\":true,\"mode\":\"PICK\","
                + "\"options\":[{\"id\":\"a\",\"label\":\"" + correct + "\",\"correct\":true},{\"id\":\"b\",\"label\":\"别的\",\"correct\":false}]},"
                + ladder("往门匾上看", l2, "答案：" + correct) + ",\"outcomeRules\":{\"version\":1,\"fail\":{\"reply\":\"" + fail + "\"}}"
                + (onSite ? ",\"onSite\":{\"kind\":\"read\",\"target\":\"门匾\"}" : "") + "}"));
    }

    private static RouteContentLint.Station kit(long id, String section, boolean onSite) {
        return new RouteContentLint.Station(id, "站" + id, cfg("{\"schemaVersion\":1,\"" + section + "\":{\"enabled\":true},"
                + ladder("看看四周", "换个角度想", "照做即可") + (onSite ? ",\"onSite\":{\"kind\":\"find\",\"target\":\"铜狮\"}" : "") + "}"));
    }

    private static List<String> codes(List<RouteContentLint.Finding> findings) {
        return findings.stream().map(RouteContentLint.Finding::code).collect(Collectors.toList());
    }

    @Test
    void cleanRoutePasses() {
        List<RouteContentLint.Station> route = List.of(
                pick(1, "振威将军第", "第一个字是提手旁", "再抬头看一眼", true),
                kit(2, "sort", false), kit(3, "match", true), kit(4, "photoCheck", false),
                kit(5, "estimate", false), kit(6, "branch", false));
        assertEquals(List.of(), RouteContentLint.lint(route));
    }

    @Test
    void flagsOneKitAboveFortyPercent() {
        List<RouteContentLint.Station> route = new ArrayList<>();
        for (int i = 1; i <= 3; i++) route.add(pick(i, "答案" + i, "往右看", "再看看", i == 1));
        route.add(kit(4, "sort", true));
        route.add(kit(5, "branch", false));
        List<RouteContentLint.Finding> out = RouteContentLint.lint(route);
        assertEquals(List.of(RouteContentLint.KIT_SHARE), codes(out), out.toString());
        assertTrue(out.get(0).message().contains("qa"));
    }

    @Test
    void exactlyFortyPercentIsAllowed() {
        List<RouteContentLint.Station> route = List.of(pick(1, "甲乙", "提示", "再看", true), pick(2, "丙丁", "提示", "再看", false),
                kit(3, "sort", true), kit(4, "match", false), kit(5, "branch", false));
        assertFalse(codes(RouteContentLint.lint(route)).contains(RouteContentLint.KIT_SHARE));
    }

    @Test
    void flagsSecondHintThatContainsTheAnswer() {
        List<RouteContentLint.Finding> out = RouteContentLint.lint(List.of(
                pick(7, "天后宫", "岭南把妈祖叫天后，供她的庙就是天后宫", "再看", true)));
        assertEquals(List.of(RouteContentLint.L2_REVEALS_ANSWER), codes(out));
        assertEquals(7L, out.get(0).templateId());
    }

    @Test
    void flagsSecondHintEqualToAnswerLevel() {
        JsonNode c = cfg("{\"sort\":{\"enabled\":true}," + ladder("先看年份", "甲 → 乙 → 丙", "答案：甲 → 乙 → 丙")
                + ",\"onSite\":{\"kind\":\"read\",\"target\":\"碑\"}}");
        assertEquals(List.of(RouteContentLint.L2_REVEALS_ANSWER), codes(RouteContentLint.lint(List.of(new RouteContentLint.Station(8L, "排序", c)))));
    }

    @Test
    void numericAnswersMatchOnWholeNumbersOnly() {
        JsonNode ok = cfg("{\"estimate\":{\"enabled\":true,\"answer\":7}," + ladder("分开数", "第 17 座不算，2 个字的有 3 座", "7 座")
                + ",\"onSite\":{\"kind\":\"count\",\"target\":\"亭子\"}}");
        assertEquals(List.of(), RouteContentLint.lint(List.of(new RouteContentLint.Station(9L, "数亭子", ok))));
        JsonNode bad = cfg("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"1946、1946年\"}," + ladder("年号从元年数起", "是 1946 年", "1946")
                + ",\"onSite\":{\"kind\":\"read\",\"target\":\"单据\"}}");
        assertEquals(List.of(RouteContentLint.L2_REVEALS_ANSWER), codes(RouteContentLint.lint(List.of(new RouteContentLint.Station(10L, "换算", bad)))));
    }

    @Test
    void flagsDigitsInCompassFirstHint() {
        JsonNode c = cfg("{\"compass\":{\"enabled\":true,\"bearing\":225}," + ladder("正南是 180°，正西是 270°", "端平慢慢转", "约 225°")
                + ",\"onSite\":{\"kind\":\"orient\",\"target\":\"梅林\"}}");
        assertEquals(List.of(RouteContentLint.COMPASS_L1_DIGITS), codes(RouteContentLint.lint(List.of(new RouteContentLint.Station(11L, "罗盘", c)))));
        JsonNode fixed = cfg("{\"compass\":{\"enabled\":true,\"bearing\":225}," + ladder("面朝梅林深处", "端平慢慢转", "约 225°")
                + ",\"onSite\":{\"kind\":\"orient\",\"target\":\"梅林\"}}");
        assertEquals(List.of(), RouteContentLint.lint(List.of(new RouteContentLint.Station(11L, "罗盘", fixed))));
    }

    @Test
    void flagsTooFewOnSiteStationsAndIgnoresBranchInTheDenominator() {
        List<RouteContentLint.Station> route = List.of(kit(1, "sort", false), kit(2, "match", false), kit(3, "classify", false),
                kit(4, "estimate", false), kit(5, "photoCheck", true), kit(6, "note", false), kit(7, "compass", false), kit(8, "branch", false));
        List<RouteContentLint.Finding> out = RouteContentLint.lint(route);
        assertEquals(List.of(RouteContentLint.ON_SITE_SHARE), codes(out));
        assertTrue(out.get(0).message().contains("1/7"), out.get(0).message());
        assertEquals(2, RouteContentLint.requiredOnSite(7));
        assertEquals(3, RouteContentLint.requiredOnSite(9));
        assertEquals(5, RouteContentLint.requiredOnSite(17));
        assertEquals(1, RouteContentLint.requiredOnSite(2));
    }

    @Test
    void onSiteMarkNeedsAKnownKindAndATarget() {
        assertFalse(RouteContentLint.hasOnSite(cfg("{\"onSite\":{\"kind\":\"look\",\"target\":\"门匾\"}}")));
        assertFalse(RouteContentLint.hasOnSite(cfg("{\"onSite\":{\"kind\":\"read\",\"target\":\" \"}}")));
        assertFalse(RouteContentLint.hasOnSite(cfg("{\"onSite\":true}")));
        assertTrue(RouteContentLint.hasOnSite(cfg("{\"onSite\":{\"kind\":\"measure\",\"target\":\"两塔之间的步数\"}}")));
    }

    @Test
    void flagsFailReplyThatGivesTheAnswerAway() {
        List<RouteContentLint.Finding> out = RouteContentLint.lint(List.of(
                pick(12, "扎台型", "上海话里撑场面的说法", "「扎台型」专门形容撑场面，再选一次", true)));
        assertEquals(List.of(RouteContentLint.FAIL_REPLY_REVEALS_ANSWER), codes(out));
    }

    @Test
    void mixerAnswerIsTheTrackLabel() {
        JsonNode c = cfg("{\"mixer\":{\"enabled\":true,\"answer\":\"v\",\"tracks\":[{\"id\":\"v\",\"label\":\"人声\"},{\"id\":\"d\",\"label\":\"鼓\"}]},"
                + ladder("原始档没丢", "把人声那轨打开", "人声") + ",\"onSite\":{\"kind\":\"find\",\"target\":\"x\"}}");
        assertEquals(List.of(RouteContentLint.L2_REVEALS_ANSWER), codes(RouteContentLint.lint(List.of(new RouteContentLint.Station(13L, "调音台", c)))));
    }

    @Test
    void mainKitFollowsTheSharedGameplayListAndSkipsDisabledSections() {
        assertEquals("sort", RouteContentLint.mainKit(cfg("{\"qa\":{\"enabled\":false},\"sort\":{\"enabled\":true},\"backgroundMusic\":{\"enabled\":true}}")));
        assertEquals("none", RouteContentLint.mainKit(cfg("{\"schemaVersion\":1}")));
        assertEquals(List.of(), RouteContentLint.lint(List.of()));
    }
    @Test
    void flagsLaddersWhoseSecondLevelIsTheAnswer() {
        JsonNode c = cfg("{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"options\":[]},\"hintLadder\":["
                + "{\"level\":1,\"type\":\"TEXT\",\"payload\":\"往上看\"},{\"level\":2,\"type\":\"ANSWER\",\"payload\":\"答案是甲\"},"
                + "{\"level\":3,\"type\":\"SKIP\"}],\"onSite\":{\"kind\":\"read\",\"target\":\"匾\"}}");
        assertEquals(List.of(RouteContentLint.L2_REVEALS_ANSWER), codes(RouteContentLint.lint(List.of(new RouteContentLint.Station(14L, "老阶梯", c)))));
    }
}
