package com.chengyinhub.business.service.impl;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import com.chengyinhub.business.domain.CmsPromoCode;
import com.chengyinhub.business.mapper.CmsPromoCodeMapper;
import com.chengyinhub.business.service.ICmsPromoCodeService;

@Service
public class CmsPromoCodeServiceImpl implements ICmsPromoCodeService {

    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final BigDecimal MIN_PRICE = new BigDecimal("0.01");
    private static final int MAX_BATCH = 100;

    private final SecureRandom random = new SecureRandom();

    @Autowired
    private CmsPromoCodeMapper promoCodeMapper;

    public static String normalizeCode(String rawCode) {
        if (rawCode == null) {
            return null;
        }
        String trimmed = rawCode.trim().toUpperCase();
        return trimmed.isEmpty() ? null : trimmed;
    }

    @Override
    public List<CmsPromoCode> selectPromoCodeList(CmsPromoCode query) {
        return promoCodeMapper.selectList(query == null ? new CmsPromoCode() : query);
    }

    @Override
    public List<CmsPromoCode> generateBatch(int count, BigDecimal fixedPrice, String remark, String operator) {
        if (count < 1 || count > MAX_BATCH) {
            throw new IllegalArgumentException("单次生成数量须在 1 到 " + MAX_BATCH + " 之间");
        }
        BigDecimal price = (fixedPrice == null ? MIN_PRICE : fixedPrice).setScale(2, RoundingMode.HALF_UP);
        if (price.compareTo(MIN_PRICE) < 0) {
            throw new IllegalArgumentException("一口价不能低于 0.01 元");
        }
        String cleanRemark = remark == null ? null : remark.trim();
        if (cleanRemark != null && cleanRemark.length() > 200) {
            cleanRemark = cleanRemark.substring(0, 200);
        }

        List<CmsPromoCode> created = new ArrayList<>(count);
        Date now = new Date();
        for (int i = 0; i < count; i++) {
            CmsPromoCode inserted = insertUniqueCode(price, cleanRemark, operator, now);
            created.add(inserted);
        }
        return created;
    }

    private CmsPromoCode insertUniqueCode(BigDecimal price, String remark, String operator, Date now) {
        for (int attempt = 0; attempt < 10; attempt++) {
            CmsPromoCode item = new CmsPromoCode();
            item.setCode(randomCode());
            item.setFixedPrice(price);
            item.setStatus(CmsPromoCode.STATUS_UNUSED);
            item.setRemark(remark);
            item.setCreateBy(operator == null ? "" : operator);
            item.setCreateTime(now);
            try {
                promoCodeMapper.insertPromoCode(item);
                return item;
            } catch (DuplicateKeyException ignored) {
                // Retry on rare collision
            }
        }
        throw new IllegalStateException("生成优惠码失败，请重试");
    }

    private String randomCode() {
        StringBuilder sb = new StringBuilder(8);
        sb.append("CY");
        for (int i = 0; i < 6; i++) {
            sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    @Override
    public CmsPromoCode validateAvailable(String rawCode) {
        String code = normalizeCode(rawCode);
        if (code == null) {
            throw new IllegalArgumentException("请输入优惠码");
        }
        CmsPromoCode record = promoCodeMapper.selectByCode(code);
        if (record == null) {
            throw new IllegalArgumentException("优惠码无效");
        }
        if (Integer.valueOf(CmsPromoCode.STATUS_USED).equals(record.getStatus())) {
            throw new IllegalArgumentException("该优惠码已被使用");
        }
        if (Integer.valueOf(CmsPromoCode.STATUS_VOIDED).equals(record.getStatus())) {
            throw new IllegalArgumentException("该优惠码已作废");
        }
        BigDecimal price = record.getFixedPrice();
        if (price == null || price.compareTo(MIN_PRICE) < 0) {
            throw new IllegalArgumentException("优惠码价格配置异常");
        }
        return record;
    }

    @Override
    public void consumeOrThrow(String rawCode, Long memberId, Long registrationId, String registrationNo) {
        String code = normalizeCode(rawCode);
        if (code == null) {
            return;
        }
        int updated = promoCodeMapper.claimOnce(code, memberId, registrationId, registrationNo, new Date());
        if (updated != 1) {
            throw new IllegalArgumentException("该优惠码已被使用或已失效");
        }
    }

    @Override
    public boolean voidUnused(Long id) {
        if (id == null || id <= 0) {
            return false;
        }
        return promoCodeMapper.voidUnusedById(id) == 1;
    }
}
