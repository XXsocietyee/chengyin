package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/**
 * be-platform B06:Questify 指标视图(v_qm_*)只读 + 测试/内部账号标记。
 * 视图定义见 chengyinhub-admin/sql/migration_20261219_platform_metrics.sql,口径见 docs/questify-2026/METRICS.md。
 */
public interface PlatformMetricsMapper {
    /** 会员的指标排除标记;会员不存在返回 null。 */
    Integer selectTestAccountType(@Param("memberId") Long memberId);

    /** 改标记,只动 test_account_type 一列;返回受影响行数(会员不存在为 0)。 */
    int updateTestAccountType(@Param("memberId") Long memberId, @Param("type") int type);

    /** 当前被排除的会员数,按类型分组。 */
    List<Map<String, Object>> countExcludedMembers();

    /** 二报成熟队列;[from, toExclusive) 为 cohort_date 范围(yyyy-MM-dd)。 */
    List<Map<String, Object>> selectSecondSignupCohorts(@Param("from") String from,
                                                       @Param("toExclusive") String toExclusive);

    /** 二次完赛成熟队列;同上。 */
    List<Map<String, Object>> selectSecondCompletionCohorts(@Param("from") String from,
                                                           @Param("toExclusive") String toExclusive);

    /** 窗口内真实开局 / 完赛 / 退款(已审核通过)计数,按日聚合。 */
    List<Map<String, Object>> selectDailyFacts(@Param("from") String from,
                                               @Param("toExclusive") String toExclusive);
}
