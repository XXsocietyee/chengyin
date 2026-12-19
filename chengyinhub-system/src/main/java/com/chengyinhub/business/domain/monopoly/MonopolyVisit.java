package com.chengyinhub.business.domain.monopoly;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** 打卡/到店记录(表结构见 migration_20261219_city_monopoly.sql)。 */
public class MonopolyVisit
{
    private Long id;
    private Long memberId;
    private Long shopId;
    private Long holderMemberId;
    private String kind;
    private Integer visitNo;
    private Integer rentPaid;
    private Integer reputationGain;
    private String photoUrl;
    private Integer anonymous;
    private LocalDate visitDate;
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

    public Long getHolderMemberId()
    {
        return holderMemberId;
    }

    public void setHolderMemberId(Long holderMemberId)
    {
        this.holderMemberId = holderMemberId;
    }

    public String getKind()
    {
        return kind;
    }

    public void setKind(String kind)
    {
        this.kind = kind;
    }

    public Integer getVisitNo()
    {
        return visitNo;
    }

    public void setVisitNo(Integer visitNo)
    {
        this.visitNo = visitNo;
    }

    public Integer getRentPaid()
    {
        return rentPaid;
    }

    public void setRentPaid(Integer rentPaid)
    {
        this.rentPaid = rentPaid;
    }

    public Integer getReputationGain()
    {
        return reputationGain;
    }

    public void setReputationGain(Integer reputationGain)
    {
        this.reputationGain = reputationGain;
    }

    public String getPhotoUrl()
    {
        return photoUrl;
    }

    public void setPhotoUrl(String photoUrl)
    {
        this.photoUrl = photoUrl;
    }

    public Integer getAnonymous()
    {
        return anonymous;
    }

    public void setAnonymous(Integer anonymous)
    {
        this.anonymous = anonymous;
    }

    public LocalDate getVisitDate()
    {
        return visitDate;
    }

    public void setVisitDate(LocalDate visitDate)
    {
        this.visitDate = visitDate;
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
