package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.service.IClubParticipationGuard;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.contentcheck.FallbackCheckerFixture;
import com.chengyinhub.business.service.contentcheck.FallbackContentCheckProperties;
import com.chengyinhub.business.service.contentcheck.FallbackContentChecker;
import com.chengyinhub.common.config.WxPayConfig;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.sun.net.httpserver.HttpServer;

/**
 * 聊天图片第二通道:真 ImServiceImpl.send(经 Spring 事务拦截器,提交/afterCommit 语义是真的)
 * + 真 WxContentSecurityServiceImpl(只把对微信的 HTTP 换成本地应答)+ 真 FallbackContentChecker 打本机假服务商。
 * 每条都数微信与服务商的调用次数。Mapper 与 inbox 是 mock;真库上的消息行/未读/重试见
 * ImChatImageFallbackMysqlIntegrationTest。
 */
class ImChatImageFallbackTest
{
    private static final String OWN = "https://bucket.oss.fixture.invalid/upload/0123456789abcdef0123456789abcdef.jpg";
    private static final String PHOTO = OWN + "?Expires=1&OSSAccessKeyId=k&Signature=s";
    private static final String BUSY = "内容审核服务繁忙，请稍后重试";
    private static final String KEY = "chat_photo_0000000001";

    private HttpServer server;
    private final List<Map<String, String>> providerRequests = new CopyOnWriteArrayList<>();
    private volatile String riskLevel = "none";
    private volatile int providerStatus = 200;
    private volatile String wechatAnswer = "{\"errcode\":0,\"trace_id\":\"wx-trace-1\"}";
    private final AtomicInteger wechatCalls = new AtomicInteger();
    private final Map<String, Object> redis = new ConcurrentHashMap<>();
    private final List<String> events = new CopyOnWriteArrayList<>();

    private FallbackContentCheckProperties properties;
    private WxPayConfig wxConfig;
    private WxContentSecurityServiceImpl security;
    private IWxContentCallbackInboxService inbox;
    private ImConversationMapper conversations;
    private ImConversationMemberMapper members;
    private ImMessageMapper messages;
    private ImBlockMapper blocks;
    private IUmsMemberService umsMembers;
    private IClubParticipationGuard clubGuard;
    private IImService im;
    private ImServiceImpl target;
    private final AtomicReference<ImMessage> stored = new AtomicReference<>();
    private String openid;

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
            providerRequests.add(form);
            events.add("provider");
            byte[] bytes = riskAnswer(riskLevel).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(providerStatus, bytes.length);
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
        when(redisCache.incrementWithinWindow(anyString(), anyInt(), any(TimeUnit.class))).thenAnswer(call ->
                (Long) redis.merge(call.getArgument(0), 1L, (a, b) -> (Long) a + (Long) b));
        when(redisCache.getCacheObject("wx:mini:access_token")).thenReturn("cached-token");
        FallbackContentChecker checker = FallbackCheckerFixture.create(properties, redisCache);

        inbox = mock(IWxContentCallbackInboxService.class);
        when(inbox.register(anyString(), anyInt(), anyLong(), anyString())).thenAnswer(call -> {
            events.add("register");
            return true;
        });
        when(inbox.isRegistered(anyString())).thenReturn(true);
        when(inbox.process(anyString(), anyBoolean(), any())).thenAnswer(call -> {
            events.add("apply:" + call.getArgument(1));
            return true;
        });

        security = new FakeWechatContentSecurity(() -> {
            wechatCalls.incrementAndGet();
            events.add("wechat");
            return wechatAnswer;
        });
        wxConfig = mock(WxPayConfig.class);
        when(wxConfig.isSecCheckEnabled()).thenReturn(true);
        when(wxConfig.getMiniAppId()).thenReturn("appid");
        when(wxConfig.getMiniSecret()).thenReturn("secret");
        ReflectionTestUtils.setField(security, "wxConfig", wxConfig);
        ReflectionTestUtils.setField(security, "redisCache", redisCache);
        ReflectionTestUtils.setField(security, "callbackInboxService", inbox);
        ReflectionTestUtils.setField(security, "fallbackChecker", checker);
        security.ownPhotoAddress = url -> url.startsWith("https://bucket.oss.fixture.invalid/");

        conversations = mock(ImConversationMapper.class);
        members = mock(ImConversationMemberMapper.class);
        messages = mock(ImMessageMapper.class);
        blocks = mock(ImBlockMapper.class);
        umsMembers = mock(IUmsMemberService.class);
        clubGuard = mock(IClubParticipationGuard.class);
        ImConversation single = new ImConversation();
        single.setId(100L);
        single.setType(1);
        single.setStatus(0);
        when(conversations.selectImConversationById(100L)).thenReturn(single);
        when(conversations.selectImConversationByIdForUpdate(100L)).thenReturn(single);
        when(members.selectByConvAndMember(100L, 1L)).thenReturn(member(1L));
        when(members.selectByConvAndMemberForUpdate(100L, 1L)).thenReturn(member(1L));
        when(members.selectByConversation(100L)).thenReturn(Arrays.asList(member(1L), member(2L)));
        when(messages.insertImMessage(any())).thenAnswer(call -> {
            ImMessage msg = call.getArgument(0);
            msg.setId(500L);
            stored.set(msg);
            events.add("insert");
            return 1;
        });
        when(messages.selectByClientMessageIdForUpdate(eq(100L), eq(1L), anyString())).thenAnswer(call -> stored.get());
        openid = null;
        when(umsMembers.selectUmsMemberById(1L)).thenAnswer(call -> {
            UmsMember m = new UmsMember();
            m.setId(1L);
            m.setWxOpenId(openid);
            return m;
        });

        target = new ImServiceImpl();

        // #445:私信规则闸(开关默认关);这里只测 IM 主路径,用替身

        org.springframework.test.util.ReflectionTestUtils.setField(target, "sendPolicy",

                org.mockito.Mockito.mock(com.chengyinhub.business.service.IImSendPolicyService.class));
        ReflectionTestUtils.setField(target, "conversationMapper", conversations);
        ReflectionTestUtils.setField(target, "memberMapper", members);
        ReflectionTestUtils.setField(target, "messageMapper", messages);
        ReflectionTestUtils.setField(target, "blockMapper", blocks);
        ReflectionTestUtils.setField(target, "umsMemberService", umsMembers);
        ReflectionTestUtils.setField(target, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(target, "wxContentCallbackInboxService", inbox);
        ReflectionTestUtils.setField(target, "clubParticipationGuard", clubGuard);
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.addAdvice(new TransactionInterceptor(new RecordingTransactions(events),
                new AnnotationTransactionAttributeSource()));
        im = (IImService) proxy.getProxy();
    }

    @AfterEach
    void tearDown()
    {
        server.stop(0);
    }

    // ===== 规则 3:结论 =====

    @Test
    void memberWithoutOpenidSendsAPhotoThatIsApprovedThroughTheCallbackPathAfterCommit()
    {
        ImMessage sent = im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY);

        assertNotNull(sent);
        assertEquals(0, wechatCalls.get(), "no openid: WeChat is not called");
        assertEquals(1, providerRequests.size());
        assertEquals("ImageModeration", providerRequests.get(0).get("Action"));
        assertEquals(PHOTO, JSON.parseObject(providerRequests.get(0).get("ServiceParameters")).getString("imageUrl"));
        ImMessage row = stored.get();
        assertTrue(row.getTraceId().startsWith("fallback-media:"));
        assertEquals(0, row.getCheckStatus(), "stored like a WeChat-pending photo; the callback path approves it");
        verify(inbox).register(row.getTraceId(), IWxContentSecurityService.BIZ_TYPE_IM_MESSAGE, 500L, PHOTO);
        verify(inbox).process(eq(row.getTraceId()), eq(false), any());
        assertEquals(List.of("provider", "insert", "register", "commit", "apply:false"), events,
                "verdict is applied only after the message and inbox row are committed");
        verify(members, never()).addUnread(anyLong(), anyLong(), anyInt());
    }

    @Test
    void wechat61010And40003UseTheSecondChecker()
    {
        openid = "o-mini-openid";
        for (int code : new int[] { 61010, 40003 })
        {
            stored.set(null);
            wechatAnswer = "{\"errcode\":" + code + ",\"errmsg\":\"x\"}";
            im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, "chat_photo_wx_" + code + "_0001");
            assertTrue(stored.get().getTraceId().startsWith("fallback-media:"));
        }
        assertEquals(2, wechatCalls.get());
        assertEquals(2, providerRequests.size());
    }

    @Test
    void violationAndReviewAreStoredBlockedThroughTheCallbackPathAndTheSenderGetsTheViolationText()
    {
        for (String level : new String[] { "high", "medium" })
        {
            stored.set(null);
            events.clear();
            riskLevel = level;
            ServiceException error = assertThrows(ServiceException.class,
                    () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, "chat_photo_" + level + "_00001"));
            assertEquals(FallbackContentChecker.VIOLATION_MESSAGE, error.getMessage());
            assertEquals(List.of("provider", "insert", "register", "commit", "apply:true"), events,
                    "the row is committed (not rolled back) and then blocked by the same path as a WeChat risky callback");
        }
        verify(members, never()).addUnread(anyLong(), anyLong(), anyInt());
        verify(members, never()).addUnreadForActiveMember(anyLong(), anyLong(), anyInt());
    }

    @Test
    void noAnswerFromTheProviderIsRefusedWithTodaysTextAndNothingIsStored()
    {
        providerStatus = 500;
        ServiceException error = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY));
        assertEquals(BUSY, error.getMessage());
        assertEquals(2, providerRequests.size(), "one retry on 5xx, as in #480");
        verify(messages, never()).insertImMessage(any());
        verify(inbox, never()).register(anyString(), anyInt(), anyLong(), anyString());
        assertTrue(events.contains("rollback"));

        providerStatus = 200;
        im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY);
        assertNotNull(stored.get(), "the person can simply try again with the same clientMessageId");
    }

    @Test
    void dailyMaximumIsRefusedWithTodaysTextAndNothingIsStored()
    {
        properties.setDailyLimit(1);
        im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY);
        stored.set(null);
        ServiceException error = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, "chat_photo_0000000002"));
        assertEquals(BUSY, error.getMessage());
        assertEquals(1, providerRequests.size());
        assertEquals(null, stored.get());
    }

    // ===== 规则 1:开关关 / 不可用 = 与今天完全一样 =====

    @Test
    void switchesOffKeepTodaysTextNoRowsAndTheSameNumberOfOutsideCalls()
    {
        Runnable[] offs = {
            () -> properties.setEnabled(false),
            () -> properties.setImagesEnabled(false),
            () -> properties.setAllowedRegions(List.of("US")),
            () -> properties.setEndpoint(""),
            () -> when(wxConfig.isSecCheckEnabled()).thenReturn(false),
        };
        for (Runnable off : offs)
        {
            properties.setEnabled(true);
            properties.setImagesEnabled(true);
            properties.setAllowedRegions(List.of("CN"));
            properties.setEndpoint("127.0.0.1:" + server.getAddress().getPort());
            when(wxConfig.isSecCheckEnabled()).thenReturn(true);
            off.run();
            assertTodaysRefusal(null, 0);
            assertTodaysRefusal("o-mini-openid", 61010);
            assertTodaysRefusal("o-mini-openid", 40003);
        }
        assertEquals(0, providerRequests.size());
    }

    @Test
    void otherWechatFailuresNeverGoAroundWechat()
    {
        openid = "o-mini-openid";
        for (String answer : new String[] { "{\"errcode\":45009,\"errmsg\":\"limit\"}", "{\"errcode\":-1}", "not json" })
        {
            wechatAnswer = answer;
            int before = wechatCalls.get();
            ServiceException error = assertThrows(ServiceException.class,
                    () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));
            assertEquals(BUSY, error.getMessage());
            assertEquals(before + 1, wechatCalls.get());
        }
        assertEquals(0, providerRequests.size());
        verify(messages, never()).insertImMessage(any());
    }

    @Test
    void outsideASendTransactionTheSecondCheckerIsNotUsed()
    {
        ServiceException error = assertThrows(ServiceException.class,
                () -> target.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));
        assertEquals(BUSY, error.getMessage());
        assertEquals(0, providerRequests.size());
    }

    // ===== 规则 2:微信能审的人照旧 =====

    @Test
    void peopleWechatCanCheckKeepThePendingWechatPath()
    {
        openid = "o-mini-openid";
        im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY);
        assertEquals("wx-trace-1", stored.get().getTraceId());
        assertEquals(0, stored.get().getCheckStatus());
        assertEquals(1, wechatCalls.get());
        assertEquals(0, providerRequests.size());
        verify(inbox).register("wx-trace-1", IWxContentSecurityService.BIZ_TYPE_IM_MESSAGE, 500L, PHOTO);
        verify(inbox, never()).process(anyString(), anyBoolean(), any());
    }

    // ===== 规则 5:同一 clientMessageId 重试 =====

    @Test
    void retryWithTheSameClientMessageIdDoesNotCheckOrStoreAgain()
    {
        ImMessage first = im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY);
        ImMessage retry = im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY);
        assertEquals(first.getId(), retry.getId());
        assertEquals(1, providerRequests.size());
        verify(messages).insertImMessage(any());
        verify(inbox).process(anyString(), eq(false), any());
    }

    @Test
    void retryOfABlockedPhotoGetsTheExistingRefusalWithoutASecondCheck()
    {
        riskLevel = "high";
        assertThrows(ServiceException.class, () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY));
        stored.get().setStatus(ImMessage.STATUS_BLOCKED); // 真库上由 applyMediaCheckResult 写,见 MySQL IT
        ServiceException retry = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, KEY));
        assertEquals("该消息未通过审核", retry.getMessage());
        assertEquals(1, providerRequests.size());
    }

    // ===== 规则 6:不许写的人不触发外部调用 =====

    @Test
    void peopleWhoMayNotWriteHereNeverTriggerAnOutsideCall()
    {
        when(blocks.existsBetween(0L, 1L)).thenReturn(1);
        assertThrows(ServiceException.class, () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));
        when(blocks.existsBetween(0L, 1L)).thenReturn(0);

        when(blocks.existsBetween(1L, 2L)).thenReturn(1);
        ServiceException blocked = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));
        assertEquals("对方暂不可联系", blocked.getMessage());
        when(blocks.existsBetween(1L, 2L)).thenReturn(0);

        when(members.selectByConvAndMember(100L, 1L)).thenReturn(null);
        assertThrows(ServiceException.class, () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));
        when(members.selectByConvAndMember(100L, 1L)).thenReturn(member(1L));

        ImConversationMember left = member(1L);
        left.setDeleted(1);
        when(members.selectByConvAndMemberForUpdate(100L, 1L)).thenReturn(left);
        assertThrows(ServiceException.class, () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));
        when(members.selectByConvAndMemberForUpdate(100L, 1L)).thenReturn(member(1L));

        ImConversation club = new ImConversation();
        club.setId(100L);
        club.setType(ImConversation.TYPE_GROUP);
        club.setStatus(0);
        club.setBizKey("club_9");
        when(conversations.selectImConversationById(100L)).thenReturn(club);
        when(conversations.selectImConversationByIdForUpdate(100L)).thenReturn(club);
        doThrow(new ServiceException("你已被俱乐部限制参与", 403)).when(clubGuard).requireAllowed(9L, 1L);
        assertThrows(ServiceException.class, () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));

        assertEquals(0, providerRequests.size());
        assertEquals(0, wechatCalls.get());
        verify(messages, never()).insertImMessage(any());
    }

    // ===== 规则 7:只拉本站上传链的聊天图 =====

    @Test
    void onlyOwnUploadedChatPhotosAreHandedToTheProvider()
    {
        String[] refused = {
            "https://evil.fixture.invalid/upload/0123456789abcdef0123456789abcdef.jpg",
            "https://bucket.oss.fixture.invalid/upload/0123456789abcdef0123456789abcdef.svg",
            "https://bucket.oss.fixture.invalid/upload/merchant-aftercare-evidence/0123456789abcdef0123456789abcdef.jpg",
            "https://bucket.oss.fixture.invalid/upload/../internal/0123456789abcdef0123456789abcdef.jpg",
            "https://bucket.oss.fixture.invalid:8443/upload/0123456789abcdef0123456789abcdef.jpg",
            "https://user@bucket.oss.fixture.invalid/upload/0123456789abcdef0123456789abcdef.jpg",
            "https://bucket.oss.fixture.invalid/upload/0123456789abcdef0123456789abcdef.jpg#x",
            "/profile/upload/2026/12/22/photo.jpg",
            "http://127.0.0.1/upload/0123456789abcdef0123456789abcdef.jpg",
            "file:///etc/passwd",
            "media-asset:12",
        };
        for (String url : refused)
        {
            ServiceException error = assertThrows(ServiceException.class,
                    () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, url, null), url);
            assertEquals(BUSY, error.getMessage());
        }
        assertEquals(0, providerRequests.size());
        verify(messages, never()).insertImMessage(any());
        assertFalse(security.isOwnChatImageAddress(null));
        assertTrue(security.isOwnChatImageAddress(PHOTO));
    }

    // ===== helpers =====

    private void assertTodaysRefusal(String who, int wechatCode)
    {
        openid = who;
        wechatAnswer = "{\"errcode\":" + wechatCode + ",\"errmsg\":\"x\"}";
        int wechatBefore = wechatCalls.get();
        ServiceException error = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null));
        assertEquals(BUSY, error.getMessage());
        int expectedWechat = who == null || !wxConfig.isSecCheckEnabled() ? 0 : 1;
        assertEquals(wechatBefore + expectedWechat, wechatCalls.get(), "same WeChat calls as before the change");
        verify(messages, never()).insertImMessage(any());
        verify(inbox, never()).register(anyString(), anyInt(), anyLong(), anyString());
        verify(inbox, never()).process(anyString(), anyBoolean(), any());
    }

    private static ImConversationMember member(long memberId)
    {
        ImConversationMember m = new ImConversationMember();
        m.setConversationId(100L);
        m.setMemberId(memberId);
        return m;
    }

    static String riskAnswer(String level)
    {
        return "{\"Code\":200,\"Message\":\"OK\",\"RequestId\":\"r\",\"Data\":{\"RiskLevel\":\"" + level
                + "\",\"Result\":[{\"Label\":\"" + ("none".equals(level) ? "nonLabel" : "test_label")
                + "\",\"Confidence\":90.0}]}}";
    }

    /** 不连库的事务管理器:提交/回滚/afterCommit 走 Spring 真流程,只把动作记进事件表。 */
    static final class RecordingTransactions extends AbstractPlatformTransactionManager
    {
        private static final long serialVersionUID = 1L;
        private final transient List<String> events;

        RecordingTransactions(List<String> events)
        {
            this.events = events;
        }

        @Override
        protected Object doGetTransaction()
        {
            return new Object();
        }

        @Override
        protected void doBegin(Object transaction, TransactionDefinition definition)
        {
        }

        @Override
        protected void doCommit(DefaultTransactionStatus status)
        {
            events.add("commit");
        }

        @Override
        protected void doRollback(DefaultTransactionStatus status)
        {
            events.add("rollback");
        }
    }
}
