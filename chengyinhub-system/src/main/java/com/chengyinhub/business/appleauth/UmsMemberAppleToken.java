package com.chengyinhub.business.appleauth;

import java.util.Date;

/** ums_member_apple_token：会员的 Sign in with Apple refresh_token（PiiCryptoService 加密）及注销撤销进度。 */
public class UmsMemberAppleToken {
    public static final String STATUS_NONE = "NONE";
    public static final String STATUS_REVOKED = "REVOKED";
    public static final String STATUS_FAILED = "FAILED";

    private Long id;
    private Long memberId;
    private String appleSub;
    private String refreshTokenEnc;
    private String source;
    private String revokeStatus;
    private Integer revokeAttempts;
    private Date nextRevokeAt;
    private String lastRevokeError;
    private Date createdAt;
    private Date updatedAt;
    private Date revokedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getAppleSub() { return appleSub; }
    public void setAppleSub(String appleSub) { this.appleSub = appleSub; }
    public String getRefreshTokenEnc() { return refreshTokenEnc; }
    public void setRefreshTokenEnc(String refreshTokenEnc) { this.refreshTokenEnc = refreshTokenEnc; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getRevokeStatus() { return revokeStatus; }
    public void setRevokeStatus(String revokeStatus) { this.revokeStatus = revokeStatus; }
    public Integer getRevokeAttempts() { return revokeAttempts; }
    public void setRevokeAttempts(Integer revokeAttempts) { this.revokeAttempts = revokeAttempts; }
    public Date getNextRevokeAt() { return nextRevokeAt; }
    public void setNextRevokeAt(Date nextRevokeAt) { this.nextRevokeAt = nextRevokeAt; }
    public String getLastRevokeError() { return lastRevokeError; }
    public void setLastRevokeError(String lastRevokeError) { this.lastRevokeError = lastRevokeError; }
    public Date getCreatedAt() { return createdAt; }
    public void setCreatedAt(Date createdAt) { this.createdAt = createdAt; }
    public Date getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Date updatedAt) { this.updatedAt = updatedAt; }
    public Date getRevokedAt() { return revokedAt; }
    public void setRevokedAt(Date revokedAt) { this.revokedAt = revokedAt; }
}
