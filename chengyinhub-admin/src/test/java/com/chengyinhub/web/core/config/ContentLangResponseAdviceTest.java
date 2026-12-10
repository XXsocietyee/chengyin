package com.chengyinhub.web.core.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.http.server.ServletServerHttpResponse;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import com.chengyinhub.business.service.IContentI18nService;

/**
 * 小程序中英双语(2026-12-09):小程序请求(Referer servicewechat.com)只认显式 {@code lang=en},
 * 不看 Accept-Language;没带语言 ⇒ 响应逐字不变(中文)。
 */
class ContentLangResponseAdviceTest
{
    private static final String WECHAT = "https://servicewechat.com/wx123/45/page-frame.html";

    private final List<String> calls = new ArrayList<>();

    private ContentLangResponseAdvice advice()
    {
        ContentLangResponseAdvice advice = new ContentLangResponseAdvice();
        IContentI18nService service = (IContentI18nService) java.lang.reflect.Proxy.newProxyInstance(
                IContentI18nService.class.getClassLoader(), new Class<?>[] { IContentI18nService.class },
                (proxy, method, args) -> {
                    if ("localizeGraph".equals(method.getName())) calls.add((String) args[1]);
                    return null;
                });
        ReflectionTestUtils.setField(advice, "contentI18nService", service);
        return advice;
    }

    private Object write(MockHttpServletRequest http, Object body)
    {
        return advice().beforeBodyWrite(body, null, MediaType.APPLICATION_JSON, null,
                new ServletServerHttpRequest(http), new ServletServerHttpResponse(new MockHttpServletResponse()));
    }

    private static MockHttpServletRequest miniProgram(String uri)
    {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", uri);
        r.addHeader("Referer", WECHAT);
        return r;
    }

    @Test
    void miniProgramWithoutLangStaysChineseEvenWhenPhoneIsEnglish()
    {
        MockHttpServletRequest r = miniProgram("/api/topic/detail");
        r.addHeader("Accept-Language", "en-US,en;q=0.9");
        Map<String, Object> body = new HashMap<>();
        body.put("title", "外滩");
        assertSame(body, write(r, body));
        assertEquals(List.of(), calls, "小程序不看 Accept-Language");
        assertEquals("外滩", body.get("title"));
    }

    @Test
    void miniProgramExplicitLangEnIsHonoured()
    {
        MockHttpServletRequest r = miniProgram("/api/topic/detail");
        r.addHeader("Accept-Language", "en");
        r.setQueryString("id=3&lang=en");
        r.setParameter("id", "3");
        r.setParameter("lang", "en");
        write(r, new HashMap<>());
        assertEquals(List.of("en"), calls);
    }

    @Test
    void miniProgramUnknownLangAndNonApiPathsAreUntouched()
    {
        MockHttpServletRequest odd = miniProgram("/api/topic/detail");
        odd.setParameter("lang", "fr");
        write(odd, new HashMap<>());
        MockHttpServletRequest admin = new MockHttpServletRequest("GET", "/system/user/list");
        admin.setParameter("lang", "en");
        write(admin, new HashMap<>());
        assertEquals(List.of(), calls);
    }

    @Test
    void appAcceptLanguageStillWorksOutsideWechat()
    {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", "/api/topic/detail");
        r.addHeader("Accept-Language", "en-GB");
        write(r, new HashMap<>());
        assertEquals(List.of("en"), calls);
    }
}
