package com.chengyinhub.framework.web.service.session;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class AppSessionDeviceLabelsTest {

    @Test
    void deviceNameIsCleanedAndLengthLimited() {
        assertEquals("iPhone 15 Pro", AppSessionDeviceLabels.cleanDeviceName("  iPhone\t15\u0000 Pro\n "));
        assertEquals("小明的 iPhone", AppSessionDeviceLabels.cleanDeviceName("小明的 iPhone"));
        assertEquals("scriptalert(1)script", AppSessionDeviceLabels.cleanDeviceName("<script>alert(1)</script>"));
        assertEquals("iPhone", AppSessionDeviceLabels.cleanDeviceName("iPhone\u202E\u200B"));
        assertNull(AppSessionDeviceLabels.cleanDeviceName(" \u0007 <> "));
        assertNull(AppSessionDeviceLabels.cleanDeviceName(null));
        String longName = "a".repeat(100);
        assertEquals(AppSessionDeviceLabels.DEVICE_NAME_MAX_LENGTH,
                AppSessionDeviceLabels.cleanDeviceName(longName).length());
        assertEquals(40, AppSessionDeviceLabels.cleanDeviceName("城".repeat(60)).codePointCount(0, 40));
    }

    @Test
    void systemVersionAcceptsOnlyDottedNumbers() {
        assertEquals("18.2", AppSessionDeviceLabels.cleanVersion(" 18.2 "));
        assertEquals("18", AppSessionDeviceLabels.cleanVersion("18"));
        assertEquals("17.4.1", AppSessionDeviceLabels.cleanVersion("17.4.1"));
        assertNull(AppSessionDeviceLabels.cleanVersion("18.2.1.5"));
        assertNull(AppSessionDeviceLabels.cleanVersion("iOS 18"));
        assertNull(AppSessionDeviceLabels.cleanVersion("1234"));
        assertNull(AppSessionDeviceLabels.cleanVersion(null));
    }

    @Test
    void miniProgramUserAgentGivesOnlyDeviceKindAndSystem() {
        assertArrayEquals(new String[] { "iPhone", "iOS 17.4.1" },
                AppSessionDeviceLabels.fromMiniProgramUserAgent(SessionDeviceFixture.MINI_USER_AGENT));
        assertArrayEquals(new String[] { "Android", "Android 14" }, AppSessionDeviceLabels.fromMiniProgramUserAgent(
                "Mozilla/5.0 (Linux; Android 14; PJF110 Build/UP1A.231005.007; wv) AppleWebKit/537.36 "
                        + "Chrome/116.0 Mobile Safari/537.36 XWEB/1160065 MMWEBSDK/20240301 MicroMessenger/8.0.49 miniProgram"));
        // App 的默认 UA 与普通浏览器不解析：不猜。
        assertArrayEquals(new String[2], AppSessionDeviceLabels.fromMiniProgramUserAgent(SessionDeviceFixture.APP_USER_AGENT));
        assertArrayEquals(new String[2], AppSessionDeviceLabels.fromMiniProgramUserAgent(
                "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Safari/604.1"));
        assertArrayEquals(new String[2], AppSessionDeviceLabels.fromMiniProgramUserAgent(null));
    }
}
