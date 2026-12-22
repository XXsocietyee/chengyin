package com.chengyinhub.common.log;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.spi.LoggingEvent;
import org.junit.jupiter.api.Test;

/** 全部为合成数据:号码/令牌/坐标均为构造样例,不对应任何真实用户。 */
class LogRedactorTest {
    @Test
    void masksMainlandMobileKeepingPrefixAndSuffix() {
        assertEquals("phone=138****0000 ok", LogRedactor.redact("phone=13800000000 ok"));
        assertEquals("tel 139****0001", LogRedactor.redact("tel +86 13900000001"));
        assertEquals("用户139****0001登录", LogRedactor.redact("用户13900000001登录"));
    }

    @Test
    void doesNotTouchOrderNumbersTimestampsOrAmounts() {
        String text = "orderNo=202612220000138000000001 ts=1766383200000 amount=12.50 id=12345";
        assertEquals(text, LogRedactor.redact(text));
    }

    @Test
    void masksTokensJwtAndBearer() {
        // 合成令牌在运行时拼出,源码里不留可被密钥扫描命中的完整 JWT 字面量。
        String jwt = String.join(".", "eyJ" + "hbGciOiJIUzI1NiJ9", "eyJ" + "zdWIiOiJzeW50aGV0aWMifQ", "c2lnbmF0dXJlLXN5bnRoZXRpYw");
        String out = LogRedactor.redact("Authorization: Bearer abcdefghijklmnop token=" + jwt);
        assertFalse(out.contains("abcdefghijklmnop"));
        assertFalse(out.contains(jwt));
        assertTrue(out.contains("Bearer ***") || out.contains("Authorization: ***"));
        assertEquals("{\"token\":\"***\",\"x\":1}", LogRedactor.redact("{\"token\":\"synthetic-token-value\",\"x\":1}"));
        assertEquals("password=*** user=a", LogRedactor.redact("password=hunter2 user=a"));
        assertEquals("sessionKey: ***", LogRedactor.redact("sessionKey: c3ludGhldGlj"));
    }

    @Test
    void masksCoordinatesInKeyValueAndBarePairs() {
        assertEquals("lat=[coord] lng=[coord]", LogRedactor.redact("lat=31.2304 lng=121.4737"));
        assertEquals("{\"latitude\":[coord]}", LogRedactor.redact("{\"latitude\":31.230416}"));
        assertEquals("at [coord] now", LogRedactor.redact("at 31.230416,121.473701 now"));
    }

    @Test
    void masksInternationalNumbers() {
        assertEquals("to +***", LogRedactor.redact("to +14155550100"));
    }

    @Test
    void nullAndEmptyPassThrough() {
        assertEquals(null, LogRedactor.redact(null));
        assertEquals("", LogRedactor.redact(""));
    }

    @Test
    void logbackConverterRedactsFormattedMessage() {
        LoggerContext context = new LoggerContext();
        LoggingEvent event = new LoggingEvent("x", context.getLogger("t"), Level.INFO,
                "login phone={} lat={}", null, new Object[] { "13800000000", "31.2304" });
        RedactingMessageConverter converter = new RedactingMessageConverter();
        assertEquals("login phone=138****0000 lat=[coord]", converter.convert(event));
    }
}
