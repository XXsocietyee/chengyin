package com.chengyinhub.business.badge;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.IsoFields;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L16 §2 徽章引擎 v2:aggregate / window / set 的纯函数判定。自然日与 ISO 周按 Asia/Shanghai 切。 */
class RuleEvaluatorV2Test {
    private final RuleEvaluator ev = new RuleEvaluator();
    private static final Set<String> NONE = Collections.emptySet();

    private static Instant at(String t) { return OffsetDateTime.parse(t).toInstant(); }
    private static BadgeEvent e(String t) { return BadgeEvent.of(at(t), null); }
    private static BadgeEvent e(String t, String key) { return BadgeEvent.of(at(t), key); }
    private static BadgeEvent e(String t, long value) { return new BadgeEvent(at(t), value, null); }

    @Test
    void naturalDayStreakSplitsDaysAtShanghaiMidnight() {
        BadgeRule rule = ev.parse("{\"aggregate\":\"count\",\"window\":\"natural_day_streak\",\"threshold\":3}");
        Instant now = at("2026-12-25T12:00:00+08:00");
        // 12-22 23:30 / 12-23 00:10 (+08) 是相邻两天;UTC 下它们是同一天 12-22。
        List<BadgeEvent> crossMidnight = Arrays.asList(
                e("2026-12-22T23:30:00+08:00"), e("2026-12-23T00:10:00+08:00"), e("2026-12-24T09:00:00+08:00"));
        assertEquals(3L, ev.observe(rule, crossMidnight, now));
        assertTrue(ev.evaluate(rule, crossMidnight, NONE, now));
        // 15:59Z 与 16:01Z 在 UTC 同一天,北京时间却跨了午夜 → 两天
        List<BadgeEvent> utcSameDay = Arrays.asList(e("2026-12-22T15:59:00Z"), e("2026-12-22T16:01:00Z"));
        assertEquals(2L, ev.observe(rule, utcSameDay, now));
        // 同一北京日多次只算一天;断一天则重新计
        List<BadgeEvent> gap = Arrays.asList(e("2026-12-20T08:00:00+08:00"), e("2026-12-20T20:00:00+08:00"),
                e("2026-12-21T08:00:00+08:00"), e("2026-12-23T08:00:00+08:00"));
        assertEquals(2L, ev.observe(rule, gap, now));
        assertFalse(ev.evaluate(rule, gap, NONE, now));
        // 老 def 的对象写法 {"type":...} 同样识别
        assertEquals(RuleEvaluator.WINDOW_DAY_STREAK,
                ev.parse("{\"aggregate\":\"distinct\",\"aggregate_field\":\"active_day\",\"threshold\":7,\"window\":{\"type\":\"natural_day_streak\"}}").getWindow());
    }

    @Test
    void isoWeekStreakCrossesYearBoundaryW53ToW01() {
        // 2026 有 53 个 ISO 周:2026-12-28(周一)= 2026-W53,2027-01-04(周一)= 2027-W01
        assertEquals(53, LocalDate.of(2026, 12, 28).get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
        assertEquals(1, LocalDate.of(2027, 1, 4).get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
        BadgeRule rule = ev.parse("{\"window\":\"iso_week_streak\",\"threshold\":3}");
        Instant now = at("2027-01-06T12:00:00+08:00");
        List<BadgeEvent> weeks = Arrays.asList(
                e("2026-12-23T10:00:00+08:00"),   // W52
                e("2026-12-31T10:00:00+08:00"),   // W53
                e("2027-01-03T23:59:00+08:00"),   // W53(周日深夜)
                e("2027-01-04T00:01:00+08:00"));  // W01
        assertEquals(3L, ev.observe(rule, weeks, now));
        assertTrue(ev.evaluate(rule, weeks, NONE, now));
        // 2027-01-04T00:01+08 = 2027-01-03T16:01Z:按 UTC 会错落进 W53 而与 W52 相连;按北京时间是 W01,跳过 W53 = 断
        List<BadgeEvent> skipW53 = Arrays.asList(e("2026-12-23T10:00:00+08:00"), e("2027-01-04T00:01:00+08:00"));
        assertEquals(1L, ev.observe(rule, skipW53, now), "跳过 W53 = 断");
        assertFalse(ev.evaluate(rule, skipW53, NONE, now));
    }

    @Test
    void rollingDaysCountsOnlyInsideWindow() {
        BadgeRule rule = ev.parse("{\"aggregate\":\"count\",\"window\":\"rolling_days\",\"window_days\":7,\"threshold\":3}");
        Instant now = at("2026-12-22T12:00:00+08:00");
        List<BadgeEvent> events = Arrays.asList(
                e("2026-12-15T12:00:00+08:00"),   // 正好 7 天前:窗口外(左开)
                e("2026-12-15T12:00:01+08:00"),
                e("2026-12-20T09:00:00+08:00"),
                e("2026-12-22T11:59:59+08:00"),
                e("2026-12-23T09:00:00+08:00"));  // 未来:忽略
        assertEquals(3L, ev.observe(rule, events, now));
        assertTrue(ev.evaluate(rule, events, NONE, now));
        assertFalse(ev.evaluate(rule, events.subList(0, 3), NONE, now));
        BadgeRule sum = ev.parse("{\"aggregate\":\"sum\",\"window\":{\"type\":\"rolling_days\",\"days\":2},\"threshold\":10}");
        assertEquals(12L, ev.observe(sum, Arrays.asList(e("2026-12-19T12:00:00+08:00", 50L),
                e("2026-12-21T12:00:00+08:00", 5L), e("2026-12-22T08:00:00+08:00", 7L)), now));
        // window_days 缺失 / 非法 → 不授予
        BadgeRule noDays = ev.parse("{\"aggregate\":\"count\",\"window\":\"rolling_days\",\"threshold\":1}");
        assertNull(ev.observe(noDays, events, now));
        assertFalse(ev.evaluate(noDays, events, NONE, now));
    }

    @Test
    void distinctCountUsesKeys() {
        BadgeRule rule = ev.parse("{\"aggregate\":\"distinct_count\",\"aggregate_field\":\"topicId\",\"threshold\":3}");
        Instant now = at("2026-12-22T12:00:00+08:00");
        List<BadgeEvent> events = Arrays.asList(e("2026-12-01T10:00:00+08:00", "1"), e("2026-12-02T10:00:00+08:00", "1"),
                e("2026-12-03T10:00:00+08:00", "2"), e("2026-12-04T10:00:00+08:00", (String) null));
        assertEquals(2L, ev.observe(rule, events, now));
        assertFalse(ev.evaluate(rule, events, NONE, now));
        List<BadgeEvent> more = new java.util.ArrayList<>(events);
        more.add(e("2026-12-05T10:00:00+08:00", "3"));
        assertTrue(ev.evaluate(rule, more, NONE, now));
        assertTrue(ev.isV2(rule));
        assertFalse(ev.isV2(ev.parse("{\"aggregate\":\"distinct\",\"aggregate_field\":\"topicId\",\"threshold\":10}")),
                "老 def 继续走预聚合路径");
    }

    @Test
    void setRequiresEveryItem() {
        BadgeRule rule = ev.parse("{\"type\":\"set\",\"items\":[\"medal:A\",\"card:7\",\"stamp:9\"]}");
        Instant now = Instant.now();
        Set<String> owned = new HashSet<>(Arrays.asList("medal:A", "card:7"));
        assertFalse(ev.evaluate(rule, null, owned, now));
        assertEquals(2L, ev.observe(rule, null, owned, now));
        owned.add("stamp:9");
        assertTrue(ev.evaluate(rule, null, owned, now));
        assertFalse(ev.evaluate(ev.parse("{\"type\":\"set\",\"items\":[]}"), null, owned, now), "空集合不授予");
        assertFalse(ev.evaluate(ev.parse("{\"type\":\"set\",\"items\":[\"medal:A\",3]}"), null, owned, now), "非法项 = 解析失败");
        assertFalse(ev.evaluate(ev.parse("{\"type\":\"set\"}"), null, owned, now));
        assertFalse(ev.evaluate(rule, null, null, now));
    }

    @Test
    void parseFailureAndUnknownShapesNeverGrant() {
        Instant now = Instant.now();
        List<BadgeEvent> lots = Collections.nCopies(1000, e("2026-12-01T10:00:00+08:00", "k"));
        Set<String> owned = new HashSet<>(Arrays.asList("medal:A"));
        for (String bad : Arrays.asList(null, "", "not-json", "[1,2]", "{\"aggregate\":\"count\"}",
                "{\"aggregate\":\"count\",\"threshold\":0}", "{\"aggregate\":\"median\",\"threshold\":1}",
                "{\"aggregate\":\"count\",\"window\":\"fortnight\",\"threshold\":1}",
                "{\"type\":\"sequence\",\"threshold\":1}")) {
            assertFalse(ev.evaluate(ev.parse(bad), lots, owned, now), String.valueOf(bad));
        }
        assertFalse(ev.evaluate(null, lots, owned, now));
        // 老路径不变
        assertFalse(ev.isThresholdMet(ev.parse("not-json"), Long.MAX_VALUE - 1));
        assertTrue(ev.isThresholdMet(ev.parse("{\"aggregate\":\"sum\",\"aggregate_field\":\"mileage\",\"threshold\":50}"), 50));
    }
}
