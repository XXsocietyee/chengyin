package com.chengyinhub.business.domain;

import java.util.Date;

/** app_ar_model_import:一次 AR 模型导入(源文件 + 校验事实)。业主 2026-12-19 #16 / #51。 */
public class ArModelImport {
    private Long id;
    private Long ownerMemberId;
    private String requestId;
    private String sourceFormat;
    private String sourceName;
    private Long sourceBytes;
    private String sourceSha256;
    private String sourceObjectKey;
    private Long faceCount;
    private String note;
    private Date createTime;
    private Date updateTime;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getOwnerMemberId() { return ownerMemberId; }
    public void setOwnerMemberId(Long ownerMemberId) { this.ownerMemberId = ownerMemberId; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getSourceFormat() { return sourceFormat; }
    public void setSourceFormat(String sourceFormat) { this.sourceFormat = sourceFormat; }
    public String getSourceName() { return sourceName; }
    public void setSourceName(String sourceName) { this.sourceName = sourceName; }
    public Long getSourceBytes() { return sourceBytes; }
    public void setSourceBytes(Long sourceBytes) { this.sourceBytes = sourceBytes; }
    public String getSourceSha256() { return sourceSha256; }
    public void setSourceSha256(String sourceSha256) { this.sourceSha256 = sourceSha256; }
    public String getSourceObjectKey() { return sourceObjectKey; }
    public void setSourceObjectKey(String sourceObjectKey) { this.sourceObjectKey = sourceObjectKey; }
    public Long getFaceCount() { return faceCount; }
    public void setFaceCount(Long faceCount) { this.faceCount = faceCount; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
}
