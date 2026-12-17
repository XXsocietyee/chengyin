package com.chengyinhub.business.service;

import java.math.BigDecimal;
import java.util.List;
import com.chengyinhub.business.domain.CmsPromoCode;

public interface ICmsPromoCodeService {

    List<CmsPromoCode> selectPromoCodeList(CmsPromoCode query);

    List<CmsPromoCode> generateBatch(int count, BigDecimal fixedPrice, String remark, String operator);

    CmsPromoCode validateAvailable(String rawCode);

    /** 同上,并核对绑定码只给绑定的会员用(新人券);memberId 为空时绑定码一律无效 */
    CmsPromoCode validateAvailable(String rawCode, Long memberId);

    /** 新人 1 元券的状态:eligible / claimed(带码)/ used / ineligible */
    java.util.Map<String, Object> newcomerStatus(Long memberId);

    /** 领取新人 1 元券(幂等:已领过返回同一张) */
    java.util.Map<String, Object> claimNewcomer(Long memberId);

    void consumeOrThrow(String rawCode, Long memberId, Long registrationId, String registrationNo);

    boolean voidUnused(Long id);

    /** 未支付关单 / 取消:把这单核销掉的新人券退回未使用。幂等,返回是否真的退回了。已支付单不得调用。 */
    boolean restoreForUnpaidClose(Long registrationId, Long memberId);
}
