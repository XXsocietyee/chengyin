package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 一轮多批 + 批内并行:内存发件箱(领取/收尾语义与 AppPushOutboxMapper.xml 一致:一次性 claim_token、按 token CAS)
 * + 本机假 APNs(HTTP/2 + TLS)。真实 MySQL 的并发领取见 ApnsPushOutboxMySqlIT。
 */
class ApnsPushSenderBatchTest
{
    static final String BUNDLE = "com.example.app";
    static KeyPair keys;
    static FakeApnsServer server;
    static Path keyFile;

    InMemoryOutbox outbox;
    AppDevicePushTokenMapper tokens;
    final Map<Long, AppDevicePushToken> tokenOf = new HashMap<>();
    final List<ApnsPushSender> senders = new ArrayList<>();

    @BeforeAll
    static void startServer() throws Exception
    {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        keys = g.generateKeyPair();
        server = new FakeApnsServer(keys.getPublic());
        keyFile = Files.createTempFile("apns-batch", ".p8");
        Files.writeString(keyFile, Base64.getMimeEncoder().encodeToString(keys.getPrivate().getEncoded()),
                StandardCharsets.US_ASCII);
    }

    @AfterAll
    static void stopServer() throws Exception
    {
        server.close();
    }

    @BeforeEach
    void setUp()
    {
        server.seen.clear();
        server.answerDelayMillis = 0;
        server.maxInFlight.set(0);
        outbox = new InMemoryOutbox();
        tokens = mock(AppDevicePushTokenMapper.class);
        when(tokens.selectActiveByMember(anyLong())).thenAnswer(inv -> {
            AppDevicePushToken t = tokenOf.get((Long) inv.getArgument(0));
            return t == null ? List.of() : List.of(t);
        });
    }

    @AfterEach
    void tearDown()
    {
        server.releaseHung();
        server.answerDelayMillis = 0;
        for (ApnsPushSender s : senders) s.shutdown();
    }

    ApnsPushSender sender(Duration requestTimeout) throws Exception
    {
        PushOutboxService prefs = mock(PushOutboxService.class);
        when(prefs.enabled()).thenReturn(true);
        when(prefs.allows(anyLong(), anyString())).thenReturn(true);
        ApnsPushSender s = new ApnsPushSender();
        ReflectionTestUtils.setField(s, "outbox", outbox);
        ReflectionTestUtils.setField(s, "tokens", tokens);
        ReflectionTestUtils.setField(s, "service", prefs);
        ReflectionTestUtils.setField(s, "settings", new ApnsSettings(keyFile.toString(), "KEYID00001", "TEAMID0001",
                BUNDLE, server.baseUrl() + "/prod", server.baseUrl() + "/sandbox"));
        s.setTransactionManager(mock(PlatformTransactionManager.class));
        s.use(new ApnsClient(server.trustingClient(), requestTimeout), Clock.systemUTC());
        senders.add(s);
        return s;
    }

    /** n 行,每行一个会员、一个设备令牌(kind 决定假 APNs 的回答)。 */
    void due(int n, char kind)
    {
        for (long id = 1; id <= n; id++)
        {
            AppDevicePushToken t = new AppDevicePushToken();
            t.setId(1000 + id);
            t.setMemberId(id);
            t.setToken(kind + String.format("%063x", 1000 + id));
            t.setEnvironment("PRODUCTION");
            t.setBundleId(BUNDLE);
            t.setStatus("ACTIVE");
            tokenOf.put(id, t);
            outbox.add(id, id);
        }
    }

    Map<String, Long> sendsPerToken()
    {
        return server.seen.stream().collect(Collectors.groupingBy(FakeApnsServer.Seen::token, Collectors.counting()));
    }

    @Test
    void moreRowsThanOneBatchAreAllSentInOneRun() throws Exception
    {
        due(ApnsPushSender.BATCH * 3 + 7, 'a');
        ApnsPushSender.RunResult r = sender(Duration.ofSeconds(5)).runOnce();

        assertEquals(67, r.claimed());
        assertEquals(67, r.sent());
        assertEquals(4, outbox.claims.size(), "20 + 20 + 20 + 7 四批");
        assertEquals(67, sendsPerToken().size());
        assertTrue(sendsPerToken().values().stream().allMatch(c -> c == 1), "每个设备只发一次");
        assertTrue(outbox.rows.values().stream().allMatch(row -> "SENT".equals(row.state)));
        assertEquals(0, outbox.casMisses, "每行都用自己那批的 claim_token 收尾");
    }

    @Test
    void rowsOfOneBatchGoOutInParallelWithAFixedLimitAndThroughputIsMeasured() throws Exception
    {
        server.answerDelayMillis = 100;
        due(200, 'a');
        ApnsPushSender s = sender(Duration.ofSeconds(5));
        long t0 = System.nanoTime();
        ApnsPushSender.RunResult r = s.runOnce();
        long elapsedMs = (System.nanoTime() - t0) / 1_000_000L;

        assertEquals(200, r.sent());
        assertTrue(server.maxInFlight.get() <= ApnsPushSender.PARALLEL, "同时在路上的不超过 " + ApnsPushSender.PARALLEL);
        assertTrue(server.maxInFlight.get() > 1, "批内并行");
        long perMinute = 200L * 60_000L / Math.max(1, elapsedMs);
        System.out.println("[apns-throughput] rows=200 answerDelayMs=100 parallel=" + ApnsPushSender.PARALLEL
                + " batch=" + ApnsPushSender.BATCH + " elapsedMs=" + elapsedMs + " perMinute=" + perMinute
                + " maxInFlight=" + server.maxInFlight.get());
        // 串行时 200 × 100ms = 20s;旧实现每 15 秒一轮 20 行 = 每分钟 80 条。
        assertTrue(elapsedMs < 10_000, "elapsedMs=" + elapsedMs);
        assertTrue(perMinute > 80 * 10, "perMinute=" + perMinute);
    }

    @Test
    void twoWorkersAtOnceSendNothingTwice() throws Exception
    {
        server.answerDelayMillis = 20;
        due(150, 'a');
        ApnsPushSender a = sender(Duration.ofSeconds(5));
        ApnsPushSender b = sender(Duration.ofSeconds(5));
        CompletableFuture<ApnsPushSender.RunResult> ra = CompletableFuture.supplyAsync(a::runOnce);
        CompletableFuture<ApnsPushSender.RunResult> rb = CompletableFuture.supplyAsync(b::runOnce);
        int sent = ra.get(60, TimeUnit.SECONDS).sent() + rb.get(60, TimeUnit.SECONDS).sent();

        assertEquals(150, sent);
        assertEquals(150, sendsPerToken().size());
        assertTrue(sendsPerToken().values().stream().allMatch(c -> c == 1), "同一设备被发了两次: " + sendsPerToken());
        assertEquals(0, outbox.casMisses);
    }

    @Test
    void hangingAppleCannotPushTheRunPastItsLease() throws Exception
    {
        // 正式常量:一轮最晚 = 发送截止 + 一个令牌最多两次请求(provider token 重签),必须远在租约之内。
        long worstCase = ApnsPushSender.SEND_DEADLINE_MILLIS + 2 * ApnsPushSender.REQUEST_TIMEOUT_MILLIS;
        assertTrue(worstCase + 30_000 <= ApnsPushSender.LEASE_SECONDS * 1000L, "worstCase=" + worstCase);
        assertTrue(ApnsPushSender.CLAIM_BUDGET_MILLIS < ApnsPushSender.SEND_DEADLINE_MILLIS);

        // 同样的比例缩小 100 倍来跑:请求硬上限 300ms、领取预算 300ms、发送截止 450ms;苹果完全不回答。
        due(100, '6');
        ApnsPushSender s = sender(Duration.ofMillis(300));
        s.budgets(300, 450);
        long t0 = System.nanoTime();
        ApnsPushSender.RunResult r = s.runOnce();
        long elapsedMs = (System.nanoTime() - t0) / 1_000_000L;

        assertTrue(elapsedMs < 450 + 2 * 300 + 500, "一轮拖到了 " + elapsedMs + "ms");
        assertTrue(r.claimed() >= ApnsPushSender.BATCH && r.claimed() < 100, "预算用完就不再领: " + r.claimed());
        assertEquals(0, r.sent());
        // 领到的每一行都已收尾或放回,没有留在 SENDING 等租约过期。
        assertEquals(r.claimed(), outbox.count("PENDING", true));
        assertEquals(0, outbox.count("SENDING", false));
        assertEquals(0, outbox.casMisses);
    }

    @Test
    void slowAppleStopsAtTheDeadlineAndReleasesWhatIsLeftWithoutResending() throws Exception
    {
        // 每个回答 300ms、发送截止 450ms:第一波发完,第二波在截止前出发也发完,第三波到截止 → 放回。
        server.answerDelayMillis = 300;
        due(60, 'a');
        ApnsPushSender s = sender(Duration.ofSeconds(2));
        s.budgets(10_000, 450);
        ApnsPushSender.RunResult r = s.runOnce();

        assertTrue(r.sent() > 0 && r.sent() < 60, "sent=" + r.sent());
        long released = outbox.rows.values().stream().filter(x -> "LEASE_RELEASE".equals(x.lastError)).count();
        assertTrue(released > 0);
        assertEquals(0, outbox.count("SENDING", false));
        // 下一轮把放回的补发完,已发过的设备不再收到。
        server.answerDelayMillis = 0;
        s.budgets(ApnsPushSender.CLAIM_BUDGET_MILLIS, ApnsPushSender.SEND_DEADLINE_MILLIS);
        s.runOnce();
        assertEquals(60, sendsPerToken().size());
        assertTrue(sendsPerToken().values().stream().allMatch(c -> c == 1), "放回的行重发了: " + sendsPerToken());
        assertTrue(outbox.rows.values().stream().allMatch(row -> "SENT".equals(row.state)));
    }

    @Test
    void shutdownDuringARunLosesNothing() throws Exception
    {
        server.answerDelayMillis = 100;
        due(200, 'a');
        ApnsPushSender s = sender(Duration.ofSeconds(5));
        CompletableFuture<ApnsPushSender.RunResult> run = CompletableFuture.supplyAsync(s::runOnce);
        Thread.sleep(350);
        long t0 = System.nanoTime();
        s.shutdown();
        long shutdownMs = (System.nanoTime() - t0) / 1_000_000L;
        ApnsPushSender.RunResult r = run.get(30, TimeUnit.SECONDS);

        assertTrue(shutdownMs < 5_000, "关停等了 " + shutdownMs + "ms");
        assertTrue(r.claimed() < 200, "关停后不再领取");
        assertEquals(0, outbox.count("SENDING", false), "领到的行全部收尾或放回");
        long releasedNow = outbox.rows.values().stream()
                .filter(x -> "PENDING".equals(x.state) && "SHUTDOWN".equals(x.lastError) && x.delaySeconds == 0).count();
        long untouched = outbox.rows.values().stream().filter(x -> x.attempts == 0).count();
        long sentRows = outbox.rows.values().stream().filter(x -> "SENT".equals(x.state)).count();
        assertEquals(200, sentRows + releasedNow + untouched, "每一行都是:已发 / 已放回(立即可领) / 没被领过");
        assertEquals(sentRows, sendsPerToken().size());
        assertEquals("STOPPING", s.runOnce().status());

        // 换一个节点(新实例)接着发:之前发过的设备不重复。
        ApnsPushSender next = sender(Duration.ofSeconds(5));
        server.answerDelayMillis = 0;
        next.runOnce();
        assertEquals(200, sendsPerToken().size());
        assertTrue(sendsPerToken().values().stream().allMatch(c -> c == 1));
    }

    /** 线程安全的内存发件箱:领取 = 选 PENDING 且到期 + 写 claim_token;收尾/放回按 claim_token CAS。 */
    static final class InMemoryOutbox implements AppPushOutboxMapper
    {
        static final class Row
        {
            final long id;
            final long memberId;
            String state = "PENDING";
            String claimToken;
            String sentTokenIds = "";
            String lastError;
            int attempts;
            long delaySeconds = -1;

            Row(long id, long memberId)
            {
                this.id = id;
                this.memberId = memberId;
            }
        }

        final Map<Long, Row> rows = new LinkedHashMap<>();
        final Map<String, List<Long>> claims = new LinkedHashMap<>();
        volatile int casMisses;

        synchronized void add(long id, long memberId)
        {
            rows.put(id, new Row(id, memberId));
        }

        synchronized long count(String state, boolean everClaimed)
        {
            return rows.values().stream().filter(r -> state.equals(r.state) && (!everClaimed || r.attempts > 0)).count();
        }

        @Override
        public synchronized List<Long> selectClaimable(int limit)
        {
            return rows.values().stream().filter(r -> "PENDING".equals(r.state) && r.delaySeconds <= 0)
                    .limit(limit).map(r -> r.id).collect(Collectors.toList());
        }

        @Override
        public synchronized int claim(List<Long> ids, String claimToken, int leaseSeconds)
        {
            int n = 0;
            for (Long id : ids)
            {
                Row r = rows.get(id);
                if (r == null || !"PENDING".equals(r.state)) continue;
                r.state = "SENDING";
                r.claimToken = claimToken;
                r.attempts++;
                n++;
                claims.computeIfAbsent(claimToken, k -> new ArrayList<>()).add(id);
            }
            return n;
        }

        @Override
        public synchronized List<AppPushOutbox> selectClaimed(String claimToken)
        {
            List<AppPushOutbox> out = new ArrayList<>();
            for (Long id : claims.getOrDefault(claimToken, List.of()))
            {
                Row r = rows.get(id);
                if (!"SENDING".equals(r.state) || !claimToken.equals(r.claimToken)) continue;
                AppPushOutbox o = new AppPushOutbox();
                o.setId(r.id);
                o.setMemberId(r.memberId);
                o.setPushType(PushOutboxService.TYPE_ORDER);
                o.setKind(PushOutboxService.KIND_REFUND);
                o.setTitle("退款已处理");
                o.setBody("退款已退回");
                o.setPage(PushOutboxService.ORDER_PAGE);
                o.setAttempts(r.attempts);
                o.setClaimToken(claimToken);
                o.setSentTokenIds(r.sentTokenIds);
                o.setExpiresInSeconds(600L);
                out.add(o);
            }
            return out;
        }

        private Row owned(Long id, String claimToken)
        {
            Row r = rows.get(id);
            if (r == null || !"SENDING".equals(r.state) || !claimToken.equals(r.claimToken))
            {
                casMisses++;
                return null;
            }
            return r;
        }

        @Override
        public synchronized int finish(Long id, String claimToken, String state, String reason, String sentTokenIds)
        {
            Row r = owned(id, claimToken);
            if (r == null) return 0;
            r.state = state;
            r.lastError = reason;
            r.sentTokenIds = sentTokenIds;
            r.claimToken = null;
            return 1;
        }

        @Override
        public synchronized int retryLater(Long id, String claimToken, long delaySeconds, String reason, String sentTokenIds)
        {
            Row r = owned(id, claimToken);
            if (r == null) return 0;
            r.state = "PENDING";
            r.lastError = reason;
            r.sentTokenIds = sentTokenIds;
            r.delaySeconds = delaySeconds;
            r.claimToken = null;
            return 1;
        }

        @Override public int insertIgnore(AppPushOutbox row, long ttlSeconds) { throw new UnsupportedOperationException(); }
        @Override public int insertChatIfQuiet(AppPushOutbox row, long ttlSeconds, int quietSeconds) { throw new UnsupportedOperationException(); }
        @Override public int expireDue(String reason, int limit) { return 0; }
        @Override public int countWaiting() { return 0; }
        @Override public int pruneFinished(int retentionDays, int limit) { return 0; }
        @Override public Integer chatStillDeliverable(Long messageId, Long conversationId, Long memberId) { return 1; }
        @Override public Integer countDmRequestTable() { return 0; }
        @Override public Integer countDmRequestNotAccepted(Long conversationId) { throw new UnsupportedOperationException(); }
        @Override public String selectEventTitle(Long ownerType, Long ownerId) { return null; }
        @Override public List<Map<String, Object>> selectStartReminderTickets(java.util.Date from, java.util.Date to, long afterId, int limit) { return List.of(); }
        @Override public List<Map<String, Object>> selectPaidSignupsPage(Long ticketId, long afterId, int limit) { return List.of(); }
        @Override public Map<String, Object> selectPreference(Long memberId) { return null; }
        @Override public int upsertPreference(Long memberId, boolean event, boolean order, boolean chat) { return 0; }
        @Override public int deleteByMember(Long memberId) { return 0; }
        @Override public int deletePreference(Long memberId) { return 0; }
    }
}
