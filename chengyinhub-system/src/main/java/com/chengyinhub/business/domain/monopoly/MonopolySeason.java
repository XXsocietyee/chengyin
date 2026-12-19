package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDateTime;

/** 赛季(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolySeason
{
    private Long id;
    private Integer seasonNo;
    private LocalDateTime startsAt;
    private LocalDateTime endsAt;
    private String status;
    private LocalDateTime settledAt;

    public Long getId()
    {
        return id;
    }

    public void setId(Long id)
    {
        this.id = id;
    }

    public Integer getSeasonNo()
    {
        return seasonNo;
    }

    public void setSeasonNo(Integer seasonNo)
    {
        this.seasonNo = seasonNo;
    }

    public LocalDateTime getStartsAt()
    {
        return startsAt;
    }

    public void setStartsAt(LocalDateTime startsAt)
    {
        this.startsAt = startsAt;
    }

    public LocalDateTime getEndsAt()
    {
        return endsAt;
    }

    public void setEndsAt(LocalDateTime endsAt)
    {
        this.endsAt = endsAt;
    }

    public String getStatus()
    {
        return status;
    }

    public void setStatus(String status)
    {
        this.status = status;
    }

    public LocalDateTime getSettledAt()
    {
        return settledAt;
    }

    public void setSettledAt(LocalDateTime settledAt)
    {
        this.settledAt = settledAt;
    }
}
