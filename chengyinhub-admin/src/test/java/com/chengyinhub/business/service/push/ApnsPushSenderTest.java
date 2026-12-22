package com.chengyinhub.business.service.push;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 发送任务对每种苹果回答的处理,经本机假 APNs(HTTP/2 + TLS)。数据库用 mock;并发领取/幂等/回滚见 MySQL IT。 */
class ApnsPushSenderTest
{
    static final String BUNDLE = "com.example.app";
    static final String SECRET_TEXT = "这句聊天正文绝不能出现";
    static KeyPair keys;
    static FakeApnsServer server;
    static Path keyFile;

    AppPushOutboxMapper outbox;
    AppDevicePushTokenMapper tokens;
    PushOutboxService prefs;
    ApnsPushSender sender;
    ListAppender<ILoggingEvent> logs;
    final Clock clock = Clock.fixed(Instant.parse("2026-12-22T10:00:00.500Z"), ZoneOffset.UTC);
    final List<String> allTokens = new ArrayList<>();

    @BeforeAll
    static void startServer() throws Exception
    {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        keys = g.generateKeyPair();
        server = new FakeApnsServer(keys.getPublic());
        keyFile = Files.createTempFile("apns-test", ".p8");
        Files.writeString(keyFile, Base64.getMimeEncoder().encodeToString(keys.getPrivate().getEncoded()),
                StandardCharsets.US_ASCII);
    }

    @AfterAll
    static void stopServer() throws Exception
    {
        server.close();
    }

    @BeforeEach
    void setUp() throws Exception
    {
        server.seen.clear();
        outbox = mock(AppPushOutboxMapper.class);
        tokens = mock(AppDevicePushTokenMapper.class);
        prefs = mock(PushOutboxService.class);
        when(prefs.enabled()).thenReturn(true);
        when(prefs.allows(anyLong(), anyString())).thenReturn(true);
        when(outbox.selectClaimable(anyInt())).thenReturn(List.of(1L));
        when(outbox.finish(anyLong(), anyString(), anyString(), any(), anyString())).thenReturn(1);
        when(outbox.retryLater(anyLong(), anyString(), anyLong(), any(), anyString())).thenReturn(1);
        sender = build(settings(keyFile.toString()));
        Logger push = (Logger) LoggerFactory.getLogger("com.chengyinhub.business.service.push");
        logs = new ListAppender<>();
        logs.start();
        push.addAppender(logs);
    }

    @AfterEach
    void noSecretsInLogs()
    {
        sender.shutdown();
        ((Logger) LoggerFactory.getLogger("com.chengyinhub.business.service.push")).detachAppender(logs);
        for (ILoggingEvent e : logs.list)
        {
            String line = e.getFormattedMessage();
            for (String t : allTokens) assertFalse(line.contains(t), "设备令牌进了日志: " + line);
            assertFalse(line.contains(SECRET_TEXT), "聊天正文进了日志");
            assertFalse(line.contains("bearer"), "provider token 进了日志");
        }
    }

    ApnsSettings settings(String key)
    {
        return new ApnsSettings(key, "KEYID00001", "TEAMID0001", BUNDLE + ", com.example.other2",
                server.baseUrl() + "/prod", server.baseUrl() + "/sandbox");
    }

    ApnsPushSender build(ApnsSettings settings) throws Exception
    {
        ApnsPushSender s = new ApnsPushSender();
        ReflectionTestUtils.setField(s, "outbox", outbox);
        ReflectionTestUtils.setField(s, "tokens", tokens);
        ReflectionTestUtils.setField(s, "service", prefs);
        ReflectionTestUtils.setField(s, "settings", settings);
        s.setTransactionManager(mock(PlatformTransactionManager.class));
        s.use(new ApnsClient(server.trustingClient(), Duration.ofSeconds(1)), clock);
        return s;
    }

    AppDevicePushToken token(long id, char kind, String env, String bundle)
    {
        AppDevicePushToken t = new AppDevicePushToken();
        t.setId(id);
        t.setMemberId(9L);
        t.setToken(kind + Long.toHexString(id).repeat(63).substring(0, 63));
        t.setEnvironment(env);
        t.setBundleId(bundle);
        t.setStatus("ACTIVE");
        allTokens.add(t.getToken());
        return t;
    }

    AppPushOutbox row(String type, int attempts, String sent)
    {
        AppPushOutbox r = new AppPushOutbox();
        r.setId(1L);
        r.setMemberId(9L);
        r.setPushType(type);
        r.setAttempts(attempts);
        r.setSentTokenIds(sent);
        r.setExpiresInSeconds(600L);
        if (PushOutboxService.TYPE_CHAT.equals(type))
        {
            r.setKind(PushOutboxService.KIND_IM_MESSAGE);
            r.setTitle("");
            r.setBody("小王" + ChatPushPlanner.SUFFIX);
            r.setPage("subpackageB/pages/im/chat/index?conversationId=55");
            r.setConversationId(55L);
            r.setMessageId(77L);
            r.setCollapseId("im-55");
        }
        else
        {
            r.setKind(PushOutboxService.KIND_REFUND);
            r.setTitle("退款已处理");
            r.setBody("退款 ¥12.50 已退回，到账时间以支付渠道通知为准。");
            r.setPage(PushOutboxService.ORDER_PAGE);
        }
        when(outbox.selectClaimed(anyString())).thenReturn(List.of(r));
        return r;
    }

    void tokensOf(AppDevicePushToken... list)
    {
        when(tokens.selectActiveByMember(9L)).thenReturn(List.of(list));
    }

    @Test
    void productionAndSandboxTokensGoToTheirOwnHostWithStoredBundleAsTopic()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        AppDevicePushToken prod = token(1, 'a', "PRODUCTION", BUNDLE);
        AppDevicePushToken sandbox = token(2, 'a', "SANDBOX", "com.example.other2");
        tokensOf(prod, sandbox);

        ApnsPushSender.RunResult r = sender.runOnce();

        assertEquals("RAN", r.status());
        assertEquals(1, r.sent());
        assertEquals(2, server.seen.size());
        FakeApnsServer.Seen p = server.seen.stream().filter(s -> s.token().equals(prod.getToken())).findFirst().orElseThrow();
        FakeApnsServer.Seen s = server.seen.stream().filter(x -> x.token().equals(sandbox.getToken())).findFirst().orElseThrow();
        assertTrue(p.path().startsWith("/prod/3/device/"));
        assertTrue(s.path().startsWith("/sandbox/3/device/"));
        assertEquals(BUNDLE, p.headers().get("apns-topic"));
        assertEquals("com.example.other2", s.headers().get("apns-topic"));
        assertTrue(p.jwtValid() && s.jwtValid());
        assertEquals("HTTP/2.0", p.protocol());
        assertEquals(String.valueOf(clock.instant().getEpochSecond() + 600), p.headers().get("apns-expiration"));
        JSONObject payload = JSON.parseObject(p.body());
        assertEquals("退款已处理", payload.getJSONObject("aps").getJSONObject("alert").getString("title"));
        assertEquals(PushOutboxService.ORDER_PAGE, payload.getString("page"));
        assertNull(payload.getJSONObject("aps").get("category"));
        verify(outbox).finish(eq(1L), anyString(), eq("SENT"), isNull(), eq("s1,s2"));
    }

    @Test
    void bundleNotOnTheListIsNeverSent()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        tokensOf(token(3, 'a', "PRODUCTION", "com.not.listed"));
        sender.runOnce();
        assertTrue(server.seen.isEmpty());
        verify(outbox).finish(eq(1L), anyString(), eq("SKIPPED"), eq("NO_TOKEN"), eq(""));
    }

    @Test
    void goneTokenIsDeactivatedOnlyUpToApplesTimestamp()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        AppDevicePushToken gone = token(4, 'b', "PRODUCTION", BUNDLE);
        tokensOf(gone);
        sender.runOnce();
        String expected = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneOffset.UTC)
                .format(Instant.ofEpochMilli(FakeApnsServer.GONE_TIMESTAMP_MS));
        verify(tokens).deactivateIfNotRenewed(4L, gone.getToken(), expected);
        verify(outbox).finish(eq(1L), anyString(), eq("FAILED"), eq("Unregistered"), eq("x4"));
    }

    @Test
    void badDeviceTokenAndWrongTopicAreDeactivatedUpToSendTime()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        AppDevicePushToken bad = token(5, 'c', "PRODUCTION", BUNDLE);
        AppDevicePushToken topic = token(6, 'd', "SANDBOX", BUNDLE);
        tokensOf(bad, topic);
        sender.runOnce();
        verify(tokens).deactivateIfNotRenewed(5L, bad.getToken(), "2026-12-22 10:00:00");
        verify(tokens).deactivateIfNotRenewed(6L, topic.getToken(), "2026-12-22 10:00:00");
        verify(outbox).finish(eq(1L), anyString(), eq("FAILED"), eq("DeviceTokenNotForTopic"), eq("x5,x6"));
    }

    @Test
    void throttledIsRetriedWithBackoff()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        tokensOf(token(7, 'e', "PRODUCTION", BUNDLE));
        sender.runOnce();
        verify(outbox).retryLater(eq(1L), anyString(), eq(30L), eq("TooManyRequests"), eq(""));
        verify(tokens, never()).deactivateIfNotRenewed(anyLong(), anyString(), anyString());
    }

    @Test
    void serverErrorBacksOffLongerEachAttemptAndStopsAtTheLimit()
    {
        row(PushOutboxService.TYPE_ORDER, 3, "");
        tokensOf(token(8, 'f', "PRODUCTION", BUNDLE));
        sender.runOnce();
        verify(outbox).retryLater(eq(1L), anyString(), eq(120L), eq("InternalServerError"), eq(""));

        row(PushOutboxService.TYPE_ORDER, ApnsPushSender.MAX_ATTEMPTS, "");
        sender.runOnce();
        verify(outbox).finish(eq(1L), anyString(), eq("FAILED"), eq("RETRY_EXHAUSTED"), eq(""));
    }

    @Test
    void timeoutIsRetried()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        tokensOf(token(9, '9', "PRODUCTION", BUNDLE));
        sender.runOnce();
        verify(outbox).retryLater(eq(1L), anyString(), eq(30L), eq("TIMEOUT"), eq(""));
    }

    @Test
    void connectionLossIsRetried() throws Exception
    {
        try (FakeApnsServer.DroppingServer dropping = new FakeApnsServer.DroppingServer())
        {
            sender = build(new ApnsSettings(keyFile.toString(), "KEYID00001", "TEAMID0001", BUNDLE,
                    dropping.baseUrl(), dropping.baseUrl()));
            row(PushOutboxService.TYPE_ORDER, 1, "");
            tokensOf(token(10, 'a', "PRODUCTION", BUNDLE));
            sender.runOnce();
            verify(outbox).retryLater(eq(1L), anyString(), eq(30L), eq("CONNECTION"), eq(""));
        }
    }

    @Test
    void retryDoesNotResendToTokensThatAlreadyAccepted()
    {
        AppDevicePushToken ok = token(11, 'a', "PRODUCTION", BUNDLE);
        AppDevicePushToken flaky = token(12, 'f', "PRODUCTION", BUNDLE);
        tokensOf(ok, flaky);
        row(PushOutboxService.TYPE_ORDER, 1, "");
        sender.runOnce();
        verify(outbox).retryLater(eq(1L), anyString(), eq(30L), eq("InternalServerError"), eq("s11"));
        assertEquals(2, server.seen.size());

        server.seen.clear();
        row(PushOutboxService.TYPE_ORDER, 2, "s11");
        sender.runOnce();
        assertEquals(1, server.seen.size(), "第二轮只发给上次失败的令牌");
        assertEquals(flaky.getToken(), server.seen.get(0).token());
    }

    @Test
    void permanentRejectionIsNotRetried()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        tokensOf(token(13, '8', "PRODUCTION", BUNDLE));
        sender.runOnce();
        verify(outbox).finish(eq(1L), anyString(), eq("FAILED"), eq("PayloadTooLarge"), eq("x13"));
        verify(outbox, never()).retryLater(anyLong(), anyString(), anyLong(), any(), anyString());
    }

    @Test
    void expiredProviderTokenIsReSignedOnce()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        tokensOf(token(14, '7', "PRODUCTION", BUNDLE));
        sender.runOnce();
        assertEquals(2, server.seen.size());
        verify(outbox).finish(eq(1L), anyString(), eq("SENT"), isNull(), eq("s14"));
    }

    @Test
    void missingKeySendsNothingAndSaysWhichSettingIsMissing() throws Exception
    {
        sender = build(settings(""));
        when(outbox.expireDue(anyString(), anyInt())).thenReturn(2);
        when(outbox.countWaiting()).thenReturn(5);

        ApnsPushSender.RunResult r = sender.runOnce();

        assertEquals("NOT_CONFIGURED", r.status());
        assertEquals(2, r.expired());
        verify(outbox).expireDue("EXPIRED_NOT_CONFIGURED", 500);
        verify(outbox, never()).selectClaimable(anyInt());
        verify(outbox, never()).claim(any(), anyString(), anyInt());
        assertTrue(server.seen.isEmpty());
        assertTrue(logs.list.stream().anyMatch(e -> e.getFormattedMessage().contains("chengyin.push.apns.key-file")
                && e.getFormattedMessage().contains("waiting=5")), "缺了哪一项、积压多少要写进日志");
    }

    @Test
    void unreadableKeyFileSendsNothing() throws Exception
    {
        sender = build(settings(keyFile.resolveSibling("does-not-exist.p8").toString()));
        assertEquals("NOT_CONFIGURED", sender.runOnce().status());
        verify(outbox, never()).selectClaimable(anyInt());
        assertTrue(server.seen.isEmpty());
    }

    @Test
    void featureSwitchOffTouchesNothing()
    {
        when(prefs.enabled()).thenReturn(false);
        assertEquals("DISABLED", sender.runOnce().status());
        verifyNoInteractions(outbox, tokens);
        assertTrue(server.seen.isEmpty());
    }

    @Test
    void memberSwitchedTheTypeOff()
    {
        row(PushOutboxService.TYPE_ORDER, 1, "");
        when(prefs.allows(9L, PushOutboxService.TYPE_ORDER)).thenReturn(false);
        tokensOf(token(15, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        assertTrue(server.seen.isEmpty());
        verify(outbox).finish(eq(1L), anyString(), eq("SKIPPED"), eq("PREFERENCE_OFF"), eq(""));
    }

    @Test
    void chatIsRecheckedAtSendTime()
    {
        row(PushOutboxService.TYPE_CHAT, 1, "");
        when(outbox.chatStillDeliverable(77L, 55L, 9L)).thenReturn(0);
        tokensOf(token(16, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        assertTrue(server.seen.isEmpty(), "免打扰/拉黑/删会话/审核未过发生在入箱之后,也不推");
        verify(outbox).finish(eq(1L), anyString(), eq("SKIPPED"), eq("CHAT_NOT_DELIVERABLE"), eq(""));
    }

    @Test
    void chatInAConversationTheGateExcludesIsSkippedAtSendTime()
    {
        row(PushOutboxService.TYPE_CHAT, 1, "");
        ChatPushGate gate = mock(ChatPushGate.class);
        when(gate.conversationExcluded(55L)).thenReturn(true);
        ReflectionTestUtils.setField(sender, "chatGate", gate);
        when(outbox.chatStillDeliverable(77L, 55L, 9L)).thenReturn(1);
        tokensOf(token(18, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        assertTrue(server.seen.isEmpty(), "入箱后才变成待接受/已拒绝的私信请求,发送前复核也不推");
        verify(outbox).finish(eq(1L), anyString(), eq("SKIPPED"), eq(ChatPushGate.SKIP_REASON), eq(""));
    }

    AppPushOutbox reminderRow(Long activityId, long startsAtMs, String place)
    {
        AppPushOutbox r = row(PushOutboxService.TYPE_EVENT, 1, "");
        r.setKind(PushOutboxService.KIND_BEFORE_START);
        r.setTitle("外滩夜行");
        r.setBody("");
        r.setActivityId(activityId);
        r.setTicketId(31L);
        r.setStartsAtMs(startsAtMs);
        r.setPlaceName(place);
        return r;
    }

    @Test
    void startReminderIsWordedAtSendTimeAndCarriesItsIdsAsStrings()
    {
        // 发送时钟 2026-12-22T10:00:00.5Z = 上海 18:00;开始上海 19:30。
        reminderRow(21L, Instant.parse("2026-12-22T11:30:00Z").toEpochMilli(), "外滩观景台");
        tokensOf(token(19, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        JSONObject payload = JSON.parseObject(server.seen.get(0).body());
        JSONObject alert = payload.getJSONObject("aps").getJSONObject("alert");
        assertEquals("外滩夜行", alert.getString("title"));
        assertEquals("今天 19:30 开始 · 外滩观景台", alert.getString("body"));
        assertEquals("event.start", payload.getJSONObject("aps").getString("category"), "有 activityId → event.start");
        assertEquals("21", payload.get("activityId"));
        assertEquals("31", payload.get("ticketId"));
        assertInstanceOf(String.class, payload.get("activityId"));
        assertInstanceOf(String.class, payload.get("ticketId"));
        assertEquals(java.util.Set.of("aps", "page", "activityId", "ticketId"), payload.keySet(), "不带其他个人信息");
        verify(outbox).finish(eq(1L), anyString(), eq("SENT"), isNull(), eq("s19"));
    }

    @Test
    void startReminderForTomorrowWithoutAPlaceAndWithoutAnActivity()
    {
        reminderRow(null, Instant.parse("2026-12-23T02:00:00Z").toEpochMilli(), "");
        tokensOf(token(20, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        JSONObject payload = JSON.parseObject(server.seen.get(0).body());
        assertEquals("明天 10:00 开始", payload.getJSONObject("aps").getJSONObject("alert").getString("body"));
        assertFalse(payload.containsKey("activityId"), "主题票没有活动 id,不编一个");
        assertEquals("ticket.start", payload.getJSONObject("aps").getString("category"), "没有 activityId → ticket.start");
        assertEquals("31", payload.get("ticketId"));
    }

    @Test
    void startReminderThatWouldGoOutAfterTheStartIsNotSent()
    {
        reminderRow(21L, clock.millis() - 1, "外滩观景台");
        tokensOf(token(21, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        assertTrue(server.seen.isEmpty());
        verify(outbox).finish(eq(1L), anyString(), eq("SKIPPED"), eq("STARTED"), eq(""));
    }

    @Test
    void startReminderRespectsTheEventReminderSwitch()
    {
        reminderRow(21L, Instant.parse("2026-12-22T11:30:00Z").toEpochMilli(), "外滩观景台");
        when(prefs.allows(9L, PushOutboxService.TYPE_EVENT)).thenReturn(false);
        tokensOf(token(22, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        assertTrue(server.seen.isEmpty());
        verify(outbox).finish(eq(1L), anyString(), eq("SKIPPED"), eq("PREFERENCE_OFF"), eq(""));
    }

    @Test
    void onlyTheReminderBeforeAnEventCarriesTheEventStartCategory()
    {
        AppPushOutbox reminder = row(PushOutboxService.TYPE_EVENT, 1, "");
        reminder.setKind(PushOutboxService.KIND_BEFORE_START);
        reminder.setActivityId(21L);
        reminder.setTicketId(31L);
        JSONObject payload = JSON.parseObject(ApnsPushSender.payload(reminder));
        assertEquals("event.start", payload.getJSONObject("aps").getString("category"), "活动票");
        assertEquals(java.util.Set.of("aps", "page", "activityId", "ticketId"), payload.keySet());

        reminder.setActivityId(null);
        JSONObject theme = JSON.parseObject(ApnsPushSender.payload(reminder));
        assertEquals("ticket.start", theme.getJSONObject("aps").getString("category"), "主题票:没有 activityId");
        assertEquals(java.util.Set.of("aps", "page", "ticketId"), theme.keySet(), "其余载荷不变");

        reminder.setKind(PushOutboxService.KIND_WAITLIST_OFFER);
        assertNull(JSON.parseObject(ApnsPushSender.payload(reminder)).getJSONObject("aps").get("category"));
    }

    @Test
    void chatPayloadCarriesConversationAndReplyCategoryButNoMessageText()
    {
        row(PushOutboxService.TYPE_CHAT, 1, "");
        when(outbox.chatStillDeliverable(77L, 55L, 9L)).thenReturn(1);
        tokensOf(token(17, 'a', "PRODUCTION", BUNDLE));
        sender.runOnce();
        FakeApnsServer.Seen seen = server.seen.get(0);
        JSONObject payload = JSON.parseObject(seen.body());
        JSONObject aps = payload.getJSONObject("aps");
        assertEquals("小王发来一条消息", aps.getJSONObject("alert").getString("body"));
        assertNull(aps.getJSONObject("alert").get("title"));
        assertEquals(ApnsPushSender.CHAT_CATEGORY, aps.getString("category"));
        assertEquals("im-55", aps.getString("thread-id"));
        assertEquals("55", payload.getString("conversationId"));
        assertEquals("subpackageB/pages/im/chat/index?conversationId=55", payload.getString("page"));
        assertEquals("im-55", seen.headers().get("apns-collapse-id"));
        assertFalse(seen.body().contains(SECRET_TEXT));
        assertEquals(java.util.Set.of("aps", "page", "conversationId"), payload.keySet());
    }

    @Test
    void defaultHostsAreApplesOwn()
    {
        ApnsSettings defaults = new ApnsSettings();
        assertEquals("https://api.push.apple.com", defaults.baseUrlFor("PRODUCTION"));
        assertEquals("https://api.sandbox.push.apple.com", defaults.baseUrlFor("SANDBOX"));
        assertNull(defaults.baseUrlFor("OTHER"));
        assertEquals(List.of("chengyin.push.apns.key-file", "chengyin.push.apns.key-id", "chengyin.push.apns.team-id",
                "chengyin.push.apns.bundle-ids"), defaults.missing());
    }
}
