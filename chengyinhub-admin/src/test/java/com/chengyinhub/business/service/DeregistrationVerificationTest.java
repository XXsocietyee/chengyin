package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.UmsMember;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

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

    @Test
    void availableMethodsListEveryProofTheAccountHasButOnlySmsWhenAPhoneIsBound() {
        // 有手机号:只有 SMS,别的证明永远不能代替手机号确认。
        assertEquals(Collections.singletonList("SMS"),
                DeregistrationVerification.availableMethods(member("13800138000", "wx", "app", "apple")));
        assertEquals(Arrays.asList("WECHAT", "WECHAT_APP", "APPLE"),
                DeregistrationVerification.availableMethods(member("", "wx", "app", "apple")));
        assertEquals(Arrays.asList("WECHAT", "WECHAT_APP"),
                DeregistrationVerification.availableMethods(member(null, "wx", "app", null)));
        assertEquals(Arrays.asList("WECHAT_APP", "APPLE"),
                DeregistrationVerification.availableMethods(member(null, " ", "app", "apple")));
        assertEquals(Collections.singletonList("APPLE"),
                DeregistrationVerification.availableMethods(member(null, null, null, "apple")));
        assertEquals(Collections.emptyList(), DeregistrationVerification.availableMethods(member(null, null, null, " ")));
        assertEquals(Collections.emptyList(), DeregistrationVerification.availableMethods(null));
    }

    @Test
    void verificationMethodIsAlwaysTheFirstAvailableMethodOrUnavailable() {
        for (UmsMember m : new UmsMember[] {
                member("13800138000", "wx", "app", "apple"), member("", "wx", "app", "apple"),
                member(null, null, "app", "apple"), member(null, null, null, "apple"), member(null, null, null, null)}) {
            java.util.List<String> all = DeregistrationVerification.availableMethods(m);
            assertEquals(all.isEmpty() ? "UNAVAILABLE" : all.get(0), DeregistrationVerification.methodOf(m));
        }
    }

    @Test
    void phoneAccountCannotChooseAnyOtherMethod() {
        UmsMember phone = member("13800138000", "wx", "app", "apple");
        assertEquals("SMS", DeregistrationVerification.resolve(phone, "SMS"));
        assertNull(DeregistrationVerification.resolve(phone, "APPLE"));
        assertNull(DeregistrationVerification.resolve(phone, "WECHAT"));
        assertNull(DeregistrationVerification.resolve(phone, "WECHAT_APP"));
    }

    @Test
    void resolveWithoutMethodIsTheOldRuleAndAnUnknownOrAbsentMethodIsRefused() {
        UmsMember both = member(null, "wx", "app", null);
        assertEquals("WECHAT", DeregistrationVerification.resolve(both, null));
        assertEquals("WECHAT", DeregistrationVerification.resolve(both, " "));
        assertEquals("WECHAT_APP", DeregistrationVerification.resolve(both, "WECHAT_APP"));
        assertEquals("WECHAT_APP", DeregistrationVerification.resolve(both, " wechat_app "));
        assertEquals("WECHAT", DeregistrationVerification.resolve(both, "WECHAT"));
        assertNull(DeregistrationVerification.resolve(both, "APPLE"));
        assertNull(DeregistrationVerification.resolve(both, "SMS"));
        assertNull(DeregistrationVerification.resolve(both, "UNAVAILABLE"));
        assertNull(DeregistrationVerification.resolve(both, "PASSWORD"));
        assertEquals("UNAVAILABLE", DeregistrationVerification.resolve(member(null, null, null, null), null));
        assertNull(DeregistrationVerification.resolve(member(null, null, null, null), "APPLE"));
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
