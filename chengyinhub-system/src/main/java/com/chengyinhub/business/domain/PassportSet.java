package com.chengyinhub.business.domain;

import java.time.LocalDateTime;

/** 护照季节印章册 passport_set。时间列均为 UTC。 */
public class PassportSet {
    private Long id;
    private String setCode;
    private String name;
    private String nameEn;
    private String regionCode;
    private String cityCode;
    private String timeZone;
    private String kind;
    private LocalDateTime startsAtUtc;
    private LocalDateTime endsAtUtc;
    private String status;
    private String glyph;
    private String tone;
    private String coverUrl;
    private Integer sortNo;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getSetCode() { return setCode; }
    public void setSetCode(String setCode) { this.setCode = setCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getNameEn() { return nameEn; }
    public void setNameEn(String nameEn) { this.nameEn = nameEn; }
    public String getRegionCode() { return regionCode; }
    public void setRegionCode(String regionCode) { this.regionCode = regionCode; }
    public String getCityCode() { return cityCode; }
    public void setCityCode(String cityCode) { this.cityCode = cityCode; }
    public String getTimeZone() { return timeZone; }
    public void setTimeZone(String timeZone) { this.timeZone = timeZone; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }
    public LocalDateTime getStartsAtUtc() { return startsAtUtc; }
    public void setStartsAtUtc(LocalDateTime startsAtUtc) { this.startsAtUtc = startsAtUtc; }
    public LocalDateTime getEndsAtUtc() { return endsAtUtc; }
    public void setEndsAtUtc(LocalDateTime endsAtUtc) { this.endsAtUtc = endsAtUtc; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getGlyph() { return glyph; }
    public void setGlyph(String glyph) { this.glyph = glyph; }
    public String getTone() { return tone; }
    public void setTone(String tone) { this.tone = tone; }
    public String getCoverUrl() { return coverUrl; }
    public void setCoverUrl(String coverUrl) { this.coverUrl = coverUrl; }
    public Integer getSortNo() { return sortNo; }
    public void setSortNo(Integer sortNo) { this.sortNo = sortNo; }
}
