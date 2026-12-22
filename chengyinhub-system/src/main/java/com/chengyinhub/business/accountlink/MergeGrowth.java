package com.chengyinhub.business.accountlink;

import java.math.BigDecimal;
import java.time.LocalDate;

/** 合并时要相加的成长数值；某一方没有成长行时对应字段为 null。 */
public class MergeGrowth {
    /** 总有值，免得两边都没有成长行时整行为空被 MyBatis 当成没有结果。 */
    private Long memberId;
    private Long expRowId;
    private Long exp;
    private Long growthRowId;
    private Integer level;
    private Integer checkins;
    private BigDecimal mileage;
    private Integer streak;
    private LocalDate lastCheckin;

    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getExpRowId() { return expRowId; }
    public void setExpRowId(Long expRowId) { this.expRowId = expRowId; }
    public Long getExp() { return exp; }
    public void setExp(Long exp) { this.exp = exp; }
    public Long getGrowthRowId() { return growthRowId; }
    public void setGrowthRowId(Long growthRowId) { this.growthRowId = growthRowId; }
    public Integer getLevel() { return level; }
    public void setLevel(Integer level) { this.level = level; }
    public Integer getCheckins() { return checkins; }
    public void setCheckins(Integer checkins) { this.checkins = checkins; }
    public BigDecimal getMileage() { return mileage; }
    public void setMileage(BigDecimal mileage) { this.mileage = mileage; }
    public Integer getStreak() { return streak; }
    public void setStreak(Integer streak) { this.streak = streak; }
    public LocalDate getLastCheckin() { return lastCheckin; }
    public void setLastCheckin(LocalDate lastCheckin) { this.lastCheckin = lastCheckin; }
}
