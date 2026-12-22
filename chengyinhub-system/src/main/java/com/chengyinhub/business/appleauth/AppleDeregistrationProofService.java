package com.chengyinhub.business.appleauth;

import com.chengyinhub.common.utils.apple.AppleIdTokenVerifier;
import com.chengyinhub.system.service.ISysConfigService;
import io.jsonwebtoken.Claims;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.function.LongSupplier;

/**
 * 注销申请的 Sign in with Apple 本人确认(verificationMethod = APPLE)。
 *
 * <p>只接受「刚刚」在注销页重新授权得到的 identityToken:
 * <ol>
 *   <li>验签(RS256 + Apple JWKS)、iss、aud = sys_config apple.clientId、未过期;</li>
 *   <li>nonce 必填且一次性:claims.nonce == sha256hex(rawNonce),rawNonce 来自 /api/login/apple/nonce。
 *       <b>不看登录的 nonce 模式</b>——即使登录是 off / shadow,这里也必须有;</li>
 *   <li>sub 等于本会员的 apple_id;</li>
 *   <li>iat 在最近 5 分钟内(允许 60 秒时钟偏差)。</li>
 * </ol>
 * 任何一步不通过都返回对应 {@link Outcome},调用方不写任何业务数据。日志只记会员 id 与结论,不记令牌/nonce/sub。
 */
@Service
public class AppleDeregistrationProofService {

    private static final Logger log = LoggerFactory.getLogger(AppleDeregistrationProofService.class);

    static final long MAX_AGE_MS = 5L * 60 * 1000;
    static final long CLOCK_SKEW_MS = 60L * 1000;
    private static final int MAX_TOKEN_LENGTH = 8192;

    /** 结论;errorCode 对外稳定,message 给用户看。 */
    public enum Outcome {
        OK(null, null),
        MISSING_TOKEN("DEREGISTER_APPLE_PROOF_MISSING", "请先通过 Apple 重新确认本人"),
        NOT_CONFIGURED("DEREGISTER_APPLE_NOT_CONFIGURED", "Apple 确认暂不可用，请稍后重试"),
        INVALID_TOKEN("DEREGISTER_APPLE_PROOF_INVALID", "Apple 身份校验失败，请重新确认本人"),
        NONCE_MISSING("DEREGISTER_APPLE_NONCE_MISSING", "Apple 确认缺少一次性校验，请重新确认本人"),
        NONCE_MALFORMED("DEREGISTER_APPLE_NONCE_INVALID", "Apple 确认校验不通过，请重新确认本人"),
        NONCE_MISMATCH("DEREGISTER_APPLE_NONCE_INVALID", "Apple 确认校验不通过，请重新确认本人"),
        NONCE_REPLAYED_OR_EXPIRED("DEREGISTER_APPLE_NONCE_USED", "Apple 确认已使用或已过期，请重新确认本人"),
        NONCE_STORE_UNAVAILABLE("DEREGISTER_APPLE_NONCE_UNAVAILABLE", "Apple 确认暂不可用，请稍后重试"),
        WRONG_ACCOUNT("DEREGISTER_APPLE_WRONG_ACCOUNT", "该 Apple ID 不是当前账号绑定的，请使用登录本账号的 Apple ID 确认"),
        STALE("DEREGISTER_APPLE_PROOF_EXPIRED", "Apple 确认已超过 5 分钟，请重新确认本人");

        private final String errorCode;
        private final String message;

        Outcome(String errorCode, String message) {
            this.errorCode = errorCode;
            this.message = message;
        }

        public String getErrorCode() { return errorCode; }
        public String getMessage() { return message; }
    }

    private final ISysConfigService configService;
    private final AppleLoginNonceService nonceService;
    private LongSupplier clock = System::currentTimeMillis;

    public AppleDeregistrationProofService(ISysConfigService configService, AppleLoginNonceService nonceService) {
        this.configService = configService;
        this.nonceService = nonceService;
    }

    public Outcome verify(Long memberId, String expectedAppleId, String identityToken, String rawNonce) {
        Outcome outcome = evaluate(expectedAppleId, identityToken, rawNonce);
        if (outcome == Outcome.OK) {
            log.info("apple deregister proof member={} outcome={}", memberId, outcome);
        } else {
            log.warn("apple deregister proof member={} outcome={}", memberId, outcome);
        }
        return outcome;
    }

    private Outcome evaluate(String expectedAppleId, String identityToken, String rawNonce) {
        if (expectedAppleId == null || expectedAppleId.trim().isEmpty()) {
            return Outcome.WRONG_ACCOUNT;
        }
        if (identityToken == null || identityToken.trim().isEmpty()) {
            return Outcome.MISSING_TOKEN;
        }
        if (identityToken.length() > MAX_TOKEN_LENGTH) {
            return Outcome.INVALID_TOKEN;
        }
        String clientId = configService.selectConfigByKey("apple.clientId");
        if (clientId == null || clientId.trim().isEmpty()) {
            return Outcome.NOT_CONFIGURED;
        }
        Claims claims;
        try {
            claims = verifyIdentityToken(identityToken.trim(), clientId.trim());
        } catch (RuntimeException e) {
            return Outcome.INVALID_TOKEN;
        }
        if (claims == null) {
            return Outcome.INVALID_TOKEN;
        }
        // 验签通过就消费 nonce(无论后面的检查是否通过),同一个 nonce 不能再拿来试第二次。
        switch (nonceService.verifyRequired(rawNonce, claims.get("nonce"))) {
            case OK: break;
            case MISSING: return Outcome.NONCE_MISSING;
            case MALFORMED: return Outcome.NONCE_MALFORMED;
            case MISMATCH: return Outcome.NONCE_MISMATCH;
            case REPLAYED_OR_EXPIRED: return Outcome.NONCE_REPLAYED_OR_EXPIRED;
            default: return Outcome.NONCE_STORE_UNAVAILABLE;
        }
        if (!expectedAppleId.equals(claims.getSubject())) {
            return Outcome.WRONG_ACCOUNT;
        }
        Date issuedAt = claims.getIssuedAt();
        long now = clock.getAsLong();
        if (issuedAt == null || issuedAt.getTime() < now - MAX_AGE_MS || issuedAt.getTime() > now + CLOCK_SKEW_MS) {
            return Outcome.STALE;
        }
        return Outcome.OK;
    }

    /** 验签 + iss / aud / exp;独立方法只为单测替换。 */
    protected Claims verifyIdentityToken(String identityToken, String clientId) {
        return AppleIdTokenVerifier.verify(identityToken, clientId);
    }

    void setClockForTest(LongSupplier clock) {
        this.clock = clock;
    }
}
