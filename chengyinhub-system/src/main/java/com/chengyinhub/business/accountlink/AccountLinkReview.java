package com.chengyinhub.business.accountlink;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.util.Date;

/** 一张客服合并申请。会员号只来自本人短信验证时的服务端判定，后台不能填写。 */
public class AccountLinkReview {
    public static final String OPEN = "OPEN";
    public static final String PREPARED = "PREPARED";
    public static final String BOTH_HAVE_DATA = "BOTH_HAVE_DATA";

    private Long id;
    private Long requesterMemberId;
    private Long otherMemberId;
    private String reasonType;
    /** 过了有效期的未结申请显示为 EXPIRED。 */
    private String status;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date expiresAt;
    private String keepSide;
    private String fingerprint;
    private String preparedBy;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date preparedAt;
    private String decidedBy;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date decidedAt;
    private String closeReason;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date createTime;

    boolean isPending() {
        return OPEN.equals(status) || PREPARED.equals(status);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getRequesterMemberId() { return requesterMemberId; }
    public void setRequesterMemberId(Long requesterMemberId) { this.requesterMemberId = requesterMemberId; }
    public Long getOtherMemberId() { return otherMemberId; }
    public void setOtherMemberId(Long otherMemberId) { this.otherMemberId = otherMemberId; }
    public String getReasonType() { return reasonType; }
    public void setReasonType(String reasonType) { this.reasonType = reasonType; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Date getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Date expiresAt) { this.expiresAt = expiresAt; }
    public String getKeepSide() { return keepSide; }
    public void setKeepSide(String keepSide) { this.keepSide = keepSide; }
    public String getFingerprint() { return fingerprint; }
    public void setFingerprint(String fingerprint) { this.fingerprint = fingerprint; }
    public String getPreparedBy() { return preparedBy; }
    public void setPreparedBy(String preparedBy) { this.preparedBy = preparedBy; }
    public Date getPreparedAt() { return preparedAt; }
    public void setPreparedAt(Date preparedAt) { this.preparedAt = preparedAt; }
    public String getDecidedBy() { return decidedBy; }
    public void setDecidedBy(String decidedBy) { this.decidedBy = decidedBy; }
    public Date getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Date decidedAt) { this.decidedAt = decidedAt; }
    public String getCloseReason() { return closeReason; }
    public void setCloseReason(String closeReason) { this.closeReason = closeReason; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
}
