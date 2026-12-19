package com.chengyinhub.business.service.support;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/**
 * be-platform B06:Questify 指标(questify_metrics_v1)报表的纯透视函数,无 IO。
 * 数据全部来自 v_qm_* 视图(服务端事实、已排除测试/内部账号);这里只做窗口切片与透视,不另写口径。
 * 公式见 docs/questify-2026/METRICS.md。
 */
public final class QuestifyMetricsReport {
    public static final String METRIC_VERSION = "questify_metrics_v1";
    public static final String TIME_ZONE = "Asia/Shanghai";
    public static final List<Integer> WINDOWS = List.of(7, 28, 56);

    public static final int ACCOUNT_REAL = 0;
    public static final int ACCOUNT_TEST = 1;
    public static final int ACCOUNT_INTERNAL = 2;

    private QuestifyMetricsReport() { }

    /** 按日透视真实开局 / 完赛 / 退款;查询成功但无事实的日子不出行(真空),不补 0 行。 */
    public static List<Map<String, Object>> pivotDaily(List<Map<String, Object>> facts) {
        Map<String, Map<String, Object>> rows = new TreeMap<>();
        for (Map<String, Object> fact : facts) {
            String statDate = String.valueOf(column(fact, "stat_date"));
            String metric = String.valueOf(column(fact, "metric"));
            String prefix = switch (metric) {
                case "real_start" -> "realStart";
                case "completion" -> "completion";
                case "refund" -> "refund";
                default -> null;
            };
            if (prefix == null) continue;
            Map<String, Object> row = rows.computeIfAbsent(statDate, key -> {
                Map<String, Object> created = new LinkedHashMap<>();
                created.put("statDate", key);
                for (String name : List.of("realStart", "completion", "refund")) {
                    created.put(name + "s", 0L);
                    created.put(name + "Members", 0L);
                }
                return created;
            });
            row.put(prefix + "s", number(column(fact, "fact_count")));
            row.put(prefix + "Members", number(column(fact, "member_count")));
        }
        return new ArrayList<>(rows.values());
    }

    /**
     * 队列块:cohorts 原样列出(只含成熟行);windows 把窗口内成熟 cohort 日加总。
     * 某窗口的成熟 cohort 日 = cohort_date + days + 1 天 ≤ 截止时刻(与视图同一判据)。
     * 分母为 0 ⇒ 无成熟样本(rate=null),不是 0%。
     */
    public static Map<String, Object> cohortBlock(List<Map<String, Object>> rows, boolean withPricing,
                                           LocalDate startDate, LocalDate endDate, Instant asOf) {
        List<Map<String, Object>> cohorts = new ArrayList<>();
        Map<Integer, long[]> totals = new TreeMap<>();
        for (Integer days : WINDOWS) totals.put(days, new long[2]);
        for (Map<String, Object> row : rows) {
            int days = (int) number(column(row, "window_days"));
            long denominator = number(column(row, "denominator"));
            long numerator = number(column(row, "numerator"));
            Map<String, Object> cohort = new LinkedHashMap<>();
            cohort.put("cohortDate", String.valueOf(column(row, "cohort_date")));
            cohort.put("days", days);
            if (withPricing) {
                cohort.put("firstPricing", String.valueOf(column(row, "first_pricing")).toUpperCase(Locale.ROOT));
            }
            cohort.put("denominator", denominator);
            cohort.put("numerator", numerator);
            cohorts.add(cohort);
            long[] total = totals.get(days);
            if (total != null) {
                total[0] += denominator;
                total[1] += numerator;
            }
        }
        LocalDate today = asOf.atZone(java.time.ZoneId.of(TIME_ZONE)).toLocalDate();
        List<Map<String, Object>> windows = new ArrayList<>();
        for (Map.Entry<Integer, long[]> entry : totals.entrySet()) {
            int days = entry.getKey();
            // 成熟的最晚 cohort 日:cohort_date + days + 1 ≤ today(按日粒度,与视图 DATE(...) + INTERVAL 同口径)。
            LocalDate lastMature = today.minusDays(days + 1L);
            long matureDays = lastMature.isBefore(startDate) ? 0
                    : ChronoUnit.DAYS.between(startDate, lastMature.isBefore(endDate) ? lastMature : endDate) + 1;
            long totalDays = ChronoUnit.DAYS.between(startDate, endDate) + 1;
            Map<String, Object> window = new LinkedHashMap<>();
            window.put("days", days);
            window.put("mature", matureDays == totalDays);
            window.put("matureCohortDays", matureDays);
            window.put("cohortDays", totalDays);
            window.put("denominator", entry.getValue()[0]);
            window.put("numerator", entry.getValue()[1]);
            window.put("rate", entry.getValue()[0] == 0 ? null
                    : java.math.BigDecimal.valueOf(entry.getValue()[1])
                    .divide(java.math.BigDecimal.valueOf(entry.getValue()[0]), 4, java.math.RoundingMode.HALF_UP));
            windows.add(window);
        }
        Map<String, Object> block = new LinkedHashMap<>();
        block.put("windows", windows);
        block.put("cohorts", cohorts);
        return block;
    }

    public static Map<String, Object> exclusions(List<Map<String, Object>> rows) {
        long test = 0;
        long internal = 0;
        for (Map<String, Object> row : rows) {
            long type = number(column(row, "account_type"));
            long count = number(column(row, "member_count"));
            if (type == ACCOUNT_TEST) test += count;
            else if (type == ACCOUNT_INTERNAL) internal += count;
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("testMembers", test);
        data.put("internalMembers", internal);
        return data;
    }

    private static Object column(Map<String, Object> row, String name) {
        // MySQL 驱动返回别名原样小写,H2 返回大写;两种都读。
        return row.containsKey(name) ? row.get(name) : row.get(name.toUpperCase(Locale.ROOT));
    }

    private static long number(Object value) {
        return value == null ? 0L : ((Number) value).longValue();
    }
}
