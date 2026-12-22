package com.chengyinhub.business.domain.clubloop;

import java.util.Date;

/** 俱乐部日历订阅源;club_key=0 表示「我所有俱乐部 + 我回复过的活动」。 */
public class ClubCalendarFeed {
    private Long id;
    private Long memberId;
    private Long clubKey;
    private String tokenHash;
    private Date createTime;
    private Date revokedAt;
    private Date lastFetchedAt;
    /** 只在按 token 读取时填:订阅人已注销(del_flag=2)或会员行已不存在。 */
    private Boolean subscriberGone;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getClubKey() { return clubKey; }
    public void setClubKey(Long clubKey) { this.clubKey = clubKey; }
    public String getTokenHash() { return tokenHash; }
    public void setTokenHash(String tokenHash) { this.tokenHash = tokenHash; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getRevokedAt() { return revokedAt; }
    public void setRevokedAt(Date revokedAt) { this.revokedAt = revokedAt; }
    public Date getLastFetchedAt() { return lastFetchedAt; }
    public void setLastFetchedAt(Date lastFetchedAt) { this.lastFetchedAt = lastFetchedAt; }
    public Boolean getSubscriberGone() { return subscriberGone; }
    public void setSubscriberGone(Boolean subscriberGone) { this.subscriberGone = subscriberGone; }
}
