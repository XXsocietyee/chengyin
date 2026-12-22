package com.chengyinhub.framework.web.service;

import com.chengyinhub.business.domain.UmsMember;
import org.springframework.stereotype.Service;

/**
 * 高风险操作前的「本人刚刚确认过」：绑定了手机号的会员必须用短信验证码，没有手机号的用一次新鲜的微信登录 code。
 * 账号注销与「下载我的数据副本」共用这一处判定（不复制）：带着微信 code 也绕不过已绑定手机号的短信校验。
 */
@Service
public class MemberFreshProofService {

    public enum Result {
        OK,
        /** 有手机号但短信验证码不对、过期或已用过。 */
        SMS_FAILED,
        /** 没有手机号，且微信重新确认失败。 */
        WECHAT_FAILED
    }

    private final SmsVerificationService smsVerificationService;
    private final WechatReconfirmationService wechatReconfirmationService;

    public MemberFreshProofService(SmsVerificationService smsVerificationService,
                                   WechatReconfirmationService wechatReconfirmationService) {
        this.smsVerificationService = smsVerificationService;
        this.wechatReconfirmationService = wechatReconfirmationService;
    }

    public Result verify(Long memberId, UmsMember member, String smscode, String wxcode, String trustedIp) {
        if (member.getPhone() != null && !member.getPhone().trim().isEmpty()) {
            return smsVerificationService.verify(member.getPhone(), smscode, trustedIp) ? Result.OK : Result.SMS_FAILED;
        }
        return wechatReconfirmationService.verify(memberId, member.getWxOpenId(), wxcode, trustedIp)
                ? Result.OK : Result.WECHAT_FAILED;
    }
}
