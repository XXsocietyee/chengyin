package com.chengyinhub.business.domain;

import java.time.LocalDateTime;

/** 集齐奖励 passport_set_reward。activeCount 为读时统计的在册份数。 */
public class PassportSetReward {
    private Long id;
    private Long setId;
    private String tier;
    private String itemKind;
    private String name;
    private String nameEn;
    private Integer stock;
    private Integer issued;
    private Integer holdDays;
    private String pickupMerchantIds;
    private LocalDateTime claimEndsAtUtc;
    private Integer activeCount;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getSetId() { return setId; }
    public void setSetId(Long setId) { this.setId = setId; }
    public String getTier() { return tier; }
    public void setTier(String tier) { this.tier = tier; }
    public String getItemKind() { return itemKind; }
    public void setItemKind(String itemKind) { this.itemKind = itemKind; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getNameEn() { return nameEn; }
    public void setNameEn(String nameEn) { this.nameEn = nameEn; }
    public Integer getStock() { return stock; }
    public void setStock(Integer stock) { this.stock = stock; }
    public Integer getIssued() { return issued; }
    public void setIssued(Integer issued) { this.issued = issued; }
    public Integer getHoldDays() { return holdDays; }
    public void setHoldDays(Integer holdDays) { this.holdDays = holdDays; }
    public String getPickupMerchantIds() { return pickupMerchantIds; }
    public void setPickupMerchantIds(String pickupMerchantIds) { this.pickupMerchantIds = pickupMerchantIds; }
    public LocalDateTime getClaimEndsAtUtc() { return claimEndsAtUtc; }
    public void setClaimEndsAtUtc(LocalDateTime claimEndsAtUtc) { this.claimEndsAtUtc = claimEndsAtUtc; }
    public Integer getActiveCount() { return activeCount; }
    public void setActiveCount(Integer activeCount) { this.activeCount = activeCount; }
}
