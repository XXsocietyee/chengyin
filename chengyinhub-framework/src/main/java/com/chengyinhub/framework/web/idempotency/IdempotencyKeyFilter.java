package com.chengyinhub.framework.web.idempotency;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.SequenceInputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.regex.Pattern;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.ErrorEnvelope;
import com.chengyinhub.common.exception.ErrorCode;

/**
 * 下单/支付/报名创建的 HTTP 层幂等键(K4-1224)。
 *
 * <p>客户端在 POST 上带 {@code Idempotency-Key: <8-128 位 [A-Za-z0-9_-]>} 即启用;不带的请求行为完全不变。
 * 同一(主体, 路径, 键):</p>
 * <ul>
 *   <li>首个请求照常执行;只有**成功**(HTTP 2xx 且 body code 为 200 或缺省)才缓存。任何错误都释放键,
 *       客户端可用同一个键重试——首个既已失败,重试不会造成重复下单/扣款;</li>
 *   <li>重放窗口按路径定({@link #replayTtl}):响应带微信/虚拟支付参数的路由({@link #PAYMENT_PARAM_PATHS})
 *       只缓存 {@link #PAYMENT_REPLAY_TTL},其余只建单/报名的路由缓存 {@link #DONE_TTL}(24h)。过期后同键请求重新执行,
 *       由业务层复用待支付单与已冻结的微信商户单号,不会重复扣款;</li>
 *   <li>重放:请求体相同 → 原样返回首个响应,带 {@code Idempotent-Replayed: true};</li>
 *   <li>请求体不同 → HTTP 422 {@code IDEMPOTENCY_KEY_REUSED};首个仍在处理 → HTTP 409 {@code IDEMPOTENCY_IN_PROGRESS}。</li>
 * </ul>
 * <p>存储不可用时放行(记 WARN),不因幂等层故障阻断下单;既有业务级幂等(如报名 requestId)照常生效。</p>
 * <p>响应里带登录令牌或一次性凭证的路由不在默认列表:注册 {@code /api/register}、{@code /api/register/web} 返回登录令牌
 * (未登录主体都是 anon),{@code /api/marketing/product/order} 的积分礼品单返回只下发一次的明文领取码。
 * 用 {@code chengyin.idempotency.paths} 覆盖路由列表时,重放窗口同样按路径定,不要把这类路由加回去。</p>
 */
public class IdempotencyKeyFilter extends OncePerRequestFilter
{
    public static final String HEADER = "Idempotency-Key";
    public static final String LEGACY_HEADER = "X-Idempotency-Key";
    public static final String REPLAYED_HEADER = "Idempotent-Replayed";

    /** 响应带微信/虚拟支付参数的路由(POST),重放只保留 {@link #PAYMENT_REPLAY_TTL}。 */
    public static final List<String> PAYMENT_PARAM_PATHS = List.of(
            "/api/registration/create",
            "/api/registration/pay",
            "/api/registration/pay/app",
            "/api/registration/pay/web",
            "/api/platform-pass/orders/*/pay",
            "/api/marketing/product/orders/*/pay",
            "/api/marketing/group-checkout/create",
            "/api/merchant/commerce/order");

    /** 默认覆盖的路由(POST):上面的支付参数路由 + 只建单/报名的路由。 */
    public static final List<String> DEFAULT_PATHS = List.of(
            "/api/registration/create",
            "/api/registration/pay",
            "/api/registration/pay/app",
            "/api/registration/pay/web",
            "/api/registration/merchant/create",
            "/api/platform-pass/orders",
            "/api/platform-pass/orders/*/pay",
            "/api/marketing/product/orders/*/pay",
            "/api/marketing/group-checkout/create",
            "/api/merchant/commerce/order",
            "/api/cart/order/settlement",
            "/api/official/signup-command");

    static final Duration PROCESSING_TTL = Duration.ofMinutes(2);
    static final Duration DONE_TTL = Duration.ofHours(24);
    /**
     * 支付参数的重放窗口。报名单自建单起只有 30 分钟支付窗(候补认领可更短),微信 prepay_id 约 2 小时;
     * 取 5 分钟,只覆盖网络重试,不在支付窗收口后继续回放旧参数。
     */
    static final Duration PAYMENT_REPLAY_TTL = Duration.ofMinutes(5);
    static final int MAX_BUFFERED_BODY = 256 * 1024;
    private static final Pattern KEY = Pattern.compile("[A-Za-z0-9_-]{8,128}");
    private static final Logger log = LoggerFactory.getLogger(IdempotencyKeyFilter.class);

    private final IdempotencyStore store;
    private final List<String> paths;
    private final Function<HttpServletRequest, String> subjectResolver;
    private final AntPathMatcher matcher = new AntPathMatcher();

    public IdempotencyKeyFilter(IdempotencyStore store, List<String> paths, Function<HttpServletRequest, String> subjectResolver)
    {
        this.store = store;
        this.paths = List.copyOf(paths);
        this.subjectResolver = subjectResolver;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request)
    {
        if (!"POST".equalsIgnoreCase(request.getMethod())) return true;
        if (header(request) == null) return true;
        String path = path(request);
        for (String pattern : paths)
        {
            if (matcher.match(pattern, path)) return false;
        }
        return true;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException
    {
        String key = header(request);
        if (!KEY.matcher(key).matches())
        {
            writeError(response, 400, ErrorCode.VALIDATION_FAILED, "请求标识格式有误",
                    List.of(Map.of("field", HEADER, "message", "8-128 位字母、数字、下划线或连字符")));
            return;
        }
        BufferedRequest buffered = BufferedRequest.of(request);
        if (buffered.oversize)
        {
            log.warn("event=idempotency.skipped reason=body_too_large path={}", path(request));
            chain.doFilter(buffered, response);
            return;
        }
        String path = path(request);
        String fingerprint = fingerprint(buffered, path);
        String storeKey = "idempotency:" + sha256(subject(buffered) + "|" + path + "|" + key);
        String processing = IdempotencyRecord.processing(fingerprint).encode();

        String existing;
        try
        {
            existing = store.putIfAbsent(storeKey, processing, PROCESSING_TTL);
        }
        catch (RuntimeException e)
        {
            log.warn("event=idempotency.store_unavailable type={}", e.getClass().getSimpleName());
            chain.doFilter(buffered, response);
            return;
        }
        if (existing != null)
        {
            replayOrRefuse(IdempotencyRecord.decode(existing), fingerprint, response);
            return;
        }

        ContentCachingResponseWrapper wrapped = new ContentCachingResponseWrapper(response);
        boolean stored = false;
        try
        {
            chain.doFilter(buffered, wrapped);
            byte[] body = wrapped.getContentAsByteArray();
            if (isSuccess(wrapped.getStatus(), body))
            {
                safely(() -> store.put(storeKey,
                        IdempotencyRecord.done(fingerprint, wrapped.getStatus(), wrapped.getContentType(), body).encode(),
                        replayTtl(path)));
                stored = true;
            }
        }
        finally
        {
            if (!stored) safely(() -> store.removeIfEquals(storeKey, processing));
            wrapped.copyBodyToResponse();
        }
    }

    /** 重放窗口只看路径:命中 {@link #PAYMENT_PARAM_PATHS} 用 {@link #PAYMENT_REPLAY_TTL},否则 {@link #DONE_TTL}。 */
    Duration replayTtl(String path)
    {
        for (String pattern : PAYMENT_PARAM_PATHS)
        {
            if (matcher.match(pattern, path)) return PAYMENT_REPLAY_TTL;
        }
        return DONE_TTL;
    }

    private void replayOrRefuse(IdempotencyRecord record, String fingerprint, HttpServletResponse response) throws IOException
    {
        if (record != null && record.fingerprint != null && !record.fingerprint.equals(fingerprint)
                && !"expired".equals(record.fingerprint))
        {
            writeError(response, 422, ErrorCode.IDEMPOTENCY_KEY_REUSED, ErrorCode.IDEMPOTENCY_KEY_REUSED.defaultMessage(), null);
            return;
        }
        if (record == null || !record.done)
        {
            response.setHeader("Retry-After", "1");
            writeError(response, 409, ErrorCode.IDEMPOTENCY_IN_PROGRESS, ErrorCode.IDEMPOTENCY_IN_PROGRESS.defaultMessage(), null);
            return;
        }
        response.setStatus(record.status);
        if (record.contentType != null) response.setContentType(record.contentType);
        response.setHeader(REPLAYED_HEADER, "true");
        response.getOutputStream().write(record.body);
    }

    /** 只缓存成功:HTTP 2xx,且 JSON 信封(若有)code 为 200。超大/空响应不缓存。 */
    static boolean isSuccess(int status, byte[] body)
    {
        if (status < 200 || status >= 300) return false;
        if (body == null || body.length == 0 || body.length > MAX_BUFFERED_BODY) return false;
        try
        {
            Object parsed = JSON.parse(new String(body, StandardCharsets.UTF_8));
            if (parsed instanceof JSONObject)
            {
                JSONObject json = (JSONObject) parsed;
                if (json.containsKey(ErrorEnvelope.ERROR_CODE_TAG)) return false;
                Object code = json.get(AjaxResult.CODE_TAG);
                return code == null || code instanceof Number && ((Number) code).intValue() == 200;
            }
            return true;
        }
        catch (RuntimeException notJson)
        {
            return true;
        }
    }

    private void writeError(HttpServletResponse response, int status, ErrorCode code, String message,
            List<Map<String, String>> fields) throws IOException
    {
        AjaxResult result = AjaxResult.error(status, message);
        if (fields != null) result.put(ErrorEnvelope.FIELDS_TAG, fields);
        ErrorEnvelope.decorate(result, code);
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding("utf-8");
        response.getWriter().print(JSON.toJSONString(result));
    }

    private String subject(HttpServletRequest request)
    {
        try
        {
            String subject = subjectResolver == null ? null : subjectResolver.apply(request);
            return subject == null || subject.isBlank() ? "anon" : subject;
        }
        catch (RuntimeException e)
        {
            return "anon";
        }
    }

    private static String header(HttpServletRequest request)
    {
        String key = request.getHeader(HEADER);
        if (key == null || key.isBlank()) key = request.getHeader(LEGACY_HEADER);
        return key == null || key.isBlank() ? null : key.trim();
    }

    private static String path(HttpServletRequest request)
    {
        String uri = request.getRequestURI();
        String ctx = request.getContextPath();
        if (ctx != null && !ctx.isEmpty() && uri.startsWith(ctx)) uri = uri.substring(ctx.length());
        return uri;
    }

    static String fingerprint(BufferedRequest request, String path)
    {
        StringBuilder sb = new StringBuilder();
        sb.append(request.getMethod()).append('\n').append(path).append('\n');
        if (request.form)
        {
            // 表单:按参数名排序后的参数集合(含 query);不包裹输入流,避免 Tomcat 读不到表单参数。
            Map<String, String[]> sorted = new TreeMap<>(request.getParameterMap());
            for (Map.Entry<String, String[]> entry : sorted.entrySet())
            {
                sb.append(entry.getKey()).append('=').append(Arrays.toString(entry.getValue())).append('&');
            }
        }
        else
        {
            sb.append(request.getQueryString() == null ? "" : request.getQueryString()).append('\n');
            sb.append(new String(request.body, StandardCharsets.UTF_8));
        }
        return sha256(sb.toString());
    }

    static String sha256(String text)
    {
        try
        {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        }
        catch (NoSuchAlgorithmException e)
        {
            throw new IllegalStateException(e);
        }
    }

    private static void safely(Runnable action)
    {
        try
        {
            action.run();
        }
        catch (RuntimeException e)
        {
            log.warn("event=idempotency.store_unavailable type={}", e.getClass().getSimpleName());
        }
    }

    /** 预读 JSON/其它请求体(上限 256KB)供指纹与下游重复读取;表单请求不包裹。 */
    static final class BufferedRequest extends HttpServletRequestWrapper
    {
        final byte[] body;
        final boolean form;
        final boolean oversize;
        private final InputStream rest;

        private BufferedRequest(HttpServletRequest request, byte[] body, boolean form, boolean oversize, InputStream rest)
        {
            super(request);
            this.body = body;
            this.form = form;
            this.oversize = oversize;
            this.rest = rest;
        }

        static BufferedRequest of(HttpServletRequest request) throws IOException
        {
            String type = request.getContentType() == null ? "" : request.getContentType().toLowerCase();
            if (type.startsWith("application/x-www-form-urlencoded") || type.startsWith("multipart/"))
            {
                return new BufferedRequest(request, new byte[0], true, false, null);
            }
            InputStream in = request.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) != -1)
            {
                out.write(chunk, 0, read);
                // 超限:不再预读,已读部分 + 剩余原流拼回给下游,请求体一字不丢。
                if (out.size() > MAX_BUFFERED_BODY) return new BufferedRequest(request, out.toByteArray(), false, true, in);
            }
            return new BufferedRequest(request, out.toByteArray(), false, false, null);
        }

        @Override
        public ServletInputStream getInputStream() throws IOException
        {
            if (form) return super.getInputStream();
            InputStream in = rest == null ? new ByteArrayInputStream(body)
                    : new SequenceInputStream(new ByteArrayInputStream(body), rest);
            return new ServletInputStream()
            {
                private boolean finished;
                @Override public boolean isFinished() { return finished; }
                @Override public boolean isReady() { return true; }
                @Override public void setReadListener(ReadListener listener) { throw new UnsupportedOperationException(); }
                @Override public int read() throws IOException { int b = in.read(); finished = b == -1; return b; }
                @Override public int read(byte[] b, int off, int len) throws IOException
                {
                    int n = in.read(b, off, len);
                    finished = n == -1;
                    return n;
                }
            };
        }

        @Override
        public java.io.BufferedReader getReader() throws IOException
        {
            if (form) return super.getReader();
            String encoding = getCharacterEncoding() == null ? "UTF-8" : getCharacterEncoding();
            return new java.io.BufferedReader(new java.io.InputStreamReader(getInputStream(), encoding));
        }
    }
}
