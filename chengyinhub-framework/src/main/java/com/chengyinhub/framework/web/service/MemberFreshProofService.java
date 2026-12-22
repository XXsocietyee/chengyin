package com.chengyinhub.framework.web.service;

import com.chengyinhub.business.appleauth.AppleDeregistrationProofService;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.DeregistrationVerification;
import org.springframework.stereotype.Service;

/**
 * 高风险操作前的「本人刚刚确认过」。账号注销与「下载我的数据副本」共用这一处判定（不复制）。
 *
 * <p>能用哪种方式由账号决定（{@link DeregistrationVerification#availableMethods} / {@link DeregistrationVerification#resolve}，
 * 与 precheck / status 回报的 availableMethods 同源），客户端提交别的证明不能越过：
 * <ul>
 *   <li>SMS：绑定手机号的 {@code smscode}。有手机号时只有这一种，微信 / Apple 证明都不能代替；</li>
 *   <li>WECHAT：小程序 wx.login 的新 {@code wxcode}；</li>
 *   <li>WECHAT_APP：iPhone App 微信授权的新 {@code wxcode}；</li>
 *   <li>APPLE：刚刚重新授权的 {@code identityToken} + {@code rawNonce}（/api/login/apple/nonce 下发，永远必填、一次性）。</li>
 * </ul>
 * 只判定，不写任何业务数据；调用方按 {@link Outcome} 回自己的错误码。
 */
@Service
public class MemberFreshProofService {

    public enum Result {
        OK,
        /** 客户端选的 method 不在本账号的 availableMethods 里。 */
        METHOD_NOT_AVAILABLE,
        /** 有手机号但短信验证码不对、过期或已用过。 */
        SMS_FAILED,
        /** 小程序微信重新确认失败（也包括账号没有任何可用方式：此时 method = UNAVAILABLE）。 */
        WECHAT_FAILED,
        /** iPhone App 微信重新确认失败。 */
        WECHAT_APP_FAILED,
        /** Apple 重新确认失败，具体原因见 {@link Outcome#apple()}。 */
        APPLE_FAILED
    }

    /** 客户端交来的证明；method 可空（空 = 账号的默认方式，旧客户端行为）。 */
    public record Proof(String method, String smscode, String wxcode, String identityToken, String rawNonce) {
    }

    /**
     * @param method 实际校验的方式（SMS / WECHAT / WECHAT_APP / APPLE / UNAVAILABLE），METHOD_NOT_AVAILABLE 时为 null
     * @param apple  仅 APPLE_FAILED 时非空
     */
    public record Outcome(Result result, String method, AppleDeregistrationProofService.Outcome apple) {
        public boolean ok() {
            return result == Result.OK;
        }
    }

    private final SmsVerificationService smsVerificationService;
    private final WechatReconfirmationService wechatReconfirmationService;
    private final AppleDeregistrationProofService appleProofService;

    public MemberFreshProofService(SmsVerificationService smsVerificationService,
                                   WechatReconfirmationService wechatReconfirmationService,
                                   AppleDeregistrationProofService appleProofService) {
        this.smsVerificationService = smsVerificationService;
        this.wechatReconfirmationService = wechatReconfirmationService;
        this.appleProofService = appleProofService;
    }

    public Outcome verify(Long memberId, UmsMember member, Proof proof, String trustedIp) {
        String method = DeregistrationVerification.resolve(member, proof.method());
        if (method == null) {
            return new Outcome(Result.METHOD_NOT_AVAILABLE, null, null);
        }
        switch (method) {
            case DeregistrationVerification.SMS:
                // A supplied WeChat code or Apple proof cannot bypass the bound-phone SMS check.
                return smsVerificationService.verify(member.getPhone(), proof.smscode(), trustedIp)
                        ? ok(method) : new Outcome(Result.SMS_FAILED, method, null);
            case DeregistrationVerification.WECHAT_APP:
                return wechatReconfirmationService.verifyApp(memberId, member.getAppOpenId(), proof.wxcode(), trustedIp)
                        ? ok(method) : new Outcome(Result.WECHAT_APP_FAILED, method, null);
            case DeregistrationVerification.APPLE:
                AppleDeregistrationProofService.Outcome apple =
                        appleProofService.verify(memberId, member.getAppleId(), proof.identityToken(), proof.rawNonce());
                return apple == AppleDeregistrationProofService.Outcome.OK
                        ? ok(method) : new Outcome(Result.APPLE_FAILED, method, apple);
            default:
                // WECHAT,以及没有任何可用证明的 UNAVAILABLE(后者 expectedOpenId 为空,必然失败)。
                return wechatReconfirmationService.verify(memberId, member.getWxOpenId(), proof.wxcode(), trustedIp)
                        ? ok(method) : new Outcome(Result.WECHAT_FAILED, method, null);
        }
    }

    private static Outcome ok(String method) {
        return new Outcome(Result.OK, method, null);
    }
}
