package com.chengyinhub.business.domain;

import java.util.Date;

/** 个人数据副本的申请记录：只记申请与下载，不存文件。 */
public class MemberDataCopyRequest {
    private Long id;
    private Long memberId;
    private String requestNo;
    private String clientRequestId;
    /** 做本人确认的登录会话令牌的 SHA-256（hex）；只有这个会话能下载。 */
    private String proofSessionHash;
    /** 本人确认方式：SMS / WECHAT / WECHAT_APP / APPLE。 */
    private String proofMethod;
    private Date requestedAt;
    private Date expiresAt;
    private Integer maxDownloads;
    private Integer downloadCount;
    private Date lastDownloadedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getRequestNo() { return requestNo; }
    public void setRequestNo(String requestNo) { this.requestNo = requestNo; }
    public String getClientRequestId() { return clientRequestId; }
    public void setClientRequestId(String clientRequestId) { this.clientRequestId = clientRequestId; }
    public String getProofSessionHash() { return proofSessionHash; }
    public void setProofSessionHash(String proofSessionHash) { this.proofSessionHash = proofSessionHash; }
    public String getProofMethod() { return proofMethod; }
    public void setProofMethod(String proofMethod) { this.proofMethod = proofMethod; }
    public Date getRequestedAt() { return requestedAt; }
    public void setRequestedAt(Date requestedAt) { this.requestedAt = requestedAt; }
    public Date getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Date expiresAt) { this.expiresAt = expiresAt; }
    public Integer getMaxDownloads() { return maxDownloads; }
    public void setMaxDownloads(Integer maxDownloads) { this.maxDownloads = maxDownloads; }
    public Integer getDownloadCount() { return downloadCount; }
    public void setDownloadCount(Integer downloadCount) { this.downloadCount = downloadCount; }
    public Date getLastDownloadedAt() { return lastDownloadedAt; }
    public void setLastDownloadedAt(Date lastDownloadedAt) { this.lastDownloadedAt = lastDownloadedAt; }
}
