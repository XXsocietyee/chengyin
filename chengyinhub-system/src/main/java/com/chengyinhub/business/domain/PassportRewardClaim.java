package com.chengyinhub.business.domain;

import java.time.LocalDateTime;

/** 集齐奖励领取单 passport_reward_claim。 */
public class PassportRewardClaim {
    private Long id;
    private Long rewardId;
    private Long setId;
    private String tier;
    private Long memberId;
    private Long holderMemberId;
    private Integer claimNo;
    private String status;
    private Long pickupMerchantId;
    private String pickupCode;
    private LocalDateTime holdUntilUtc;
    private LocalDateTime claimedAtUtc;
    private LocalDateTime pickedUpAtUtc;
    private Long pickedUpByMemberId;
    private LocalDateTime releasedAtUtc;
    private Long giftedFromMemberId;
    private LocalDateTime giftedAtUtc;
    private String idemKey;
    private Integer version;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getRewardId() { return rewardId; }
    public void setRewardId(Long rewardId) { this.rewardId = rewardId; }
    public Long getSetId() { return setId; }
    public void setSetId(Long setId) { this.setId = setId; }
    public String getTier() { return tier; }
    public void setTier(String tier) { this.tier = tier; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getHolderMemberId() { return holderMemberId; }
    public void setHolderMemberId(Long holderMemberId) { this.holderMemberId = holderMemberId; }
    public Integer getClaimNo() { return claimNo; }
    public void setClaimNo(Integer claimNo) { this.claimNo = claimNo; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Long getPickupMerchantId() { return pickupMerchantId; }
    public void setPickupMerchantId(Long pickupMerchantId) { this.pickupMerchantId = pickupMerchantId; }
    public String getPickupCode() { return pickupCode; }
    public void setPickupCode(String pickupCode) { this.pickupCode = pickupCode; }
    public LocalDateTime getHoldUntilUtc() { return holdUntilUtc; }
    public void setHoldUntilUtc(LocalDateTime holdUntilUtc) { this.holdUntilUtc = holdUntilUtc; }
    public LocalDateTime getClaimedAtUtc() { return claimedAtUtc; }
    public void setClaimedAtUtc(LocalDateTime claimedAtUtc) { this.claimedAtUtc = claimedAtUtc; }
    public LocalDateTime getPickedUpAtUtc() { return pickedUpAtUtc; }
    public void setPickedUpAtUtc(LocalDateTime pickedUpAtUtc) { this.pickedUpAtUtc = pickedUpAtUtc; }
    public Long getPickedUpByMemberId() { return pickedUpByMemberId; }
    public void setPickedUpByMemberId(Long pickedUpByMemberId) { this.pickedUpByMemberId = pickedUpByMemberId; }
    public LocalDateTime getReleasedAtUtc() { return releasedAtUtc; }
    public void setReleasedAtUtc(LocalDateTime releasedAtUtc) { this.releasedAtUtc = releasedAtUtc; }
    public Long getGiftedFromMemberId() { return giftedFromMemberId; }
    public void setGiftedFromMemberId(Long giftedFromMemberId) { this.giftedFromMemberId = giftedFromMemberId; }
    public LocalDateTime getGiftedAtUtc() { return giftedAtUtc; }
    public void setGiftedAtUtc(LocalDateTime giftedAtUtc) { this.giftedAtUtc = giftedAtUtc; }
    public String getIdemKey() { return idemKey; }
    public void setIdemKey(String idemKey) { this.idemKey = idemKey; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
}
