package com.chengyinhub.web.service.play;

import com.chengyinhub.business.service.support.CurrentPlayRegistration;
import com.chengyinhub.business.service.support.PlayNodeAccessService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** F4 P0-1:业务拒绝带机器原因码(errorCode),code 与文案保持原值,客户端据此画整屏状态而不是「答错」。 */
class PlayNodeContextReasonCodeTest {

    private static AjaxResult errorOf(PlayNodeAccessService.Failure failure) {
        return PlayNodeContext.playContext(new PlayNodeAccessService.Context(61L, 41L, false, false, false,
                null, null, failure)).error;
    }

    @Test
    void sessionEndedCarriesErrorCodeWithOriginalCodeAndMessage() {
        AjaxResult error = errorOf(new PlayNodeAccessService.Failure(500, "活动已结束", PlayNodeAccessService.SESSION_ENDED));
        assertEquals(500, error.get(AjaxResult.CODE_TAG));
        assertEquals("活动已结束", error.get(AjaxResult.MSG_TAG));
        assertEquals("SESSION_ENDED", error.get("errorCode"));
    }

    @Test
    void seatSourceRefundedCarriesErrorCodeOn402() {
        AjaxResult error = errorOf(new PlayNodeAccessService.Failure(402, "当前自玩资格已失效",
                CurrentPlayRegistration.SEAT_SOURCE_REFUNDED));
        assertEquals(402, error.get(AjaxResult.CODE_TAG));
        assertEquals("SEAT_SOURCE_REFUNDED", error.get("errorCode"));
    }

    @Test
    void failuresWithoutReasonKeepTheOriginalBody() {
        AjaxResult error = errorOf(new PlayNodeAccessService.Failure(500, "参数有误"));
        assertNull(error.get("errorCode"));
    }
}
