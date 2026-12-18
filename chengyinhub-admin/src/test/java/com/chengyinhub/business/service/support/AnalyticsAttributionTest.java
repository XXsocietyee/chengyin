package com.chengyinhub.business.service.support;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class AnalyticsAttributionTest {

    @Test
    void normalizesCaseAndBlank() {
        assertEquals("ios", AnalyticsAttribution.normalizePlatform(" IOS "));
        assertEquals("CN", AnalyticsAttribution.normalizeRegion("cn"));
        assertEquals("push", AnalyticsAttribution.normalizeEntryChannel("Push"));
        assertEquals("1.4.0", AnalyticsAttribution.normalizeAppVersion(" 1.4.0 "));
        assertNull(AnalyticsAttribution.normalizePlatform("  "));
        assertNull(AnalyticsAttribution.normalizeRegion(null));
    }

    @Test
    void acceptsKnownValuesAndAbsence() {
        for (String platform : new String[] {"ios", "android", "wechat_mp", "web"}) {
            assertNull(AnalyticsAttribution.validate(platform, "2.0.1+33", "US", "share_link"));
        }
        assertNull(AnalyticsAttribution.validate(null, null, null, null));
        assertNull(AnalyticsAttribution.validateRevisionNo(null));
        assertNull(AnalyticsAttribution.validateRevisionNo(1));
    }

    @Test
    void rejectsUnknownOrMalformedValues() {
        assertEquals("平台取值不合法", AnalyticsAttribution.validate("server", null, null, null));
        assertEquals("客户端版本号格式不合法", AnalyticsAttribution.validate(null, "x".repeat(33), null, null));
        assertEquals("客户端版本号格式不合法", AnalyticsAttribution.validate(null, "-1.0", null, null));
        assertEquals("区域必须为两位国家/地区码", AnalyticsAttribution.validate(null, null, "C1", null));
        assertEquals("入口渠道码格式不合法", AnalyticsAttribution.validate(null, null, null, "a b"));
        assertEquals("入口渠道码格式不合法", AnalyticsAttribution.validate(null, null, null, "c".repeat(41)));
        assertEquals("修订号必须为正整数", AnalyticsAttribution.validateRevisionNo(-3));
    }
}
