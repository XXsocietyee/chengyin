package com.chengyinhub.business.service.contentcheck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.service.ISensitiveContentLibrary;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.FakeWechatContentSecurity;
import com.chengyinhub.business.service.impl.WxContentSecurityServiceImpl;
import com.chengyinhub.common.config.WxPayConfig;
import com.chengyinhub.common.core.redis.RedisCache;
import com.sun.net.httpserver.HttpServer;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

/**
 * 第二审核通道:用本机假 provider(127.0.0.1 上的 HttpServer,说阿里云 Green 的应答格式)驱动真实
 * AliyunGreenContentCheckProvider 与真实 WxContentSecurityServiceImpl.checkText。不连任何真实服务。
 */
class FallbackContentCheckTest
{
    private static final String OPENID = "o-mini-openid-123";
    private static final String KEY_ID = "fake-key-id-for-tests";
    private static final String KEY_SECRET = "test-key-secret-value";
    private static final String VIOLATION = "内容包含违规信息，请修改后重试";

    private HttpServer server;
    private final List<Map<String, String>> requests = new CopyOnWriteArrayList<>();
    /** 按请求内容决定应答;默认 none。 */
    private volatile Function<JSONObject, Object> responder = parameters -> riskLevel("none");
    private final AtomicInteger wechatCalls = new AtomicInteger();
    private volatile String wechatAnswer = "{\"errcode\":0,\"result\":{\"suggest\":\"pass\"}}";
    private final Map<String, Object> redis = new ConcurrentHashMap<>();
    private FallbackContentCheckProperties properties;
    private Map<String, String> env;
    private FallbackContentChecker checker;
    private WxContentSecurityServiceImpl service;
    private final List<ListAppender<ILoggingEvent>> appenders = new ArrayList<>();

    @BeforeEach
    void setUp() throws Exception
    {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            byte[] raw;
            try (InputStream in = exchange.getRequestBody())
            {
                raw = in.readAllBytes();
            }
            Map<String, String> form = decodeForm(new String(raw, StandardCharsets.UTF_8));
            String query = exchange.getRequestURI().getRawQuery();
            if (query != null)
            {
                form.putAll(decodeForm(query));
            }
            // tea-openapi 用 ACS3-HMAC-SHA256 签名:Action/Version 在 x-acs-* 头里。
            form.put("Action", String.valueOf(exchange.getRequestHeaders().getFirst("x-acs-action")));
            form.put("Version", String.valueOf(exchange.getRequestHeaders().getFirst("x-acs-version")));
            form.put("_body", new String(raw, StandardCharsets.UTF_8));
            form.put("_wire", exchange.getRequestHeaders().entrySet() + new String(raw, StandardCharsets.UTF_8));
            requests.add(form);
            Object answer = responder.apply(JSON.parseObject(form.getOrDefault("ServiceParameters", "{}")));
            int status = 200;
            String body;
            if (answer instanceof Integer code)
            {
                status = code;
                body = "{\"Code\":\"InternalError\",\"Message\":\"boom\"}";
            }
            else if (answer instanceof Long sleepMillis)
            {
                try
                {
                    Thread.sleep(sleepMillis);
                }
                catch (InterruptedException e)
                {
                    Thread.currentThread().interrupt();
                }
                body = riskLevel("none");
            }
            else
            {
                body = String.valueOf(answer);
            }
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            try (OutputStream out = exchange.getResponseBody())
            {
                out.write(bytes);
            }
        });
        server.setExecutor(java.util.concurrent.Executors.newCachedThreadPool());
        server.start();

        properties = new FallbackContentCheckProperties();
        properties.setEnabled(true);
        properties.setEndpoint("127.0.0.1:" + server.getAddress().getPort());
        properties.setRegionId("cn-test");
        properties.setDeploymentRegion("CN");
        properties.setAllowedRegions(List.of("CN"));
        properties.setConnectTimeoutMillis(500);
        properties.setReadTimeoutMillis(600);
        env = new ConcurrentHashMap<>();
        env.put(properties.getAccessKeyIdEnv(), KEY_ID);
        env.put(properties.getAccessKeySecretEnv(), KEY_SECRET);

        RedisCache redisCache = mock(RedisCache.class);
        when(redisCache.incrementWithinWindow(anyString(), anyInt(), any(TimeUnit.class))).thenAnswer(call ->
                (Long) redis.merge(call.getArgument(0), 1L, (a, b) -> (Long) a + (Long) b));
        when(redisCache.getCacheObject(anyString())).thenAnswer(call -> redis.get(call.<String>getArgument(0)));
        doAnswer(call -> {
            redis.put(call.getArgument(0), call.getArgument(1));
            return null;
        }).when(redisCache).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
        when(redisCache.getCacheObject("wx:mini:access_token")).thenReturn("cached-token");

        checker = new FallbackContentChecker(properties, List.of(new AliyunGreenContentCheckProvider()), redisCache);
        checker.setEnvironment(env::get);

        service = new FakeWechatContentSecurity(() -> {
            wechatCalls.incrementAndGet();
            return wechatAnswer;
        });
        WxPayConfig wxConfig = mock(WxPayConfig.class);
        when(wxConfig.isSecCheckEnabled()).thenReturn(true);
        when(wxConfig.getMiniAppId()).thenReturn("appid");
        when(wxConfig.getMiniSecret()).thenReturn("secret");
        ReflectionTestUtils.setField(service, "redisCache", redisCache);
        ReflectionTestUtils.setField(service, "wxConfig", wxConfig);
        ReflectionTestUtils.setField(service, "fallbackChecker", checker);

        for (Class<?> type : new Class<?>[] { FallbackContentChecker.class, WxContentSecurityServiceImpl.class,
                AliyunGreenContentCheckProvider.class })
        {
            ListAppender<ILoggingEvent> appender = new ListAppender<>();
            appender.start();
            Logger logger = (Logger) LoggerFactory.getLogger(type);
            logger.setLevel(ch.qos.logback.classic.Level.DEBUG);
            logger.addAppender(appender);
            appenders.add(appender);
        }
    }

    @AfterEach
    void tearDown()
    {
        server.stop(0);
        for (Class<?> type : new Class<?>[] { FallbackContentChecker.class, WxContentSecurityServiceImpl.class,
                AliyunGreenContentCheckProvider.class })
        {
            Logger logger = (Logger) LoggerFactory.getLogger(type);
            logger.setLevel(null);
            for (ListAppender<ILoggingEvent> appender : appenders)
            {
                logger.detachAppender(appender);
            }
        }
    }

    // ---------------------------------------------------------------- 路由

    @Test
    void memberWithoutOpenidIsCheckedByTheSecondChecker()
    {
        assertNull(service.checkText("周末一起去爬山吧", null));
        assertNull(service.checkText("我的新昵称", " "));
        assertEquals(0, wechatCalls.get());
        assertEquals(2, requests.size());
        assertEquals(AliyunGreenContentCheckProvider.TEXT_ACTION, requests.get(0).get("Action"));
        assertEquals("comment_detection_pro", requests.get(0).get("Service"));
    }

    @Test
    void memberWithWorkingOpenidUsesWechatOnly()
    {
        assertNull(service.checkText("周末一起去爬山吧", OPENID));
        wechatAnswer = "{\"errcode\":0,\"result\":{\"suggest\":\"risky\"}}";
        assertEquals(VIOLATION, service.checkText("违规", OPENID));
        wechatAnswer = "{\"errcode\":45009}";
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("配额满", OPENID));
        assertEquals(3, wechatCalls.get());
        assertEquals(0, requests.size(), "微信能审的人绝不绕过微信");
    }

    @Test
    void wechat61010And40003GoToTheSecondChecker()
    {
        wechatAnswer = "{\"errcode\":61010,\"errmsg\":\"user is not active\"}";
        assertNull(service.checkText("老用户改用 iPhone App 发言", OPENID));
        wechatAnswer = "{\"errcode\":40003,\"errmsg\":\"invalid openid\"}";
        responder = parameters -> riskLevel("high");
        assertEquals(VIOLATION, service.checkText("另一条", OPENID));
        assertEquals(2, wechatCalls.get());
        assertEquals(2, requests.size());
    }

    // ---------------------------------------------------------------- fail-closed

    @Test
    void switchedOffRefusesExactlyAsTodayAndSendsNothing()
    {
        properties.setEnabled(false);
        assertSame(IWxContentSecurityService.MSG_UNAVAILABLE, service.checkText("你好", null));
        wechatAnswer = "{\"errcode\":61010}";
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("你好", OPENID));
        wechatAnswer = "{\"errcode\":40003}";
        assertSame(IWxContentSecurityService.MSG_UNAVAILABLE, service.checkText("你好", OPENID));
        assertEquals(0, requests.size(), "开关关时一次都不能发");
    }

    @Test
    void notConfiguredRefusesAndSendsNothing()
    {
        env.remove(properties.getAccessKeySecretEnv());
        assertSame(IWxContentSecurityService.MSG_UNAVAILABLE, service.checkText("你好", null));
        env.put(properties.getAccessKeySecretEnv(), KEY_SECRET);
        properties.setEndpoint("");
        assertSame(IWxContentSecurityService.MSG_UNAVAILABLE, service.checkText("你好", null));
        properties.setEndpoint("127.0.0.1:" + server.getAddress().getPort());
        properties.setProvider("unknown-provider");
        assertSame(IWxContentSecurityService.MSG_UNAVAILABLE, service.checkText("你好", null));
        assertEquals(0, requests.size());
        assertEquals(3L, stat("none", "unavailable"), "「没有审核通道可用」必须能被数出来");
    }

    @Test
    void marketNotAllowedRefusesAndSendsNothing()
    {
        properties.setDeploymentRegion("US");
        assertSame(IWxContentSecurityService.MSG_UNAVAILABLE, service.checkText("hello", null));
        properties.setDeploymentRegion("");
        assertSame(IWxContentSecurityService.MSG_UNAVAILABLE, service.checkText("hello", null));
        assertEquals(0, requests.size());
    }

    @Test
    void timeoutIsRefusedAfterAtMostOneRetry()
    {
        responder = parameters -> 2000L;
        long started = System.nanoTime();
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("你好", null));
        long elapsedMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        assertEquals(2, requests.size(), "超时最多重试一次");
        assertTrue(elapsedMillis < 3000, "超时要短: " + elapsedMillis + "ms");
    }

    @Test
    void serverErrorIsRefusedAfterAtMostOneRetry()
    {
        responder = parameters -> 500;
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("你好", null));
        assertEquals(2, requests.size());
    }

    @Test
    void unknownAnswerIsRefusedWithoutRetry()
    {
        responder = parameters -> riskLevel("extreme");
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("你好", null));
        responder = parameters -> "{\"Code\":200,\"Data\":{}}";
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("你好呀", null));
        responder = parameters -> "{\"Code\":408,\"Message\":\"permission denied\"}";
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("你好吗", null));
        assertEquals(3, requests.size());
    }

    // ---------------------------------------------------------------- 结论

    @Test
    void violationAndReviewKeepTodaysResults()
    {
        responder = parameters -> riskLevel("high");
        assertEquals(VIOLATION, service.checkText("坏内容", null));
        responder = parameters -> riskLevel("medium");
        assertSame(IWxContentSecurityService.REVIEW_REQUIRED, service.checkText("待复核", null));
    }

    @Test
    void lowRiskPassesAsTheProviderRecommends()
    {
        responder = parameters -> riskLevel("low");
        assertEquals(null, service.checkText("低风险", null));
        assertEquals(1, requests.size());
    }

    @Test
    void ownSensitiveWordLibraryStillRunsFirst()
    {
        ISensitiveContentLibrary library = mock(ISensitiveContentLibrary.class);
        when(library.blockingCategory(anyString(), anyString(), any())).thenReturn("ad");
        ReflectionTestUtils.setField(service, "sensitiveLibrary", library);
        assertEquals(ISensitiveContentLibrary.VIOLATION_MESSAGE, service.checkText("加我微信", null));
        assertEquals(0, requests.size());
    }

    @Test
    void longTextIsSplitWithoutCuttingACharacterAndOneBadPartRefusesAll()
    {
        StringBuilder text = new StringBuilder();
        text.append("好".repeat(AliyunGreenContentCheckProvider.MAX_TEXT_CHARS - 1));
        // 代理对 + 肤色修饰 + ZWJ 家庭 emoji 正好跨在 2000 边界上。
        text.append("👍🏽👨‍👩‍👧");
        text.append("尾巴BAD");
        String content = text.toString();

        responder = parameters -> parameters.getString("content").contains("BAD") ? riskLevel("high") : riskLevel("none");
        assertEquals(VIOLATION, service.checkText(content, null));

        assertEquals(2, requests.size());
        StringBuilder joined = new StringBuilder();
        for (Map<String, String> request : requests)
        {
            String part = JSON.parseObject(request.get("ServiceParameters")).getString("content");
            assertTrue(part.length() <= AliyunGreenContentCheckProvider.MAX_TEXT_CHARS);
            assertFalse(Character.isLowSurrogate(part.charAt(0)), "片头不能是半个字符");
            assertFalse(Character.isHighSurrogate(part.charAt(part.length() - 1)), "片尾不能是半个字符");
            joined.append(part);
        }
        assertEquals(content, joined.toString());
        String second = JSON.parseObject(requests.get(1).get("ServiceParameters")).getString("content");
        assertTrue(second.startsWith("👍🏽"), "整个 emoji 簇移到下一片");
    }

    @Test
    void splitKeepsGraphemeClusters()
    {
        assertEquals(List.of("ab", "👍🏽", "c"), FallbackContentChecker.split("ab👍🏽c", 3));
        assertEquals(List.of("abc"), FallbackContentChecker.split("abc", 3));
        assertEquals(Collections.emptyList(), FallbackContentChecker.split("", 3));
    }

    // ---------------------------------------------------------------- 费用保护

    @Test
    void dailyMaximumFailsClosedWithBusyAndAlarm()
    {
        properties.setDailyLimit(2);
        assertNull(service.checkText("第一条", null));
        assertNull(service.checkText("第二条", null));
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("第三条", null));
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText("第四条", null));
        assertEquals(2, requests.size());
        assertTrue(logs().contains("[内容安全告警] 第二通道当日调用已达上限"));
    }

    @Test
    void sameTextWithinTheWindowIsNotSentTwice()
    {
        assertNull(service.checkText("同一句话", null));
        assertNull(service.checkText("同一句话", null));
        assertEquals(1, requests.size());
        properties.setDedupSeconds(0);
        assertNull(service.checkText("同一句话", null));
        assertEquals(2, requests.size());
    }

    // ---------------------------------------------------------------- 发送内容与日志

    @Test
    void onlyTheTextAndARandomRequestIdAreSent()
    {
        assertNull(service.checkText("只发这段文本", null));
        Map<String, String> request = requests.get(0);
        JSONObject parameters = JSON.parseObject(request.get("ServiceParameters"));
        assertEquals(java.util.Set.of("content", "dataId"), parameters.keySet());
        assertEquals("只发这段文本", parameters.getString("content"));
        assertTrue(parameters.getString("dataId").matches("[0-9a-f-]{36}"));
        assertEquals("TextModerationPlus", request.get("Action"));
        assertEquals("2022-03-02", request.get("Version"));
        assertEquals(java.util.Set.of("Service", "ServiceParameters"),
                decodeForm(request.get("_body")).keySet());
        assertFalse(request.get("_wire").contains(OPENID));
        assertFalse(request.get("_wire").contains(KEY_SECRET), "密钥只用于签名,不上线路");
    }

    @Test
    void logsNeverContainTextOpenidOrKeys()
    {
        String secretText = "非常私密的聊天内容XYZ";
        assertNull(service.checkText(secretText, null));
        wechatAnswer = "{\"errcode\":61010}";
        responder = parameters -> 500;
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText(secretText + "2", OPENID));
        responder = parameters -> 2000L;
        assertSame(IWxContentSecurityService.MSG_BUSY, service.checkText(secretText + "3", OPENID));
        String logs = logs();
        assertFalse(logs.isEmpty());
        for (String forbidden : new String[] { secretText, OPENID, KEY_ID, KEY_SECRET,
                String.valueOf(server.getAddress().getPort()) })
        {
            assertFalse(logs.contains(forbidden), "日志泄露: " + forbidden);
        }
        assertTrue(logs.contains("provider=aliyun outcome=pass"));
        assertTrue(logs.contains("provider=aliyun outcome=error reason=WX_61010"));
    }

    // ---------------------------------------------------------------- helpers

    private long stat(String provider, String outcome)
    {
        String suffix = ":" + provider + ":" + outcome;
        return redis.entrySet().stream()
                .filter(e -> e.getKey().startsWith(FallbackContentChecker.STATS_KEY) && e.getKey().endsWith(suffix))
                .mapToLong(e -> (Long) e.getValue()).sum();
    }

    private String logs()
    {
        StringBuilder all = new StringBuilder();
        for (ListAppender<ILoggingEvent> appender : appenders)
        {
            for (ILoggingEvent event : appender.list)
            {
                all.append(event.getFormattedMessage()).append('\n');
                if (event.getThrowableProxy() != null)
                {
                    all.append(event.getThrowableProxy().getMessage()).append('\n');
                }
            }
        }
        return all.toString();
    }

    static String riskLevel(String level)
    {
        return "{\"Code\":200,\"Message\":\"OK\",\"RequestId\":\"r\",\"Data\":{\"RiskLevel\":\"" + level
                + "\",\"Result\":[{\"Label\":\"" + ("none".equals(level) ? "nonLabel" : "test_label")
                + "\",\"Confidence\":90.0}]}}";
    }

    private static Map<String, String> decodeForm(String raw)
    {
        Map<String, String> form = new ConcurrentHashMap<>();
        if (raw == null || raw.isEmpty())
        {
            return form;
        }
        for (String pair : raw.split("&"))
        {
            int eq = pair.indexOf('=');
            String key = URLDecoder.decode(eq < 0 ? pair : pair.substring(0, eq), StandardCharsets.UTF_8);
            String value = eq < 0 ? "" : URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
            form.put(key, value);
        }
        return form;
    }
}
