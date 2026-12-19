package com.chengyinhub.business.domain;

import java.util.Date;

/** 默认通知级别写请求的幂等回执 club_notify_default_request((member_id, request_id) 唯一)。 */
public class ClubNotifyDefaultRequest {
    private Long id;
    private Long memberId;
    private String requestId;
    private Long clubId;
    private Integer level;
    private Long baseVersion;
    /** APPLIED / REJECTED */
    private String status;
    private Long resultVersion;
    private String rejectionCode;
    private Date createTime;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public Long getClubId() { return clubId; }
    public void setClubId(Long clubId) { this.clubId = clubId; }
    public Integer getLevel() { return level; }
    public void setLevel(Integer level) { this.level = level; }
    public Long getBaseVersion() { return baseVersion; }
    public void setBaseVersion(Long baseVersion) { this.baseVersion = baseVersion; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Long getResultVersion() { return resultVersion; }
    public void setResultVersion(Long resultVersion) { this.resultVersion = resultVersion; }
    public String getRejectionCode() { return rejectionCode; }
    public void setRejectionCode(String rejectionCode) { this.rejectionCode = rejectionCode; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
}
