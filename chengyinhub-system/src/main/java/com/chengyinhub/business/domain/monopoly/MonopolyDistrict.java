package com.chengyinhub.business.domain.monopoly;

import java.math.BigDecimal;

/** 城市大富翁街区(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyDistrict
{
    private Long id;
    private String cityCode;
    private String districtCode;
    private String name;
    private BigDecimal minLat;
    private BigDecimal maxLat;
    private BigDecimal minLng;
    private BigDecimal maxLng;
    private Integer status;

    public Long getId()
    {
        return id;
    }

    public void setId(Long id)
    {
        this.id = id;
    }

    public String getCityCode()
    {
        return cityCode;
    }

    public void setCityCode(String cityCode)
    {
        this.cityCode = cityCode;
    }

    public String getDistrictCode()
    {
        return districtCode;
    }

    public void setDistrictCode(String districtCode)
    {
        this.districtCode = districtCode;
    }

    public String getName()
    {
        return name;
    }

    public void setName(String name)
    {
        this.name = name;
    }

    public BigDecimal getMinLat()
    {
        return minLat;
    }

    public void setMinLat(BigDecimal minLat)
    {
        this.minLat = minLat;
    }

    public BigDecimal getMaxLat()
    {
        return maxLat;
    }

    public void setMaxLat(BigDecimal maxLat)
    {
        this.maxLat = maxLat;
    }

    public BigDecimal getMinLng()
    {
        return minLng;
    }

    public void setMinLng(BigDecimal minLng)
    {
        this.minLng = minLng;
    }

    public BigDecimal getMaxLng()
    {
        return maxLng;
    }

    public void setMaxLng(BigDecimal maxLng)
    {
        this.maxLng = maxLng;
    }

    public Integer getStatus()
    {
        return status;
    }

    public void setStatus(Integer status)
    {
        this.status = status;
    }
}
