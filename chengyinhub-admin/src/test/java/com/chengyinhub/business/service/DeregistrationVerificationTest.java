package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.UmsMember;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** 注销本人确认方式的顺序:手机号 → 小程序微信 → iPhone App 微信 → Apple → 不可用。 */
class DeregistrationVerificationTest {

    @Test
    void orderIsPhoneThenWechatThenAppWechatThenApple() {
        assertEquals("SMS", DeregistrationVerification.methodOf(member("13800138000", "wx", "app", "apple")));
        assertEquals("WECHAT", DeregistrationVerification.methodOf(member("", "wx", "app", "apple")));
        assertEquals("WECHAT_APP", DeregistrationVerification.methodOf(member(" ", null, "app", "apple")));
        assertEquals("APPLE", DeregistrationVerification.methodOf(member(null, "", "", "apple")));
        assertEquals("UNAVAILABLE", DeregistrationVerification.methodOf(member(null, null, null, " ")));
        assertEquals("UNAVAILABLE", DeregistrationVerification.methodOf(null));
    }

    private static UmsMember member(String phone, String wxOpenId, String appOpenId, String appleId) {
        UmsMember member = new UmsMember();
        member.setPhone(phone);
        member.setWxOpenId(wxOpenId);
        member.setAppOpenId(appOpenId);
        member.setAppleId(appleId);
        return member;
    }
}
