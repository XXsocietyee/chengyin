package com.chengyinhub.business.domain;

import java.util.Date;

/** 俱乐部徽章原操作凭证一行。只有编号、摘要、状态和时间,不存徽章名、说明或令牌。 */
public class ClubBadgeRequestReceipt {
    private Long id;
    private Long actorMemberId;
    private String requestId;
    private Long clubId;
    private String operation;
    private String sourceSha256;
    private String state;
    private Long badgeId;
    private String badgeCode;
    private Long receiverMemberId;
    private Date appliedAt;
    private Date createTime;
    private Date updateTime;

    public Long getId() { return id; }
    public void setId(Long value) { this.id = value; }
    public Long getActorMemberId() { return actorMemberId; }
    public void setActorMemberId(Long value) { this.actorMemberId = value; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String value) { this.requestId = value; }
    public Long getClubId() { return clubId; }
    public void setClubId(Long value) { this.clubId = value; }
    public String getOperation() { return operation; }
    public void setOperation(String value) { this.operation = value; }
    public String getSourceSha256() { return sourceSha256; }
    public void setSourceSha256(String value) { this.sourceSha256 = value; }
    public String getState() { return state; }
    public void setState(String value) { this.state = value; }
    public Long getBadgeId() { return badgeId; }
    public void setBadgeId(Long value) { this.badgeId = value; }
    public String getBadgeCode() { return badgeCode; }
    public void setBadgeCode(String value) { this.badgeCode = value; }
    public Long getReceiverMemberId() { return receiverMemberId; }
    public void setReceiverMemberId(Long value) { this.receiverMemberId = value; }
    public Date getAppliedAt() { return appliedAt; }
    public void setAppliedAt(Date value) { this.appliedAt = value; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date value) { this.createTime = value; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date value) { this.updateTime = value; }
}
