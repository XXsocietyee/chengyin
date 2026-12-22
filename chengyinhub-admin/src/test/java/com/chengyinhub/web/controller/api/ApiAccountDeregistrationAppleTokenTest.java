package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.DeregistrationStatusVO;
import com.chengyinhub.business.service.IAccountDeregistrationService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.framework.web.service.WechatReconfirmationService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** AUTH-PROPOSAL C：注销申请成功后用注销页的 authorizationCode 换令牌；换取失败不影响申请结论。 */
class ApiAccountDeregistrationAppleTokenTest {

    private final IAccountDeregistrationService deregistration = mock(IAccountDeregistrationService.class);
    private final AppleTokenService apple = mock(AppleTokenService.class);
    private final UmsMember member = new UmsMember();
    private final ApiAccountDeregistrationController controller = new ApiAccountDeregistrationController() {
        @Override
        public Long getAppUserId() {
            return 1001L;
        }
    };

    @BeforeEach
    void setUp() {
        member.setPhone("13800138000");
        member.setAppleId("apple-sub");
        IUmsMemberService members = mock(IUmsMemberService.class);
        when(members.selectUmsMemberById(1001L)).thenReturn(member);
        SmsVerificationService sms = mock(SmsVerificationService.class);
        when(sms.verify("13800138000", "123456", "198.51.100.20")).thenReturn(true);
        IConsentRecordService consents = mock(IConsentRecordService.class);
        ConsentRecord consent = new ConsentRecord();
        consent.setDocVersion("v2.0");
        consent.setEventType("AGREE");
        when(consents.latest(1001L, "account_cancellation_notice", "account_cancel")).thenReturn(consent);
        ComplianceProperties compliance = new ComplianceProperties();
        compliance.setDocVersions(Collections.singletonMap("account_cancellation_notice", "v2.0"));
        DeregistrationStatusVO pending = new DeregistrationStatusVO();
        pending.setStatus("PENDING");
        when(deregistration.apply(1001L)).thenReturn(pending);
        ReflectionTestUtils.setField(controller, "deregistrationService", deregistration);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "freshProofService",
                new com.chengyinhub.framework.web.service.MemberFreshProofService(sms, mock(WechatReconfirmationService.class), null));
        ReflectionTestUtils.setField(controller, "consentRecordService", consents);
        ReflectionTestUtils.setField(controller, "complianceProperties", compliance);
        ReflectionTestUtils.setField(controller, "appleTokenService", apple);
    }

    @Test
    void appleAccountCapturesTokenAfterPendingApply() {
        when(apple.captureFromCode(1001L, "apple-sub", "auth-code", AppleTokenService.SOURCE_DEREGISTER)).thenReturn(false);

        AjaxResult result = controller.apply("123456", null, "req-1", "auth-code", request());

        assertEquals(HttpStatus.SUCCESS, result.get(AjaxResult.CODE_TAG));
        verify(apple).captureFromCode(1001L, "apple-sub", "auth-code", AppleTokenService.SOURCE_DEREGISTER);
    }

    @Test
    void noCodeOrNonAppleAccountSkipsCapture() {
        controller.apply("123456", null, "req-1", null, request());
        member.setAppleId(null);
        controller.apply("123456", null, "req-2", "auth-code", request());

        verify(apple, never()).captureFromCode(anyLong(), anyString(), anyString(), anyString());
    }

    @Test
    void failedVerificationNeverExchangesCode() {
        AjaxResult result = controller.apply("000000", null, "req-1", "auth-code", request());

        assertEquals(HttpStatus.ERROR, result.get(AjaxResult.CODE_TAG));
        verify(apple, never()).captureFromCode(any(), any(), any(), any());
    }

    private static HttpServletRequest request() {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");
        return request;
    }
}
