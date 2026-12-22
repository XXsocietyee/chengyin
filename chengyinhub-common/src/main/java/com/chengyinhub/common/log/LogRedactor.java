package com.chengyinhub.common.log;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 日志 PII 脱敏(K4-1224):手机号、令牌/JWT/密钥类键值、经纬度。纯函数,供 logback 转换器与单测共用。
 *
 * <p>只在**输出端**改写,不改业务对象;宁可多遮不漏遮。脱敏后的串仍保留键名,便于排障时知道字段存在。</p>
 */
public final class LogRedactor
{
    private LogRedactor()
    {
    }

    /** JWT:三段 base64url,首段以 eyJ 开头。 */
    private static final Pattern JWT = Pattern.compile("eyJ[A-Za-z0-9_-]{5,}\\.[A-Za-z0-9_-]{5,}\\.[A-Za-z0-9_-]{5,}");

    /** Authorization: Bearer xxx / Basic xxx。 */
    private static final Pattern AUTH_SCHEME = Pattern.compile("(?i)\\b(Bearer|Basic)\\s+[A-Za-z0-9._~+/=-]{8,}");

    /** 敏感键值:key=value、key: value、"key":"value"。 */
    private static final Pattern SECRET_KV = Pattern.compile(
            "(?i)(\"?\\b(?:access_?token|refresh_?token|id_?token|token|authorization|password|passwd|pwd|secret|"
                    + "client_?secret|app_?secret|session_?key|sessionKey|api_?key|sign(?:ature)?|ticket|code_?verifier|"
                    + "identity_?token|authorization_?code|sms_?code|verify_?code)\\b\"?\\s*[:=]\\s*\"?)"
                    + "([^\\s\",;&}]{1,})");

    /** 经纬度键值。 */
    private static final Pattern COORD_KV = Pattern.compile(
            "(?i)(\"?\\b(?:lat|lng|lon|latitude|longitude|gpsLat|gpsLng|userLat|userLng|centerLat|centerLng)\\b\"?\\s*[:=]\\s*\"?)"
                    + "(-?\\d{1,3}\\.\\d+)");

    /** 裸坐标对 "31.230416,121.473701"(两侧至少 3 位小数,防误伤金额)。 */
    private static final Pattern COORD_PAIR = Pattern.compile(
            "(?<![\\d.])-?\\d{1,3}\\.\\d{3,}\\s*,\\s*-?\\d{1,3}\\.\\d{3,}(?![\\d.])");

    /** 中国大陆手机号(可带 +86/86 前缀),前后不能紧贴数字,避免误伤订单号/时间戳。 */
    private static final Pattern CN_MOBILE = Pattern.compile("(?<![0-9A-Za-z])(?:\\+?86[- ]?)?(1[3-9]\\d)(\\d{4})(\\d{4})(?![0-9A-Za-z])");

    /** 国际 E.164 号码(+ 开头 8-15 位)。 */
    private static final Pattern E164 = Pattern.compile("(?<![0-9A-Za-z])\\+[1-9]\\d{7,14}(?!\\d)");

    public static String redact(String message)
    {
        if (message == null || message.isEmpty()) return message;
        String out = JWT.matcher(message).replaceAll("[JWT]");
        out = AUTH_SCHEME.matcher(out).replaceAll("$1 ***");
        out = replaceGroup2(SECRET_KV, out, "***");
        out = replaceGroup2(COORD_KV, out, "[coord]");
        out = COORD_PAIR.matcher(out).replaceAll("[coord]");
        out = E164.matcher(out).replaceAll("+***");
        out = CN_MOBILE.matcher(out).replaceAll("$1****$3");
        return out;
    }

    private static String replaceGroup2(Pattern pattern, String input, String replacement)
    {
        Matcher m = pattern.matcher(input);
        if (!m.find()) return input;
        StringBuilder sb = new StringBuilder(input.length());
        do
        {
            m.appendReplacement(sb, Matcher.quoteReplacement(m.group(1) + replacement));
        }
        while (m.find());
        m.appendTail(sb);
        return sb.toString();
    }
}
