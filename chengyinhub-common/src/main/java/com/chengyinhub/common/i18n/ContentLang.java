package com.chengyinhub.common.i18n;

import java.util.Locale;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * 本次请求「明确要求」的内容语言：{@code lang=en} 参数优先，其次 {@code Accept-Language}。
 *
 * <p>返回 null = 没有明确要求 ⇒ 接口逐字保持原样（中文、无 contentLang 字段）。
 * 微信小程序请求（Referer 为 servicewechat.com）忽略 Accept-Language —— 手机系统设成英文时
 * 小程序也必须保持中文；小程序以后要英文就显式带 {@code lang}。</p>
 */
public final class ContentLang
{
    private static final String WECHAT_REFERER = "https://servicewechat.com/";

    private ContentLang()
    {
    }

    /** 当前线程请求的内容语言（en / zh），没有请求上下文或没明确要求时为 null。 */
    public static String current()
    {
        RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
        if (!(attrs instanceof ServletRequestAttributes)) return null;
        return requested(((ServletRequestAttributes) attrs).getRequest());
    }

    public static String requested(HttpServletRequest request)
    {
        if (request == null) return null;
        String byParam = normalize(request.getParameter("lang"));
        if (byParam != null) return byParam;
        String referer = request.getHeader("Referer");
        if (referer != null && referer.startsWith(WECHAT_REFERER)) return null;
        return fromAcceptLanguage(request.getHeader("Accept-Language"));
    }

    /** 取 Accept-Language 里权重最高的一项（同权取靠前）。 */
    static String fromAcceptLanguage(String header)
    {
        if (header == null || header.isBlank()) return null;
        String best = null;
        double bestQ = -1;
        for (String part : header.split(","))
        {
            String[] seg = part.trim().split(";");
            double q = 1.0;
            for (int i = 1; i < seg.length; i++)
            {
                String p = seg[i].trim();
                if (p.startsWith("q="))
                {
                    try { q = Double.parseDouble(p.substring(2)); } catch (NumberFormatException e) { q = 0; }
                }
            }
            if (q > bestQ && !seg[0].isBlank() && !"*".equals(seg[0].trim()))
            {
                bestQ = q;
                best = seg[0].trim();
            }
        }
        return normalize(best);
    }

    /** en / en-US / en_GB → en；zh / zh-Hans / zh_CN → zh；其它 → null（按未指定处理）。 */
    public static String normalize(String tag)
    {
        if (tag == null) return null;
        String t = tag.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        if (t.equals("en") || t.startsWith("en-")) return ContentI18nResolver.EN;
        if (t.equals("zh") || t.startsWith("zh-")) return ContentI18nResolver.ZH;
        return null;
    }
}
