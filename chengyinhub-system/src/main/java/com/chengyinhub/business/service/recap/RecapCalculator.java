package com.chengyinhub.business.service.recap;

import com.chengyinhub.common.utils.GeoDistanceUtils;

import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 回顾的纯计算:时段切分、站间直线里程、活跃日、人设。无 IO,便于单测。
 *
 * <p>时区两套:recap 时区(切周 / 切年,可配)与存量表的 DB 墙钟(连接串 serverTimezone=GMT+8)。
 */
public final class RecapCalculator {
    /** 存量 DATETIME 列的墙钟时区,与 application-druid.yml 的 serverTimezone=GMT%2B8 一致。 */
    public static final ZoneId DB_ZONE = ZoneId.of("GMT+08:00");
    /** 单段超过这个直线距离视为坐标脏值,不计入里程。 */
    static final double MAX_LEG_METERS = 20_000d;

    private RecapCalculator() { }

    /* ---------------- 时段 ---------------- */

    /** [start, end) 的 UTC 瞬间。 */
    public record Period(String key, Instant start, Instant end) { }

    /** "2026-W51" → 该 ISO 周在 zone 下的周一 00:00 至下周一 00:00。格式错返回 null。 */
    public static Period week(String key, ZoneId zone) {
        if (key == null || !key.matches("[0-9]{4}-W[0-9]{2}")) return null;
        int year = Integer.parseInt(key.substring(0, 4));
        int w = Integer.parseInt(key.substring(6));
        LocalDate probe = LocalDate.of(year, 1, 4);
        long weeks = probe.range(IsoFields.WEEK_OF_WEEK_BASED_YEAR).getMaximum();
        if (w < 1 || w > weeks) return null;
        LocalDate monday = probe.with(IsoFields.WEEK_OF_WEEK_BASED_YEAR, w).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Instant start = monday.atStartOfDay(zone).toInstant();
        Instant end = monday.plusWeeks(1).atStartOfDay(zone).toInstant();
        return new Period(key, start, end);
    }

    public static String weekKey(LocalDate day) {
        return String.format("%04d-W%02d", day.get(IsoFields.WEEK_BASED_YEAR), day.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
    }

    /** 已经结束的最近一周。 */
    public static String lastFinishedWeek(Instant now, ZoneId zone) {
        return weekKey(now.atZone(zone).toLocalDate().minusWeeks(1));
    }

    public static Period year(int year, ZoneId zone) {
        return new Period(String.valueOf(year), LocalDate.of(year, 1, 1).atStartOfDay(zone).toInstant(),
                LocalDate.of(year + 1, 1, 1).atStartOfDay(zone).toInstant());
    }

    /** 年报开放时刻:当年 12 月 28 日 00:00(recap 时区)。 */
    public static Instant yearReadyAt(int year, ZoneId zone) {
        return LocalDate.of(year, 12, 28).atStartOfDay(zone).toInstant();
    }

    /* ---------------- 时间换算 ---------------- */

    public static LocalDateTime toDb(Instant instant) {
        return LocalDateTime.ofInstant(instant, DB_ZONE);
    }

    public static LocalDateTime toUtc(Instant instant) {
        return LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
    }

    /** 存量列读回:驱动可能给 LocalDateTime(DB 墙钟)或 Timestamp / Date(已是瞬间)。 */
    public static Instant fromDb(Object value) {
        if (value == null) return null;
        if (value instanceof LocalDateTime ldt) return ldt.atZone(DB_ZONE).toInstant();
        if (value instanceof Timestamp ts) return ts.toInstant();
        if (value instanceof Date d) return d.toInstant();
        if (value instanceof ZonedDateTime z) return z.toInstant();
        return null;
    }

    public static Instant fromUtc(LocalDateTime utc) {
        return utc == null ? null : utc.toInstant(ZoneOffset.UTC);
    }

    public static String iso(Instant instant) {
        return instant == null ? null : instant.truncatedTo(ChronoUnit.SECONDS).toString();
    }

    /* ---------------- 里程 ---------------- */

    /** 按顺序的站点(lng/lat 字符串)两两直线距离之和,整数米。解析不了或为 0 的点跳过,超长段丢弃。 */
    public static long stationDistanceMeters(List<Map<String, Object>> orderedStations) {
        double total = 0;
        double[] prev = null;
        for (Map<String, Object> st : orderedStations) {
            double[] p = point(st.get("lng"), st.get("lat"));
            if (p == null) continue;
            if (prev != null) {
                double leg = GeoDistanceUtils.haversineMeters(prev[1], prev[0], p[1], p[0]);
                if (Double.isFinite(leg) && leg <= MAX_LEG_METERS) total += leg;
            }
            prev = p;
        }
        return Math.round(total);
    }

    static double[] point(Object lng, Object lat) {
        try {
            double x = Double.parseDouble(String.valueOf(lng).trim());
            double y = Double.parseDouble(String.valueOf(lat).trim());
            if (!Double.isFinite(x) || !Double.isFinite(y) || x == 0 || y == 0 || Math.abs(y) > 90 || Math.abs(x) > 180) return null;
            return new double[] {x, y};
        } catch (RuntimeException e) {
            return null;
        }
    }

    /* ---------------- 活跃日 / 人设 ---------------- */

    /** 一周七天(周一到周日)是否有活动。 */
    public static boolean[] activeDays(List<Instant> times, Period week, ZoneId zone) {
        boolean[] days = new boolean[7];
        LocalDate monday = week.start().atZone(zone).toLocalDate();
        for (Instant t : times) {
            if (t == null || t.isBefore(week.start()) || !t.isBefore(week.end())) continue;
            long idx = ChronoUnit.DAYS.between(monday, t.atZone(zone).toLocalDate());
            if (idx >= 0 && idx < 7) days[(int) idx] = true;
        }
        return days;
    }

    public static int distinctDays(List<Instant> times, ZoneId zone) {
        return (int) times.stream().filter(t -> t != null).map(t -> t.atZone(zone).toLocalDate()).distinct().count();
    }

    /** 活动最多的月份(1–12),没有活动为 null。 */
    public static Integer topMonth(List<Instant> times, ZoneId zone) {
        int[] counts = new int[13];
        for (Instant t : times) if (t != null) counts[t.atZone(zone).getMonthValue()]++;
        int best = 0;
        for (int m = 1; m <= 12; m++) if (counts[m] > counts[best]) best = m;
        return best == 0 ? null : best;
    }

    /** 人设阈值按 GAME / WEEK / YEAR 分档:{里程米, 印章, 站点}。 */
    static long[] thresholds(String kind) {
        switch (kind) {
            case "GAME": return new long[] {5_000, 3, 8};
            case "WEEK": return new long[] {20_000, 8, 12};
            default: return new long[] {300_000, 50, 100};
        }
    }

    /**
     * 确定性人设(owner 待定问题 6 前的临时规则,客户端按 code 出文案):
     * 夜间(18 点后 / 5 点前)占一半以上 → NIGHT_WALKER;早上 5–9 点占一半以上 → EARLY_BIRD;
     * 否则按里程 / 印章 / 站点阈值依次取 LONG_HAULER / STAMP_COLLECTOR / STATION_HOPPER;都不够 → EXPLORER。
     * 同输入恒得同输出,不随机。
     */
    public static Map<String, Object> persona(String kind, List<Instant> times, ZoneId zone,
                                              long distanceM, int stamps, int stations) {
        int night = 0;
        int morning = 0;
        int n = 0;
        for (Instant t : times) {
            if (t == null) continue;
            int h = t.atZone(zone).getHour();
            n++;
            if (h >= 18 || h < 5) night++;
            else if (h < 9) morning++;
        }
        Map<String, Object> evidence = new LinkedHashMap<>();
        String code;
        long[] th = thresholds(kind);
        double nightShare = n == 0 ? 0 : (double) night / n;
        double morningShare = n == 0 ? 0 : (double) morning / n;
        int minActivities = "GAME".equals(kind) ? 1 : 3;
        if (n >= minActivities && nightShare >= 0.5) {
            code = "NIGHT_WALKER";
            evidence.put("nightShare", round2(nightShare));
        } else if (n >= minActivities && morningShare >= 0.5) {
            code = "EARLY_BIRD";
            evidence.put("morningShare", round2(morningShare));
        } else if (distanceM >= th[0]) {
            code = "LONG_HAULER";
            evidence.put("distanceM", distanceM);
        } else if (stamps >= th[1]) {
            code = "STAMP_COLLECTOR";
            evidence.put("stamps", stamps);
        } else if (stations >= th[2]) {
            code = "STATION_HOPPER";
            evidence.put("stations", stations);
        } else {
            code = "EXPLORER";
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("code", code);
        out.put("evidence", evidence);
        return out;
    }

    private static double round2(double v) {
        return Math.round(v * 100) / 100.0;
    }

    /** 分享卡元数据:图由客户端渲染,起终点 150 米内不显示。分享不给任何奖励。 */
    public static Map<String, Object> share(String title, String subtitle) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("title", title);
        s.put("subtitle", subtitle);
        s.put("ratios", List.of("916", "34"));
        s.put("trimStartEndMeters", 150);
        return s;
    }
}
