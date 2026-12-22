package com.chengyinhub.business.service.push;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

/** 出发前提醒锁屏文案:「今天/明天」按 Asia/Shanghai、按发送那一刻判断。 */
class BeforeStartTextTest
{
    static long at(String utc)
    {
        return Instant.parse(utc).toEpochMilli();
    }

    @Test
    void today()
    {
        // 发送 18:00(上海),开始 19:30(上海)
        assertEquals("今天 19:30 开始 · 外滩观景台",
                BeforeStartText.body(at("2026-12-22T11:30:00Z"), "外滩观景台", Instant.parse("2026-12-22T10:00:00Z")));
    }

    @Test
    void tomorrow()
    {
        assertEquals("明天 10:00 开始 · 外滩观景台",
                BeforeStartText.body(at("2026-12-23T02:00:00Z"), "外滩观景台", Instant.parse("2026-12-22T10:00:00Z")));
    }

    @Test
    void justBeforeAndJustAfterMidnightInShanghai()
    {
        long start = at("2026-12-22T16:30:00Z"); // 12-23 00:30 上海
        assertEquals("明天 00:30 开始", BeforeStartText.body(start, "", Instant.parse("2026-12-22T15:59:59Z")),
                "上海 23:59:59 发送");
        assertEquals("今天 00:30 开始", BeforeStartText.body(start, "", Instant.parse("2026-12-22T16:00:01Z")),
                "上海 00:00:01 发送");
    }

    @Test
    void dayIsCountedInTheEventsZoneNotUtc()
    {
        // 上海已是 12-23 01:00,UTC 仍是 12-22;开始于上海 12-23 09:00 ⇒「今天」(按 UTC 会错成「明天」)。
        assertEquals("今天 09:00 开始",
                BeforeStartText.body(at("2026-12-23T01:00:00Z"), null, Instant.parse("2026-12-22T17:00:00Z")));
    }

    @Test
    void noMeetingPlaceMeansNoSeparator()
    {
        String body = BeforeStartText.body(at("2026-12-22T11:30:00Z"), "  ", Instant.parse("2026-12-22T10:00:00Z"));
        assertEquals("今天 19:30 开始", body);
        assertFalse(body.contains("·"));
        assertEquals("", BeforeStartText.place(null));
    }

    @Test
    void longNamesAreCutWithAnEllipsis()
    {
        String longName = "城".repeat(100);
        String title = BeforeStartText.title(longName);
        assertEquals(BeforeStartText.TITLE_MAX, title.codePointCount(0, title.length()));
        assertTrue(title.endsWith("…"));
        assertEquals("城".repeat(BeforeStartText.TITLE_MAX - 1) + "…", title);
        String place = BeforeStartText.place("集".repeat(40));
        assertEquals("集".repeat(BeforeStartText.PLACE_MAX - 1) + "…", place);
        assertEquals("短名", BeforeStartText.title(" 短名 "));
        assertEquals("活动", BeforeStartText.title(null));
        String emoji = "🏃".repeat(80);
        assertEquals("🏃".repeat(BeforeStartText.TITLE_MAX - 1) + "…", BeforeStartText.title(emoji), "按字符截,不截断代理对");
    }

    @Test
    void atOrAfterTheStartThereIsNothingToSend()
    {
        long start = at("2026-12-22T11:30:00Z");
        assertNull(BeforeStartText.body(start, "外滩", Instant.ofEpochMilli(start)));
        assertNull(BeforeStartText.body(start, "外滩", Instant.ofEpochMilli(start + 1)));
        assertNotNull(BeforeStartText.body(start, "外滩", Instant.ofEpochMilli(start - 1)));
    }
}
