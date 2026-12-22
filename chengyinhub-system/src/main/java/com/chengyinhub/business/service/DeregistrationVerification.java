package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.UmsMember;

/**
 * 账号注销的本人确认方式。precheck 回报的 verificationMethod 与 apply 实际要求的证明必须出自同一处,
 * 否则客户端按 precheck 准备的证明会被 apply 拒绝,或者 apply 接受了 precheck 没承诺的方式。
 *
 * <p>顺序固定:手机号(SMS)→ 小程序微信(WECHAT,wx_open_id)→ iPhone App 微信(WECHAT_APP,app_open_id)
 * → Sign in with Apple(APPLE,apple_id)→ UNAVAILABLE。客户端提交其他证明不能越过排在前面的方式。
 * 老版本小程序只认识 SMS / WECHAT / UNAVAILABLE,其余值按 UNAVAILABLE 处理(与此前的回报一致)。
 */
public final class DeregistrationVerification {

    public static final String SMS = "SMS";
    public static final String WECHAT = "WECHAT";
    public static final String WECHAT_APP = "WECHAT_APP";
    public static final String APPLE = "APPLE";
    public static final String UNAVAILABLE = "UNAVAILABLE";

    private DeregistrationVerification() { }

    public static String methodOf(UmsMember member) {
        if (member == null) {
            return UNAVAILABLE;
        }
        if (present(member.getPhone())) {
            return SMS;
        }
        if (present(member.getWxOpenId())) {
            return WECHAT;
        }
        if (present(member.getAppOpenId())) {
            return WECHAT_APP;
        }
        if (present(member.getAppleId())) {
            return APPLE;
        }
        return UNAVAILABLE;
    }

    private static boolean present(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
