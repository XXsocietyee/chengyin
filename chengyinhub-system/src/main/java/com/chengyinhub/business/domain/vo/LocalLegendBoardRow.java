package com.chengyinhub.business.domain.vo;

import java.time.LocalDate;
import java.util.Date;

/**
 * 常客榜一行:既是夜间重算时的聚合结果(memberId/visitDays/lastVisitDay),也是读榜时的快照行
 * (再带 rankNo/computedForDate 与昵称头像)。visitDays 是「不同到访日」数,一天最多算一次。
 */
public class LocalLegendBoardRow {
    private String placeType;
    private Long placeId;
    private Integer rankNo;
    private Long memberId;
    private Integer visitDays;
    /** 最后一个计入的到访日;同次数时更早达到该次数(=最后到访日更早)的人排前。 */
    private LocalDate lastVisitDay;
    private LocalDate computedForDate;
    private Date computedAt;
    private String nickname;
    private String avatar;

    public String getPlaceType() { return placeType; }
    public void setPlaceType(String placeType) { this.placeType = placeType; }
    public Long getPlaceId() { return placeId; }
    public void setPlaceId(Long placeId) { this.placeId = placeId; }
    public Integer getRankNo() { return rankNo; }
    public void setRankNo(Integer rankNo) { this.rankNo = rankNo; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Integer getVisitDays() { return visitDays; }
    public void setVisitDays(Integer visitDays) { this.visitDays = visitDays; }
    public LocalDate getLastVisitDay() { return lastVisitDay; }
    public void setLastVisitDay(LocalDate lastVisitDay) { this.lastVisitDay = lastVisitDay; }
    public LocalDate getComputedForDate() { return computedForDate; }
    public void setComputedForDate(LocalDate computedForDate) { this.computedForDate = computedForDate; }
    public Date getComputedAt() { return computedAt; }
    public void setComputedAt(Date computedAt) { this.computedAt = computedAt; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getAvatar() { return avatar; }
    public void setAvatar(String avatar) { this.avatar = avatar; }
}
