package com.chengyinhub.business.domain;

/**
 * merchant_collectible_find 一行:玩家找到的一件收藏品。时间为 UTC,坐标只在玩家单独同意时保存(WGS84)。
 */
public class CollectibleFind {
    private Long id;
    private Long memberId;
    private Long itemId;
    private Long merchantId;
    private Integer collectorNo;
    private String proof;
    private java.time.LocalDateTime foundAtUtc;
    private Integer locationConsent;
    private java.math.BigDecimal foundLat;
    private java.math.BigDecimal foundLng;
    private String coordSystem;
    private String requestId;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getItemId() { return itemId; }
    public void setItemId(Long itemId) { this.itemId = itemId; }
    public Long getMerchantId() { return merchantId; }
    public void setMerchantId(Long merchantId) { this.merchantId = merchantId; }
    public Integer getCollectorNo() { return collectorNo; }
    public void setCollectorNo(Integer collectorNo) { this.collectorNo = collectorNo; }
    public String getProof() { return proof; }
    public void setProof(String proof) { this.proof = proof; }
    public java.time.LocalDateTime getFoundAtUtc() { return foundAtUtc; }
    public void setFoundAtUtc(java.time.LocalDateTime foundAtUtc) { this.foundAtUtc = foundAtUtc; }
    public Integer getLocationConsent() { return locationConsent; }
    public void setLocationConsent(Integer locationConsent) { this.locationConsent = locationConsent; }
    public java.math.BigDecimal getFoundLat() { return foundLat; }
    public void setFoundLat(java.math.BigDecimal foundLat) { this.foundLat = foundLat; }
    public java.math.BigDecimal getFoundLng() { return foundLng; }
    public void setFoundLng(java.math.BigDecimal foundLng) { this.foundLng = foundLng; }
    public String getCoordSystem() { return coordSystem; }
    public void setCoordSystem(String coordSystem) { this.coordSystem = coordSystem; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
}
