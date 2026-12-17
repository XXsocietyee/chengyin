package com.chengyinhub.business.service.impl;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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
        return validateAvailable(rawCode, null);
    }

    @Override
    public CmsPromoCode validateAvailable(String rawCode, Long memberId) {
        String code = normalizeCode(rawCode);
        if (code == null) {
            throw new IllegalArgumentException("请输入优惠码");
        }
        CmsPromoCode record = promoCodeMapper.selectByCode(code);
        // 绑定码(新人券)只给本人:别人拿到码也按无效处理,不透露码存在
        if (record == null || (record.getAssignedMemberId() != null && !record.getAssignedMemberId().equals(memberId))) {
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

    /* ---------- 新人 1 元券(业主 2026-12-13):注册后没买过票的新用户领一张只限本人的一口价 1 元码,结算页输入即用 ---------- */
    static final BigDecimal NEWCOMER_PRICE = new BigDecimal("1.00");
    static final String NEWCOMER_REMARK = "新人1元券";

    @Override
    public Map<String, Object> newcomerStatus(Long memberId) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("price", NEWCOMER_PRICE);
        if (memberId == null || memberId <= 0) { out.put("state", "ineligible"); return out; }
        CmsPromoCode mine = promoCodeMapper.selectByAssignedMember(memberId);
        if (mine != null) return describe(out, mine);
        out.put("state", promoCodeMapper.countPaidRegistrations(memberId) > 0 ? "ineligible" : "eligible");
        return out;
    }

    @Override
    public Map<String, Object> claimNewcomer(Long memberId) {
        if (memberId == null || memberId <= 0) throw new IllegalArgumentException("请先登录");
        CmsPromoCode mine = promoCodeMapper.selectByAssignedMember(memberId);
        if (mine == null) {
            if (promoCodeMapper.countPaidRegistrations(memberId) > 0) throw new IllegalArgumentException("新人券只给还没买过票的新用户");
            mine = insertNewcomerCode(memberId);
        }
        return describe(new LinkedHashMap<>(Collections.singletonMap("price", (Object) NEWCOMER_PRICE)), mine);
    }

    private CmsPromoCode insertNewcomerCode(Long memberId) {
        Date now = new Date();
        for (int attempt = 0; attempt < 10; attempt++) {
            CmsPromoCode item = new CmsPromoCode();
            item.setCode(randomCode());
            item.setFixedPrice(NEWCOMER_PRICE);
            item.setStatus(CmsPromoCode.STATUS_UNUSED);
            item.setRemark(NEWCOMER_REMARK);
            item.setAssignedMemberId(memberId);
            item.setCreateBy("newcomer");
            item.setCreateTime(now);
            try {
                promoCodeMapper.insertPromoCode(item);
                return item;
            } catch (DuplicateKeyException duplicate) {
                // 两种撞键:同一会员并发领取(唯一键 assigned_member_id)→ 用先到的那张;随机码撞号 → 换一个再试
                CmsPromoCode winner = promoCodeMapper.selectByAssignedMember(memberId);
                if (winner != null) return winner;
            }
        }
        throw new IllegalStateException("领取失败，请重试");
    }

    private static Map<String, Object> describe(Map<String, Object> out, CmsPromoCode code) {
        boolean used = Integer.valueOf(CmsPromoCode.STATUS_USED).equals(code.getStatus());
        boolean voided = Integer.valueOf(CmsPromoCode.STATUS_VOIDED).equals(code.getStatus());
        out.put("state", used ? "used" : voided ? "ineligible" : "claimed");
        if (!voided) out.put("code", code.getCode());
        return out;
    }

    @Override
    public boolean restoreForUnpaidClose(Long registrationId, Long memberId) {
        if (registrationId == null || registrationId <= 0 || memberId == null || memberId <= 0) {
            return false;
        }
        return promoCodeMapper.restoreUsedByRegistration(registrationId, memberId) > 0;
    }

    @Override
    public boolean voidUnused(Long id) {
        if (id == null || id <= 0) {
            return false;
        }
        return promoCodeMapper.voidUnusedById(id) == 1;
    }
}
