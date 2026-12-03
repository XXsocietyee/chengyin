package com.chengyinhub.business.service;

import java.math.BigDecimal;
import java.util.List;
import com.chengyinhub.business.domain.CmsPromoCode;

public interface ICmsPromoCodeService {

    List<CmsPromoCode> selectPromoCodeList(CmsPromoCode query);

    List<CmsPromoCode> generateBatch(int count, BigDecimal fixedPrice, String remark, String operator);

    CmsPromoCode validateAvailable(String rawCode);

    void consumeOrThrow(String rawCode, Long memberId, Long registrationId, String registrationNo);

    boolean voidUnused(Long id);
}
