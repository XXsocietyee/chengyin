package com.chengyinhub.business.domain;

import java.math.BigDecimal;

/** 印章册站点 passport_set_station(含隐藏款)。点位为 WGS-84。 */
public class PassportSetStation {
    private Long id;
    private Long setId;
    private String stationCode;
    private String name;
    private String nameEn;
    private String placeName;
    private String glyph;
    private Long poiId;
    private BigDecimal lat;
    private BigDecimal lng;
    private String coordSystem;
    private Integer radiusM;
    private String plateCodeSha256;
    private Integer hidden;
    private String hint;
    private String revealRuleJson;
    private Long merchantId;
    private String merchantTone1;
    private String merchantTone2;
    private Integer sortNo;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getSetId() { return setId; }
    public void setSetId(Long setId) { this.setId = setId; }
    public String getStationCode() { return stationCode; }
    public void setStationCode(String stationCode) { this.stationCode = stationCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getNameEn() { return nameEn; }
    public void setNameEn(String nameEn) { this.nameEn = nameEn; }
    public String getPlaceName() { return placeName; }
    public void setPlaceName(String placeName) { this.placeName = placeName; }
    public String getGlyph() { return glyph; }
    public void setGlyph(String glyph) { this.glyph = glyph; }
    public Long getPoiId() { return poiId; }
    public void setPoiId(Long poiId) { this.poiId = poiId; }
    public BigDecimal getLat() { return lat; }
    public void setLat(BigDecimal lat) { this.lat = lat; }
    public BigDecimal getLng() { return lng; }
    public void setLng(BigDecimal lng) { this.lng = lng; }
    public String getCoordSystem() { return coordSystem; }
    public void setCoordSystem(String coordSystem) { this.coordSystem = coordSystem; }
    public Integer getRadiusM() { return radiusM; }
    public void setRadiusM(Integer radiusM) { this.radiusM = radiusM; }
    public String getPlateCodeSha256() { return plateCodeSha256; }
    public void setPlateCodeSha256(String plateCodeSha256) { this.plateCodeSha256 = plateCodeSha256; }
    public Integer getHidden() { return hidden; }
    public void setHidden(Integer hidden) { this.hidden = hidden; }
    public String getHint() { return hint; }
    public void setHint(String hint) { this.hint = hint; }
    public String getRevealRuleJson() { return revealRuleJson; }
    public void setRevealRuleJson(String revealRuleJson) { this.revealRuleJson = revealRuleJson; }
    public Long getMerchantId() { return merchantId; }
    public void setMerchantId(Long merchantId) { this.merchantId = merchantId; }
    public String getMerchantTone1() { return merchantTone1; }
    public void setMerchantTone1(String merchantTone1) { this.merchantTone1 = merchantTone1; }
    public String getMerchantTone2() { return merchantTone2; }
    public void setMerchantTone2(String merchantTone2) { this.merchantTone2 = merchantTone2; }
    public Integer getSortNo() { return sortNo; }
    public void setSortNo(Integer sortNo) { this.sortNo = sortNo; }
}
