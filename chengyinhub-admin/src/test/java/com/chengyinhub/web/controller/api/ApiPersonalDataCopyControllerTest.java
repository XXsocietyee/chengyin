package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IPersonalDataCopyService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.compliance.ComplianceFeatureSwitches;
import com.chengyinhub.business.service.privacy.PersonalDataCopyException;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.framework.web.service.MemberFreshProofService;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.framework.web.service.WechatReconfirmationService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 数据副本 HTTP 入口：开关、登录、和账号注销同一套本人新鲜确认、下载只给本人。 */
class ApiPersonalDataCopyControllerTest {
    private static final IPersonalDataCopyService.Status READY = new IPersonalDataCopyService.Status(
            "0123456789abcdef0123456789abcdef", new Date(), new Date(), 3, 0, 3, "READY");

    private final IPersonalDataCopyService copy = mock(IPersonalDataCopyService.class);
    private final IUmsMemberService members = mock(IUmsMemberService.class);
    private final SmsVerificationService sms = mock(SmsVerificationService.class);
    private final WechatReconfirmationService wechat = mock(WechatReconfirmationService.class);
    private final ComplianceFeatureSwitches switches = mock(ComplianceFeatureSwitches.class);
    private final UmsMember member = new UmsMember();

    ApiPersonalDataCopyControllerTest() {
        when(switches.personalDataCopyOn()).thenReturn(true);
        member.setId(1001L);
        member.setPhone("13800138000");
        member.setWxOpenId("fixture-openid");
        when(members.selectUmsMemberById(1001L)).thenReturn(member);
        when(sms.verify("13800138000", "123456", "198.51.100.20")).thenReturn(true);
        when(copy.request(1001L, "client-req-1")).thenReturn(READY);
    }

    private ApiPersonalDataCopyController controller(Long memberId) {
        return new ApiPersonalDataCopyController(copy, members, new MemberFreshProofService(sms, wechat), switches) {
            @Override
            public Long getAppUserId() {
                return memberId;
            }
        };
    }

    private static HttpServletRequest http() {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");
        return request;
    }

    private static Map<String, Object> body(String... pairs) {
        Map<String, Object> body = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) body.put(pairs[i], pairs[i + 1]);
        return body;
    }

    @Test
    void requestWithTheRightSmsCodeCreatesTheRequest() {
        AjaxResult result = controller(1001L).request(body("requestId", "client-req-1", "smscode", "123456"), http());
        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals("READY", ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("state"));
        verify(copy).request(1001L, "client-req-1");
    }

    @Test
    void missingOrWrongProofCreatesNothing() {
        AjaxResult none = controller(1001L).request(body("requestId", "client-req-1"), http());
        assertEquals(ApiPersonalDataCopyController.PROOF_SMS_FAILED, none.get("errorCode"));
        AjaxResult wrong = controller(1001L).request(body("requestId", "client-req-1", "smscode", "000000"), http());
        assertEquals(ApiPersonalDataCopyController.PROOF_SMS_FAILED, wrong.get("errorCode"));
        // 已绑定手机号时，带微信 code 也绕不过短信。
        when(wechat.verify(anyLong(), anyString(), anyString(), any())).thenReturn(true);
        AjaxResult bypass = controller(1001L).request(body("requestId", "client-req-1", "wxcode", "fresh"), http());
        assertEquals(ApiPersonalDataCopyController.PROOF_SMS_FAILED, bypass.get("errorCode"));
        verify(copy, never()).request(anyLong(), anyString());
    }

    @Test
    void memberWithoutPhoneUsesAFreshWechatProof() {
        member.setPhone("");
        when(wechat.verify(1001L, "fixture-openid", "fresh", "198.51.100.20")).thenReturn(true);
        assertEquals(200, controller(1001L).request(
                body("requestId", "client-req-1", "wxcode", "fresh"), http()).get(AjaxResult.CODE_TAG));
        assertEquals(ApiPersonalDataCopyController.PROOF_WECHAT_FAILED, controller(1001L).request(
                body("requestId", "client-req-2", "wxcode", "stale"), http()).get("errorCode"));
    }

    @Test
    void replayOfTheSameRequestIdNeedsNoNewProof() {
        when(copy.findReplay(1001L, "client-req-1")).thenReturn(READY);
        AjaxResult result = controller(1001L).request(body("requestId", "client-req-1"), http());
        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        verifyNoInteractions(sms, wechat);
        verify(copy, never()).request(anyLong(), anyString());
    }

    @Test
    void featureOffLoginAndRequestIdAreCheckedFirst() throws Exception {
        assertEquals(ApiPersonalDataCopyController.REQUEST_ID_INVALID,
                controller(1001L).request(body("requestId", "x", "smscode", "123456"), http()).get("errorCode"));
        assertEquals(ApiPersonalDataCopyController.LOGIN_REQUIRED,
                controller(null).request(body("requestId", "client-req-1", "smscode", "123456"), http()).get("errorCode"));
        when(switches.personalDataCopyOn()).thenReturn(false);
        assertEquals(ApiPersonalDataCopyController.FEATURE_OFF,
                controller(1001L).request(body("requestId", "client-req-1", "smscode", "123456"), http()).get("errorCode"));
        assertEquals(ApiPersonalDataCopyController.FEATURE_OFF, controller(1001L).status().get("errorCode"));
        MockHttpServletResponse response = new MockHttpServletResponse();
        controller(1001L).download(body("requestNo", "n"), response);
        assertTrue(response.getContentAsString().contains(ApiPersonalDataCopyController.FEATURE_OFF));
        verifyNoInteractions(sms, wechat, copy);
    }

    @Test
    void downloadStreamsTheFileForTheSignedInMemberOnly() throws Exception {
        doAnswer(call -> {
            ((java.io.OutputStream) call.getArgument(1)).write("{\"format\":\"chengyin.personal-data-copy.v1\"}".getBytes());
            return null;
        }).when(copy).writeCopy(eq(1001L), any());
        MockHttpServletResponse response = new MockHttpServletResponse();
        controller(1001L).download(body("requestNo", "0123456789abcdef0123456789abcdef"), response);
        verify(copy).openDownload(1001L, "0123456789abcdef0123456789abcdef");
        verify(copy).writeCopy(eq(1001L), any());
        assertTrue(response.getHeader("Content-Disposition").startsWith("attachment; filename=\"chengyin-my-data-"));
        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertTrue(response.getContentAsString().contains("chengyin.personal-data-copy.v1"));
    }

    @Test
    void refusedDownloadWritesTheErrorCodeAndNoData() throws Exception {
        doThrow(new PersonalDataCopyException("DATA_COPY_NOT_FOUND", "没有找到这次申请"))
                .when(copy).openDownload(1001L, "someone-elses");
        MockHttpServletResponse response = new MockHttpServletResponse();
        controller(1001L).download(body("requestNo", "someone-elses"), response);
        assertTrue(response.getContentAsString().contains("DATA_COPY_NOT_FOUND"));
        verify(copy, never()).writeCopy(anyLong(), any());
    }
}
