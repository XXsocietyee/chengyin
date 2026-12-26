package com.chengyinhub.web.controller.api;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.dto.RegistrationOrderResult;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.IRegistrationCheckoutService;
import com.chengyinhub.business.service.IRegistrationOrderCreateGate;
import com.chengyinhub.business.service.IRegistrationOrderService;
import com.chengyinhub.business.service.RegistrationRequestConflictException;
import com.chengyinhub.business.service.WechatPaymentOperations;
import com.chengyinhub.business.service.impl.RegistrationCheckoutServiceImpl;
import com.chengyinhub.common.core.domain.ErrorEnvelope;
import com.chengyinhub.framework.web.envelope.ErrorEnvelopeResponseAdvice;
import com.chengyinhub.framework.web.trace.RequestIdFilter;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.RegistrationCheckoutException;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;
import java.util.HashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;

class ApiPaymentReadinessControllerTest {

    @Test
    void readinessEndpointReportsUnavailableWithoutExposingConfiguration() {
        IRegistrationCheckoutService checkoutService = mock(IRegistrationCheckoutService.class);
        when(checkoutService.isPaymentReady()).thenReturn(false);
        ApiRegistrationController controller = new ApiRegistrationController();
        ReflectionTestUtils.setField(controller, "registrationCheckoutService", checkoutService);

        AjaxResult result = controller.paymentReadiness();

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        Map<?, ?> data = (Map<?, ?>) result.get(AjaxResult.DATA_TAG);
        assertEquals(false, data.get("ready"));
        assertEquals("支付服务暂不可用", data.get("message"));
    }

    @Test
    void unavailablePaymentDoesNotCreatePaidSelfPlayPass() {
        IRegistrationCheckoutService checkoutService = mock(IRegistrationCheckoutService.class);
        IConsentRecordService consentRecordService = mock(IConsentRecordService.class);
        ApiRegistrationController controller = new LoggedInRegistrationController();
        ReflectionTestUtils.setField(controller, "registrationCheckoutService", checkoutService);
        ReflectionTestUtils.setField(controller, "consentRecordService", consentRecordService);
        ComplianceProperties complianceProperties = new ComplianceProperties();
        Map<String, String> docVersions = new HashMap<>();
        docVersions.put("activity_host_data_sharing", "v2.1");
        complianceProperties.setDocVersions(docVersions);
        ReflectionTestUtils.setField(controller, "complianceProperties", complianceProperties);
        RegistrationRequest request = new RegistrationRequest();
        request.setOwnerType(1);
        request.setOwnerId(9L);
        request.setRealName("测试用户");
        request.setPhone("13800138000");

        when(checkoutService.createOrReplay(7L, request))
                .thenThrow(new RegistrationCheckoutException(503, "支付服务暂不可用，请稍后再试"));
        when(consentRecordService.hasCurrentAgreement(7L, "activity_host_data_sharing", "activity_signup", "v2.1"))
                .thenReturn(true);

        AjaxResult result = controller.createRegistration(request);

        assertEquals(503, result.get(AjaxResult.CODE_TAG));
        verify(checkoutService).createOrReplay(7L, request);
    }

    /**
     * QA-533:零元单已落库、零元确认失败,经控制器与统一错误信封写出的完整答复。
     * code/msg 与今天逐字相同;data.registrationId 与待支付单 409 同位置;errorCode/retryable 说明单已在、可用同一 requestId 重试。
     */
    @Test
    void savedFreeOrderWhoseConfirmationFailsAnswersWithTheWayBack() throws Exception {
        ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
        IRegistrationOrderService orders = mock(IRegistrationOrderService.class);
        when(orders.createOrReplay(eq(7L), any(RegistrationRequest.class)))
                .thenReturn(new RegistrationOrderResult(Collections.singletonList(savedRow(BigDecimal.ZERO)), false));
        when(registrations.completeZeroAmountPayment("REG-533")).thenReturn("FAIL");
        MockMvc mvc = MockMvcBuilders.standaloneSetup(controller(realCheckout(registrations, orders,
                        mock(WechatPaymentOperations.class))))
                .setControllerAdvice(new ErrorEnvelopeResponseAdvice())
                .addFilters(new RequestIdFilter())
                .build();

        String body = mvc.perform(post("/api/registration/create")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Request-Id", "client_req_0533")
                        .content("{\"ownerType\":2,\"ownerId\":55,\"ticketId\":9,\"requestId\":\"req-533\",\"realName\":\"测试用户\",\"phone\":\"13800138000\"}"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertEquals(JSON.parseObject("{\"code\":500,\"msg\":\"零元报名支付状态确认失败\","
                        + "\"message\":\"零元报名支付状态确认失败\",\"data\":{\"registrationId\":533},"
                        + "\"errorCode\":\"REGISTRATION_SAVED_UNCONFIRMED\",\"retryable\":true,"
                        + "\"requestId\":\"client_req_0533\"}"),
                JSON.parseObject(body));
    }

    /** QA-533:付费单落库后预下单结果不确定:code/msg 与机器码照旧(支付域),只补 registrationId,不标可重试。 */
    @Test
    void uncertainPaymentPreorderKeepsItsPresentCode() {
        ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
        IRegistrationOrderService orders = mock(IRegistrationOrderService.class);
        WechatPaymentOperations wechat = mock(WechatPaymentOperations.class);
        CmsRegistration saved = savedRow(new BigDecimal("19.90"));
        RegistrationRequest request = request();
        when(orders.createOrReplay(7L, request))
                .thenReturn(new RegistrationOrderResult(Collections.singletonList(saved), false));
        when(wechat.isReady()).thenReturn(true);
        when(registrations.beginPaymentAttempt(533L, 7L)).thenReturn(saved);
        when(wechat.createOrder(saved)).thenThrow(new IllegalStateException("socket closed"));

        AjaxResult result = ErrorEnvelope.decorate(
                controller(realCheckout(registrations, orders, wechat)).createRegistration(request));

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("socket closed", result.get(AjaxResult.MSG_TAG));
        assertEquals(ErrorEnvelope.classify(500, "socket closed").name(), result.get(ErrorEnvelope.ERROR_CODE_TAG));
        assertEquals(false, result.containsKey(ErrorEnvelope.RETRYABLE_TAG));
        assertEquals(533L, ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("registrationId"));
    }

    /** QA-533:落库前的拒绝答复与今天相同,不带单号也不带新机器码。 */
    @Test
    void refusalBeforeSaveKeepsTodaysAnswer() {
        IRegistrationOrderService orders = mock(IRegistrationOrderService.class);
        RegistrationRequest request = request();
        when(orders.createOrReplay(7L, request))
                .thenThrow(new RegistrationRequestConflictException("该幂等键已用于不同的报名内容，请重新提交"));

        AjaxResult result = ErrorEnvelope.decorate(controller(realCheckout(mock(ICmsRegistrationService.class),
                orders, mock(WechatPaymentOperations.class))).createRegistration(request));

        assertEquals(409, result.get(AjaxResult.CODE_TAG));
        assertEquals("该幂等键已用于不同的报名内容，请重新提交", result.get(AjaxResult.MSG_TAG));
        assertEquals("CONFLICT", result.get(ErrorEnvelope.ERROR_CODE_TAG));
        assertEquals(false, result.containsKey(AjaxResult.DATA_TAG));
        assertEquals(false, result.containsKey(ErrorEnvelope.RETRYABLE_TAG));
    }

    private static CmsRegistration savedRow(BigDecimal payable) {
        CmsRegistration row = new CmsRegistration();
        row.setId(533L);
        row.setMemberId(7L);
        row.setRegistrationNo("REG-533");
        row.setOwnerType(2L);
        row.setPayableAmount(payable);
        row.setPaymentStatus(0);
        row.setRegistrationStatus(1);
        return row;
    }

    private static RegistrationRequest request() {
        RegistrationRequest request = new RegistrationRequest();
        request.setOwnerType(2);
        request.setOwnerId(55L);
        request.setTicketId(9L);
        request.setRequestId("req-533");
        return request;
    }

    private static RegistrationCheckoutServiceImpl realCheckout(ICmsRegistrationService registrations,
                                                               IRegistrationOrderService orders,
                                                               WechatPaymentOperations wechat) {
        RegistrationCheckoutServiceImpl checkout = new RegistrationCheckoutServiceImpl();
        ReflectionTestUtils.setField(checkout, "registrationService", registrations);
        ReflectionTestUtils.setField(checkout, "registrationOrderService", orders);
        ReflectionTestUtils.setField(checkout, "wechatPayService", wechat);
        ReflectionTestUtils.setField(checkout, "registrationOrderCreateGate", mock(IRegistrationOrderCreateGate.class));
        return checkout;
    }

    private static ApiRegistrationController controller(IRegistrationCheckoutService checkout) {
        IConsentRecordService consentRecordService = mock(IConsentRecordService.class);
        when(consentRecordService.hasCurrentAgreement(7L, "activity_host_data_sharing", "activity_signup", "v2.1"))
                .thenReturn(true);
        ApiRegistrationController controller = new LoggedInRegistrationController();
        ReflectionTestUtils.setField(controller, "registrationCheckoutService", checkout);
        ReflectionTestUtils.setField(controller, "consentRecordService", consentRecordService);
        ComplianceProperties complianceProperties = new ComplianceProperties();
        Map<String, String> docVersions = new HashMap<>();
        docVersions.put("activity_host_data_sharing", "v2.1");
        complianceProperties.setDocVersions(docVersions);
        ReflectionTestUtils.setField(controller, "complianceProperties", complianceProperties);
        return controller;
    }

    private static class LoggedInRegistrationController extends ApiRegistrationController {
        @Override
        public Long getAppUserId() {
            return 7L;
        }
    }
}
