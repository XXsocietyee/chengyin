package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.PlatformMetricsMapper;
import com.chengyinhub.business.service.IPlatformMetricsService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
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
 * be-platform B06 指标汇总。所有数都来自 v_qm_* 视图(服务端事实、已排除测试/内部账号);
 * 本类只做窗口切片与透视,不另写口径。公式见 docs/questify-2026/METRICS.md。
 */
@Service
public class PlatformMetricsServiceImpl implements IPlatformMetricsService {
    static final List<Integer> WINDOWS = List.of(7, 28, 56);
    static final String TIME_ZONE = "Asia/Shanghai";

    @Autowired
    private PlatformMetricsMapper platformMetricsMapper;

    /** 数据截止时刻;单测替换为固定时钟。 */
    private Clock clock = Clock.systemUTC();

    @Override
    public boolean isExcludedMember(Long memberId) {
        if (memberId == null || memberId <= 0) return false;
        try {
            Integer type = platformMetricsMapper.selectTestAccountType(memberId);
            return type != null && type != ACCOUNT_REAL;
        } catch (RuntimeException unreadable) {
            // 列尚未落库或读失败:事件快照记 0,视图按会员标记实时排除,不会把测试数据算进指标。
            return false;
        }
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public int markTestAccount(Long memberId, int type) {
        if (memberId == null || memberId <= 0) {
            throw new IllegalArgumentException("会员ID不合法");
        }
        if (type != ACCOUNT_REAL && type != ACCOUNT_TEST && type != ACCOUNT_INTERNAL) {
            throw new IllegalArgumentException("账号类型只能是 0(真实)/1(测试)/2(内部)");
        }
        Integer previous = platformMetricsMapper.selectTestAccountType(memberId);
        if (previous == null) {
            throw new IllegalArgumentException("会员不存在");
        }
        if (previous != type) {
            platformMetricsMapper.updateTestAccountType(memberId, type);
        }
        return previous;
    }

    @Override
    public Map<String, Object> questifyMetrics(LocalDate startDate, LocalDate endDate) {
        String from = startDate.toString();
        String toExclusive = endDate.plusDays(1).toString();
        List<Map<String, Object>> daily;
        List<Map<String, Object>> signupCohorts;
        List<Map<String, Object>> completionCohorts;
        List<Map<String, Object>> excluded;
        try {
            daily = platformMetricsMapper.selectDailyFacts(from, toExclusive);
            signupCohorts = platformMetricsMapper.selectSecondSignupCohorts(from, toExclusive);
            completionCohorts = platformMetricsMapper.selectSecondCompletionCohorts(from, toExclusive);
            excluded = platformMetricsMapper.countExcludedMembers();
        } catch (RuntimeException failure) {
            throw new IllegalStateException("指标视图读取失败", failure);
        }
        if (daily == null || signupCohorts == null || completionCohorts == null || excluded == null) {
            throw new IllegalStateException("指标视图读取失败");
        }
        Instant asOf = clock.instant().truncatedTo(ChronoUnit.SECONDS);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("metricVersion", METRIC_VERSION);
        data.put("asOf", asOf.toString());
        data.put("timeZone", TIME_ZONE);
        data.put("startDate", startDate.toString());
        data.put("endDate", endDate.toString());
        data.put("isTest", false);
        data.put("daily", pivotDaily(daily));
        data.put("secondSignup", cohortBlock(signupCohorts, true, startDate, endDate, asOf));
        data.put("secondCompletion", cohortBlock(completionCohorts, false, startDate, endDate, asOf));
        data.put("exclusions", exclusions(excluded));
        return data;
    }

    /** 按日透视真实开局 / 完赛 / 退款;查询成功但无事实的日子不出行(真空),不补 0 行。 */
    static List<Map<String, Object>> pivotDaily(List<Map<String, Object>> facts) {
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
    static Map<String, Object> cohortBlock(List<Map<String, Object>> rows, boolean withPricing,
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

    static Map<String, Object> exclusions(List<Map<String, Object>> rows) {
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
