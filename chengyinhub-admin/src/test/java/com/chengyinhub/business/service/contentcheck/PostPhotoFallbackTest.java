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
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.dto.PublishSafetyRequest;
import com.chengyinhub.business.domain.dto.SafetyDecision;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IContentSafetyRecheckService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.IWxContentSecurityService.PictureCheck;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import com.chengyinhub.business.service.impl.ContentSafetyGateImpl;
import com.chengyinhub.business.service.impl.FakeWechatContentSecurity;
import com.chengyinhub.business.service.impl.WxContentSecurityServiceImpl;
import com.chengyinhub.common.config.WxPayConfig;
import com.chengyinhub.common.core.redis.RedisCache;
import com.sun.net.httpserver.HttpServer;

/**
 * 发布前审图(无小程序 openid 的作者):真 WxContentSecurityServiceImpl + 真 FallbackContentChecker +
 * 真阿里云 provider 打本机假服务商;微信 HTTP 换成本地应答。不出网。
 *
 * <p>按规则分组:1 先审后发 / 2 微信能审的人不变 / 3 开关关时一切照旧 / 5 不重复审 / 6 时限与事务 /
 * 7 只拉本站图 / 9 单人额度。门禁(活动)的三种结论也在这里用真门禁跑。
 */
class PostPhotoFallbackTest
{
    private static final String HOST = "bucket.oss.fixture.invalid";
    private static final String OPENID = "o-mini-openid-123";
    private static final Long MEMBER = 501L;

    private HttpServer server;
    private final List<Map<String, String>> requests = new CopyOnWriteArrayList<>();
    /** 按对象 key 指定服务商回答;没指定的回 defaultRisk。 */
    private final Map<String, String> riskByKey = new ConcurrentHashMap<>();
    private volatile String defaultRisk = "none";
    private volatile long delayMillis;
    /** true = 服务商不回答(挂到测试结束)。 */
    private volatile boolean hang;
    private final java.util.concurrent.CountDownLatch release = new java.util.concurrent.CountDownLatch(1);
    private final AtomicInteger inFlight = new AtomicInteger();
    private final AtomicInteger maxInFlight = new AtomicInteger();
    private final AtomicInteger wechatCalls = new AtomicInteger();
    private final Map<String, Object> redis = new ConcurrentHashMap<>();
    private final AtomicInteger redisWrites = new AtomicInteger();
    private final Map<String, Map<String, Object>> assets = new HashMap<>();
    private FallbackContentCheckProperties properties;
    private IWxContentCallbackInboxService inbox;
    private WxContentSecurityServiceImpl service;
    private IAuditTaskService audits;
    private IContentSafetyRecheckService recheck;
    private ContentSafetyGateImpl gate;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() throws Exception
    {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(96));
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
            requests.add(form);
            int now = inFlight.incrementAndGet();
            maxInFlight.accumulateAndGet(now, Math::max);
            try
            {
                if (hang)
                {
                    release.await(60, TimeUnit.SECONDS);
                }
                if (delayMillis > 0)
                {
                    Thread.sleep(delayMillis);
                }
            }
            catch (InterruptedException ignored)
            {
                Thread.currentThread().interrupt();
            }
            finally
            {
                inFlight.decrementAndGet();
            }
            String url = JSON.parseObject(form.get("ServiceParameters")).getString("imageUrl");
            String key = URI.create(url).getPath().substring(1);
            byte[] bytes = FallbackContentCheckTest.riskLevel(riskByKey.getOrDefault(key, defaultRisk))
                    .getBytes(StandardCharsets.UTF_8);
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

        RedisCache redisCache = mock(RedisCache.class);
        when(redisCache.incrementWithinWindow(anyString(), anyInt(), any(TimeUnit.class))).thenAnswer(call -> {
            redisWrites.incrementAndGet();
            return (Long) redis.merge(call.getArgument(0), 1L, (a, b) -> (Long) a + (Long) b);
        });
        when(redisCache.getCacheObject(anyString())).thenAnswer(call -> redis.get(call.getArgument(0)));
        org.mockito.Mockito.doAnswer(call -> {
            redisWrites.incrementAndGet();
            redis.put(call.getArgument(0), call.getArgument(1));
            return null;
        }).when(redisCache).setCacheObject(anyString(), any(), any(Integer.class), any(TimeUnit.class));
        when(redisCache.getCacheObject("wx:mini:access_token")).thenReturn("cached-token");

        FallbackContentChecker checker = new FallbackContentChecker(properties,
                List.of(new AliyunGreenContentCheckProvider()), redisCache);
        Map<String, String> env = Map.of(properties.getAccessKeyIdEnv(), "fake-key-id-for-tests",
                properties.getAccessKeySecretEnv(), "test-key-secret-value");
        checker.setEnvironment(env::get);

        inbox = mock(IWxContentCallbackInboxService.class);
        when(inbox.register(anyString(), anyInt(), anyLong(), anyString())).thenReturn(true);
        when(inbox.isRegistered(anyString())).thenReturn(true);
        when(inbox.process(anyString(), anyBoolean(), any())).thenReturn(true);

        service = new FakeWechatContentSecurity(() -> {
            wechatCalls.incrementAndGet();
            return "{\"errcode\":0,\"trace_id\":\"wx-trace\"}";
        });
        WxPayConfig wxConfig = mock(WxPayConfig.class);
        when(wxConfig.isSecCheckEnabled()).thenReturn(true);
        when(wxConfig.getMiniAppId()).thenReturn("appid");
        when(wxConfig.getMiniSecret()).thenReturn("secret");
        ReflectionTestUtils.setField(service, "wxConfig", wxConfig);
        ReflectionTestUtils.setField(service, "redisCache", redisCache);
        ReflectionTestUtils.setField(service, "callbackInboxService", inbox);
        ReflectionTestUtils.setField(service, "fallbackChecker", checker);
        ReflectionTestUtils.setField(service, "ownPictureAddress",
                (java.util.function.Predicate<String>) url -> HOST.equals(URI.create(url).getHost()));
        ReflectionTestUtils.setField(service, "ownPictureFetchUrl",
                (java.util.function.Function<String, String>) key -> "https://" + HOST + "/" + key + "?Signature=server");

        AppMediaAssetService mediaAssets = mock(AppMediaAssetService.class);
        when(mediaAssets.safetyFacts(anyString())).thenAnswer(call -> assets.get(call.getArgument(0).toString().trim()));
        when(mediaAssets.securityCheckFetchUrl(anyLong())).thenAnswer(call ->
                "https://" + HOST + "/" + objectKeyOf((Long) call.getArgument(0)) + "?Signature=asset");
        ObjectProvider<AppMediaAssetService> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(mediaAssets);
        when(provider.getObject()).thenReturn(mediaAssets);
        ReflectionTestUtils.setField(service, "appMediaAssets", provider);
        ReflectionTestUtils.setField(service, "mediaAssetServiceProvider", provider);

        audits = mock(IAuditTaskService.class);
        when(audits.submitSafetyHold(anyString(), anyLong(), any(), anyString(), anyString())).thenReturn(900L);
        recheck = mock(IContentSafetyRecheckService.class);
        gate = new ContentSafetyGateImpl();
        ReflectionTestUtils.setField(gate, "wxContentSecurityService", service);
        ReflectionTestUtils.setField(gate, "auditTaskService", audits);
        ReflectionTestUtils.setField(gate, "recheckService", recheck);
    }

    @AfterEach
    void tearDown()
    {
        release.countDown();
        server.stop(0);
        TransactionSynchronizationManager.setActualTransactionActive(false);
        if (TransactionSynchronizationManager.isSynchronizationActive())
        {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    // ---------- 规则 1:先审后发 ----------

    @Test
    void allPhotosPassSoTheContentCanBePublished()
    {
        assertEquals(PictureCheck.PASS, check(photo(1), photo(2), photo(3)));
        assertEquals(3, requests.size());
        assertEquals(0, wechatCalls.get());
    }

    @Test
    void oneViolationOrOneReviewMakesTheWholeSetRisky()
    {
        riskByKey.put(key(2), "high");
        assertEquals(PictureCheck.RISKY, check(photo(1), photo(2), photo(3)));
        riskByKey.clear();
        riskByKey.put(key(5), "medium");
        assertEquals(PictureCheck.RISKY, check(photo(4), photo(5)));
    }

    @Test
    void noAnswerIsHeldNeverPublic()
    {
        defaultRisk = "extreme";
        assertEquals(PictureCheck.UNAVAILABLE, check(photo(1), photo(2)));
    }

    @Test
    void gatePublishesBlocksOrHoldsActivityPhotosByTheAnswer()
    {
        SafetyDecision pass = gate.decide(activity(photo(1)));
        assertTrue(pass.isPass(), "全过 = 与微信能审的人一样直接公开");
        verify(audits, never()).submitSafetyHold(anyString(), anyLong(), any(), anyString(), anyString());

        riskByKey.put(key(2), "high");
        SafetyDecision risky = gate.decide(activity(photo(2)));
        assertTrue(risky.isBlock(), "违规 = 不公开,作者拿到既有的违规文案");
        assertEquals("MEDIA_RISK", risky.getReasonCode());
        verify(audits, never()).submitSafetyHold(anyString(), anyLong(), any(), anyString(), anyString());

        defaultRisk = "extreme";
        SafetyDecision unknown = gate.decide(activity(photo(3)));
        assertTrue(unknown.isHold());
        assertEquals("MEDIA_UNCHECKED", unknown.getReasonCode());
        verify(audits, times(1)).submitSafetyHold(anyString(), anyLong(), any(), anyString(), anyString());
        verify(recheck, times(1)).enqueue(any(PublishSafetyRequest.class), eq(31L));
    }

    // ---------- 规则 2:微信能审的人不变 ----------

    @Test
    void memberWithOpenidNeverReachesTheSecondChecker()
    {
        assertEquals(PictureCheck.UNAVAILABLE, service.checkPicturesWithoutWechat(MEMBER, List.of(photo(1)), OPENID));
        PublishSafetyRequest withOpenid = activity(photo(1));
        withOpenid.setOpenid(OPENID);
        assertTrue(gate.decide(withOpenid).isPass());
        assertEquals(0, requests.size());
        assertEquals(0, wechatCalls.get(), "门禁本身不送微信,发布后照旧异步送检");
    }

    // ---------- 规则 3:开关关 / 不可用时一切照旧 ----------

    @Test
    void switchesOffChangeNothingAndSendNothing()
    {
        for (Runnable off : new Runnable[] {
                () -> properties.setEnabled(false),
                () -> properties.setImagesEnabled(false),
                () -> properties.setEndpoint(""),
                () -> properties.setDeploymentRegion("US") })
        {
            setUpSwitches();
            off.run();
            int writesBefore = redisWrites.get();
            assertEquals(PictureCheck.UNAVAILABLE, check(photo(1)));
            SafetyDecision held = gate.decide(activity(photo(1)));
            assertTrue(held.isHold());
            assertEquals("MEDIA_UNCHECKED", held.getReasonCode());
            assertEquals(writesBefore, redisWrites.get(), "关着时不计数、不写去重");
        }
        assertEquals(0, requests.size());
        assertEquals(0, wechatCalls.get());
    }

    @Test
    void wechatMasterSwitchOffKeepsTodaysHold()
    {
        WxPayConfig off = mock(WxPayConfig.class);
        when(off.isSecCheckEnabled()).thenReturn(false);
        ReflectionTestUtils.setField(service, "wxConfig", off);
        assertEquals(PictureCheck.UNAVAILABLE, check(photo(1)));
        assertEquals(0, requests.size());
    }

    // ---------- 规则 5:不重复审 ----------

    @Test
    void laterSubmitMediaCheckOfTheSameRequestAndARetryCostNoNewCalls()
    {
        assertEquals(PictureCheck.PASS, check(photo(1), photo(2)));
        assertEquals(2, requests.size());

        // 同一请求后面的异步送检:按稳定身份复用结论,不再发出去,结论仍经 inbox 落地。
        service.submitMediaCheck(IWxContentSecurityService.BIZ_TYPE_ACTIVITY, 31L,
                photo(1) + "," + photo(2), "");
        assertEquals(2, requests.size());
        verify(inbox, times(2)).register(anyString(), eq(IWxContentSecurityService.BIZ_TYPE_ACTIVITY), eq(31L), anyString());
        verify(inbox, times(2)).process(anyString(), eq(false), any());

        // 重试(地址带了新的签名参数也一样):0 次新调用,也不占单人额度。
        Object personBefore = personCount();
        assertEquals(PictureCheck.PASS, check(photo(1) + "&retry=1", photo(2)));
        assertEquals(2, requests.size());
        assertEquals(personBefore, personCount());
    }

    @Test
    void dedupKeepsOnlyTheVerdictUnderAHashedIdentity()
    {
        check(photo(1));
        for (Map.Entry<String, Object> entry : redis.entrySet())
        {
            assertFalse(entry.getKey().contains(key(1)), "去重键里不能有对象 key 明文");
            if (entry.getKey().startsWith(FallbackContentChecker.DEDUP_KEY))
            {
                assertEquals("PASS", entry.getValue());
            }
        }
    }

    @Test
    void approvedPrivateUploadInThisVersionCountsAsChecked()
    {
        asset(11L, key(11), "APPROVED", 2);
        asset(12L, key(12), "REJECTED", 1);
        asset(13L, key(13), "HOLD", 0);
        assertEquals(PictureCheck.PASS, check("media-asset:11"));
        assertEquals(PictureCheck.PASS, check(photo(11)), "按对象 key 认出登记行,同样算已审");
        assertEquals(0, requests.size());
        assertEquals(PictureCheck.RISKY, check("media-asset:12"));
        assertEquals(0, requests.size());

        assertEquals(PictureCheck.PASS, check("media-asset:13"), "待审的上传图照常送审");
        assertEquals(1, requests.size());
        String sent = JSON.parseObject(requests.get(0).get("ServiceParameters")).getString("imageUrl");
        assertTrue(sent.endsWith("?Signature=asset"), "私有上传用服务端短签名抓取");

        // 评论等只走 submitMediaCheck 的写口:已审核通过的上传图同样不再发出去。
        service.submitMediaCheck(IWxContentSecurityService.BIZ_TYPE_COMMENT, 8L, "media-asset:11", "");
        assertEquals(1, requests.size());
    }

    @Test
    void anOlderVersionOfAnAssetIsNotTreatedAsChecked()
    {
        asset(14L, key(14), "APPROVED", 3);
        assertEquals(PictureCheck.UNAVAILABLE, check(key(14) + "#v=2"));
        assertEquals(PictureCheck.PASS, check(key(14) + "#v=3"));
        assertEquals(0, requests.size());
    }

    // ---------- 规则 6:并发、总时限、事务 ----------

    @Test
    void photosAreCheckedAtTheSameTimeWithASmallFixedLimit()
    {
        delayMillis = 300;
        long started = System.nanoTime();
        assertEquals(PictureCheck.PASS, check(photo(1), photo(2), photo(3), photo(4), photo(5), photo(6)));
        long tookMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        assertEquals(6, requests.size());
        assertTrue(maxInFlight.get() > 1, "同时审");
        assertTrue(maxInFlight.get() <= 3, "固定小并发,实际 " + maxInFlight.get());
        assertTrue(tookMillis < 6 * 300, "并行比逐张快,实际 " + tookMillis + "ms");
    }

    @Test
    void tenPublishesWithThreePhotosEachAtTheSameTimeAllPass() throws Exception
    {
        delayMillis = 500;
        java.util.concurrent.ExecutorService people = java.util.concurrent.Executors.newFixedThreadPool(10);
        try
        {
            List<java.util.concurrent.Future<PictureCheck>> publishes = new ArrayList<>();
            java.util.concurrent.CountDownLatch go = new java.util.concurrent.CountDownLatch(1);
            for (int p = 0; p < 10; p++)
            {
                int base = p * 3 + 1;
                publishes.add(people.submit(() -> {
                    go.await();
                    return service.checkPicturesWithoutWechat(MEMBER + base, List.of(photo(base), photo(base + 1),
                            photo(base + 2)), "");
                }));
            }
            long started = System.nanoTime();
            go.countDown();
            for (java.util.concurrent.Future<PictureCheck> publish : publishes)
            {
                assertEquals(PictureCheck.PASS, publish.get(10, TimeUnit.SECONDS), "没有一个被留给人工");
            }
            long tookMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
            assertEquals(30, requests.size());
            assertTrue(maxInFlight.get() <= 16, "全服务器池子默认 16,实际 " + maxInFlight.get());
            assertTrue(tookMillis < 6000, "远在总时限内,实际 " + tookMillis + "ms");
        }
        finally
        {
            people.shutdownNow();
        }
    }

    @Test
    void aProviderThatNeverAnswersReturnsEveryPublishAfterAboutSixSecondsAndTheNextOneStillWorks() throws Exception
    {
        hang = true;
        properties.setReadTimeoutMillis(20000); // 单次读超时比总时限长:只能靠「不超过剩余时间」收住
        java.util.concurrent.ExecutorService people = java.util.concurrent.Executors.newFixedThreadPool(10);
        try
        {
            List<java.util.concurrent.Future<Long>> publishes = new ArrayList<>();
            for (int p = 0; p < 10; p++)
            {
                int base = p * 3 + 1;
                publishes.add(people.submit(() -> {
                    long started = System.nanoTime();
                    assertEquals(PictureCheck.UNAVAILABLE, service.checkPicturesWithoutWechat(MEMBER + base,
                            List.of(photo(base), photo(base + 1), photo(base + 2)), ""));
                    return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
                }));
            }
            for (java.util.concurrent.Future<Long> publish : publishes)
            {
                long took = publish.get(15, TimeUnit.SECONDS);
                assertTrue(took >= 5500 && took < 7500, "约 6 秒返回,实际 " + took + "ms");
            }
        }
        finally
        {
            people.shutdownNow();
        }
        hang = false;
        long started = System.nanoTime();
        assertEquals(PictureCheck.PASS, check(photo(40), photo(41), photo(42)), "线程已还回,下一次发布照常");
        assertTrue(TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started) < 3000);
    }

    @Test
    void whatIsNotAnsweredWithinTheTotalLimitCountsAsNoAnswer()
    {
        properties.setImageBatchTimeoutMillis(400);
        properties.setReadTimeoutMillis(1400);
        delayMillis = 1000;
        long started = System.nanoTime();
        assertEquals(PictureCheck.UNAVAILABLE, check(photo(1), photo(2)));
        long tookMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        assertTrue(tookMillis < 900, "总时限到就返回,实际 " + tookMillis + "ms");
    }

    @Test
    void defaultTotalLimitIsAboutSixSecondsForNinePhotos()
    {
        FallbackContentCheckProperties defaults = new FallbackContentCheckProperties();
        assertEquals(6000, defaults.getImageBatchTimeoutMillis());
        assertEquals(3, defaults.getImageConcurrency());
        assertEquals(16, defaults.getImageServerConcurrency());
        assertEquals(100, defaults.getPersonDailyImageLimit());
        assertEquals(9, FallbackContentChecker.MAX_PICTURES);
        String[] ten = new String[10];
        for (int i = 0; i < 10; i++) ten[i] = photo(i + 1);
        assertEquals(PictureCheck.UNAVAILABLE, check(ten), "超过 9 张不审,留给人工");
        assertEquals(0, requests.size());
    }

    @Test
    void neverCalledWhileADatabaseTransactionIsOpen()
    {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        assertEquals(PictureCheck.UNAVAILABLE, check(photo(1)));
        assertEquals(0, requests.size());
    }

    // ---------- 规则 7:只拉本站图,地址由服务端生成 ----------

    @Test
    void onlyAddressesTheServerAcceptsAreFetchedAndTheFetchUrlIsMadeByTheServer()
    {
        String[] foreign = {
                "https://evil.example/upload/0123456789abcdef0123456789abcdef.jpg",
                "https://" + HOST + ":8443/upload/0123456789abcdef0123456789abcdef.jpg",
                "https://user@" + HOST + "/upload/0123456789abcdef0123456789abcdef.jpg",
                "https://" + HOST + "/upload/0123456789abcdef0123456789abcdef.jpg#x",
                "https://" + HOST + "/private/0123456789abcdef0123456789abcdef.jpg",
                "https://" + HOST + "/upload/0123456789abcdef0123456789abcdef.mp4",
                "ftp://" + HOST + "/upload/0123456789abcdef0123456789abcdef.jpg",
                "http://127.0.0.1/upload/0123456789abcdef0123456789abcdef.jpg",
                "media-asset:999" };
        for (String address : foreign)
        {
            assertEquals(PictureCheck.UNAVAILABLE, check(photo(1), address), address);
        }
        assertEquals(0, requests.size());

        assertEquals(PictureCheck.PASS, check(photo(1) + "&Signature=client&callback=https://evil.example/"));
        String sent = JSON.parseObject(requests.get(0).get("ServiceParameters")).getString("imageUrl");
        assertEquals("https://" + HOST + "/" + key(1) + "?Signature=server", sent);
    }

    @Test
    void laterSubmitDoesNotLetTheProviderFetchAForeignAddressEither()
    {
        assertNull(service.submitMediaCheckOne(IWxContentSecurityService.BIZ_TYPE_TOPIC, 9L,
                "https://evil.example/x.jpg", "https://evil.example/x.jpg", ""));
        assertEquals(0, requests.size());
        verify(inbox, never()).register(anyString(), anyInt(), anyLong(), anyString());
    }

    // ---------- 规则 9:单人当日额度 ----------

    @Test
    void onePersonCannotUseUpTheDailyMaximumForEverybody()
    {
        properties.setPersonDailyImageLimit(3);
        assertEquals(PictureCheck.PASS, check(photo(1), photo(2), photo(3)));
        assertEquals(PictureCheck.UNAVAILABLE, check(photo(4)), "超过个人额度 = 留给人工");
        assertEquals(3, requests.size());
        assertEquals(PictureCheck.PASS, check(photo(1)), "已审过的图不占额度");
        assertEquals(PictureCheck.PASS,
                service.checkPicturesWithoutWechat(MEMBER + 1, List.of(photo(4)), ""), "别人不受影响");
        assertEquals(4, requests.size());
        assertEquals(PictureCheck.UNAVAILABLE,
                service.checkPicturesWithoutWechat(null, List.of(photo(5)), ""), "不知道是谁 = 不审");
    }

    @Test
    void globalDailyMaximumStillApplies()
    {
        properties.setDailyLimit(2);
        assertEquals(PictureCheck.UNAVAILABLE, check(photo(1), photo(2), photo(3)));
        assertEquals(2, requests.size());
    }

    // ---------- helpers ----------

    private void setUpSwitches()
    {
        properties.setEnabled(true);
        properties.setImagesEnabled(true);
        properties.setEndpoint("127.0.0.1:" + server.getAddress().getPort());
        properties.setDeploymentRegion("CN");
    }

    private PictureCheck check(String... pictures)
    {
        return service.checkPicturesWithoutWechat(MEMBER, List.of(pictures), "");
    }

    private PublishSafetyRequest activity(String... pictures)
    {
        PublishSafetyRequest req = new PublishSafetyRequest();
        req.setContentType(com.chengyinhub.business.domain.AuditTask.BIZ_ACTIVITY);
        req.setContentId(31L);
        req.setMemberId(MEMBER);
        req.setOpenid("");
        req.setMediaUrls(new ArrayList<>(List.of(pictures)));
        req.setReviewMode(PublishSafetyRequest.ReviewMode.POST_REVIEW.name());
        return req;
    }

    private Object personCount()
    {
        for (Map.Entry<String, Object> entry : redis.entrySet())
        {
            if (entry.getKey().startsWith(FallbackContentChecker.PERSON_IMAGES_KEY)) return entry.getValue();
        }
        return null;
    }

    private void asset(Long id, String objectKey, String state, int version)
    {
        Map<String, Object> row = new HashMap<>();
        row.put("id", id);
        row.put("objectKey", objectKey);
        row.put("mediaType", "IMAGE");
        row.put("reviewState", state);
        row.put("version", version);
        assets.put("media-asset:" + id, row);
        assets.put(objectKey, row);
    }

    private String objectKeyOf(Long id)
    {
        return String.valueOf(assets.get("media-asset:" + id).get("objectKey"));
    }

    static String key(int n)
    {
        return "upload/" + String.format("%032x", n) + ".jpg";
    }

    static String photo(int n)
    {
        return "https://" + HOST + "/" + key(n) + "?Expires=1&OSSAccessKeyId=k&Signature=client" + n;
    }
}
