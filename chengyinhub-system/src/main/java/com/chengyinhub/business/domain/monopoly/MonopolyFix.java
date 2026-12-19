package com.chengyinhub.business.domain.monopoly;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** 位置守卫判定(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyFix
{
    private Long id;
    private Long memberId;
    private Long shopId;
    private BigDecimal shopLat;
    private BigDecimal shopLng;
    private Integer distanceM;
    private Integer accuracyM;
    private Integer accepted;
    private String reasonCode;
    private String deviceId;
    private LocalDateTime createTime;

    public Long getId()
    {
        return id;
    }

    public void setId(Long id)
    {
        this.id = id;
    }

    public Long getMemberId()
    {
        return memberId;
    }

    public void setMemberId(Long memberId)
    {
        this.memberId = memberId;
    }

    public Long getShopId()
    {
        return shopId;
    }

    public void setShopId(Long shopId)
    {
        this.shopId = shopId;
    }

    public BigDecimal getShopLat()
    {
        return shopLat;
    }

    public void setShopLat(BigDecimal shopLat)
    {
        this.shopLat = shopLat;
    }

    public BigDecimal getShopLng()
    {
        return shopLng;
    }

    public void setShopLng(BigDecimal shopLng)
    {
        this.shopLng = shopLng;
    }

    public Integer getDistanceM()
    {
        return distanceM;
    }

    public void setDistanceM(Integer distanceM)
    {
        this.distanceM = distanceM;
    }

    public Integer getAccuracyM()
    {
        return accuracyM;
    }

    public void setAccuracyM(Integer accuracyM)
    {
        this.accuracyM = accuracyM;
    }

    public Integer getAccepted()
    {
        return accepted;
    }

    public void setAccepted(Integer accepted)
    {
        this.accepted = accepted;
    }

    public String getReasonCode()
    {
        return reasonCode;
    }

    public void setReasonCode(String reasonCode)
    {
        this.reasonCode = reasonCode;
    }

    public String getDeviceId()
    {
        return deviceId;
    }

    public void setDeviceId(String deviceId)
    {
        this.deviceId = deviceId;
    }

    public LocalDateTime getCreateTime()
    {
        return createTime;
    }

    public void setCreateTime(LocalDateTime createTime)
    {
        this.createTime = createTime;
    }
}
