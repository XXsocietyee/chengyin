package com.chengyinhub.framework.web.exception;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ErrorCode;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.core.MethodParameter;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;

/** K4-1224:每个异常分支都产出 {code,msg} 原值 + errorCode/message/requestId。 */
class GlobalExceptionHandlerEnvelopeTest {
    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    private final MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/registration/create");

    @BeforeEach void requestId() { MDC.put("requestId", "req_abcdef12"); }
    @AfterEach void clear() { MDC.clear(); }

    @Test
    void serviceExceptionKeepsNumericCodeAndAddsExplicitMachineCode() {
        AjaxResult result = handler.handleServiceException(
                new ServiceException("票档已售罄", 409).withErrorCode(ErrorCode.SOLD_OUT), request);
        assertEquals(409, result.get("code"));
        assertEquals("票档已售罄", result.get("msg"));
        assertEquals("票档已售罄", result.get("message"));
        assertEquals("SOLD_OUT", result.get("errorCode"));
        assertEquals("req_abcdef12", result.get("requestId"));
    }

    @Test
    void legacyServiceExceptionWithoutCodeIsInferredAndCodeStays500() {
        AjaxResult result = handler.handleServiceException(new ServiceException("您已报名该活动"), request);
        assertEquals(500, result.get("code"));
        assertEquals("ALREADY_REGISTERED", result.get("errorCode"));
        AjaxResult unauth = handler.handleServiceException(new ServiceException("获取APP用户信息异常", 401), request);
        assertEquals("AUTH_EXPIRED", unauth.get("errorCode"));
    }

    @Test
    void rateLimitedAndReceiptDataSurvive() {
        AjaxResult limited = handler.handleServiceException(
                new ServiceException("访问过于频繁，请稍候再试").withErrorCode(ErrorCode.RATE_LIMITED), request);
        assertEquals("RATE_LIMITED", limited.get("errorCode"));
        assertEquals(Boolean.TRUE, limited.get("retryable"));
        AjaxResult receipt = handler.handleServiceException(
                new ServiceException("版本已变化", 409).setData(Map.of("version", 3)), request);
        assertEquals(Map.of("version", 3), receipt.get("data"));
        assertEquals("CONFLICT", receipt.get("errorCode"));
    }

    @Test
    void databaseOutageIsUpstreamUnavailableWithStableMessage() {
        AjaxResult result = handler.handleRuntimeException(
                new RuntimeException(new CannotGetJdbcConnectionException("synthetic pool exhausted")), request);
        assertEquals("系统繁忙，请稍后重试", result.get("msg"));
        assertEquals("UPSTREAM_UNAVAILABLE", result.get("errorCode"));
        assertEquals(Boolean.TRUE, result.get("retryable"));
    }

    @Test
    void unexpectedBugIsInternalErrorAndBusinessSentenceIsRejected() {
        assertEquals("INTERNAL_ERROR", handler.handleRuntimeException(new NullPointerException(), request).get("errorCode"));
        assertEquals("BUSINESS_REJECTED", handler.handleRuntimeException(new RuntimeException("活动未开始"), request).get("errorCode"));
    }

    @Test
    void forbiddenAndMissingParameter() {
        assertEquals("FORBIDDEN", handler.handleAccessDeniedException(new AccessDeniedException("x"), request).get("errorCode"));
        AjaxResult missing = handler.handleMissingParameter(new MissingServletRequestParameterException("ticketId", "Long"), request);
        assertEquals("VALIDATION_FAILED", missing.get("errorCode"));
        assertEquals(List.of(Map.of("field", "ticketId", "message", "必填")), missing.get("fields"));
    }

    public static class Form {
        private String phone;
        private String name;
        public String getPhone() { return phone; }
        public void setPhone(String phone) { this.phone = phone; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
    }
    @SuppressWarnings("unused") void target(Form form) { }

    @Test
    void beanValidationListsEveryField() throws Exception {
        BeanPropertyBindingResult binding = new BeanPropertyBindingResult(new Form(), "form");
        binding.rejectValue("phone", "NotBlank", "手机号不能为空");
        binding.rejectValue("name", "NotBlank", "姓名不能为空");
        MethodParameter parameter = new MethodParameter(getClass().getDeclaredMethod("target", Form.class), 0);
        Object result = handler.handleMethodArgumentNotValidException(new MethodArgumentNotValidException(parameter, binding));
        AjaxResult envelope = (AjaxResult) result;
        assertEquals("手机号不能为空", envelope.get("msg"));
        assertEquals("VALIDATION_FAILED", envelope.get("errorCode"));
        List<?> fields = (List<?>) envelope.get("fields");
        assertEquals(2, fields.size());
        assertTrue(fields.contains(Map.of("field", "name", "message", "姓名不能为空")));
    }
}
