package com.chengyinhub.business.domain.monopoly;

/** 城市大富翁钱包(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyWallet
{
    private Long memberId;
    private Long coins;
    private Long reputation;
    private String title;
    private Integer showStatus;
    private Integer version;

    public Long getMemberId()
    {
        return memberId;
    }

    public void setMemberId(Long memberId)
    {
        this.memberId = memberId;
    }

    public Long getCoins()
    {
        return coins;
    }

    public void setCoins(Long coins)
    {
        this.coins = coins;
    }

    public Long getReputation()
    {
        return reputation;
    }

    public void setReputation(Long reputation)
    {
        this.reputation = reputation;
    }

    public String getTitle()
    {
        return title;
    }

    public void setTitle(String title)
    {
        this.title = title;
    }

    public Integer getShowStatus()
    {
        return showStatus;
    }

    public void setShowStatus(Integer showStatus)
    {
        this.showStatus = showStatus;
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
