package com.chengyinhub.business.domain;

/**
 * merchant_collectible_item 一行(bet ② 扫码收藏品)。时间字段均为 UTC。
 * <p>merchantName 起的几个字段只在联表查询时填充:门店名/地址、当前玩家的找到记录、两件媒体的审核态。
 */
public class CollectibleItem {
    private Long id;
    private Long merchantId;
    private Long createdByMemberId;
    private String requestId;
    private String name;
    private String story;
    private String rarity;
    private Long variantOfItemId;
    private java.time.LocalDateTime windowStartUtc;
    private java.time.LocalDateTime windowEndUtc;
    private String hiddenRuleJson;
    private String hiddenHint;
    private Integer hiddenSwitchOn;
    private String timeZone;
    private String cityName;
    private String districtName;
    private java.math.BigDecimal lat;
    private java.math.BigDecimal lng;
    private String coordSystem;
    private Integer radiusM;
    private String shopCode;
    private Long modelAssetId;
    private String modelFormat;
    private Long thumbnailAssetId;
    private String status;
    private String reviewReason;
    private Integer collectorSeq;
    private Integer version;
    private java.time.LocalDateTime submittedAtUtc;
    private java.time.LocalDateTime liveAtUtc;
    private java.time.LocalDateTime retiredAtUtc;
    private java.time.LocalDateTime createdAtUtc;
    private java.time.LocalDateTime updatedAtUtc;
    private String merchantName;
    private String merchantAddress;
    private Long findId;
    private Integer collectorNo;
    private java.time.LocalDateTime foundAtUtc;
    private String modelReviewState;
    private String thumbnailReviewState;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMerchantId() { return merchantId; }
    public void setMerchantId(Long merchantId) { this.merchantId = merchantId; }
    public Long getCreatedByMemberId() { return createdByMemberId; }
    public void setCreatedByMemberId(Long createdByMemberId) { this.createdByMemberId = createdByMemberId; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getStory() { return story; }
    public void setStory(String story) { this.story = story; }
    public String getRarity() { return rarity; }
    public void setRarity(String rarity) { this.rarity = rarity; }
    public Long getVariantOfItemId() { return variantOfItemId; }
    public void setVariantOfItemId(Long variantOfItemId) { this.variantOfItemId = variantOfItemId; }
    public java.time.LocalDateTime getWindowStartUtc() { return windowStartUtc; }
    public void setWindowStartUtc(java.time.LocalDateTime windowStartUtc) { this.windowStartUtc = windowStartUtc; }
    public java.time.LocalDateTime getWindowEndUtc() { return windowEndUtc; }
    public void setWindowEndUtc(java.time.LocalDateTime windowEndUtc) { this.windowEndUtc = windowEndUtc; }
    public String getHiddenRuleJson() { return hiddenRuleJson; }
    public void setHiddenRuleJson(String hiddenRuleJson) { this.hiddenRuleJson = hiddenRuleJson; }
    public String getHiddenHint() { return hiddenHint; }
    public void setHiddenHint(String hiddenHint) { this.hiddenHint = hiddenHint; }
    public Integer getHiddenSwitchOn() { return hiddenSwitchOn; }
    public void setHiddenSwitchOn(Integer hiddenSwitchOn) { this.hiddenSwitchOn = hiddenSwitchOn; }
    public String getTimeZone() { return timeZone; }
    public void setTimeZone(String timeZone) { this.timeZone = timeZone; }
    public String getCityName() { return cityName; }
    public void setCityName(String cityName) { this.cityName = cityName; }
    public String getDistrictName() { return districtName; }
    public void setDistrictName(String districtName) { this.districtName = districtName; }
    public java.math.BigDecimal getLat() { return lat; }
    public void setLat(java.math.BigDecimal lat) { this.lat = lat; }
    public java.math.BigDecimal getLng() { return lng; }
    public void setLng(java.math.BigDecimal lng) { this.lng = lng; }
    public String getCoordSystem() { return coordSystem; }
    public void setCoordSystem(String coordSystem) { this.coordSystem = coordSystem; }
    public Integer getRadiusM() { return radiusM; }
    public void setRadiusM(Integer radiusM) { this.radiusM = radiusM; }
    public String getShopCode() { return shopCode; }
    public void setShopCode(String shopCode) { this.shopCode = shopCode; }
    public Long getModelAssetId() { return modelAssetId; }
    public void setModelAssetId(Long modelAssetId) { this.modelAssetId = modelAssetId; }
    public String getModelFormat() { return modelFormat; }
    public void setModelFormat(String modelFormat) { this.modelFormat = modelFormat; }
    public Long getThumbnailAssetId() { return thumbnailAssetId; }
    public void setThumbnailAssetId(Long thumbnailAssetId) { this.thumbnailAssetId = thumbnailAssetId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getReviewReason() { return reviewReason; }
    public void setReviewReason(String reviewReason) { this.reviewReason = reviewReason; }
    public Integer getCollectorSeq() { return collectorSeq; }
    public void setCollectorSeq(Integer collectorSeq) { this.collectorSeq = collectorSeq; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
    public java.time.LocalDateTime getSubmittedAtUtc() { return submittedAtUtc; }
    public void setSubmittedAtUtc(java.time.LocalDateTime submittedAtUtc) { this.submittedAtUtc = submittedAtUtc; }
    public java.time.LocalDateTime getLiveAtUtc() { return liveAtUtc; }
    public void setLiveAtUtc(java.time.LocalDateTime liveAtUtc) { this.liveAtUtc = liveAtUtc; }
    public java.time.LocalDateTime getRetiredAtUtc() { return retiredAtUtc; }
    public void setRetiredAtUtc(java.time.LocalDateTime retiredAtUtc) { this.retiredAtUtc = retiredAtUtc; }
    public java.time.LocalDateTime getCreatedAtUtc() { return createdAtUtc; }
    public void setCreatedAtUtc(java.time.LocalDateTime createdAtUtc) { this.createdAtUtc = createdAtUtc; }
    public java.time.LocalDateTime getUpdatedAtUtc() { return updatedAtUtc; }
    public void setUpdatedAtUtc(java.time.LocalDateTime updatedAtUtc) { this.updatedAtUtc = updatedAtUtc; }
    public String getMerchantName() { return merchantName; }
    public void setMerchantName(String merchantName) { this.merchantName = merchantName; }
    public String getMerchantAddress() { return merchantAddress; }
    public void setMerchantAddress(String merchantAddress) { this.merchantAddress = merchantAddress; }
    public Long getFindId() { return findId; }
    public void setFindId(Long findId) { this.findId = findId; }
    public Integer getCollectorNo() { return collectorNo; }
    public void setCollectorNo(Integer collectorNo) { this.collectorNo = collectorNo; }
    public java.time.LocalDateTime getFoundAtUtc() { return foundAtUtc; }
    public void setFoundAtUtc(java.time.LocalDateTime foundAtUtc) { this.foundAtUtc = foundAtUtc; }
    public String getModelReviewState() { return modelReviewState; }
    public void setModelReviewState(String modelReviewState) { this.modelReviewState = modelReviewState; }
    public String getThumbnailReviewState() { return thumbnailReviewState; }
    public void setThumbnailReviewState(String thumbnailReviewState) { this.thumbnailReviewState = thumbnailReviewState; }
}
