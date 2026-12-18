package com.chengyinhub.business.service;

import java.time.LocalDate;
import java.util.Map;

/**
 * be-platform B06:Questify 指标(questify_metrics_v1)只读汇总与测试/内部账号标记。
 */
public interface IPlatformMetricsService {
    String METRIC_VERSION = "questify_metrics_v1";

    int ACCOUNT_REAL = 0;
    int ACCOUNT_TEST = 1;
    int ACCOUNT_INTERNAL = 2;

    /** 会员是否被标为测试/内部账号;会员不存在或读失败按 false(不排除)处理,由视图实时兜底。 */
    boolean isExcludedMember(Long memberId);

    /**
     * 设置会员的指标排除标记。type 只允许 0/1/2;会员不存在抛 {@link IllegalArgumentException}。
     *
     * @return 标记前的值
     */
    int markTestAccount(Long memberId, int type);

    /**
     * 窗口 [startDate, endDate](含首尾,按库时区 Asia/Shanghai 的自然日)的指标汇总。
     * 读取失败抛 {@link IllegalStateException},调用方报错,不得展示成 0。
     */
    Map<String, Object> questifyMetrics(LocalDate startDate, LocalDate endDate);
}
