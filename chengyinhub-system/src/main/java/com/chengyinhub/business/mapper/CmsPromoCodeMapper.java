package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;
import org.apache.ibatis.annotations.Param;
import com.chengyinhub.business.domain.CmsPromoCode;

/**
 * 一次性一口价优惠码 Mapper
 */
public interface CmsPromoCodeMapper {

    CmsPromoCode selectByCode(@Param("code") String code);

    CmsPromoCode selectById(@Param("id") Long id);

    /** 新人券:会员名下的绑定码(最多一张) */
    CmsPromoCode selectByAssignedMember(@Param("memberId") Long memberId);

    /** 新人判定:会员已支付的报名数 */
    long countPaidRegistrations(@Param("memberId") Long memberId);

    List<CmsPromoCode> selectList(CmsPromoCode query);

    int insertPromoCode(CmsPromoCode item);

    /**
     * 原子核销：仅当 status = 0 时置为 1 并记录订单与会员，防止并发复用。
     */
    int claimOnce(@Param("code") String code,
                  @Param("memberId") Long memberId,
                  @Param("registrationId") Long registrationId,
                  @Param("registrationNo") String registrationNo,
                  @Param("usedTime") Date usedTime);

    /**
     * 未支付关单时退回本单核销的新人券:仅 status = 1 且本单、本人的绑定码才置回 0(幂等)。
     */
    int restoreUsedByRegistration(@Param("registrationId") Long registrationId,
                                  @Param("memberId") Long memberId);

    /**
     * 作废未使用的优惠码：仅当 status = 0 时置为 2。
     */
    int voidUnusedById(@Param("id") Long id);
}
