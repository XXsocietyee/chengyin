package com.chengyinhub.framework.web.envelope;

import org.springframework.core.MethodParameter;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.ErrorEnvelope;

/**
 * 控制器直接 {@code return AjaxResult.error(...)}(不经异常)的历史调用点占绝大多数;这里在写出前
 * 统一补齐 errorCode / message / requestId,让所有错误响应都是同一信封。成功响应与非 AjaxResult 原样放行。
 */
@RestControllerAdvice
@Order(Ordered.LOWEST_PRECEDENCE)
public class ErrorEnvelopeResponseAdvice implements ResponseBodyAdvice<Object>
{
    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType)
    {
        return true;
    }

    @Override
    public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType selectedContentType,
            Class<? extends HttpMessageConverter<?>> selectedConverterType, ServerHttpRequest request,
            ServerHttpResponse response)
    {
        if (body instanceof AjaxResult)
        {
            try
            {
                ErrorEnvelope.decorate((AjaxResult) body);
            }
            catch (RuntimeException ignored)
            {
                // 装饰只是附加字段;任何意外都按原响应返回,不能把一个业务错误变成 500。
            }
        }
        return body;
    }
}
