package com.chengyinhub.business.service.passport;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HiddenRevealRuleTest {
    private static final ZoneId SH = ZoneId.of("Asia/Shanghai");
    private static final ZoneId NY = ZoneId.of("America/New_York");

    @Test
    void emptyRuleIsAlwaysOpen() {
        assertTrue(HiddenRevealRule.parse(null).matches(Instant.parse("2026-12-18T04:00:00Z"), SH));
        assertTrue(HiddenRevealRule.parse("  ").matches(Instant.parse("2026-12-18T04:00:00Z"), SH));
    }

    @Test
    void windowCrossingMidnightUsesSetTimeZone() {
        HiddenRevealRule rule = HiddenRevealRule.parse("{\"windows\":[{\"from\":\"18:00\",\"to\":\"02:00\"}]}");
        // 上海 20:00 = UTC 12:00 → 在窗内
        assertTrue(rule.matches(Instant.parse("2026-12-18T12:00:00Z"), SH));
        // 上海 01:30 = UTC 17:30(前一天)→ 跨零点仍在窗内
        assertTrue(rule.matches(Instant.parse("2026-12-18T17:30:00Z"), SH));
        // 上海 12:00 = UTC 04:00 → 窗外
        assertFalse(rule.matches(Instant.parse("2026-12-18T04:00:00Z"), SH));
        // 同一瞬间在纽约是 23:00 → 窗内:规则按册时区判,不按服务器时区
        assertTrue(rule.matches(Instant.parse("2026-12-19T04:00:00Z"), NY));
        // 右端不含
        assertFalse(rule.matches(Instant.parse("2026-12-18T18:00:00Z"), SH));
    }

    @Test
    void dateRangeIsInclusiveLocalDates() {
        HiddenRevealRule rule = HiddenRevealRule.parse("{\"dateFrom\":\"2026-12-15\",\"dateTo\":\"2026-12-20\"}");
        assertTrue(rule.matches(Instant.parse("2026-12-14T16:00:00Z"), SH), "上海 12-15 00:00");
        assertFalse(rule.matches(Instant.parse("2026-12-14T15:59:00Z"), SH));
        assertTrue(rule.matches(Instant.parse("2026-12-20T15:59:00Z"), SH));
        assertFalse(rule.matches(Instant.parse("2026-12-20T16:00:00Z"), SH));
    }

    @Test
    void unsupportedConditionsFailClosed() {
        assertThrows(IllegalArgumentException.class, () -> HiddenRevealRule.parse("{\"weather\":\"SNOW\"}"),
                "下雪这类服务端判不了的条件不能静默当成满足");
        assertThrows(IllegalArgumentException.class, () -> HiddenRevealRule.parse("{\"windows\":[{\"from\":\"25:00\",\"to\":\"02:00\"}]}"));
        assertThrows(IllegalArgumentException.class, () -> HiddenRevealRule.parse("{\"dateFrom\":\"2026-12-20\",\"dateTo\":\"2026-12-01\"}"));
        assertThrows(IllegalArgumentException.class, () -> HiddenRevealRule.parse("not json"));
    }
}
