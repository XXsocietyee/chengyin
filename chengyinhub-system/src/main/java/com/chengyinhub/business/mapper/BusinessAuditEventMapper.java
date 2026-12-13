package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.dto.BusinessAuditLogQueryDTO;
import org.apache.ibatis.annotations.Param;

import java.util.List;

public interface BusinessAuditEventMapper {
    BusinessAuditEvent selectByDomainActionRequestForUpdate(@Param("domainType") String domainType,
                                                            @Param("domainId") Long domainId,
                                                            @Param("action") String action,
                                                            @Param("requestId") String requestId);

    /** 原请求回执只读回查,不加锁。 */
    BusinessAuditEvent selectByDomainActionRequest(@Param("domainType") String domainType,
                                                   @Param("domainId") Long domainId,
                                                   @Param("action") String action,
                                                   @Param("requestId") String requestId);

    int insertBusinessAuditEvent(BusinessAuditEvent event);

    /** Append the complaint notice rejection through this sole table owner; immutable replay is checked by the producer. */
    int insertComplaintCloseNoticeRejectionIgnore(BusinessAuditEvent event);

    /** F15 操作员日频控:数「今天」的审计行(每次成功揭示恰好一条)。当天边界由库侧 curdate() 定。 */
    long countActorActionToday(@Param("actorMemberId") Long actorMemberId,
                               @Param("action") String action);

    /** 按目标对象读回不可变审计(核销/撤销留痕),时间倒序。走 idx_business_audit_target。 */
    List<BusinessAuditEvent> selectByTarget(@Param("targetType") String targetType,
                                            @Param("targetId") Long targetId);

    List<BusinessAuditEvent> selectAuditLogPage(BusinessAuditLogQueryDTO query);

    /** 圣诞寻树:点亮的树总数与今天的数(total / today) */
    java.util.Map<String, Object> countXmasTreesLit();

    /** 圣诞寻树:各城市点亮的树(cityCode / lit) */
    List<java.util.Map<String, Object>> countXmasTreesLitByCity();

    /** 圣诞寻树:两个结局各多少人(ending / n) */
    List<java.util.Map<String, Object>> countXmasEndings();

    /** 圣诞寻树:最近 200 条别人留在树下的祝福 */
    List<BusinessAuditEvent> selectRecentXmasWishes(@Param("memberId") Long memberId);

    /** 圣诞颂歌:我收好的约定(每局一条 XMAS_PROMISE_KEPT),新的在前,最多 20 条。走 idx_business_audit_actor。 */
    List<BusinessAuditEvent> selectXmasPromises(@Param("memberId") Long memberId);

    /** 圣诞颂歌:到了「明年的今天」还没发过的提醒(订阅时刻满一年、14 天内),最多 200 条 */
    List<BusinessAuditEvent> selectDueXmasReminders();
}
