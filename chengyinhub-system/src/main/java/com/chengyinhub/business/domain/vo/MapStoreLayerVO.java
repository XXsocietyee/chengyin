package com.chengyinhub.business.domain.vo;

import java.math.BigDecimal;

/** routes-v11 map-public-layers:地图公开图层里的一家门店(mms_merchant 公开字段)。 */
public class MapStoreLayerVO {
    private Long id;
    private String name;
    private BigDecimal lat;
    private BigDecimal lng;
    private Integer businessStatus;
    /** coalesce(update_time, create_time),格式 yyyy-MM-dd'T'HH:mm:ss。 */
    private String visibilityVersion;
    private String address;
    private String slogan;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getLat() { return lat; }
    public void setLat(BigDecimal lat) { this.lat = lat; }
    public BigDecimal getLng() { return lng; }
    public void setLng(BigDecimal lng) { this.lng = lng; }
    public Integer getBusinessStatus() { return businessStatus; }
    public void setBusinessStatus(Integer businessStatus) { this.businessStatus = businessStatus; }
    public String getVisibilityVersion() { return visibilityVersion; }
    public void setVisibilityVersion(String visibilityVersion) { this.visibilityVersion = visibilityVersion; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getSlogan() { return slogan; }
    public void setSlogan(String slogan) { this.slogan = slogan; }
}
