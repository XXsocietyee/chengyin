package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.service.play.PlayHelpApplication;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** P1(9913401 局 83):完成链的业务拒绝照原文回给玩家,只有真正的未知异常才回「帮助规则暂不可用」。 */
class ApiPlayHelpControllerRefusalTest {

    private ApiPlayHelpController controller(PlayHelpApplication application) {
        ApiPlayHelpController controller = new ApiPlayHelpController();
        ReflectionTestUtils.setField(controller, "playHelpApplication", application);
        return controller;
    }

    @Test
    void businessRefusalFromTheCompletionChainKeepsItsOwnMessage() {
        PlayHelpApplication application = mock(PlayHelpApplication.class);
        when(application.skip(any(), any(), any(), any())).thenThrow(new ServiceException("请先完成高级玩法", 409));
        AjaxResult result = controller(application).skip(Map.of("runId", "83", "nodeId", "9913426", "requestId", "r1"));
        assertEquals(409, result.get(AjaxResult.CODE_TAG));
        assertEquals("请先完成高级玩法", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void businessRefusalWithoutACodeIsAConflictNotAServerError() {
        PlayHelpApplication application = mock(PlayHelpApplication.class);
        when(application.skip(any(), any(), any(), any())).thenThrow(new ServiceException("原局身份不匹配"));
        AjaxResult result = controller(application).skip(Map.of("runId", "83", "nodeId", "9913426", "requestId", "r1"));
        assertEquals(409, result.get(AjaxResult.CODE_TAG));
        assertEquals("原局身份不匹配", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void unexpectedFailureStillGetsTheGenericText() {
        PlayHelpApplication application = mock(PlayHelpApplication.class);
        when(application.skip(any(), any(), any(), any())).thenThrow(new NullPointerException("boom"));
        AjaxResult result = controller(application).skip(Map.of("runId", "83", "nodeId", "9913426", "requestId", "r1"));
        assertEquals("帮助规则暂不可用，请稍后重试", result.get(AjaxResult.MSG_TAG));
    }
}
