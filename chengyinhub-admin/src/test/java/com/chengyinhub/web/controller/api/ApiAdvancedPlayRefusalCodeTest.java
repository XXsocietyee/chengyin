package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.CurrentPlayRegistration;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** r17 #8:高级站资格失效 / 本场结束的 400 带 errorCode,与基础站同一组机器码。 */
class ApiAdvancedPlayRefusalCodeTest {
    @Test
    void mapsDeniedReasonAndActivityEnd() {
        assertEquals("QUALIFICATION_LOST", ApiAdvancedPlayController.refusalCode(
                new CurrentPlayRegistration.Denied("当前报名资格已失效", "QUALIFICATION_LOST")));
        assertEquals("SEAT_SOURCE_REFUNDED", ApiAdvancedPlayController.refusalCode(
                new CurrentPlayRegistration.Denied("当前报名资格已失效", "SEAT_SOURCE_REFUNDED")));
        assertEquals("SESSION_ENDED", ApiAdvancedPlayController.refusalCode(new IllegalStateException("活动已结束")));
        assertNull(ApiAdvancedPlayController.refusalCode(new IllegalStateException("请先完成本站 D20 检定")));
        assertNull(ApiAdvancedPlayController.refusalCode(new IllegalArgumentException("参数有误")));
    }
}
