package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.BizFunnelDailyMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** be-platform B06:AnalyticsEventServiceImpl 的 Questify 指标汇总与测试账号标记。 */
class AnalyticsQuestifyMetricsTest {
    private BizFunnelDailyMapper funnel;
    private UmsMemberMapper members;
    private AnalyticsEventServiceImpl service;

    @BeforeEach
    void setUp() {
        funnel = mock(BizFunnelDailyMapper.class);
        members = mock(UmsMemberMapper.class);
        service = new AnalyticsEventServiceImpl();
        ReflectionTestUtils.setField(service, "bizFunnelDailyMapper", funnel);
        ReflectionTestUtils.setField(service, "umsMemberMapper", members);
        // 2026-03-01 04:00 UTC = 2026-03-01 12:00 Asia/Shanghai
        ReflectionTestUtils.setField(service, "metricsClock",
                Clock.fixed(Instant.parse("2026-03-01T04:00:00Z"), ZoneOffset.UTC));
    }

    private static Map<String, Object> row(Object... kv) {
        Map<String, Object> row = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) row.put((String) kv[i], kv[i + 1]);
        return row;
    }

    @Test
    void excludedMemberReadsFlagAndFailsOpenToViewExclusion() {
        when(members.selectTestAccountType(1L)).thenReturn(1);
        when(members.selectTestAccountType(2L)).thenReturn(0);
        when(members.selectTestAccountType(3L)).thenThrow(new RuntimeException("Unknown column"));
        assertTrue(service.isExcludedMember(1L));
        assertFalse(service.isExcludedMember(2L));
        assertFalse(service.isExcludedMember(3L));
        assertFalse(service.isExcludedMember(null));
    }

    @Test
    void markTestAccountValidatesAndOnlyWritesOnChange() {
        assertThrows(IllegalArgumentException.class, () -> service.markTestAccount(null, 1));
        assertThrows(IllegalArgumentException.class, () -> service.markTestAccount(5L, 3));
        when(members.selectTestAccountType(9L)).thenReturn(null);
        assertThrows(IllegalArgumentException.class, () -> service.markTestAccount(9L, 1));
        verify(members, never()).updateTestAccountType(anyLong(), anyInt());

        when(members.selectTestAccountType(7L)).thenReturn(0);
        assertEquals(0, service.markTestAccount(7L, 2));
        verify(members).updateTestAccountType(7L, 2);

        when(members.selectTestAccountType(8L)).thenReturn(1);
        assertEquals(1, service.markTestAccount(8L, 1));
        verify(members, never()).updateTestAccountType(8L, 1);
    }

    @Test
    void readFailureIsAnErrorNotZero() {
        when(funnel.selectQmDailyFacts("2026-01-01", "2026-01-31")).thenThrow(new RuntimeException("view missing"));
        assertThrows(IllegalStateException.class,
                () -> service.questifyMetrics(LocalDate.parse("2026-01-01"), LocalDate.parse("2026-01-30")));
    }

    @Test
    void reportCarriesVersionAsOfDailyPivotCohortsAndExclusions() {
        when(funnel.selectQmDailyFacts("2026-01-01", "2026-01-11")).thenReturn(List.of(
                row("stat_date", Date.valueOf("2026-01-02"), "metric", "real_start", "fact_count", 5L, "member_count", 4L),
                row("stat_date", Date.valueOf("2026-01-02"), "metric", "completion", "fact_count", 2L, "member_count", 2L),
                row("STAT_DATE", Date.valueOf("2026-01-03"), "METRIC", "refund", "FACT_COUNT", 1L, "MEMBER_COUNT", 1L)));
        when(funnel.selectQmSecondSignupCohorts("2026-01-01", "2026-01-11")).thenReturn(List.of(
                row("cohort_date", Date.valueOf("2026-01-01"), "window_days", 7L, "first_pricing", "PAID",
                        "denominator", 10L, "numerator", new BigDecimal("3")),
                row("cohort_date", Date.valueOf("2026-01-02"), "window_days", 7L, "first_pricing", "FREE",
                        "denominator", 10L, "numerator", new BigDecimal("1")),
                row("cohort_date", Date.valueOf("2026-01-01"), "window_days", 28L, "first_pricing", "PAID",
                        "denominator", 10L, "numerator", new BigDecimal("4"))));
        when(funnel.selectQmSecondCompletionCohorts("2026-01-01", "2026-01-11")).thenReturn(List.of());
        when(funnel.countQmExcludedMembers()).thenReturn(List.of(
                row("account_type", 1, "member_count", 3L), row("account_type", 2, "member_count", 2L)));

        Map<String, Object> data = service.questifyMetrics(LocalDate.parse("2026-01-01"), LocalDate.parse("2026-01-10"));

        assertEquals("questify_metrics_v1", data.get("metricVersion"));
        assertEquals("2026-03-01T04:00:00Z", data.get("asOf"));
        assertEquals(false, data.get("isTest"));
        List<?> daily = (List<?>) data.get("daily");
        assertEquals(2, daily.size());
        Map<?, ?> day2 = (Map<?, ?>) daily.get(0);
        assertEquals("2026-01-02", day2.get("statDate"));
        assertEquals(5L, day2.get("realStarts"));
        assertEquals(4L, day2.get("realStartMembers"));
        assertEquals(2L, day2.get("completions"));
        assertEquals(0L, day2.get("refunds"));

        Map<?, ?> signup = (Map<?, ?>) data.get("secondSignup");
        List<?> windows = (List<?>) signup.get("windows");
        Map<?, ?> w7 = (Map<?, ?>) windows.get(0);
        assertEquals(7, w7.get("days"));
        assertEquals(20L, w7.get("denominator"));
        assertEquals(4L, w7.get("numerator"));
        assertEquals(new BigDecimal("0.2000"), w7.get("rate"));
        assertEquals(true, w7.get("mature"), "2026-03-01 - 8 天 ≥ 2026-01-10,整段成熟");
        Map<?, ?> w56 = (Map<?, ?>) windows.get(2);
        assertEquals(56, w56.get("days"));
        assertEquals(0L, w56.get("denominator"));
        assertNull(w56.get("rate"), "无成熟样本是未知,不是 0%");
        assertEquals(false, w56.get("mature"));
        assertEquals(3L, w56.get("matureCohortDays"), "2026-03-01 - 57 天 = 2026-01-03,只有 01-01..01-03 成熟");
        assertEquals(3, ((List<?>) signup.get("cohorts")).size());

        Map<?, ?> exclusions = (Map<?, ?>) data.get("exclusions");
        assertEquals(3L, exclusions.get("testMembers"));
        assertEquals(2L, exclusions.get("internalMembers"));
    }
}
