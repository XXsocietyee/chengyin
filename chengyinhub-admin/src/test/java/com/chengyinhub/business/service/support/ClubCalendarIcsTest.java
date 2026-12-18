package com.chengyinhub.business.service.support;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** RFC 5545:UTC 时间、TEXT 转义、75 八位组折行、CRLF、取消状态。 */
class ClubCalendarIcsTest {
    private static Date at(String iso) {
        return Date.from(Instant.parse(iso));
    }

    @Test
    void rendersUtcEventsWithCancelledStatusAndDefaultDuration() {
        ClubCalendarIcs.Event live = new ClubCalendarIcs.Event(501, "外滩夜行; 周五, 夜游", "外滩夜行俱乐部",
                "外白渡桥北堍, 黄浦区", at("2026-12-20T11:30:00Z"), null, at("2026-12-18T09:00:00Z"), false);
        ClubCalendarIcs.Event cancelled = new ClubCalendarIcs.Event(502, "取消场", null, null,
                at("2026-12-27T06:00:00Z"), at("2026-12-27T08:00:00Z"), null, true);
        String ics = ClubCalendarIcs.render("外滩夜行俱乐部", List.of(live, cancelled), at("2026-12-18T10:00:00Z"));

        assertTrue(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"), ics);
        assertTrue(ics.endsWith("END:VCALENDAR\r\n"));
        assertTrue(ics.contains("UID:club-event-501@chengyin\r\n"));
        assertTrue(ics.contains("DTSTART:20261220T113000Z\r\n"));
        assertTrue(ics.contains("DTEND:20261220T133000Z\r\n"), "无结束时间按 2 小时");
        assertTrue(ics.contains("SUMMARY:外滩夜行\\; 周五\\, 夜游\r\n"));
        assertTrue(ics.contains("LOCATION:外白渡桥北堍\\, 黄浦区\r\n"));
        assertTrue(ics.contains("STATUS:CANCELLED\r\n"));
        assertTrue(ics.contains("DTSTAMP:20261218T100000Z\r\n"), "无更新时间时 DTSTAMP 取 now");
        assertFalse(ics.replace("\r\n", "").contains("\n"), "不得出现裸 LF");
    }

    @Test
    void longLinesFoldAt75OctetsWithoutSplittingCharacters() {
        StringBuilder title = new StringBuilder();
        for (int i = 0; i < 60; i++) title.append("夜");
        ClubCalendarIcs.Event e = new ClubCalendarIcs.Event(1, title.toString(), null, null,
                at("2026-12-20T11:30:00Z"), null, null, false);
        String ics = ClubCalendarIcs.render("x", List.of(e), at("2026-12-18T10:00:00Z"));
        for (String line : ics.split("\r\n")) {
            assertTrue(line.getBytes(StandardCharsets.UTF_8).length <= 75, line);
        }
        String unfolded = ics.replace("\r\n ", "");
        assertTrue(unfolded.contains("SUMMARY:" + title), "折行后可无损还原");
    }

    @Test
    void escapeHandlesBackslashAndNewlines() {
        assertEquals("a\\\\b\\nc\\;d\\,e", ClubCalendarIcs.escape("a\\b\r\nc;d,e"));
        assertEquals("", ClubCalendarIcs.escape(null));
    }
}
