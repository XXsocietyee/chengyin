package com.chengyinhub.web.controller.api;

import java.util.Collections;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.service.IImGroupExtrasService;
import com.chengyinhub.business.service.IImSendPolicyService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 12-19 #46/#47 新接口：参数透传、稳定 errorCode、慢速模式 data、非业务异常不外泄、写接口带会员限流。 */
class ApiImDmAndGroupExtrasControllerTest {
    private IImService im;
    private IImSendPolicyService policy;
    private IImGroupExtrasService extras;
    private ApiImController controller;

    @BeforeEach
    void setUp() {
        im = mock(IImService.class);
        policy = mock(IImSendPolicyService.class);
        extras = mock(IImGroupExtrasService.class);
        controller = spy(new ApiImController());
        doReturn(42L).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "imService", im);
        ReflectionTestUtils.setField(controller, "sendPolicyService", policy);
        ReflectionTestUtils.setField(controller, "groupExtrasService", extras);
    }

    @Test
    void dmEndpointsDelegateWithTheAuthenticatedMember() {
        Map<String, Object> permission = Collections.singletonMap("mode", "REQUEST");
        when(policy.permission(42L, 7L)).thenReturn(permission);
        assertSame(permission, controller.dmPermission("7").get(AjaxResult.DATA_TAG));
        controller.dmRequests("outgoing");
        verify(policy).listRequests(42L, "outgoing");
        assertEquals(200, controller.dmAccept("100").get(AjaxResult.CODE_TAG));
        verify(policy).accept(42L, 100L);
        controller.dmDecline("100");
        verify(policy).decline(42L, 100L);
    }

    @Test
    void groupEndpointsDelegateWithParsedParameters() {
        ImMessage edited = new ImMessage();
        when(extras.edit(42L, 5L, "新内容")).thenReturn(edited);
        assertSame(edited, controller.editMessage("5", "新内容").get(AjaxResult.DATA_TAG));
        controller.recallMessage("5");
        verify(extras).recall(42L, 5L);
        controller.pinMessage("5");
        verify(extras).pin(42L, 5L);
        controller.unpinMessage("5");
        verify(extras).unpin(42L, 5L);
        controller.groupPins("200");
        verify(extras).listPins(42L, 200L);
        controller.groupSearch("200", "骑行", "9", "2026-12-01", "2026-12-19", "88", "10");
        verify(extras).search(42L, 200L, "骑行", 9L, "2026-12-01", "2026-12-19", 88L, 10);
        controller.groupSearch("200", "骑行", null, null, null, null, null);
        verify(extras).search(42L, 200L, "骑行", null, null, null, null, 20);
        controller.groupSlowMode("200", "30");
        verify(extras).setSlowMode(42L, 200L, 30);
        controller.groupSettings("200");
        verify(extras).settings(42L, 200L);
    }

    @Test
    void businessRejectionsCarryStableErrorCodesAndSlowModeData() {
        Map<String, Object> wait = Collections.singletonMap("retryAfterSeconds", 12L);
        when(im.send(42L, 200L, null, 1, "again", null))
                .thenThrow(new ServiceException("慢速模式已开启，请 12 秒后再发", 429)
                        .setDetailMessage(IImSendPolicyService.ERR_SLOW_MODE).setData(wait));

        AjaxResult slow = controller.send("200", null, "1", "again", null);

        assertEquals(429, slow.get(AjaxResult.CODE_TAG));
        assertEquals("IM_SLOW_MODE", slow.get("errorCode"));
        assertSame(wait, slow.get(AjaxResult.DATA_TAG));

        when(extras.recall(42L, 5L)).thenThrow(new ServiceException("消息发送超过 5 分钟，不能再撤回", 409)
                .setDetailMessage(IImGroupExtrasService.ERR_RECALL_WINDOW));
        AjaxResult late = controller.recallMessage("5");
        assertEquals(409, late.get(AjaxResult.CODE_TAG));
        assertEquals("IM_RECALL_WINDOW_EXPIRED", late.get("errorCode"));
    }

    @Test
    void nonImDetailMessagesAreNotExposedAndUnexpectedErrorsStayGeneric() {
        doThrow(new ServiceException("参数有误").setDetailMessage("java.sql.SQLException: secret"))
                .when(policy).accept(42L, 1L);
        AjaxResult result = controller.dmAccept("1");
        assertFalse(result.containsKey("errorCode"));

        doThrow(new IllegalStateException("jdbc url leaked")).when(extras).unpin(42L, 5L);
        assertEquals("操作失败，请稍后重试", controller.unpinMessage("5").get(AjaxResult.MSG_TAG));
    }

    @Test
    void writeEndpointsAreRateLimitedPerMember() throws Exception {
        for (String name : new String[] {"dmAccept", "dmDecline", "recallMessage", "pinMessage", "unpinMessage"}) {
            assertMemberLimited(ApiImController.class.getMethod(name, String.class));
        }
        assertMemberLimited(ApiImController.class.getMethod("editMessage", String.class, String.class));
        assertMemberLimited(ApiImController.class.getMethod("groupSlowMode", String.class, String.class));
        // /send 与 /start 的会员限流由 #448（sec/authz-1224）加；@RateLimiter 不可重复，本 PR 不能再加第二个，
        // 否则两个 PR 合并后编译失败。这里只钉住本 PR 新增的路由。
    }

    @Test
    void messagesWithoutAfterChangeIdUseExactlyTheOldCalls() {
        controller.messages("200", null, "20", null);
        verify(im).listMessages(42L, 200L, 0L, 20);
        controller.messages("200", null, "20", "7");
        verify(im).listMessages(42L, 200L, 0L, 20, 7L);
        org.mockito.Mockito.verify(im, org.mockito.Mockito.never()).listMessages(
                org.mockito.ArgumentMatchers.anyLong(), org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.anyLong(), org.mockito.ArgumentMatchers.anyInt(),
                org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());

        controller.messages("200", null, "20", "7", "15");
        verify(im).listMessages(42L, 200L, 0L, 20, 7L, 15L);
        controller.messages("200", null, "20", null, "0");
        verify(im).listMessages(42L, 200L, 0L, 20, null, 0L);
    }

    private static void assertMemberLimited(java.lang.reflect.Method method) {
        RateLimiter limiter = method.getAnnotation(RateLimiter.class);
        assertNotNull(limiter, method.getName() + " 必须限流");
        assertEquals(LimitType.MEMBER, limiter.limitType(), method.getName());
    }
}
