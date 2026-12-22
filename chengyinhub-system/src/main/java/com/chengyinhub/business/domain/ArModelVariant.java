package com.chengyinhub.business.domain;

import java.util.Date;

/**
 * app_ar_model_variant:一次导入在某一端的可用版本。
 * target:IOS(USDZ,.reality 原生)/ MINI_PROGRAM(GLB ≤ 10 MB)。
 * status:READY / PENDING(待转换)/ UNSUPPORTED / FAILED / TOO_LARGE。
 */
public class ArModelVariant {
    public static final String TARGET_IOS = "IOS";
    public static final String TARGET_MINI_PROGRAM = "MINI_PROGRAM";
    public static final String READY = "READY";
    public static final String PENDING = "PENDING";
    public static final String UNSUPPORTED = "UNSUPPORTED";
    public static final String FAILED = "FAILED";
    public static final String TOO_LARGE = "TOO_LARGE";

    private Long id;
    private Long importId;
    private String target;
    private String format;
    private String status;
    private String objectKey;
    private Long bytes;
    private Long faceCount;
    private String sha256;
    private String reason;
    private Integer attempts;
    private Date createTime;
    private Date updateTime;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getImportId() { return importId; }
    public void setImportId(Long importId) { this.importId = importId; }
    public String getTarget() { return target; }
    public void setTarget(String target) { this.target = target; }
    public String getFormat() { return format; }
    public void setFormat(String format) { this.format = format; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getObjectKey() { return objectKey; }
    public void setObjectKey(String objectKey) { this.objectKey = objectKey; }
    public Long getBytes() { return bytes; }
    public void setBytes(Long bytes) { this.bytes = bytes; }
    public Long getFaceCount() { return faceCount; }
    public void setFaceCount(Long faceCount) { this.faceCount = faceCount; }
    public String getSha256() { return sha256; }
    public void setSha256(String sha256) { this.sha256 = sha256; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public Integer getAttempts() { return attempts; }
    public void setAttempts(Integer attempts) { this.attempts = attempts; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
}
