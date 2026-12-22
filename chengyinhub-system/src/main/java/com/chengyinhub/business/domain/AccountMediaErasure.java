package com.chengyinhub.business.domain;

/** account_media_erasure 的一行:一个等待删除(或已有结论)的注销账号文件。 */
public class AccountMediaErasure {
    private Long id;
    private Long memberId;
    private String objectKey;
    private String assetPriorState;
    private Integer attemptCount;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getObjectKey() { return objectKey; }
    public void setObjectKey(String objectKey) { this.objectKey = objectKey; }
    /** 非空 = 已经封口(登记表不再允许别人新引用这个文件)。 */
    public String getAssetPriorState() { return assetPriorState; }
    public void setAssetPriorState(String assetPriorState) { this.assetPriorState = assetPriorState; }
    public Integer getAttemptCount() { return attemptCount; }
    public void setAttemptCount(Integer attemptCount) { this.attemptCount = attemptCount; }
}
