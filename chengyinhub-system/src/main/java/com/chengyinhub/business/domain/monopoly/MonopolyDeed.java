package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDateTime;

/** 地契(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyDeed
{
    private Long id;
    private Long memberId;
    private Long shopId;
    private Long visitId;
    private Long districtId;
    private String category;
    private String shopName;
    private String photoUrl;
    private Integer visitNo;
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

    public Long getVisitId()
    {
        return visitId;
    }

    public void setVisitId(Long visitId)
    {
        this.visitId = visitId;
    }

    public Long getDistrictId()
    {
        return districtId;
    }

    public void setDistrictId(Long districtId)
    {
        this.districtId = districtId;
    }

    public String getCategory()
    {
        return category;
    }

    public void setCategory(String category)
    {
        this.category = category;
    }

    public String getShopName()
    {
        return shopName;
    }

    public void setShopName(String shopName)
    {
        this.shopName = shopName;
    }

    public String getPhotoUrl()
    {
        return photoUrl;
    }

    public void setPhotoUrl(String photoUrl)
    {
        this.photoUrl = photoUrl;
    }

    public Integer getVisitNo()
    {
        return visitNo;
    }

    public void setVisitNo(Integer visitNo)
    {
        this.visitNo = visitNo;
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
