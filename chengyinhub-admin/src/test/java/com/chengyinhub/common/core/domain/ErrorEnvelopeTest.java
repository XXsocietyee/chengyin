package com.chengyinhub.common.core.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.common.exception.ErrorCode;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;

class ErrorEnvelopeTest {
    @AfterEach void clear() { MDC.clear(); }

    @Test
    void errorGainsStableFieldsWithoutChangingLegacyOnes() {
        MDC.put("requestId", "req_12345678");
        AjaxResult result = ErrorEnvelope.decorate(AjaxResult.error(409, "当前状态已变化"));
        assertEquals(409, result.get("code"));
        assertEquals("当前状态已变化", result.get("msg"));
        assertEquals("当前状态已变化", result.get("message"));
        assertEquals("CONFLICT", result.get("errorCode"));
        assertEquals("req_12345678", result.get("requestId"));
        assertNull(result.get("retryable"));
    }

    @Test
    void successAndWarnAreUntouched() {
        AjaxResult ok = ErrorEnvelope.decorate(AjaxResult.success("ok", Map.of("id", 1)));
        assertFalse(ok.containsKey("errorCode"));
        assertFalse(ok.containsKey("requestId"));
        AjaxResult warn = ErrorEnvelope.decorate(AjaxResult.warn("注意"));
        assertFalse(warn.containsKey("errorCode"));
    }

    @Test
    void existingDomainErrorCodeIsNeverOverwritten() {
        AjaxResult sms = AjaxResult.error("发送过于频繁");
        sms.put("errorCode", "SMS_RATE_LIMITED");
        ErrorEnvelope.decorate(sms, ErrorCode.RATE_LIMITED);
        assertEquals("SMS_RATE_LIMITED", sms.get("errorCode"));
        assertEquals("发送过于频繁", sms.get("message"));
    }

    @Test
    void missingRequestIdIsOmittedNotFaked() {
        AjaxResult result = ErrorEnvelope.decorate(AjaxResult.error("x"));
        assertFalse(result.containsKey("requestId"));
    }

    @Test
    void explicitCodeWinsOverInference() {
        AjaxResult result = ErrorEnvelope.decorate(AjaxResult.error("系统繁忙，请稍后重试"), ErrorCode.UPSTREAM_UNAVAILABLE);
        assertEquals("UPSTREAM_UNAVAILABLE", result.get("errorCode"));
        assertEquals(Boolean.TRUE, result.get("retryable"));
        assertEquals(500, result.get("code"));
    }

    @Test
    void numericCodesAndStablePhrasesClassify() {
        assertEquals(ErrorCode.AUTH_EXPIRED, ErrorEnvelope.classify(401, "x"));
        assertEquals(ErrorCode.FORBIDDEN, ErrorEnvelope.classify(403, "x"));
        assertEquals(ErrorCode.NOT_FOUND, ErrorEnvelope.classify(404, "x"));
        assertEquals(ErrorCode.VALIDATION_FAILED, ErrorEnvelope.classify(400, "x"));
        assertEquals(ErrorCode.RATE_LIMITED, ErrorEnvelope.classify(429, "x"));
        assertEquals(ErrorCode.UPSTREAM_UNAVAILABLE, ErrorEnvelope.classify(503, "x"));
        assertEquals(ErrorCode.CONFLICT, ErrorEnvelope.classify(409, "版本已变化"));
        assertEquals(ErrorCode.SOLD_OUT, ErrorEnvelope.classify(500, "票档已售罄"));
        assertEquals(ErrorCode.SOLD_OUT, ErrorEnvelope.classify(409, "名额已满"));
        assertEquals(ErrorCode.ALREADY_REGISTERED, ErrorEnvelope.classify(500, "您已报名该活动"));
        assertEquals(ErrorCode.ALREADY_REGISTERED, ErrorEnvelope.classify(500, "该手机号已注册"));
        assertEquals(ErrorCode.RATE_LIMITED, ErrorEnvelope.classify(500, "访问过于频繁，请稍候再试"));
        assertEquals(ErrorCode.AUTH_EXPIRED, ErrorEnvelope.classify(500, "请先登录"));
        assertEquals(ErrorCode.INTERNAL_ERROR, ErrorEnvelope.classify(500, "系统繁忙，请稍后重试"));
        assertEquals(ErrorCode.BUSINESS_REJECTED, ErrorEnvelope.classify(500, "活动未开始"));
    }

    @Test
    void validationCarriesFieldList() {
        AjaxResult result = ErrorEnvelope.validation("手机号不能为空", List.of(Map.of("field", "phone", "message", "手机号不能为空")));
        assertEquals("VALIDATION_FAILED", result.get("errorCode"));
        assertEquals(500, result.get("code"));
        assertTrue(((List<?>) result.get("fields")).size() == 1);
    }

    @Test
    void parseOnlyAcceptsKnownCodes() {
        assertEquals(ErrorCode.SOLD_OUT, ErrorCode.parse("SOLD_OUT"));
        assertNull(ErrorCode.parse("SMS_RATE_LIMITED"));
        assertNull(ErrorCode.parse(null));
    }
}
