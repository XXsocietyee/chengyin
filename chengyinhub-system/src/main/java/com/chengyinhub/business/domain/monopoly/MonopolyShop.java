package com.chengyinhub.business.domain.monopoly;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** 城市大富翁店铺(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyShop
{
    private Long id;
    private String sourceType;
    private Long sourceId;
    private Long districtId;
    private String name;
    private String category;
    private Integer tier;
    private BigDecimal lat;
    private BigDecimal lng;
    private String coverUrl;
    private Long holderMemberId;
    private Integer level;
    private String state;
    private LocalDateTime claimedAt;
    private LocalDateTime protectedUntil;
    private LocalDateTime shieldUntil;
    private LocalDateTime tendedAt;
    private LocalDateTime fadedAt;
    private Long fadedHolderMemberId;
    private LocalDateTime reclaimUntil;
    private Integer status;
    private Integer version;

    public Long getId()
    {
        return id;
    }

    public void setId(Long id)
    {
        this.id = id;
    }

    public String getSourceType()
    {
        return sourceType;
    }

    public void setSourceType(String sourceType)
    {
        this.sourceType = sourceType;
    }

    public Long getSourceId()
    {
        return sourceId;
    }

    public void setSourceId(Long sourceId)
    {
        this.sourceId = sourceId;
    }

    public Long getDistrictId()
    {
        return districtId;
    }

    public void setDistrictId(Long districtId)
    {
        this.districtId = districtId;
    }

    public String getName()
    {
        return name;
    }

    public void setName(String name)
    {
        this.name = name;
    }

    public String getCategory()
    {
        return category;
    }

    public void setCategory(String category)
    {
        this.category = category;
    }

    public Integer getTier()
    {
        return tier;
    }

    public void setTier(Integer tier)
    {
        this.tier = tier;
    }

    public BigDecimal getLat()
    {
        return lat;
    }

    public void setLat(BigDecimal lat)
    {
        this.lat = lat;
    }

    public BigDecimal getLng()
    {
        return lng;
    }

    public void setLng(BigDecimal lng)
    {
        this.lng = lng;
    }

    public String getCoverUrl()
    {
        return coverUrl;
    }

    public void setCoverUrl(String coverUrl)
    {
        this.coverUrl = coverUrl;
    }

    public Long getHolderMemberId()
    {
        return holderMemberId;
    }

    public void setHolderMemberId(Long holderMemberId)
    {
        this.holderMemberId = holderMemberId;
    }

    public Integer getLevel()
    {
        return level;
    }

    public void setLevel(Integer level)
    {
        this.level = level;
    }

    public String getState()
    {
        return state;
    }

    public void setState(String state)
    {
        this.state = state;
    }

    public LocalDateTime getClaimedAt()
    {
        return claimedAt;
    }

    public void setClaimedAt(LocalDateTime claimedAt)
    {
        this.claimedAt = claimedAt;
    }

    public LocalDateTime getProtectedUntil()
    {
        return protectedUntil;
    }

    public void setProtectedUntil(LocalDateTime protectedUntil)
    {
        this.protectedUntil = protectedUntil;
    }

    public LocalDateTime getShieldUntil()
    {
        return shieldUntil;
    }

    public void setShieldUntil(LocalDateTime shieldUntil)
    {
        this.shieldUntil = shieldUntil;
    }

    public LocalDateTime getTendedAt()
    {
        return tendedAt;
    }

    public void setTendedAt(LocalDateTime tendedAt)
    {
        this.tendedAt = tendedAt;
    }

    public LocalDateTime getFadedAt()
    {
        return fadedAt;
    }

    public void setFadedAt(LocalDateTime fadedAt)
    {
        this.fadedAt = fadedAt;
    }

    public Long getFadedHolderMemberId()
    {
        return fadedHolderMemberId;
    }

    public void setFadedHolderMemberId(Long fadedHolderMemberId)
    {
        this.fadedHolderMemberId = fadedHolderMemberId;
    }

    public LocalDateTime getReclaimUntil()
    {
        return reclaimUntil;
    }

    public void setReclaimUntil(LocalDateTime reclaimUntil)
    {
        this.reclaimUntil = reclaimUntil;
    }

    public Integer getStatus()
    {
        return status;
    }

    public void setStatus(Integer status)
    {
        this.status = status;
    }

    public Integer getVersion()
    {
        return version;
    }

    public void setVersion(Integer version)
    {
        this.version = version;
    }
}
