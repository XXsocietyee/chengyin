package com.chengyinhub.business.platformpass;

import com.apple.itunes.storekit.model.Environment;
import com.apple.itunes.storekit.model.JWSTransactionDecodedPayload;
import com.apple.itunes.storekit.model.ResponseBodyV2DecodedPayload;
import com.apple.itunes.storekit.verification.SignedDataVerifier;
import com.apple.itunes.storekit.verification.VerificationException;
import com.apple.itunes.storekit.verification.VerificationStatus;
import com.chengyinhub.business.appleiap.AppleSignedData;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 通行证的 Apple 签名校验：先按 Production 验，环境不符再按 Sandbox 验。
 * 验签、证书链与吊销检查全部由 Apple 官方库完成；沙箱购买能不能用由 {@link ApplePassService} 按会员名单决定。
 */
@Component
public class ApplePassSignedData {
    private static final int MAX_LENGTH = 131_072;

    private record Verifiers(SignedDataVerifier production, SignedDataVerifier sandbox) { }

    @FunctionalInterface
    private interface Decoder<T> {
        T decode(SignedDataVerifier verifier, String signed) throws VerificationException;
    }

    private final PlatformPassProperties.Apple config;
    private final boolean onlineChecks;
    private volatile Verifiers verifiers;

    @Autowired
    public ApplePassSignedData(PlatformPassProperties properties) { this(properties, true); }

    /** 测试证书没有吊销服务器，只有单测会关掉联网检查。 */
    ApplePassSignedData(PlatformPassProperties properties, boolean onlineChecks) {
        this.config = properties.getApple();
        this.onlineChecks = onlineChecks;
    }

    public boolean isReady() {
        try { verifiers(); return true; } catch (RuntimeException e) { return false; }
    }

    public JWSTransactionDecodedPayload transaction(String signed) {
        return decode(signed, SignedDataVerifier::verifyAndDecodeTransaction);
    }

    public ResponseBodyV2DecodedPayload notification(String signed) {
        return decode(signed, SignedDataVerifier::verifyAndDecodeNotification);
    }

    private <T> T decode(String signed, Decoder<T> decoder) {
        if (signed == null || signed.isBlank() || signed.length() > MAX_LENGTH) throw invalid();
        Verifiers v = verifiers();
        try {
            return decoder.decode(v.production(), signed);
        } catch (VerificationException e) {
            // 沙箱消息不带 App Apple ID，所以会先报「应用不符」；真不符的在沙箱这一步仍然过不了
            if (e.getStatus() != VerificationStatus.INVALID_ENVIRONMENT
                    && e.getStatus() != VerificationStatus.INVALID_APP_IDENTIFIER) throw rejected(e);
        } catch (RuntimeException e) {
            throw invalid();
        }
        try {
            return decoder.decode(v.sandbox(), signed);
        } catch (VerificationException e) {
            throw rejected(e);
        } catch (RuntimeException e) {
            throw invalid();
        }
    }

    private Verifiers verifiers() {
        if (!config.hasCredentials()) throw temporary();
        Verifiers ready = verifiers;
        if (ready != null) return ready;
        synchronized (this) {
            if (verifiers == null) {
                try {
                    verifiers = new Verifiers(verifier(Environment.PRODUCTION), verifier(Environment.SANDBOX));
                } catch (RuntimeException e) {
                    throw temporary();
                }
            }
            return verifiers;
        }
    }

    private SignedDataVerifier verifier(Environment environment) {
        return AppleSignedData.newVerifier(config.getRootCertificatePaths(), config.getBundleId(),
                config.getAppAppleId(), environment, onlineChecks);
    }

    private static PlatformPassException rejected(VerificationException e) {
        return e.getStatus() == VerificationStatus.RETRYABLE_VERIFICATION_FAILURE ? temporary() : invalid();
    }

    static PlatformPassException invalid() {
        return new PlatformPassException("APPLE_TRANSACTION_INVALID", 422, "这笔 Apple 购买无法确认，请联系客服");
    }

    static PlatformPassException temporary() {
        return PlatformPassException.unavailable("APPLE_TEMPORARY", "暂时无法确认 Apple 购买，请稍后再试");
    }
}
