package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDate;

/** 今日路线(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyRoute
{
    private Long memberId;
    private LocalDate routeDate;
    private Long ownShopId;
    private Long rivalShopId;
    private Long emptyShopId;
    private Integer ownDone;
    private Integer rivalDone;
    private Integer emptyDone;
    private Integer bonusGranted;

    public Long getMemberId()
    {
        return memberId;
    }

    public void setMemberId(Long memberId)
    {
        this.memberId = memberId;
    }

    public LocalDate getRouteDate()
    {
        return routeDate;
    }

    public void setRouteDate(LocalDate routeDate)
    {
        this.routeDate = routeDate;
    }

    public Long getOwnShopId()
    {
        return ownShopId;
    }

    public void setOwnShopId(Long ownShopId)
    {
        this.ownShopId = ownShopId;
    }

    public Long getRivalShopId()
    {
        return rivalShopId;
    }

    public void setRivalShopId(Long rivalShopId)
    {
        this.rivalShopId = rivalShopId;
    }

    public Long getEmptyShopId()
    {
        return emptyShopId;
    }

    public void setEmptyShopId(Long emptyShopId)
    {
        this.emptyShopId = emptyShopId;
    }

    public Integer getOwnDone()
    {
        return ownDone;
    }

    public void setOwnDone(Integer ownDone)
    {
        this.ownDone = ownDone;
    }

    public Integer getRivalDone()
    {
        return rivalDone;
    }

    public void setRivalDone(Integer rivalDone)
    {
        this.rivalDone = rivalDone;
    }

    public Integer getEmptyDone()
    {
        return emptyDone;
    }

    public void setEmptyDone(Integer emptyDone)
    {
        this.emptyDone = emptyDone;
    }

    public Integer getBonusGranted()
    {
        return bonusGranted;
    }

    public void setBonusGranted(Integer bonusGranted)
    {
        this.bonusGranted = bonusGranted;
    }
}
