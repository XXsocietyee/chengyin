package com.chengyinhub.business.loginpassword;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/** 会员自设登录密码的规则，契约见 docs/api/password-sign-in.md。 */
public final class LoginPasswordRules {
    private static final int MIN_CHARACTERS = 8;
    private static final int MAX_CHARACTERS = 64;
    /** BCrypt 只看前 72 字节，更长的密码后半段等于没有。 */
    private static final int MAX_BYTES = 72;

    /** 全小写比较；同一字符重复的已由规则拦下，不在此列。 */
    private static final Set<String> COMMON = Set.of(
            "12345678", "123456789", "1234567890", "01234567", "0123456789", "87654321", "987654321", "9876543210",
            "11223344", "12341234", "12344321", "123123123", "123321123", "147258369", "123654789", "5201314520",
            "password", "password1", "password12", "password123", "passw0rd", "p@ssw0rd", "p@ssword",
            "qwertyui", "qwertyuiop", "qwerty12", "qwerty123", "qwer1234", "1qaz2wsx", "1q2w3e4r", "1q2w3e4r5t",
            "q1w2e3r4", "asdfghjk", "asdfghjkl", "asdf1234", "zxcvbnm1", "zxcvbnm123",
            "abcd1234", "abc12345", "abc123456", "abcdefgh", "a1234567", "a12345678", "a123456789", "aa123456",
            "aa12345678", "123456aa", "1234567a", "123456abc", "1234abcd", "woaini520", "woaini1314", "woaini123",
            "iloveyou", "sunshine", "football", "baseball", "princess", "superman", "trustno1", "welcome1",
            "letmein1", "admin123", "admin888", "administrator");

    private LoginPasswordRules() {
    }

    public static boolean acceptable(String password, String phone) {
        return withinLimits(password) && !password.equals(phone)
                && password.codePoints().distinct().count() > 1
                && !COMMON.contains(password.toLowerCase(Locale.ROOT));
    }

    /**
     * 只看长度和字符。登录时也要用：更长的输入会被 BCrypt 截断，控制字符 NUL 会与它的结尾填充混淆，
     * 都可能让一个不同的密码通过比对。
     */
    public static boolean withinLimits(String password) {
        if (password == null) {
            return false;
        }
        int characters = password.codePointCount(0, password.length());
        return characters >= MIN_CHARACTERS && characters <= MAX_CHARACTERS
                && password.codePoints().noneMatch(c -> Character.isISOControl(c)
                        || c >= Character.MIN_SURROGATE && c <= Character.MAX_SURROGATE)
                && password.getBytes(StandardCharsets.UTF_8).length <= MAX_BYTES;
    }
}
