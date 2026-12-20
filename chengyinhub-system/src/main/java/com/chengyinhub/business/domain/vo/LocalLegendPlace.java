package com.chengyinhub.business.domain.vo;

import java.util.Date;

/** 常客页的地点头:据点(roam_poi)或商家(mms_merchant)。merchantId 为空表示没有商家主体(地标据点),不能挂福利。 */
public class LocalLegendPlace {
    private String placeType;
    private Long placeId;
    private String name;
    private String coverImg;
    private Long merchantId;
    private String merchantName;
    /** 地点开放时间:据点取 roam_poi.create_time,商家取其据点里最早的 create_time;为空按「数据已满 90 天」处理。 */
    private Date openedAt;

    public String getPlaceType() { return placeType; }
    public void setPlaceType(String placeType) { this.placeType = placeType; }
    public Long getPlaceId() { return placeId; }
    public void setPlaceId(Long placeId) { this.placeId = placeId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCoverImg() { return coverImg; }
    public void setCoverImg(String coverImg) { this.coverImg = coverImg; }
    public Long getMerchantId() { return merchantId; }
    public void setMerchantId(Long merchantId) { this.merchantId = merchantId; }
    public String getMerchantName() { return merchantName; }
    public void setMerchantName(String merchantName) { this.merchantName = merchantName; }
    public Date getOpenedAt() { return openedAt; }
    public void setOpenedAt(Date openedAt) { this.openedAt = openedAt; }
}
