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

    /** routes16 cloud-2 F2:与 GlobalExceptionHandler 同口径 —— 技术话术掩码,冲突回执的 data 随包带回,5xx 不原样转出。 */
    @Test
    void technicalTextIsMaskedAndTheConflictWorldIsKept() {
        PlayHelpApplication application = mock(PlayHelpApplication.class);
        Map<String, Object> world = Map.of("version", 7);
        when(application.skipAdvanced(any(), any(), any(), any()))
                .thenThrow(new ServiceException("java.lang.IllegalStateException: 结果节点不是当前节点", 409).setData(world));
        AjaxResult result = controller(application).skipAdvanced(Map.of("sessionId", "83", "nodeId", "9913426", "requestId", "r2"));
        assertEquals(409, result.get(AjaxResult.CODE_TAG));
        assertEquals("帮助规则暂不可用，请稍后重试", result.get(AjaxResult.MSG_TAG));
        assertEquals(world, result.get(AjaxResult.DATA_TAG));
    }

    @Test
    void serverErrorCodeFromTheChainIsReturnedAsAConflict() {
        PlayHelpApplication application = mock(PlayHelpApplication.class);
        when(application.skip(any(), any(), any(), any())).thenThrow(new ServiceException("路线已变化，请刷新", 500));
        AjaxResult result = controller(application).skip(Map.of("runId", "83", "nodeId", "9913426", "requestId", "r1"));
        assertEquals(409, result.get(AjaxResult.CODE_TAG));
        assertEquals("路线已变化，请刷新", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void unexpectedFailureStillGetsTheGenericText() {
        PlayHelpApplication application = mock(PlayHelpApplication.class);
        when(application.skip(any(), any(), any(), any())).thenThrow(new NullPointerException("boom"));
        AjaxResult result = controller(application).skip(Map.of("runId", "83", "nodeId", "9913426", "requestId", "r1"));
        assertEquals("帮助规则暂不可用，请稍后重试", result.get(AjaxResult.MSG_TAG));
    }
}
