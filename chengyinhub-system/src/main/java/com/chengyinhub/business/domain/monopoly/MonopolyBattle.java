package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDateTime;

/** 抢夺(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyBattle
{
    private Long id;
    private Long shopId;
    private String attackerType;
    private Long attackerMemberId;
    private Long defenderMemberId;
    private Integer raised;
    private Integer stake;
    private Integer attackRoll;
    private Integer attackMod;
    private Integer defendRoll;
    private Integer defendMod;
    private Integer defendAuto;
    private String status;
    private LocalDateTime defendDeadline;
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

    public String getAttackerType()
    {
        return attackerType;
    }

    public void setAttackerType(String attackerType)
    {
        this.attackerType = attackerType;
    }

    public Long getAttackerMemberId()
    {
        return attackerMemberId;
    }

    public void setAttackerMemberId(Long attackerMemberId)
    {
        this.attackerMemberId = attackerMemberId;
    }

    public Long getDefenderMemberId()
    {
        return defenderMemberId;
    }

    public void setDefenderMemberId(Long defenderMemberId)
    {
        this.defenderMemberId = defenderMemberId;
    }

    public Integer getRaised()
    {
        return raised;
    }

    public void setRaised(Integer raised)
    {
        this.raised = raised;
    }

    public Integer getStake()
    {
        return stake;
    }

    public void setStake(Integer stake)
    {
        this.stake = stake;
    }

    public Integer getAttackRoll()
    {
        return attackRoll;
    }

    public void setAttackRoll(Integer attackRoll)
    {
        this.attackRoll = attackRoll;
    }

    public Integer getAttackMod()
    {
        return attackMod;
    }

    public void setAttackMod(Integer attackMod)
    {
        this.attackMod = attackMod;
    }

    public Integer getDefendRoll()
    {
        return defendRoll;
    }

    public void setDefendRoll(Integer defendRoll)
    {
        this.defendRoll = defendRoll;
    }

    public Integer getDefendMod()
    {
        return defendMod;
    }

    public void setDefendMod(Integer defendMod)
    {
        this.defendMod = defendMod;
    }

    public Integer getDefendAuto()
    {
        return defendAuto;
    }

    public void setDefendAuto(Integer defendAuto)
    {
        this.defendAuto = defendAuto;
    }

    public String getStatus()
    {
        return status;
    }

    public void setStatus(String status)
    {
        this.status = status;
    }

    public LocalDateTime getDefendDeadline()
    {
        return defendDeadline;
    }

    public void setDefendDeadline(LocalDateTime defendDeadline)
    {
        this.defendDeadline = defendDeadline;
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
