package com.chengyinhub.web.core.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;
import com.chengyinhub.business.service.IContentI18nService;
import com.chengyinhub.common.i18n.ContentLang;

/**
 * 玩家接口（/api/**）的内容语言：请求明确要求语言（{@code lang=en} 或 {@code Accept-Language: en}）时，
 * 把响应里主题 / 章节 / 站点 / 玩法模板 / 徽章 / 官方路线对象换成该语言的译文，并标 {@code contentLang}。
 *
 * <p>小程序（Referer servicewechat.com）只认显式 {@code lang=en}：用户在小程序 设置 → 语言 选了英文
 * （或微信语言非中文）时，请求通道在 URL 上带 {@code lang=en}；Accept-Language 对小程序一律不看
 * （见 {@link ContentLang#requested}）。没有明确要求语言 ⇒ 直接放行，响应逐字不变（中文）。
 * 控制器已执行完毕、只改本次响应对象，不写库；任何异常都按原响应返回。</p>
 */
@RestControllerAdvice
public class ContentLangResponseAdvice implements ResponseBodyAdvice<Object>
{
    private static final Logger log = LoggerFactory.getLogger(ContentLangResponseAdvice.class);

    @Autowired(required = false)
    private IContentI18nService contentI18nService;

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
        if (body == null || contentI18nService == null || !(request instanceof ServletServerHttpRequest)) return body;
        jakarta.servlet.http.HttpServletRequest http = ((ServletServerHttpRequest) request).getServletRequest();
        String uri = http.getRequestURI();
        String ctx = http.getContextPath();
        if (ctx != null && !ctx.isEmpty() && uri.startsWith(ctx)) uri = uri.substring(ctx.length());
        if (!uri.startsWith("/api/")) return body;
        String lang = ContentLang.requested(http);
        if (lang == null) return body;
        try
        {
            contentI18nService.localizeGraph(body, lang);
        }
        catch (RuntimeException e)
        {
            log.warn("content i18n skipped for {}: {}", uri, e.toString());
        }
        return body;
    }
}
