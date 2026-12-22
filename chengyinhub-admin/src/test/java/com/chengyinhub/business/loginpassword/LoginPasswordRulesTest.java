package com.chengyinhub.business.loginpassword;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.*;

class LoginPasswordRulesTest {
    private static final String PHONE = "13800000001";

    @ParameterizedTest
    @ValueSource(strings = {"correct horse", " leading and trailing ", "<b>&\"'\\/bold", "城市漫步八个字呀", "ab🙂🙂🙂🙂cd", "13800000002"})
    void ordinaryPasswordsAreAccepted(String password) {
        assertTrue(LoginPasswordRules.acceptable(password, PHONE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "seven77", PHONE, "aaaaaaaaaa", "🙂🙂🙂🙂🙂🙂🙂🙂", "12345678", "PassWord1", "line\nbreak1", "nul\0inside1", "half\ud83dpair1"})
    void weakOrUnsafePasswordsAreRefused(String password) {
        assertFalse(LoginPasswordRules.acceptable(password, PHONE));
    }

    @Test
    void lengthIsCountedInCharactersAndInUtf8Bytes() {
        assertFalse(LoginPasswordRules.acceptable(null, PHONE));
        assertTrue(LoginPasswordRules.acceptable("ab".repeat(32), PHONE), "64 个字符");
        assertFalse(LoginPasswordRules.acceptable("ab".repeat(32) + "a", PHONE), "65 个字符");
        assertTrue(LoginPasswordRules.acceptable("城市".repeat(12), PHONE), "72 字节");
        assertFalse(LoginPasswordRules.acceptable("城市".repeat(12) + "a", PHONE), "73 字节");
        assertTrue(LoginPasswordRules.acceptable("ab🙂🙂🙂🙂cd", PHONE), "表情按一个字符算");
        assertFalse(LoginPasswordRules.acceptable("ab🙂🙂🙂cd", PHONE), "7 个字符，10 个 UTF-16 单元");
    }
}
