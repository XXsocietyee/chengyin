package com.chengyinhub.common.utils;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class UserSafeMessageTest
{
    @Test
    void stackFrameWithoutProjectPackageMustStillBeMasked()
    {
        assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.of("at com.acme.Foo.bar"));
    }

    @Test
    void normalBusinessMessageRemainsVisible()
    {
        assertEquals("活动已经结束", UserSafeMessage.of("活动已经结束"));
    }

    @Test
    void identityAndSessionIdentifiersMustBeMasked()
    {
        assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.of("openid=oABC123456789"));
        assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.of("unionid: oUNION123456789"));
        assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.of("cookie=sessionid=abc123456789"));
        assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.of("session=abc123456789"));
    }

    /** r17 L23 / c7-P2-2:基础设施英文报错不能透给玩家;中文业务句和机器码照常放行。 */
    @Test
    void infraEnglishIsMaskedAndPlayerPathIsAllowlist()
    {
        for (String leak : new String[] {"Unable to connect to Redis", "Redis command timed out", "No value present",
                "Cannot parse null string: null", "Required request body is missing"}) {
            assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.of(leak), leak);
            assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.forPlayer(leak), leak);
        }
        assertEquals(UserSafeMessage.GENERIC, UserSafeMessage.forPlayer("weather provider unavailable"));
        assertEquals("活动已结束", UserSafeMessage.forPlayer("活动已结束"));
        assertEquals("请先完成本站 D20 检定", UserSafeMessage.forPlayer("请先完成本站 D20 检定"));
        assertEquals("ORDER_NOT_FOUND", UserSafeMessage.forPlayer("ORDER_NOT_FOUND"));
        assertEquals("兜底", UserSafeMessage.forPlayer(null, "兜底"));
    }
}
