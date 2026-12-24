package com.chengyinhub.business.domain;

/**
 * 在场名单一次批量查询里的一行(一个候选人,或观看者本人)。只在服务端内部用,绝不直接序列化给客户端。
 */
public class PlayPresenceCandidate
{
    private Long memberId;
    private String nickname;
    private String avatar;
    private Integer status;
    private Integer delFlag;
    private String deregisterStatus;
    /** 该游戏的回答:null 没问过,0 不让看,1 让看 */
    private Integer visible;
    /** 任一方向拉黑 */
    private Integer blocked;
    /** 互相关注 */
    private Integer friend;
    /** 同一俱乐部(正常成员) */
    private Integer club;
    /** EVENT 时:本场当天有效报名;其他 kind 恒 1 */
    private Integer eventOk;
    private String ageBand;
    /** yyyy-MM-dd,满 18 周岁当天 */
    private String adultFrom;

    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getAvatar() { return avatar; }
    public void setAvatar(String avatar) { this.avatar = avatar; }
    public Integer getStatus() { return status; }
    public void setStatus(Integer status) { this.status = status; }
    public Integer getDelFlag() { return delFlag; }
    public void setDelFlag(Integer delFlag) { this.delFlag = delFlag; }
    public String getDeregisterStatus() { return deregisterStatus; }
    public void setDeregisterStatus(String deregisterStatus) { this.deregisterStatus = deregisterStatus; }
    public Integer getVisible() { return visible; }
    public void setVisible(Integer visible) { this.visible = visible; }
    public Integer getBlocked() { return blocked; }
    public void setBlocked(Integer blocked) { this.blocked = blocked; }
    public Integer getFriend() { return friend; }
    public void setFriend(Integer friend) { this.friend = friend; }
    public Integer getClub() { return club; }
    public void setClub(Integer club) { this.club = club; }
    public Integer getEventOk() { return eventOk; }
    public void setEventOk(Integer eventOk) { this.eventOk = eventOk; }
    public String getAgeBand() { return ageBand; }
    public void setAgeBand(String ageBand) { this.ageBand = ageBand; }
    public String getAdultFrom() { return adultFrom; }
    public void setAdultFrom(String adultFrom) { this.adultFrom = adultFrom; }

    public boolean flag(Integer value)
    {
        return value != null && value != 0;
    }

    @Override
    public String toString()
    {
        // 日志里不打 member id、年龄、关系
        return "PlayPresenceCandidate[redacted]";
    }
}
