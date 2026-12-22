package com.chengyinhub.business.domain;

import java.util.Date;

/** 活动相册分享链接(meetup_album_share)；只存令牌的 SHA-256。 */
public class MeetupAlbumShare {
    private Long id;
    private Long activityId;
    private String tokenSha256;
    private Long createdByMemberId;
    private Date expiresAt;
    private Date revokedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public String getTokenSha256() { return tokenSha256; }
    public void setTokenSha256(String tokenSha256) { this.tokenSha256 = tokenSha256; }
    public Long getCreatedByMemberId() { return createdByMemberId; }
    public void setCreatedByMemberId(Long createdByMemberId) { this.createdByMemberId = createdByMemberId; }
    public Date getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Date expiresAt) { this.expiresAt = expiresAt; }
    public Date getRevokedAt() { return revokedAt; }
    public void setRevokedAt(Date revokedAt) { this.revokedAt = revokedAt; }
}
