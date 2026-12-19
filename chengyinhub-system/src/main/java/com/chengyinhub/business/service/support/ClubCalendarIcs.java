package com.chengyinhub.business.service.support;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Date;
import java.util.List;

/**
 * RFC 5545 日历文本(只用 UTC 时间,不依赖 VTIMEZONE)。纯函数,便于单测。
 * 行尾 CRLF;超过 75 个八位组的行按 UTF-8 字符边界折行;TEXT 值转义 \ ; , 与换行。
 */
public final class ClubCalendarIcs {
    private static final DateTimeFormatter UTC = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'")
            .withZone(ZoneOffset.UTC);
    private static final String CRLF = "\r\n";
    /** 没有结束时间的活动在日历里按 2 小时显示。 */
    public static final long DEFAULT_DURATION_MS = 2L * 60 * 60 * 1000;

    private ClubCalendarIcs() {
    }

    /** 一条日历条目。 */
    public static final class Event {
        public final long id;
        public final String title;
        public final String clubName;
        public final String location;
        public final Date start;
        public final Date end;
        public final Date updated;
        public final boolean cancelled;

        public Event(long id, String title, String clubName, String location, Date start, Date end, Date updated,
                     boolean cancelled) {
            this.id = id;
            this.title = title;
            this.clubName = clubName;
            this.location = location;
            this.start = start;
            this.end = end;
            this.updated = updated;
            this.cancelled = cancelled;
        }
    }

    public static String render(String calendarName, List<Event> events, Date now) {
        StringBuilder out = new StringBuilder(256 + events.size() * 320);
        line(out, "BEGIN:VCALENDAR");
        line(out, "VERSION:2.0");
        line(out, "PRODID:-//Chengyin//Club Calendar//ZH");
        line(out, "CALSCALE:GREGORIAN");
        line(out, "METHOD:PUBLISH");
        line(out, "X-WR-CALNAME:" + escape(calendarName));
        line(out, "REFRESH-INTERVAL;VALUE=DURATION:PT6H");
        line(out, "X-PUBLISHED-TTL:PT6H");
        for (Event e : events) {
            if (e.start == null) continue;
            Date end = e.end != null && e.end.after(e.start) ? e.end : new Date(e.start.getTime() + DEFAULT_DURATION_MS);
            Date stamp = e.updated != null ? e.updated : now;
            line(out, "BEGIN:VEVENT");
            line(out, "UID:club-event-" + e.id + "@chengyin");
            line(out, "DTSTAMP:" + utc(stamp));
            line(out, "SEQUENCE:" + Math.max(0L, stamp.getTime() / 60_000L - 29_000_000L));
            line(out, "DTSTART:" + utc(e.start));
            line(out, "DTEND:" + utc(end));
            line(out, "SUMMARY:" + escape(e.title == null ? "" : e.title));
            if (e.location != null && !e.location.isBlank()) line(out, "LOCATION:" + escape(e.location));
            if (e.clubName != null && !e.clubName.isBlank()) line(out, "DESCRIPTION:" + escape(e.clubName));
            line(out, "STATUS:" + (e.cancelled ? "CANCELLED" : "CONFIRMED"));
            line(out, "END:VEVENT");
        }
        line(out, "END:VCALENDAR");
        return out.toString();
    }

    public static String utc(Date date) {
        return UTC.format(Instant.ofEpochMilli(date.getTime()));
    }

    /** RFC 5545 §3.3.11 TEXT 转义。 */
    public static String escape(String value) {
        if (value == null) return "";
        StringBuilder b = new StringBuilder(value.length() + 8);
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '\\': b.append("\\\\"); break;
                case ';': b.append("\\;"); break;
                case ',': b.append("\\,"); break;
                case '\n': b.append("\\n"); break;
                case '\r': break;
                default: b.append(c);
            }
        }
        return b.toString();
    }

    /** 追加一行,超过 75 个八位组时按字符边界折行(续行以一个空格开头)。 */
    static void line(StringBuilder out, String content) {
        int octets = 0;
        int i = 0;
        while (i < content.length()) {
            int cp = content.codePointAt(i);
            int len = new String(Character.toChars(cp)).getBytes(StandardCharsets.UTF_8).length;
            if (octets + len > 75) {
                out.append(CRLF).append(' ');
                octets = 1;
            }
            out.appendCodePoint(cp);
            octets += len;
            i += Character.charCount(cp);
        }
        out.append(CRLF);
    }
}
