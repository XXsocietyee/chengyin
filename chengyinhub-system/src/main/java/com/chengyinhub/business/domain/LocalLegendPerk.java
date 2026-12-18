package com.chengyinhub.business.domain;

import java.util.Date;

/** 商家给某地点常客的福利。商家自行提供和兑现,平台不结算、不抽成;不得要求分享。 */
public class LocalLegendPerk {
    private Long id;
    private String placeType;
    private Long placeId;
    private Long merchantId;
    private String perkText;
    /** 每月可领次数;null = 不限。 */
    private Integer monthlyLimit;
    /** 1 生效 0 已移除 */
    private Integer status;
    private Long updatedByMemberId;
    private Date createTime;
    private Date updateTime;
    private String merchantName;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getPlaceType() { return placeType; }
    public void setPlaceType(String placeType) { this.placeType = placeType; }
    public Long getPlaceId() { return placeId; }
    public void setPlaceId(Long placeId) { this.placeId = placeId; }
    public Long getMerchantId() { return merchantId; }
    public void setMerchantId(Long merchantId) { this.merchantId = merchantId; }
    public String getPerkText() { return perkText; }
    public void setPerkText(String perkText) { this.perkText = perkText; }
    public Integer getMonthlyLimit() { return monthlyLimit; }
    public void setMonthlyLimit(Integer monthlyLimit) { this.monthlyLimit = monthlyLimit; }
    public Integer getStatus() { return status; }
    public void setStatus(Integer status) { this.status = status; }
    public Long getUpdatedByMemberId() { return updatedByMemberId; }
    public void setUpdatedByMemberId(Long updatedByMemberId) { this.updatedByMemberId = updatedByMemberId; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
    public String getMerchantName() { return merchantName; }
    public void setMerchantName(String merchantName) { this.merchantName = merchantName; }
}
