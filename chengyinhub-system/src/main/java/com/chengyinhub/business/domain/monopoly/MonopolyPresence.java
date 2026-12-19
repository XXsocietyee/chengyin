package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDateTime;

/** 停留会话(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyPresence
{
    private Long id;
    private Long memberId;
    private Long shopId;
    private String kind;
    private String status;
    private LocalDateTime startedAt;
    private LocalDateTime doneAt;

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

    public String getKind()
    {
        return kind;
    }

    public void setKind(String kind)
    {
        this.kind = kind;
    }

    public String getStatus()
    {
        return status;
    }

    public void setStatus(String status)
    {
        this.status = status;
    }

    public LocalDateTime getStartedAt()
    {
        return startedAt;
    }

    public void setStartedAt(LocalDateTime startedAt)
    {
        this.startedAt = startedAt;
    }

    public LocalDateTime getDoneAt()
    {
        return doneAt;
    }

    public void setDoneAt(LocalDateTime doneAt)
    {
        this.doneAt = doneAt;
    }
}
