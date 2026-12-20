package com.chengyinhub.business.service.passport;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * 隐藏款出现规则(passport_set_station.reveal_rule_json)。
 *
 * <pre>{ "windows": [ { "from": "18:00", "to": "02:00" } ], "dateFrom": "2026-12-15", "dateTo": "2027-02-28" }</pre>
 * 时间窗按印章册时区的本地钟点算,from &gt; to 表示跨零点,from == to 表示全天。日期两端都含。
 * null / 空串 = 印章册开放期内随时可得。未知键(例如 weather)一律拒绝 —— 服务端判不了的条件
 * 不能静默当成「总是满足」。
 */
public final class HiddenRevealRule {
    private static final Set<String> KEYS = new HashSet<>(Arrays.asList("windows", "dateFrom", "dateTo"));
    private static final HiddenRevealRule ALWAYS = new HiddenRevealRule(Collections.emptyList(), null, null);

    private final List<LocalTime[]> windows;
    private final LocalDate dateFrom;
    private final LocalDate dateTo;

    private HiddenRevealRule(List<LocalTime[]> windows, LocalDate dateFrom, LocalDate dateTo) {
        this.windows = windows;
        this.dateFrom = dateFrom;
        this.dateTo = dateTo;
    }

    /** 解析;格式错误抛 IllegalArgumentException,由调用方失败关闭。 */
    public static HiddenRevealRule parse(String json) {
        if (json == null || json.trim().isEmpty() || "null".equals(json.trim())) return ALWAYS;
        JSONObject raw;
        try {
            raw = JSON.parseObject(json);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("隐藏款规则不是合法 JSON");
        }
        if (raw == null) return ALWAYS;
        for (String key : raw.keySet()) {
            if (!KEYS.contains(key)) throw new IllegalArgumentException("隐藏款规则含不支持的条件: " + key);
        }
        List<LocalTime[]> windows = new ArrayList<>();
        JSONArray list = raw.getJSONArray("windows");
        if (list != null) {
            for (int i = 0; i < list.size(); i++) {
                JSONObject w = list.getJSONObject(i);
                if (w == null) throw new IllegalArgumentException("时间窗格式错误");
                windows.add(new LocalTime[] {time(w.getString("from")), time(w.getString("to"))});
            }
        }
        LocalDate from = date(raw.getString("dateFrom"));
        LocalDate to = date(raw.getString("dateTo"));
        if (from != null && to != null && from.isAfter(to)) throw new IllegalArgumentException("日期范围颠倒");
        return new HiddenRevealRule(Collections.unmodifiableList(windows), from, to);
    }

    public boolean matches(Instant now, ZoneId zone) {
        ZonedDateTime local = now.atZone(zone);
        LocalDate day = local.toLocalDate();
        if (dateFrom != null && day.isBefore(dateFrom)) return false;
        if (dateTo != null && day.isAfter(dateTo)) return false;
        if (windows.isEmpty()) return true;
        LocalTime t = local.toLocalTime();
        for (LocalTime[] w : windows) {
            LocalTime from = w[0];
            LocalTime to = w[1];
            if (from.equals(to)) return true;
            boolean in = from.isBefore(to)
                    ? !t.isBefore(from) && t.isBefore(to)
                    : !t.isBefore(from) || t.isBefore(to);
            if (in) return true;
        }
        return false;
    }

    private static LocalTime time(String raw) {
        if (raw == null || !raw.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) {
            throw new IllegalArgumentException("时间应为 HH:mm");
        }
        return LocalTime.parse(raw);
    }

    private static LocalDate date(String raw) {
        if (raw == null) return null;
        try {
            return LocalDate.parse(raw);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("日期应为 yyyy-MM-dd");
        }
    }
}
