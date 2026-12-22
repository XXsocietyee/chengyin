package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.IWxContentSecurityService.CallbackResult;

class ApiContentSecurityControllerTest
{
    private IWxContentSecurityService service;
    private ApiContentSecurityController controller;

    @BeforeEach
    void setUp()
    {
        service = mock(IWxContentSecurityService.class);
        controller = new ApiContentSecurityController();
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", service);
    }

    @Test
    void getOnlyMapsServiceVerificationAndNeverOwnsCryptoOrConfiguration()
    {
        when(service.verifyMediaCheckCallback("sig", "ts", "nonce")).thenReturn(CallbackResult.SUCCESS);

        ResponseEntity<String> response = controller.verify("sig", "ts", "nonce", "challenge");

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("challenge", response.getBody());
        verify(service).verifyMediaCheckCallback("sig", "ts", "nonce");
    }

    @Test
    void getMissingTokenFailsClosedWithoutEchoingChallenge()
    {
        when(service.verifyMediaCheckCallback("sig", "ts", "nonce"))
                .thenReturn(CallbackResult.TOKEN_UNAVAILABLE);

        ResponseEntity<String> response = controller.verify("sig", "ts", "nonce", "challenge");

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
        assertEquals("unavailable", response.getBody());
    }

    @Test
    void postDelegatesRawHttpInputsToTheSingleServiceEntry()
    {
        String body = "{\"Event\":\"wxa_media_check\"}";
        when(service.processMediaCheckCallback("sig", "ts", "nonce", body)).thenReturn(CallbackResult.SUCCESS);

        ResponseEntity<String> response = controller.onResult("sig", "ts", "nonce", body);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("success", response.getBody());
        verify(service).processMediaCheckCallback("sig", "ts", "nonce", body);
    }

    @Test
    void postDoesNotTurnProtocolOrReplayRejectionIntoBusinessSuccess()
    {
        when(service.processMediaCheckCallback("bad", "ts", "nonce", "body"))
                .thenReturn(CallbackResult.FORBIDDEN);
        when(service.processMediaCheckCallback("sig", "old", "nonce", "body"))
                .thenReturn(CallbackResult.INVALID_TIMESTAMP);
        when(service.processMediaCheckCallback("sig", "ts", "replay", "body"))
                .thenReturn(CallbackResult.REPLAYED);

        assertEquals(HttpStatus.FORBIDDEN,
                controller.onResult("bad", "ts", "nonce", "body").getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                controller.onResult("sig", "old", "nonce", "body").getStatusCode());
        assertEquals(HttpStatus.CONFLICT,
                controller.onResult("sig", "ts", "replay", "body").getStatusCode());
    }

    @Test
    void processingFailureIsNotAcknowledgedAsSuccess()
    {
        when(service.processMediaCheckCallback("sig", "ts", "nonce", "body"))
                .thenReturn(CallbackResult.PROCESSING_FAILED);

        ResponseEntity<String> response = controller.onResult("sig", "ts", "nonce", "body");

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        assertEquals("processing failed", response.getBody());
    }

    // ---- 虚拟支付推送 ----

    private static final String IOS_QUERY =
            "{\"Event\":\"xpay_subscribe_ios_refund_query_notify\",\"pay_order_id\":\"T1\"}";

    private com.chengyinhub.business.platformpass.PlatformPassService pass()
    {
        com.chengyinhub.business.platformpass.PlatformPassService pass =
                mock(com.chengyinhub.business.platformpass.PlatformPassService.class);
        ReflectionTestUtils.setField(controller, "platformPassService", pass);
        return pass;
    }

    private com.chengyinhub.business.platformpass.SelfPlayXpayService selfPlay()
    {
        com.chengyinhub.business.platformpass.SelfPlayXpayService selfPlay =
                mock(com.chengyinhub.business.platformpass.SelfPlayXpayService.class);
        ReflectionTestUtils.setField(controller, "selfPlayXpayService", selfPlay);
        return selfPlay;
    }

    @Test
    void iosRefundQueryNeedsAValidSignature()
    {
        com.chengyinhub.business.platformpass.PlatformPassService pass = pass();
        when(service.verifyMediaCheckCallback("bad", "ts", "nonce")).thenReturn(CallbackResult.FORBIDDEN);
        assertEquals(HttpStatus.FORBIDDEN, controller.onResult("bad", "ts", "nonce", IOS_QUERY).getStatusCode());
        org.mockito.Mockito.verifyNoInteractions(pass);
    }

    @Test
    void iosRefundQueryAnswerCarriesTheExtraResponseObject()
    {
        when(service.verifyMediaCheckCallback("sig", "ts", "nonce")).thenReturn(CallbackResult.SUCCESS);
        com.chengyinhub.business.platformpass.PlatformPassService pass = pass();
        when(pass.answerIosRefundQuery(org.mockito.ArgumentMatchers.any())).thenReturn(null);
        com.chengyinhub.business.platformpass.SelfPlayXpayService selfPlay = selfPlay();
        java.util.Map<String, Object> answer = new java.util.LinkedHashMap<>();
        answer.put("result_code", 1);
        answer.put("result_info", "不建议退款");
        answer.put("evidence", "用户购买后已开始使用");
        when(selfPlay.answerIosRefundQuery(org.mockito.ArgumentMatchers.any())).thenReturn(answer);
        assertEquals("{\"ErrCode\":0,\"ErrMsg\":\"success\",\"IosRefundQueryResponse\":{\"result_code\":1,"
                + "\"result_info\":\"不建议退款\",\"evidence\":\"用户购买后已开始使用\"}}",
                controller.onResult("sig", "ts", "nonce", IOS_QUERY).getBody());
        org.mockito.Mockito.verify(selfPlay, org.mockito.Mockito.never()).handleXpayPush(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void iosRefundQueryGivesNoAdviceWhenOrderIsUnknownOrFactsFail()
    {
        when(service.verifyMediaCheckCallback("sig", "ts", "nonce")).thenReturn(CallbackResult.SUCCESS);
        com.chengyinhub.business.platformpass.PlatformPassService pass = pass();
        when(pass.answerIosRefundQuery(org.mockito.ArgumentMatchers.any())).thenReturn(null)
                .thenThrow(new IllegalStateException("db"));
        String retry = "{\"ErrCode\":1,\"ErrMsg\":\"retry\"}";
        assertEquals(retry, controller.onResult("sig", "ts", "nonce", IOS_QUERY).getBody());
        assertEquals(retry, controller.onResult("sig", "ts", "nonce", IOS_QUERY).getBody());
    }
}
