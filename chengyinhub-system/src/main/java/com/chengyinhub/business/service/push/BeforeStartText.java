package com.chengyinhub.business.service.push;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

/**
 * 出发前提醒的锁屏文案。标题 = 活动名;正文 = 「今天 19:30 开始 · 集合点」/「明天 10:00 开始 · 集合点」,
 * 没有集合点名称时不带「 · …」。「今天/明天」按活动时区(目前 Asia/Shanghai)在<b>发送那一刻</b>判断。
 * 只给 APNs 用;微信订阅消息模板不经过这里,保持原样。
 */
public final class BeforeStartText
{
    /** 活动时区。全部活动目前都在上海时区;将来活动有自己的时区时从活动取。 */
    public static final ZoneId EVENT_ZONE = ZoneId.of("Asia/Shanghai");
    static final int TITLE_MAX = 64;
    static final int PLACE_MAX = 30;
    static final String ELLIPSIS = "…";
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter MD_HM = DateTimeFormatter.ofPattern("M月d日 HH:mm");

    private BeforeStartText() { }

    /** 活动名,超长截断并以 … 结尾;空名用「活动」。 */
    public static String title(String eventName)
    {
        String t = ellipsize(eventName, TITLE_MAX);
        return t.isEmpty() ? "活动" : t;
    }

    /** 集合点名称,超长截断并以 … 结尾;没有则为空串。 */
    public static String place(String meetingPoint)
    {
        return ellipsize(meetingPoint, PLACE_MAX);
    }

    /**
     * @return 正文;开始时刻已到或已过返回 null(调用方据此不发)。
     */
    public static String body(long startsAtMs, String placeName, Instant now)
    {
        if (startsAtMs <= now.toEpochMilli()) return null;
        ZonedDateTime start = Instant.ofEpochMilli(startsAtMs).atZone(EVENT_ZONE);
        LocalDate today = now.atZone(EVENT_ZONE).toLocalDate();
        LocalDate day = start.toLocalDate();
        String when;
        if (day.equals(today)) when = "今天 " + HM.format(start);
        else if (day.equals(today.plusDays(1))) when = "明天 " + HM.format(start);
        else when = MD_HM.format(start);
        String place = placeName == null ? "" : placeName.trim();
        return when + " 开始" + (place.isEmpty() ? "" : " · " + place);
    }

    static String ellipsize(String text, int max)
    {
        if (text == null) return "";
        String t = text.trim();
        if (t.codePointCount(0, t.length()) <= max) return t;
        return t.substring(0, t.offsetByCodePoints(0, max - 1)) + ELLIPSIS;
    }
}
