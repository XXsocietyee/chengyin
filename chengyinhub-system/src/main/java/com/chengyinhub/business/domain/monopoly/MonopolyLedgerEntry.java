package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDateTime;

/** 城币流水(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyLedgerEntry
{
    private Long id;
    private Long memberId;
    private Long delta;
    private Long balanceAfter;
    private String reason;
    private String refType;
    private Long refId;
    private String ledgerKey;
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

    public Long getDelta()
    {
        return delta;
    }

    public void setDelta(Long delta)
    {
        this.delta = delta;
    }

    public Long getBalanceAfter()
    {
        return balanceAfter;
    }

    public void setBalanceAfter(Long balanceAfter)
    {
        this.balanceAfter = balanceAfter;
    }

    public String getReason()
    {
        return reason;
    }

    public void setReason(String reason)
    {
        this.reason = reason;
    }

    public String getRefType()
    {
        return refType;
    }

    public void setRefType(String refType)
    {
        this.refType = refType;
    }

    public Long getRefId()
    {
        return refId;
    }

    public void setRefId(Long refId)
    {
        this.refId = refId;
    }

    public String getLedgerKey()
    {
        return ledgerKey;
    }

    public void setLedgerKey(String ledgerKey)
    {
        this.ledgerKey = ledgerKey;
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
