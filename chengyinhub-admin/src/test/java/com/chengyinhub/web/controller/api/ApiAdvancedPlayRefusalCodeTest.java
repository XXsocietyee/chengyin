package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.CurrentPlayRegistration;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.utils.UserSafeMessage;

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

    @Test
    void round2RejectionNeverEchoesRawExceptionText() {
        ApiAdvancedPlayController controller = new ApiAdvancedPlayController();
        AjaxResult leak = controller.rejected(new IllegalStateException(
                "nested exception is org.apache.ibatis: bad SQL grammar at com.chengyinhub.business.mapper.X"));
        assertEquals(400, leak.get(AjaxResult.CODE_TAG));
        assertEquals(UserSafeMessage.GENERIC, leak.get(AjaxResult.MSG_TAG));
        assertNull(leak.get("errorCode"));
        AjaxResult plain = controller.rejected(new IllegalArgumentException("作品名称不能为空"));
        assertEquals("作品名称不能为空", plain.get(AjaxResult.MSG_TAG), "业务中文短句照常给玩家");
        AjaxResult ended = controller.rejected(new IllegalStateException("活动已结束"));
        assertEquals("SESSION_ENDED", ended.get("errorCode"));
        assertEquals("活动已结束", ended.get(AjaxResult.MSG_TAG));
    }
}
