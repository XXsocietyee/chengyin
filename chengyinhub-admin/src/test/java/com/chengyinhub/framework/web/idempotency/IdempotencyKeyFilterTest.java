package com.chengyinhub.framework.web.idempotency;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import jakarta.servlet.FilterChain;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class IdempotencyKeyFilterTest {
    static final class MemoryStore implements IdempotencyStore {
        final Map<String, String> data = new ConcurrentHashMap<>();
        final Map<String, Duration> doneTtl = new ConcurrentHashMap<>();
        boolean broken;
        @Override public String putIfAbsent(String key, String value, Duration ttl) {
            if (broken) throw new IllegalStateException("synthetic outage");
            return data.putIfAbsent(key, value);
        }
        @Override public void put(String key, String value, Duration ttl) { data.put(key, value); doneTtl.put(key, ttl); }
        @Override public void removeIfEquals(String key, String expected) { data.remove(key, expected); }
    }

    private final MemoryStore store = new MemoryStore();
    private final AtomicInteger executions = new AtomicInteger();
    private String nextBody = "{\"code\":200,\"msg\":\"操作成功\",\"data\":{\"orderNo\":\"SYN-1\"}}";
    private String subject = "m:1";
    private final IdempotencyKeyFilter filter = new IdempotencyKeyFilter(store, IdempotencyKeyFilter.DEFAULT_PATHS, r -> subject);

    private final FilterChain chain = (req, res) -> {
        executions.incrementAndGet();
        // 下游必须仍能读到完整请求体
        String seen = new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        res.setContentType("application/json");
        res.getOutputStream().write(nextBody.replace("SYN-1", "SYN-" + executions.get() + "-" + seen.length()).getBytes(StandardCharsets.UTF_8));
    };

    private MockHttpServletResponse post(String path, String key, String body) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", path);
        request.setContentType("application/json");
        request.setContent(body.getBytes(StandardCharsets.UTF_8));
        if (key != null) request.addHeader("Idempotency-Key", key);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, chain);
        return response;
    }

    @Test
    void withoutHeaderBehaviourIsUnchanged() throws Exception {
        post("/api/registration/create", null, "{\"a\":1}");
        post("/api/registration/create", null, "{\"a\":1}");
        assertEquals(2, executions.get());
        assertTrue(store.data.isEmpty());
    }

    @Test
    void sameKeySameBodyReplaysFirstSuccessExactly() throws Exception {
        MockHttpServletResponse first = post("/api/registration/create", "key-00000001", "{\"ticketId\":7}");
        MockHttpServletResponse second = post("/api/registration/create", "key-00000001", "{\"ticketId\":7}");
        assertEquals(1, executions.get());
        assertEquals(first.getContentAsString(), second.getContentAsString());
        assertEquals("true", second.getHeader("Idempotent-Replayed"));
        assertNull(first.getHeader("Idempotent-Replayed"));
        assertTrue(first.getContentAsString().contains("SYN-1-14"), "downstream saw full body");
    }

    @Test
    void sameKeyDifferentBodyIsRefused() throws Exception {
        post("/api/platform-pass/orders", "key-00000002", "{\"sku\":1}");
        MockHttpServletResponse reused = post("/api/platform-pass/orders", "key-00000002", "{\"sku\":2}");
        assertEquals(1, executions.get());
        assertEquals(422, reused.getStatus());
        assertTrue(reused.getContentAsString().contains("\"errorCode\":\"IDEMPOTENCY_KEY_REUSED\""));
    }

    @Test
    void inFlightDuplicateGets409InProgress() throws Exception {
        FilterChain slow = (req, res) -> {
            executions.incrementAndGet();
            MockHttpServletResponse concurrent;
            try { concurrent = post("/api/platform-pass/orders", "key-00000003", "{\"p\":1}"); }
            catch (Exception e) { throw new IllegalStateException(e); }
            assertEquals(409, concurrent.getStatus());
            assertTrue(concurrent.getContentAsString().contains("IDEMPOTENCY_IN_PROGRESS"));
            assertEquals("1", concurrent.getHeader("Retry-After"));
            res.getWriter().print("{\"code\":200}");
        };
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/platform-pass/orders");
        request.setContentType("application/json");
        request.setContent("{\"p\":1}".getBytes(StandardCharsets.UTF_8));
        request.addHeader("Idempotency-Key", "key-00000003");
        filter.doFilter(request, new MockHttpServletResponse(), slow);
        assertEquals(1, executions.get(), "the refused concurrent duplicate never ran the chain");
    }

    @Test
    void failedFirstAttemptReleasesKeySoRetryRuns() throws Exception {
        nextBody = "{\"code\":500,\"msg\":\"系统繁忙，请稍后重试\",\"errorCode\":\"UPSTREAM_UNAVAILABLE\"}";
        post("/api/registration/pay", "key-00000004", "{\"id\":1}");
        nextBody = "{\"code\":200,\"msg\":\"操作成功\"}";
        MockHttpServletResponse retry = post("/api/registration/pay", "key-00000004", "{\"id\":1}");
        assertEquals(2, executions.get());
        assertNull(retry.getHeader("Idempotent-Replayed"));
    }

    @Test
    void businessRefusalIsNotCachedEither() throws Exception {
        nextBody = "{\"code\":500,\"msg\":\"请先完成报名信息提供的单独同意\",\"errorCode\":\"BUSINESS_REJECTED\"}";
        post("/api/registration/create", "key-00000005", "{}");
        post("/api/registration/create", "key-00000005", "{}");
        assertEquals(2, executions.get());
    }

    @Test
    void keysAreIsolatedPerSubject() throws Exception {
        post("/api/registration/create", "key-00000006", "{}");
        subject = "m:2";
        post("/api/registration/create", "key-00000006", "{}");
        assertEquals(2, executions.get());
    }

    @Test
    void storeOutageFailsOpen() throws Exception {
        store.broken = true;
        MockHttpServletResponse response = post("/api/registration/create", "key-00000007", "{\"x\":1}");
        assertEquals(1, executions.get());
        assertEquals(200, response.getStatus());
    }

    @Test
    void malformedKeyIsValidationError() throws Exception {
        MockHttpServletResponse response = post("/api/registration/create", "bad key!", "{}");
        assertEquals(0, executions.get());
        assertEquals(400, response.getStatus());
        assertTrue(response.getContentAsString().contains("\"errorCode\":\"VALIDATION_FAILED\""));
        assertTrue(response.getContentAsString().contains("Idempotency-Key"));
    }

    @Test
    void unlistedRoutesAndGetAreIgnored() throws Exception {
        post("/api/activity/list", "key-00000008", "{}");
        post("/api/activity/list", "key-00000008", "{}");
        assertEquals(2, executions.get());
        MockHttpServletRequest get = new MockHttpServletRequest("GET", "/api/registration/create");
        get.addHeader("Idempotency-Key", "key-00000009");
        assertTrue(filter.shouldNotFilter(get));
        MockHttpServletRequest wildcard = new MockHttpServletRequest("POST", "/api/platform-pass/orders/SYN123/pay");
        wildcard.addHeader("Idempotency-Key", "key-00000010");
        assertFalse(filter.shouldNotFilter(wildcard));
    }

    @Test
    void formParametersFingerprintWithoutConsumingStream() throws Exception {
        FilterChain formChain = (req, res) -> {
            executions.incrementAndGet();
            assertEquals("7", req.getParameter("id"));
            res.getWriter().print("{\"code\":200}");
        };
        for (String id : List.of("7", "7")) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/registration/pay");
            request.setContentType("application/x-www-form-urlencoded");
            request.addParameter("id", id);
            request.addHeader("Idempotency-Key", "key-00000011");
            filter.doFilter(request, new MockHttpServletResponse(), formChain);
        }
        assertEquals(1, executions.get());
    }

    @Test
    void onlySuccessIsCacheable() {
        assertTrue(IdempotencyKeyFilter.isSuccess(200, "{\"code\":200,\"data\":{}}".getBytes()));
        assertFalse(IdempotencyKeyFilter.isSuccess(200, "{\"code\":500,\"errorCode\":\"SOLD_OUT\"}".getBytes()));
        assertFalse(IdempotencyKeyFilter.isSuccess(200, "{\"code\":601}".getBytes()));
        assertFalse(IdempotencyKeyFilter.isSuccess(503, "{}".getBytes()));
        assertTrue(IdempotencyKeyFilter.isSuccess(201, "created".getBytes()));
    }

    @Test
    void registerRoutesAreNotCachedAndHeaderChangesNothing() throws Exception {
        nextBody = "{\"code\":200,\"msg\":\"注册成功\",\"token\":\"SYN-1\"}";
        subject = "anon";
        for (String path : List.of("/api/register", "/api/register/web")) {
            MockHttpServletResponse withKey = post(path, "key-00000020", "{\"phone\":\"x\"}");
            MockHttpServletResponse again = post(path, "key-00000020", "{\"phone\":\"x\"}");
            MockHttpServletResponse otherBody = post(path, "key-00000020", "{\"phone\":\"y\"}");
            assertNull(withKey.getHeader("Idempotent-Replayed"));
            assertNull(again.getHeader("Idempotent-Replayed"));
            assertEquals(200, otherBody.getStatus(), "no 422 for a reused key: the filter is not involved");
            assertTrue(filter.shouldNotFilter(keyed(path, "key-00000020")));
        }
        assertEquals(6, executions.get(), "every register call ran the real handler");
        assertTrue(store.data.isEmpty(), "no response with a login token is stored");
        assertFalse(IdempotencyKeyFilter.DEFAULT_PATHS.contains("/api/register"));
        assertFalse(IdempotencyKeyFilter.DEFAULT_PATHS.contains("/api/register/web"));
    }

    @Test
    void giftClaimTokenRouteAndDeadPayWildcardAreNotCovered() {
        // 积分礼品单的建单响应带只下发一次的明文领取码;/api/pay/** 没有任何控制器。
        assertTrue(filter.shouldNotFilter(keyed("/api/marketing/product/order", "key-00000021")));
        assertTrue(filter.shouldNotFilter(keyed("/api/pay/anything", "key-00000022")));
        assertFalse(IdempotencyKeyFilter.DEFAULT_PATHS.contains("/api/pay/**"));
    }

    @Test
    void paymentParameterRoutesAreStoredWithTheShortReplayTime() throws Exception {
        List<String> payRoutes = List.of("/api/registration/create", "/api/registration/pay",
                "/api/registration/pay/app", "/api/registration/pay/web",
                "/api/platform-pass/orders/SYN-PP-1/pay", "/api/marketing/product/orders/SYN-MP-1/pay",
                "/api/marketing/group-checkout/create", "/api/merchant/commerce/order");
        int n = 0;
        for (String path : payRoutes) {
            post(path, "key-0000003" + n++, "{\"id\":1}");
        }
        assertEquals(payRoutes.size(), store.doneTtl.size());
        store.doneTtl.values().forEach(ttl -> assertEquals(IdempotencyKeyFilter.PAYMENT_REPLAY_TTL, ttl));
        assertTrue(IdempotencyKeyFilter.PAYMENT_REPLAY_TTL.compareTo(Duration.ofMinutes(30)) < 0,
                "below the 30-minute registration pay window");
        // 同键同体在窗口内仍原样重放,不再拉一次预下单
        MockHttpServletResponse replay = post("/api/registration/pay", "key-00000031", "{\"id\":1}");
        assertEquals("true", replay.getHeader("Idempotent-Replayed"));
        assertEquals(payRoutes.size(), executions.get());
    }

    @Test
    void createOnlyRoutesKeepTheDayLongReplayTime() throws Exception {
        List<String> createRoutes = List.of("/api/registration/merchant/create", "/api/platform-pass/orders",
                "/api/cart/order/settlement", "/api/official/signup-command");
        int n = 0;
        for (String path : createRoutes) {
            post(path, "key-0000004" + n++, "{\"requestId\":\"r1\"}");
        }
        assertEquals(createRoutes.size(), store.doneTtl.size());
        store.doneTtl.values().forEach(ttl -> assertEquals(Duration.ofHours(24), ttl));
    }

    @Test
    void wildcardsMatchOnlyTheirOwnSegment() {
        assertFalse(filter.shouldNotFilter(keyed("/api/platform-pass/orders/SYN123/pay", "key-00000050")));
        assertFalse(filter.shouldNotFilter(keyed("/api/marketing/product/orders/SYN123/pay", "key-00000051")));
        assertTrue(filter.shouldNotFilter(keyed("/api/platform-pass/orders/SYN123/confirm", "key-00000052")));
        assertTrue(filter.shouldNotFilter(keyed("/api/platform-pass/orders/a/b/pay", "key-00000053")));
        assertTrue(filter.shouldNotFilter(keyed("/api/marketing/product/orders/SYN123/cancel", "key-00000054")));
        assertEquals(IdempotencyKeyFilter.PAYMENT_REPLAY_TTL, filter.replayTtl("/api/platform-pass/orders/SYN123/pay"));
        assertEquals(IdempotencyKeyFilter.DONE_TTL, filter.replayTtl("/api/platform-pass/orders"));
        assertEquals(IdempotencyKeyFilter.DONE_TTL, filter.replayTtl("/api/platform-pass/orders/SYN123/confirm"));
        assertTrue(IdempotencyKeyFilter.DEFAULT_PATHS.containsAll(IdempotencyKeyFilter.PAYMENT_PARAM_PATHS));
    }

    @Test
    void overriddenPathListGetsReplayTimeByPath() throws Exception {
        IdempotencyKeyFilter custom = new IdempotencyKeyFilter(store,
                List.of("/api/registration/pay", "/api/cart/order/settlement"), r -> subject);
        for (String path : List.of("/api/registration/pay", "/api/cart/order/settlement")) {
            MockHttpServletRequest request = keyed(path, "key-00000060");
            request.setContentType("application/json");
            request.setContent("{}".getBytes(StandardCharsets.UTF_8));
            custom.doFilter(request, new MockHttpServletResponse(), chain);
        }
        assertTrue(store.doneTtl.containsValue(IdempotencyKeyFilter.PAYMENT_REPLAY_TTL));
        assertTrue(store.doneTtl.containsValue(Duration.ofHours(24)));
        assertTrue(custom.shouldNotFilter(keyed("/api/registration/create", "key-00000061")), "override replaces the list");
    }

    private static MockHttpServletRequest keyed(String path, String key) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", path);
        request.addHeader("Idempotency-Key", key);
        return request;
    }

    @Test
    void subjectResolverDefaultsToAnonymousWithoutLogin() {
        assertEquals("anon", IdempotencyConfig.subject(new MockHttpServletRequest()));
    }
}
