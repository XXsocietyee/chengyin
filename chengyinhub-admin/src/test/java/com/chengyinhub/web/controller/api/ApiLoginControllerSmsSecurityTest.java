package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;

import jakarta.servlet.http.HttpServletRequest;

import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class ApiLoginControllerSmsSecurityTest
{
    @Test
    void failedPhoneLoginUsesTrustedPeerIpAndGenericOtpError()
    {
        ApiLoginController controller = new ApiLoginController();
        SmsVerificationService smsService = mock(SmsVerificationService.class);
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");
        when(request.getHeader("X-Real-IP")).thenReturn("203.0.113.7");
        when(smsService.verify("13800138000", "000000", "198.51.100.20")).thenReturn(false);
        ReflectionTestUtils.setField(controller, "smsVerificationService", smsService);

        AjaxResult result = controller.loginPhone("13800138000", "000000", request);

        assertEquals("验证码错误或已过期", result.get(AjaxResult.MSG_TAG));
        // refusal codes 1226 PR 1(2.1):只加机器码,code 仍是 500。
        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("SMS_CODE_INCORRECT", result.get("errorCode"));
        verify(smsService).verify("13800138000", "000000", "198.51.100.20");
    }

    /** refusal codes 1226 PR 1(2.10 2.11 2.18):冻结/删除账号的拒绝带机器码,code 与 msg 不变。 */
    @Test
    void frozenOrDeletedAccountRefusalsCarryMachineCodes()
    {
        com.chengyinhub.business.service.IUmsMemberService members =
                mock(com.chengyinhub.business.service.IUmsMemberService.class);
        com.chengyinhub.system.service.ISysConfigService config =
                mock(com.chengyinhub.system.service.ISysConfigService.class);
        when(config.selectConfigByKey("app.wechat.app.appid")).thenReturn("native-appid");
        when(config.selectConfigByKey("app.wechat.app.appsecret")).thenReturn("native-secret");
        SmsVerificationService smsService = mock(SmsVerificationService.class);
        when(smsService.verify(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any())).thenReturn(true);
        ApiLoginController controller = new ApiLoginController()
        {
            @Override
            protected String sendHttpGet(String url)
            {
                return "{\"openid\":\"app-openid\"}";
            }
        };
        ReflectionTestUtils.setField(controller, "smsVerificationService", smsService);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "configService", config);
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");

        com.chengyinhub.business.domain.UmsMember frozen = new com.chengyinhub.business.domain.UmsMember();
        frozen.setId(42L);
        frozen.setStatus(2L);
        frozen.setDelFlag(0);
        com.chengyinhub.business.domain.UmsMember deleted = new com.chengyinhub.business.domain.UmsMember();
        deleted.setId(43L);
        deleted.setStatus(1L);
        deleted.setDelFlag(2);
        Object[][] cases = {{frozen, "账号已被冻结", "ACCOUNT_FROZEN"}, {deleted, "账号已删除", "ACCOUNT_DELETED"}};
        for (Object[] c : cases)
        {
            when(members.selectUmsMemberList(org.mockito.ArgumentMatchers.any()))
                    .thenReturn(java.util.Collections.singletonList((com.chengyinhub.business.domain.UmsMember) c[0]));
            for (AjaxResult result : new AjaxResult[]{controller.loginPhone("13800138000", "123456", request),
                    controller.loginWechatApp("temporary-code")})
            {
                assertEquals(500, result.get(AjaxResult.CODE_TAG));
                assertEquals(c[1], result.get(AjaxResult.MSG_TAG));
                assertEquals(c[2], result.get("errorCode"));
            }
        }
    }

    @Test
    void registerDelegatesVerificationAndPreservesItsExistingErrorMessage()
    {
        Fixture fixture = new Fixture();

        AjaxResult result = fixture.controller.register(
                "张三", "13800138000", "000000", "password", "wx-code", fixture.request);

        assertEquals("验证码输入有误", result.get(AjaxResult.MSG_TAG));
        verify(fixture.smsService).verify("13800138000", "000000", "198.51.100.20");
    }

    @Test
    void registerRejectsMissingParametersBeforeConsumingAttempt()
    {
        Fixture fixture = new Fixture();

        AjaxResult result = fixture.controller.register(
                "张三", "13800138000", "000000", "", "wx-code", fixture.request);

        assertEquals("参数有误", result.get(AjaxResult.MSG_TAG));
        verify(fixture.smsService, never()).verify("13800138000", "000000", "198.51.100.20");
    }

    @Test
    void findPasswordDelegatesVerificationAndPreservesItsExistingErrorMessage()
    {
        Fixture fixture = new Fixture();

        AjaxResult result = fixture.controller.findpassword(
                "13800138000", "000000", "new-password", fixture.request);

        assertEquals("验证码输入有误", result.get(AjaxResult.MSG_TAG));
        verify(fixture.smsService).verify("13800138000", "000000", "198.51.100.20");
    }

    @Test
    void findPasswordRejectsMissingParametersBeforeConsumingAttempt()
    {
        Fixture fixture = new Fixture();

        AjaxResult result = fixture.controller.findpassword(
                "13800138000", "000000", "", fixture.request);

        assertEquals("参数有误", result.get(AjaxResult.MSG_TAG));
        verify(fixture.smsService, never()).verify("13800138000", "000000", "198.51.100.20");
    }

    private static final class Fixture
    {
        private final ApiLoginController controller = new ApiLoginController();
        private final SmsVerificationService smsService = mock(SmsVerificationService.class);
        private final HttpServletRequest request = mock(HttpServletRequest.class);

        private Fixture()
        {
            when(request.getRemoteAddr()).thenReturn("198.51.100.20");
            when(request.getHeader("X-Real-IP")).thenReturn("203.0.113.7");
            ReflectionTestUtils.setField(controller, "smsVerificationService", smsService);
        }
    }
}
