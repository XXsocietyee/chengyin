package com.chengyinhub.business.service.contentcheck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.FakeWechatContentSecurity;
import com.chengyinhub.business.service.impl.WxContentSecurityServiceImpl;
import com.chengyinhub.common.config.WxPayConfig;
import com.chengyinhub.common.core.redis.RedisCache;
import com.sun.net.httpserver.HttpServer;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

/**
 * 第二通道审图:结论必须走与微信回调相同的 inbox 登记 + handleMediaCheckResult(按 trace 认领、核对媒体身份、只处理一次)。
 */
class FallbackMediaCheckTest
{
    private static final String OPENID = "o-mini-openid-123";
    private static final String FETCH_URL = "https://cdn.fixture.invalid/upload/private-photo.jpg?sig=abc";
    private static final String IDENTITY = "upload/0123456789abcdef0123456789abcdef.jpg";
    private static final Long BIZ_ID = 77L;

    private HttpServer server;
    private final List<Map<String, String>> requests = new CopyOnWriteArrayList<>();
    private volatile String riskLevel = "none";
    private volatile String wechatAnswer = "{\"errcode\":0,\"trace_id\":\"wx-trace\"}";
    private final AtomicInteger wechatCalls = new AtomicInteger();
    private final Map<String, Object> redis = new ConcurrentHashMap<>();
    private FallbackContentCheckProperties properties;
    private IWxContentCallbackInboxService inbox;
    private WxContentSecurityServiceImpl service;
    private final ListAppender<ILoggingEvent> appender = new ListAppender<>();
    private final List<Logger> loggers = new ArrayList<>();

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
            Map<String, String> form = new ConcurrentHashMap<>();
            for (String pair : new String(raw, StandardCharsets.UTF_8).split("&"))
            {
                int eq = pair.indexOf('=');
                if (eq > 0)
                {
                    form.put(URLDecoder.decode(pair.substring(0, eq), StandardCharsets.UTF_8),
                            URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8));
                }
            }
            form.put("Action", String.valueOf(exchange.getRequestHeaders().getFirst("x-acs-action")));
            requests.add(form);
            byte[] bytes = FallbackContentCheckTest.riskLevel(riskLevel).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream out = exchange.getResponseBody())
            {
                out.write(bytes);
            }
        });
        server.start();

        properties = new FallbackContentCheckProperties();
        properties.setEnabled(true);
        properties.setImagesEnabled(true);
        properties.setEndpoint("127.0.0.1:" + server.getAddress().getPort());
        properties.setRegionId("cn-test");
        properties.setDeploymentRegion("CN");
        properties.setAllowedRegions(List.of("CN"));
        Map<String, String> env = Map.of(properties.getAccessKeyIdEnv(), "fake-key-id-for-tests",
                properties.getAccessKeySecretEnv(), "test-key-secret-value");

        RedisCache redisCache = mock(RedisCache.class);
        when(redisCache.incrementWithinWindow(anyString(), anyInt(), any(TimeUnit.class))).thenAnswer(call ->
                (Long) redis.merge(call.getArgument(0), 1L, (a, b) -> (Long) a + (Long) b));
        when(redisCache.getCacheObject("wx:mini:access_token")).thenReturn("cached-token");

        FallbackContentChecker checker = new FallbackContentChecker(properties,
                List.of(new AliyunGreenContentCheckProvider()), redisCache);
        checker.setEnvironment(env::get);

        inbox = mock(IWxContentCallbackInboxService.class);
        when(inbox.register(anyString(), anyInt(), anyLong(), anyString())).thenReturn(true);
        when(inbox.isRegistered(anyString())).thenReturn(true);
        when(inbox.process(anyString(), anyBoolean(), any())).thenReturn(true);

        service = new FakeWechatContentSecurity(() -> {
            wechatCalls.incrementAndGet();
            return wechatAnswer;
        });
        WxPayConfig wxConfig = mock(WxPayConfig.class);
        when(wxConfig.isSecCheckEnabled()).thenReturn(true);
        when(wxConfig.getMiniAppId()).thenReturn("appid");
        when(wxConfig.getMiniSecret()).thenReturn("secret");
        ReflectionTestUtils.setField(service, "wxConfig", wxConfig);
        ReflectionTestUtils.setField(service, "redisCache", redisCache);
        ReflectionTestUtils.setField(service, "callbackInboxService", inbox);
        ReflectionTestUtils.setField(service, "fallbackChecker", checker);
        // 抓取地址由服务端按稳定身份生成(本桶短签名);这里固定成测试地址,不碰真实 OSS 配置。
        ReflectionTestUtils.setField(service, "ownPictureFetchUrl",
                (java.util.function.Function<String, String>) key -> FETCH_URL);

        appender.start();
        for (Class<?> type : new Class<?>[] { FallbackContentChecker.class, WxContentSecurityServiceImpl.class })
        {
            Logger logger = (Logger) LoggerFactory.getLogger(type);
            logger.setLevel(Level.DEBUG);
            logger.addAppender(appender);
            loggers.add(logger);
        }
    }

    @AfterEach
    void tearDown()
    {
        server.stop(0);
        for (Logger logger : loggers)
        {
            logger.detachAppender(appender);
            logger.setLevel(null);
        }
        if (TransactionSynchronizationManager.isSynchronizationActive())
        {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void passFromTheSecondCheckerIsAppliedOnceThroughTheInboxWithTheStableIdentity()
    {
        String trace = submit(null);

        assertTrue(trace.startsWith("fallback-media:"));
        assertEquals(0, wechatCalls.get());
        assertEquals(1, requests.size());
        assertEquals("ImageModeration", requests.get(0).get("Action"));
        assertEquals("baselineCheck", requests.get(0).get("Service"));
        assertEquals(java.util.Set.of("imageUrl", "dataId"),
                JSON.parseObject(requests.get(0).get("ServiceParameters")).keySet());
        // 登记的是稳定媒体身份(回调时按它核对「仍是当初那张/那个版本」),不是带签名的抓取地址。
        verify(inbox).register(eq(trace), eq(IWxContentSecurityService.BIZ_TYPE_TOPIC), eq(BIZ_ID), eq(IDENTITY));
        verify(inbox, times(1)).process(eq(trace), eq(false), any());
    }

    @Test
    void highAndReviewLevelsAreAppliedAsRisky()
    {
        riskLevel = "high";
        String risky = submit(null);
        verify(inbox).process(eq(risky), eq(true), any());
        riskLevel = "medium";
        String review = submit(" ");
        verify(inbox).process(eq(review), eq(true), any());
    }

    @Test
    void lowRiskPicturePassesAsTheProviderRecommends()
    {
        riskLevel = "low";
        String trace = submit(null);
        verify(inbox).process(eq(trace), eq(false), any());
    }

    @Test
    void unknownAnswerLeavesThePictureForHumanReview()
    {
        riskLevel = "extreme";
        assertNull(submit(null));
        verify(inbox, never()).register(anyString(), anyInt(), anyLong(), anyString());
        verify(inbox, never()).process(anyString(), anyBoolean(), any());
    }

    @Test
    void imagesSwitchedOffSendNothing()
    {
        properties.setImagesEnabled(false);
        assertNull(submit(null));
        properties.setImagesEnabled(true);
        properties.setEnabled(false);
        assertNull(submit(null));
        assertEquals(0, requests.size());
        assertEquals(0, wechatCalls.get());
        verify(inbox, never()).register(anyString(), anyInt(), anyLong(), anyString());
    }

    @Test
    void memberWithWorkingOpenidUsesWechatOnly()
    {
        assertEquals("wx-trace", submit(OPENID));
        assertEquals(1, wechatCalls.get());
        assertEquals(0, requests.size());
        verify(inbox, never()).process(anyString(), anyBoolean(), any());
    }

    @Test
    void wechat61010And40003GoToTheSecondChecker()
    {
        wechatAnswer = "{\"errcode\":61010}";
        assertTrue(submit(OPENID).startsWith("fallback-media:"));
        wechatAnswer = "{\"errcode\":40003}";
        assertTrue(submit(OPENID).startsWith("fallback-media:"));
        wechatAnswer = "{\"errcode\":45009}";
        assertNull(submit(OPENID));
        assertEquals(3, wechatCalls.get());
        assertEquals(2, requests.size());
    }

    @Test
    void insideATransactionTheResultWaitsForCommit()
    {
        TransactionSynchronizationManager.initSynchronization();
        String trace = submit(null);
        verify(inbox, never()).process(anyString(), anyBoolean(), any());
        List<TransactionSynchronization> pending = TransactionSynchronizationManager.getSynchronizations();
        assertEquals(1, pending.size());
        pending.get(0).afterCommit();
        verify(inbox, times(1)).process(eq(trace), eq(false), any());
    }

    @Test
    void privateUploadsCanBeMachineCheckedOnlyWhenPicturesAreSwitchedOn()
    {
        assertTrue(service.canMachineCheckMedia(null));
        assertFalse(service.canSubmitMedia(null), "先发后审的门禁口径不变");
        properties.setImagesEnabled(false);
        assertFalse(service.canMachineCheckMedia(null));
    }

    @Test
    void logsNeverContainThePictureUrlOrOpenid()
    {
        submit(null);
        wechatAnswer = "{\"errcode\":61010}";
        riskLevel = "extreme";
        submit(OPENID);
        StringBuilder logs = new StringBuilder();
        for (ILoggingEvent event : appender.list)
        {
            logs.append(event.getFormattedMessage()).append('\n');
        }
        assertFalse(logs.isEmpty());
        for (String forbidden : new String[] { FETCH_URL, "private-photo", IDENTITY, OPENID, "test-key-secret-value" })
        {
            assertFalse(logs.toString().contains(forbidden), "日志泄露: " + forbidden);
        }
    }

    private String submit(String openid)
    {
        return service.submitMediaCheckOne(IWxContentSecurityService.BIZ_TYPE_TOPIC, BIZ_ID, FETCH_URL, IDENTITY, openid);
    }
}
