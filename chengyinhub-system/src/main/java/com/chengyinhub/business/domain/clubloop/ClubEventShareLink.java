package com.chengyinhub.business.domain.clubloop;

import java.util.Date;

/** 俱乐部活动分享链接;token 即免登录落地页凭据。 */
public class ClubEventShareLink {
    private Long id;
    private Long activityId;
    private String token;
    private Long createdByMemberId;
    private Date createTime;
    private Date revokedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public Long getCreatedByMemberId() { return createdByMemberId; }
    public void setCreatedByMemberId(Long createdByMemberId) { this.createdByMemberId = createdByMemberId; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getRevokedAt() { return revokedAt; }
    public void setRevokedAt(Date revokedAt) { this.revokedAt = revokedAt; }
}
