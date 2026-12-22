package com.chengyinhub.business.domain;

import java.time.LocalDateTime;

/** 玩家站点印章 passport_stamp。不存玩家坐标。 */
public class PassportStamp {
    private Long id;
    private Long memberId;
    private Long setId;
    private Long stationId;
    private String variant;
    private String source;
    private LocalDateTime earnedAtUtc;
    private Integer distanceM;
    private Integer accuracyM;
    private Long merchantId;
    private Long verifierMemberId;
    private String idemKey;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getSetId() { return setId; }
    public void setSetId(Long setId) { this.setId = setId; }
    public Long getStationId() { return stationId; }
    public void setStationId(Long stationId) { this.stationId = stationId; }
    public String getVariant() { return variant; }
    public void setVariant(String variant) { this.variant = variant; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public LocalDateTime getEarnedAtUtc() { return earnedAtUtc; }
    public void setEarnedAtUtc(LocalDateTime earnedAtUtc) { this.earnedAtUtc = earnedAtUtc; }
    public Integer getDistanceM() { return distanceM; }
    public void setDistanceM(Integer distanceM) { this.distanceM = distanceM; }
    public Integer getAccuracyM() { return accuracyM; }
    public void setAccuracyM(Integer accuracyM) { this.accuracyM = accuracyM; }
    public Long getMerchantId() { return merchantId; }
    public void setMerchantId(Long merchantId) { this.merchantId = merchantId; }
    public Long getVerifierMemberId() { return verifierMemberId; }
    public void setVerifierMemberId(Long verifierMemberId) { this.verifierMemberId = verifierMemberId; }
    public String getIdemKey() { return idemKey; }
    public void setIdemKey(String idemKey) { this.idemKey = idemKey; }
}
