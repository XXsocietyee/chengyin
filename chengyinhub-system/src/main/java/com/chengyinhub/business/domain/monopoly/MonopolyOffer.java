package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDateTime;

/** 收购报价(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyOffer
{
    private Long id;
    private Long shopId;
    private Long buyerMemberId;
    private Long holderMemberId;
    private Integer price;
    private String status;
    private LocalDateTime expiresAt;
    private LocalDateTime resolvedAt;
    private LocalDateTime createTime;

    public Long getId()
    {
        return id;
    }

    public void setId(Long id)
    {
        this.id = id;
    }

    public Long getShopId()
    {
        return shopId;
    }

    public void setShopId(Long shopId)
    {
        this.shopId = shopId;
    }

    public Long getBuyerMemberId()
    {
        return buyerMemberId;
    }

    public void setBuyerMemberId(Long buyerMemberId)
    {
        this.buyerMemberId = buyerMemberId;
    }

    public Long getHolderMemberId()
    {
        return holderMemberId;
    }

    public void setHolderMemberId(Long holderMemberId)
    {
        this.holderMemberId = holderMemberId;
    }

    public Integer getPrice()
    {
        return price;
    }

    public void setPrice(Integer price)
    {
        this.price = price;
    }

    public String getStatus()
    {
        return status;
    }

    public void setStatus(String status)
    {
        this.status = status;
    }

    public LocalDateTime getExpiresAt()
    {
        return expiresAt;
    }

    public void setExpiresAt(LocalDateTime expiresAt)
    {
        this.expiresAt = expiresAt;
    }

    public LocalDateTime getResolvedAt()
    {
        return resolvedAt;
    }

    public void setResolvedAt(LocalDateTime resolvedAt)
    {
        this.resolvedAt = resolvedAt;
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
