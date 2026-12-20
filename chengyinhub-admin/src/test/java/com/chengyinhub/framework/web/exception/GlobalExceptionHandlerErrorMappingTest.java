package com.chengyinhub.framework.web.exception;

import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 终审 §12.3-3 P0「错误映射层」负控:未预期的系统异常不得把类名/包路径/堆栈/SQL/请求路径
 * 等内部细节原样吐给用户;业务方用 RuntimeException 抛出的中文短句必须保留。
 *
 * <p>直接调用 handler 方法(不依赖 Spring Security AOP),对消息收敛逻辑做确定性断言。
 */
class GlobalExceptionHandlerErrorMappingTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    private MockHttpServletRequest request() {
        return new MockHttpServletRequest("GET", "/api/some/path");
    }

    private String msgOf(AjaxResult result) {
        return String.valueOf(result.get("msg"));
    }

    @Test
    void classCastLeak_isMaskedToGeneric() {
        RuntimeException e = new RuntimeException(
                "class java.math.BigDecimal cannot be cast to class java.lang.Double");
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void sqlLeak_isMaskedToGeneric() {
        RuntimeException e = new RuntimeException(
                "Error querying database.  Cause: java.sql.SQLSyntaxErrorException: Unknown column 'x'");
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void requestUriInMessage_isMaskedToGeneric() {
        RuntimeException e = new RuntimeException("请求访问：/api/coupon/qr-token，认证失败，无法访问系统资源");
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void stackTraceSnippet_isMaskedToGeneric() {
        RuntimeException e = new RuntimeException(
                "nested exception is java.lang.NullPointerException at com.chengyinhub.business.service.impl.XxxServiceImpl");
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void nullMessage_isMaskedToGeneric() {
        AjaxResult res = handler.handleRuntimeException(new RuntimeException(), request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void overlongTechnicalMessage_isMaskedToGeneric() {
        StringBuilder sb = new StringBuilder("Internal failure: ");
        for (int i = 0; i < 40; i++) {
            sb.append("org.apache.catalina.core.ApplicationFilterChain.internalDoFilter(ApplicationFilterChain.java:230) ");
        }
        RuntimeException e = new RuntimeException(sb.toString());
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void genericExceptionPath_alsoMasksLeak() {
        Exception e = new Exception("Cannot get a connection to the database: com.mysql.cj.jdbc.exceptions");
        AjaxResult res = handler.handleException(e, request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void serviceExceptionTechnicalLeak_isMaskedToGeneric() {
        ServiceException e = new ServiceException("请求访问：/api/coupon/qr-token，认证失败，无法访问系统资源", 500);
        AjaxResult res = handler.handleServiceException(e, request());
        assertEquals("系统繁忙，请稍后重试", msgOf(res));
    }

    @Test
    void chineseBusinessMessage_isPreserved() {
        RuntimeException e = new RuntimeException("库存不足,仅剩 3 张");
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("库存不足,仅剩 3 张", msgOf(res));
    }

    @Test
    void chineseFundsMessage_isPreserved() {
        RuntimeException e = new RuntimeException("有提现正在处理中,请等到账后再试");
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("有提现正在处理中,请等到账后再试", msgOf(res));
    }

    @Test
    void chineseValidationMessage_isPreserved() {
        RuntimeException e = new RuntimeException("最低提现 ¥10");
        AjaxResult res = handler.handleRuntimeException(e, request());
        assertEquals("最低提现 ¥10", msgOf(res));
    }

    @Test
    void typeMismatch_doesNotLeakFullyQualifiedTypeName() {
        org.springframework.web.method.annotation.MethodArgumentTypeMismatchException e =
                new org.springframework.web.method.annotation.MethodArgumentTypeMismatchException(
                        "abc", java.lang.Long.class, "age", null, null);
        // 后台(RuoYi UI)路径保留原文案;App 接口见 appApiTypeMismatch_saysTheLinkIsInvalid
        AjaxResult res = handler.handleMethodArgumentTypeMismatchException(e, new MockHttpServletRequest("GET", "/system/user/list"));
        String msg = msgOf(res);
        assertEquals(false, msg.contains("java.lang.Long"), "不得暴露全限定类型名,实际:" + msg);
        assertEquals(true, msg.contains("'Long'"), "应保留简单类型名,实际:" + msg);
    }

    /** 模拟器 Round 2 B31:小程序帖子链接 id=<script> / 空串,App 接口回「链接无效」,不回 Spring 的参数类型原文。 */
    @Test
    void appApiTypeMismatch_saysTheLinkIsInvalid() {
        for (String raw : new String[] {"", "<script>", "99999999999999999999"}) {
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException e =
                    new org.springframework.web.method.annotation.MethodArgumentTypeMismatchException(
                            raw, java.lang.Long.class, "id", null, new NumberFormatException(raw));
            AjaxResult res = handler.handleMethodArgumentTypeMismatchException(e,
                    new MockHttpServletRequest("GET", "/api/v1/community/posts/" + raw));
            assertEquals("链接无效", msgOf(res));
            assertEquals(Integer.valueOf(HttpStatus.BAD_REQUEST), res.get("code"));
        }
    }

    /** B31:请求体里超出 Long 的俱乐部 id(原来落到通用分支成了「系统繁忙」)也回「链接无效」;别的读不出来的体照旧收敛。 */
    @Test
    void appApiBodyWithMalformedId_saysTheLinkIsInvalid() throws Exception {
        com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
        org.springframework.mock.web.MockHttpServletRequest clubDetail = new MockHttpServletRequest("POST", "/api/club/detail");
        for (String body : new String[] {"{\"id\":99999999999999999999}", "{\"id\":\"<script>\"}", "{\"clubId\":\"abc\"}"}) {
            Exception parse = org.junit.jupiter.api.Assertions.assertThrows(Exception.class,
                    () -> json.readValue(body, IdBody.class));
            org.springframework.http.converter.HttpMessageNotReadableException e =
                    new org.springframework.http.converter.HttpMessageNotReadableException("JSON parse error", parse, new org.springframework.mock.http.MockHttpInputMessage(new byte[0]));
            AjaxResult res = handler.handleHttpMessageNotReadable(e, clubDetail);
            assertEquals("链接无效", msgOf(res), body);
        }
        Exception other = org.junit.jupiter.api.Assertions.assertThrows(Exception.class,
                () -> json.readValue("{\"name\":[1]}", IdBody.class));
        AjaxResult res = handler.handleHttpMessageNotReadable(
                new org.springframework.http.converter.HttpMessageNotReadableException("JSON parse error: " + other.getMessage(), other, new org.springframework.mock.http.MockHttpInputMessage(new byte[0])), clubDetail);
        assertEquals("系统繁忙，请稍后重试", msgOf(res), "非 id 字段的格式错误不改口径");
        com.fasterxml.jackson.databind.ObjectMapper strict = new com.fasterxml.jackson.databind.ObjectMapper()
                .enable(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        Exception unknown = org.junit.jupiter.api.Assertions.assertThrows(Exception.class,
                () -> strict.readValue("{\"memberId\":1}", IdBody.class));
        AjaxResult extra = handler.handleHttpMessageNotReadable(
                new org.springframework.http.converter.HttpMessageNotReadableException("JSON parse error: " + unknown.getMessage(), unknown,
                        new org.springframework.mock.http.MockHttpInputMessage(new byte[0])), clubDetail);
        assertEquals("系统繁忙，请稍后重试", msgOf(extra), "多出来的 xxxId 字段不是链接无效");
        AjaxResult admin = handler.handleHttpMessageNotReadable(
                adminParseError(json),
                new MockHttpServletRequest("POST", "/system/club/edit"));
        assertEquals("系统繁忙，请稍后重试", msgOf(admin), "后台路径不改口径");
    }

    private static org.springframework.http.converter.HttpMessageNotReadableException adminParseError(
            com.fasterxml.jackson.databind.ObjectMapper json) {
        Exception parse = org.junit.jupiter.api.Assertions.assertThrows(Exception.class,
                () -> json.readValue("{\"id\":\"x\"}", IdBody.class));
        return new org.springframework.http.converter.HttpMessageNotReadableException(
                "JSON parse error: " + parse.getMessage(), parse, new org.springframework.mock.http.MockHttpInputMessage(new byte[0]));
    }

    static class IdBody {
        public Long id;
        public Long clubId;
        public String name;
    }

    @Test
    void methodNotSupported_leaksNothingTechnical() {
        org.springframework.web.HttpRequestMethodNotSupportedException e =
                new org.springframework.web.HttpRequestMethodNotSupportedException("GET", java.util.Collections.singletonList("POST"));
        AjaxResult res = handler.handleHttpRequestMethodNotSupported(e, request());
        String msg = msgOf(res);
        assertEquals(false, msg.contains("/api/"), "不得包含请求路径,实际:" + msg);
        assertEquals(false, msg.contains("Exception"), "不得暴露异常类名,实际:" + msg);
    }

    @Test
    void uploadSizeExceeded_returnsActionableLimitNotGenericSystemBusy() {
        org.springframework.web.multipart.MaxUploadSizeExceededException e =
                new org.springframework.web.multipart.MaxUploadSizeExceededException(10 * 1024 * 1024,
                        new IllegalStateException(
                                "org.apache.tomcat.util.http.fileupload.impl.FileSizeLimitExceededException:"
                                        + " The field file exceeds its maximum permitted size of 10485760 bytes."));

        AjaxResult res = handler.handleMaxUploadSizeExceeded(e, request());
        String msg = msgOf(res);

        assertEquals(Integer.valueOf(HttpStatus.BAD_REQUEST), res.get("code"));
        assertFalse(msg.contains("系统繁忙"), "大小超限不得再收敛成系统繁忙:" + msg);
        assertTrue(msg.contains("文件过大"), "要点明文件过大:" + msg);
        assertTrue(msg.contains("压缩") || msg.contains("更换"), "要给压缩/换文件路径:" + msg);
        assertTrue(msg.contains("10MB"), "要写明单文件真正适用限额:" + msg);
        assertTrue(msg.contains("20MB"), "要写明总请求真正适用限额:" + msg);
        assertFalse(msg.contains("Exception"), "不得泄漏技术细节:" + msg);
    }

    @Test
    void negativeControl_withoutDedicatedBranchUploadSizeLosesActionableContract() {
        org.springframework.web.multipart.MaxUploadSizeExceededException e =
                new org.springframework.web.multipart.MaxUploadSizeExceededException(10 * 1024 * 1024,
                        new IllegalStateException(
                                "org.apache.tomcat.util.http.fileupload.impl.FileSizeLimitExceededException:"
                                        + " The field file exceeds its maximum permitted size of 10485760 bytes."));

        // 负控:绕过专用分支仍然丢失 400/10MB/20MB 的可操作契约。
        // Spring 7 的异常 message 不再拼接 cause；不能用旧框架的偶然文案判断是否走对分支。
        AjaxResult res = handler.handleRuntimeException(e, request());

        assertEquals(Integer.valueOf(HttpStatus.ERROR), res.get("code"));
        assertFalse(msgOf(res).contains("10MB"));
        assertFalse(msgOf(res).contains("20MB"));
        assertFalse(msgOf(res).contains("Exception"));
    }

    @Test
    void serviceExceptionWithConflictCode_returnsConflictBusinessCode() {
        ServiceException e = new ServiceException("路线状态已更新，请刷新后重试", HttpStatus.CONFLICT);

        AjaxResult res = handler.handleServiceException(e, request());

        assertEquals(Integer.valueOf(HttpStatus.CONFLICT), res.get("code"));
        assertEquals("路线状态已更新，请刷新后重试", msgOf(res));
    }

    @Test
    void serviceExceptionWithoutCode_keepsGenericErrorCode() {
        ServiceException e = new ServiceException("答案不正确");

        AjaxResult res = handler.handleServiceException(e, request());

        assertEquals(Integer.valueOf(HttpStatus.ERROR), res.get("code"));
        assertEquals("答案不正确", msgOf(res));
    }

    /** routes16 z22:参数校验失败在进控制器前,不可能已提交 —— 业务码 400(客户端判定为确定失败),不是 500「结果待确认」。 */
    @Test
    void beanValidationFailureIsBusinessCode400WithTheFieldMessage() throws Exception {
        org.springframework.validation.BeanPropertyBindingResult binding =
                new org.springframework.validation.BeanPropertyBindingResult(new Object(), "dto");
        binding.addError(new org.springframework.validation.FieldError("dto", "tickets[0].price", "价格不能为空"));
        org.springframework.core.MethodParameter parameter = new org.springframework.core.MethodParameter(
                GlobalExceptionHandlerErrorMappingTest.class.getDeclaredMethod("validatedEndpoint", Object.class), 0);

        Object res = handler.handleMethodArgumentNotValidException(
                new org.springframework.web.bind.MethodArgumentNotValidException(parameter, binding));
        assertEquals(Integer.valueOf(HttpStatus.BAD_REQUEST), ((AjaxResult) res).get("code"));
        assertEquals("价格不能为空", msgOf((AjaxResult) res));

        AjaxResult bind = handler.handleBindException(new org.springframework.validation.BindException(binding));
        assertEquals(Integer.valueOf(HttpStatus.BAD_REQUEST), bind.get("code"));
        assertEquals("价格不能为空", msgOf(bind));
    }

    @Test
    void beanValidationGlobalErrorWithoutFieldIsStill400NotACrash() throws Exception {
        org.springframework.validation.BeanPropertyBindingResult binding =
                new org.springframework.validation.BeanPropertyBindingResult(new Object(), "dto");
        binding.addError(new org.springframework.validation.ObjectError("dto", "票务结束时间必须晚于开始时间"));
        org.springframework.core.MethodParameter parameter = new org.springframework.core.MethodParameter(
                GlobalExceptionHandlerErrorMappingTest.class.getDeclaredMethod("validatedEndpoint", Object.class), 0);

        Object res = handler.handleMethodArgumentNotValidException(
                new org.springframework.web.bind.MethodArgumentNotValidException(parameter, binding));
        assertEquals(Integer.valueOf(HttpStatus.BAD_REQUEST), ((AjaxResult) res).get("code"));
        assertEquals("票务结束时间必须晚于开始时间", msgOf((AjaxResult) res));
    }

    @SuppressWarnings("unused")
    private static void validatedEndpoint(Object dto) { }
}
