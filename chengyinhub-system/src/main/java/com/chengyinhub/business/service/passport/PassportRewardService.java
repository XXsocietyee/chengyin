package com.chengyinhub.business.service.passport;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.PassportRewardClaim;
import com.chengyinhub.business.domain.PassportSet;
import com.chengyinhub.business.domain.PassportSetReward;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.PassportMapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 集齐奖励:限量编号领取、换店、放弃、转赠、商家取件核销、过期退回(docs/api/passport.md)。
 *
 * <p>不变量:免费、一人一册一份(永久,uk_passport_claim_set_member)、不能交易、最多转赠一次给互关好友;
 * 编号 1..stock,同一号码同一时刻只属于一张在册领取单(uk_passport_claim_active_no);
 * 档位只看是否找到隐藏款,与消费无关。
 */
@Service
public class PassportRewardService {
    static final int PICKUP_CODE_ATTEMPTS = 6;
    static final int EXPIRE_BATCH = 500;

    private final PassportMapper mapper;
    private final PassportService passport;
    private final PassportFeatureGate gate;
    private final IMerchantAccessService merchantAccess;
    private final BusinessAuditEventMapper audit;

    public PassportRewardService(PassportMapper mapper, PassportService passport, PassportFeatureGate gate,
                                 IMerchantAccessService merchantAccess, BusinessAuditEventMapper audit) {
        this.mapper = mapper;
        this.passport = passport;
        this.gate = gate;
        this.merchantAccess = merchantAccess;
        this.audit = audit;
    }

    /* ======================= 玩家 ======================= */

    public Map<String, Object> rewards(Long memberId, Long setId) {
        gate.require();
        PassportService.requireMember(memberId);
        PassportSet set = passport.visibleSet(memberId, setId);
        PassportService.Progress progress = progress(memberId, set.getId());
        List<PassportSetReward> rewards = mapper.selectRewardsBySet(set.getId());
        List<Map<String, Object>> views = new ArrayList<>();
        Set<Long> shopIds = new LinkedHashSet<>();
        for (PassportSetReward r : rewards) {
            views.add(PassportService.rewardView(r, progress));
            shopIds.addAll(shops(r));
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("progress", progress.view());
        data.put("rewards", views);
        data.put("shops", shopIds.isEmpty() ? Collections.emptyList() : mapper.selectMerchantsByIds(shopIds));
        PassportRewardClaim mine = mapper.selectClaimBySetMember(set.getId(), memberId);
        data.put("myClaim", mine == null ? null : claimView(mine, memberId));
        return data;
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> claim(Long memberId, Long setId, String tier, Long pickupMerchantId, String idemKey) {
        gate.require();
        PassportService.requireMember(memberId);
        if (!"WHITE".equals(tier) && !"GOLD".equals(tier)) throw new PassportException("BAD_REQUEST", "档位不对");
        String idem = PassportService.idemKey(idemKey);
        PassportSet set = passport.visibleSet(memberId, setId);
        if (!"LIVE".equals(set.getStatus())) throw new PassportException("CLAIM_CLOSED", "这一季的奖励已经停止领取");
        // 同一册的领取全部串行:先锁奖励行,再判「是否已领」与取号,没有任何竞态窗口。
        List<PassportSetReward> locked = mapper.lockRewardsBySet(set.getId());
        PassportSetReward reward = null;
        for (PassportSetReward r : locked) if (tier.equals(r.getTier())) reward = r;
        if (reward == null) throw new PassportException("NOT_FOUND", "这一档没有奖励");

        PassportRewardClaim existing = mapper.selectClaimBySetMember(set.getId(), memberId);
        if (existing != null) {
            if ("HELD".equals(existing.getStatus()) || "PICKED_UP".equals(existing.getStatus())) {
                return Map.of("claim", claimView(existing, memberId), "already", true);
            }
            throw new PassportException("ALREADY_CLAIMED_SET", "这一季的奖励你已经领过");
        }
        LocalDateTime now = passport.nowUtc();
        if (reward.getClaimEndsAtUtc() != null && !now.isBefore(reward.getClaimEndsAtUtc())) {
            throw new PassportException("CLAIM_CLOSED", "这一季的奖励已经停止领取");
        }
        if (!progress(memberId, set.getId()).eligible(tier)) {
            throw new PassportException("NOT_ELIGIBLE", "GOLD".equals(tier) ? "集齐并找到隐藏款才能领金卡" : "集齐后才能领取");
        }
        if (pickupMerchantId == null || !shops(reward).contains(pickupMerchantId)) {
            throw new PassportException("BAD_SHOP", "请选择领取门店");
        }
        Integer no = allocateNumber(reward.getId());
        if (no == null) throw new PassportException("SOLD_OUT", "已全部领完");

        PassportRewardClaim claim = new PassportRewardClaim();
        claim.setRewardId(reward.getId());
        claim.setSetId(set.getId());
        claim.setTier(tier);
        claim.setMemberId(memberId);
        claim.setHolderMemberId(memberId);
        claim.setClaimNo(no);
        claim.setStatus("HELD");
        claim.setPickupMerchantId(pickupMerchantId);
        claim.setHoldUntilUtc(now.plusDays(reward.getHoldDays() == null ? 14 : reward.getHoldDays()));
        claim.setClaimedAtUtc(now);
        claim.setIdemKey(idem);
        insertWithFreshCode(claim);
        return Map.of("claim", claimView(claim, memberId), "already", false);
    }

    /** 新号优先;新号发完后复用最小的已退回号码。调用方已持有本册奖励行锁。 */
    Integer allocateNumber(Long rewardId) {
        if (mapper.bumpIssued(rewardId) == 1) return mapper.selectLastInsertId();
        return mapper.selectRecyclableNo(rewardId);
    }

    private void insertWithFreshCode(PassportRewardClaim claim) {
        for (int attempt = 0; attempt < PICKUP_CODE_ATTEMPTS; attempt++) {
            String code = PassportCodes.randomPickupCode();
            claim.setPickupCode(code);
            try {
                mapper.insertClaim(claim);
                return;
            } catch (DuplicateKeyException dup) {
                // 只有「取件码撞了别人的在册码」可以换码重试;其它唯一键冲突说明状态不对,原样抛出回滚。
                if (mapper.selectLiveClaimByPickupCode(code) == null) throw dup;
            }
        }
        throw new IllegalStateException("取件码生成多次冲突");
    }

    public Map<String, Object> myClaims(Long memberId) {
        gate.require();
        PassportService.requireMember(memberId);
        List<Map<String, Object>> items = new ArrayList<>();
        for (PassportRewardClaim c : mapper.selectClaimsByHolder(memberId)) items.add(claimView(c, memberId));
        return Map.of("items", items);
    }

    public Map<String, Object> changeShop(Long memberId, Long claimId, Long merchantId) {
        gate.require();
        PassportRewardClaim claim = heldBy(memberId, claimId);
        PassportSetReward reward = reward(claim);
        if (merchantId == null || reward == null || !shops(reward).contains(merchantId)) {
            throw new PassportException("BAD_SHOP", "请选择领取门店");
        }
        if (mapper.updateClaimShop(claim.getId(), memberId, merchantId) != 1) throw new PassportException("NOT_HELD", "这份奖励已不在保留中");
        return Map.of("claim", claimView(mapper.selectClaimById(claim.getId()), memberId));
    }

    public Map<String, Object> forfeit(Long memberId, Long claimId) {
        gate.require();
        PassportRewardClaim claim = heldBy(memberId, claimId);
        if (mapper.forfeitClaim(claim.getId(), memberId, passport.nowUtc()) != 1) {
            throw new PassportException("NOT_HELD", "这份奖励已不在保留中");
        }
        return Map.of("claim", claimView(mapper.selectClaimById(claim.getId()), memberId));
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> gift(Long memberId, Long claimId, Long toMemberId) {
        gate.require();
        PassportRewardClaim claim = heldBy(memberId, claimId);
        if (!memberId.equals(claim.getMemberId()) || claim.getGiftedFromMemberId() != null) {
            throw new PassportException("ALREADY_GIFTED", "这份奖励已经转赠过");
        }
        if (toMemberId == null || toMemberId <= 0) throw new PassportException("BAD_REQUEST", "请选择好友");
        if (toMemberId.equals(memberId)) throw new PassportException("SELF_GIFT", "不能转赠给自己");
        if (mapper.countMutualFollow(memberId, toMemberId) == 0) throw new PassportException("NOT_FRIENDS", "只能转赠给互相关注的好友");
        LocalDateTime now = passport.nowUtc();
        for (int attempt = 0; attempt < PICKUP_CODE_ATTEMPTS; attempt++) {
            String code = PassportCodes.randomPickupCode();
            try {
                if (mapper.giftClaim(claim.getId(), memberId, toMemberId, code, now) != 1) {
                    throw new PassportException("NOT_HELD", "这份奖励已不在保留中");
                }
                return Map.of("claim", claimView(mapper.selectClaimById(claim.getId()), memberId));
            } catch (DuplicateKeyException dup) {
                if (mapper.selectLiveClaimByPickupCode(code) == null) throw dup;
            }
        }
        throw new IllegalStateException("取件码生成多次冲突");
    }

    /* ======================= 商家取件 ======================= */

    public Map<String, Object> pickupLookup(Long principalMemberId, String rawCode) {
        gate.require();
        MerchantAccessContext access = merchantAccess.require(principalMemberId, MerchantPermission.VERIFY);
        PassportRewardClaim claim = liveByCode(rawCode);
        return merchantView(claim, access.getMerchantId());
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> pickupRedeem(Long principalMemberId, String rawCode) {
        gate.require();
        MerchantAccessContext access = merchantAccess.require(principalMemberId, MerchantPermission.VERIFY);
        PassportRewardClaim claim = liveByCode(rawCode);
        if (!access.getMerchantId().equals(claim.getPickupMerchantId())) {
            throw new PassportException("WRONG_MERCHANT", "这份奖励不在本店领取");
        }
        LocalDateTime now = passport.nowUtc();
        if (!now.isBefore(claim.getHoldUntilUtc())) throw new PassportException("EXPIRED", "保留期已过");
        if (mapper.pickupClaim(claim.getId(), access.getMerchantId(), principalMemberId, now) != 1) {
            throw new PassportException("BAD_CODE", "取件码无效或已使用");
        }
        BusinessAuditEvent event = new BusinessAuditEvent();
        event.setDomainType("MERCHANT");
        event.setDomainId(access.getMerchantId());
        event.setOwnerMemberId(access.getOwnerMemberId());
        event.setActorType("MEMBER");
        event.setActorMemberId(principalMemberId);
        event.setActorRoleCode(access.getRoleCode());
        event.setAction("PASSPORT_REWARD_PICKUP");
        event.setTargetType("PASSPORT_CLAIM");
        event.setTargetId(claim.getId());
        event.setRelationId(claim.getSetId());
        event.setBeforeJson("{\"status\":\"HELD\"}");
        event.setAfterJson(JSON.toJSONString(Map.of("status", "PICKED_UP", "claimNo", claim.getClaimNo(), "tier", claim.getTier())));
        event.setRequestId("passport-pickup-" + claim.getId());
        event.setCreateTime(new java.util.Date());
        if (audit.insertBusinessAuditEvent(event) != 1) throw new IllegalStateException("取件审计写入失败");
        Map<String, Object> view = merchantView(mapper.selectClaimById(claim.getId()), access.getMerchantId());
        view.put("pickedUpAt", PassportService.iso(now));
        return view;
    }

    /** 定时任务:保留期已过的 HELD → EXPIRED,号码与取件码随生成列自动释放。返回处理条数。 */
    public int expireDue() {
        LocalDateTime now = passport.nowUtc();
        int total = 0;
        for (int round = 0; round < 40; round++) {
            int n = mapper.expireDueClaims(now, EXPIRE_BATCH);
            total += n;
            if (n < EXPIRE_BATCH) break;
        }
        return total;
    }

    /* ======================= 工具 ======================= */

    private PassportService.Progress progress(Long memberId, Long setId) {
        return PassportService.Progress.of(mapper.selectStationsBySet(setId), mapper.selectMemberStampsInSet(memberId, setId));
    }

    private PassportRewardClaim heldBy(Long memberId, Long claimId) {
        PassportService.requireMember(memberId);
        PassportRewardClaim claim = claimId == null ? null : mapper.selectClaimById(claimId);
        if (claim == null || !memberId.equals(claim.getHolderMemberId())) throw new PassportException("NOT_FOUND", "没有找到这份奖励");
        if (!"HELD".equals(claim.getStatus())) throw new PassportException("NOT_HELD", "这份奖励已不在保留中");
        return claim;
    }

    private PassportRewardClaim liveByCode(String rawCode) {
        String code = PassportCodes.normalizePickupCode(rawCode);
        PassportRewardClaim claim = code == null ? null : mapper.selectLiveClaimByPickupCode(code);
        if (claim == null) throw new PassportException("BAD_CODE", "取件码无效或已使用");
        return claim;
    }

    private PassportSetReward reward(PassportRewardClaim claim) {
        for (PassportSetReward r : mapper.selectRewardsBySet(claim.getSetId())) {
            if (r.getId().equals(claim.getRewardId())) return r;
        }
        return null;
    }

    static Set<Long> shops(PassportSetReward reward) {
        Set<Long> out = new LinkedHashSet<>();
        String raw = reward.getPickupMerchantIds();
        if (raw == null) return out;
        for (String part : raw.split(",")) {
            String p = part.trim();
            if (p.matches("[1-9][0-9]{0,18}")) out.add(Long.valueOf(p));
        }
        return out;
    }

    /** 玩家视角:mine=false 表示好友转赠来的。不回其他人的 memberId。 */
    Map<String, Object> claimView(PassportRewardClaim c, Long viewer) {
        PassportSetReward reward = reward(c);
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("claimId", c.getId());
        v.put("setId", c.getSetId());
        v.put("tier", c.getTier());
        v.put("itemKind", reward == null ? null : reward.getItemKind());
        v.put("claimNo", c.getClaimNo());
        v.put("stock", reward == null ? null : reward.getStock());
        v.put("status", c.getStatus());
        boolean holder = viewer.equals(c.getHolderMemberId());
        v.put("pickupCode", holder && "HELD".equals(c.getStatus()) ? c.getPickupCode() : null);
        v.put("holdUntil", PassportService.iso(c.getHoldUntilUtc()));
        v.put("pickedUpAt", PassportService.iso(c.getPickedUpAtUtc()));
        Map<Long, Map<String, Object>> shop = passport.merchants(List.of(c.getPickupMerchantId()));
        v.put("pickupMerchant", shop.get(c.getPickupMerchantId()));
        v.put("gifted", c.getGiftedFromMemberId() != null);
        v.put("mine", viewer.equals(c.getMemberId()));
        return v;
    }

    private Map<String, Object> merchantView(PassportRewardClaim c, Long merchantId) {
        PassportSetReward reward = reward(c);
        PassportSet set = mapper.selectSetById(c.getSetId());
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("claimNo", c.getClaimNo());
        v.put("stock", reward == null ? null : reward.getStock());
        v.put("tier", c.getTier());
        v.put("itemKind", reward == null ? null : reward.getItemKind());
        v.put("setName", set == null ? null : set.getName());
        v.put("status", c.getStatus());
        v.put("holdUntil", PassportService.iso(c.getHoldUntilUtc()));
        v.put("thisShop", merchantId.equals(c.getPickupMerchantId()));
        return v;
    }
}
