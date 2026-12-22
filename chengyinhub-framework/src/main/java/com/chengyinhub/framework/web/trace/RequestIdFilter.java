package com.chengyinhub.framework.web.trace;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import com.chengyinhub.common.utils.LogCorrelation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 请求 ID(F-L6-10):每个请求在日志 MDC 里带 requestId,并通过 X-Request-Id 响应头回传,
 * 用户报障时可按同一个 ID 关联前后端日志。客户端传入的值只在格式安全时沿用(防日志注入),否则重新生成。
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {
    public static final String HEADER = "X-Request-Id";
    public static final String MDC_KEY = "requestId";
    /** 请求属性名:不依赖 MDC 的地方(如异步回调、错误信封)也能取到同一个 requestId。 */
    public static final String ATTRIBUTE = RequestIdFilter.class.getName() + ".requestId";
    private static final Pattern SAFE_ID = Pattern.compile("[A-Za-z0-9_-]{8,64}");
    private static final Pattern DIGITS = Pattern.compile("\\d{5,}");
    private static final Pattern UNSAFE_PATH = Pattern.compile("[^A-Za-z0-9/_{}.-]");
    private static final long SLOW_MS = 2_000L;
    private static final Logger log = LoggerFactory.getLogger(RequestIdFilter.class);

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String requestId = resolve(request.getHeader(HEADER));
        long started = System.nanoTime();
        try (LogCorrelation.Scope ignored = LogCorrelation.open(Map.of(MDC_KEY, requestId))) {
            request.setAttribute(ATTRIBUTE, requestId);
            response.setHeader(HEADER, requestId);
            boolean failed = true;
            try {
                chain.doFilter(request, response);
                failed = false;
            } finally {
                logCompletion(request, response, started, failed);
            }
        }
    }

    /**
     * 结构化访问日志(K4-1224):固定键 event/method/path/status/durationMs,不带 query/header/body,
     * 路径里的长数字串(手机号、订单号等)折叠成 {n}。5xx/抛异常/慢请求记 WARN,其余 DEBUG,不放大日志量。
     */
    private static void logCompletion(HttpServletRequest request, HttpServletResponse response, long started, boolean failed) {
        long durationMs = (System.nanoTime() - started) / 1_000_000L;
        int status = failed && response.getStatus() < 500 ? 500 : response.getStatus();
        boolean notable = failed || status >= 500 || durationMs >= SLOW_MS;
        if (!notable && !log.isDebugEnabled()) return;
        String path = safePath(request.getRequestURI());
        if (notable) {
            log.warn("event=http.request method={} path={} status={} durationMs={} failed={}",
                    request.getMethod(), path, status, durationMs, failed);
        } else {
            log.debug("event=http.request method={} path={} status={} durationMs={}",
                    request.getMethod(), path, status, durationMs);
        }
    }

    static String safePath(String uri) {
        if (uri == null) return "-";
        String path = uri.length() > 160 ? uri.substring(0, 160) : uri;
        path = DIGITS.matcher(path).replaceAll("{n}");
        return UNSAFE_PATH.matcher(path).replaceAll("_");
    }

    static String resolve(String incoming) {
        if (incoming != null && SAFE_ID.matcher(incoming).matches()) {
            return incoming;
        }
        return UUID.randomUUID().toString().replace("-", "");
    }
}
