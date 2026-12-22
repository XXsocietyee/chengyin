package com.chengyinhub.business.appleauth;

import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** AUTH-PROPOSAL A：一次性 nonce 与 off / shadow / enforce 三种模式（Redis 用内存集合模拟 SET/DEL）。 */
class AppleLoginNonceServiceTest {

    private final RedisCache redis = mock(RedisCache.class);
    private final ISysConfigService config = mock(ISysConfigService.class);
    private final Set<String> keys = new HashSet<>();
    private final AppleLoginNonceService service = new AppleLoginNonceService();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(service, "redisCache", redis);
        ReflectionTestUtils.setField(service, "configService", config);
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        doAnswer(inv -> {
            keys.add(inv.getArgument(0));
            return null;
        }).when(redis)
                .setCacheObject(anyString(), eq("1"), eq(AppleLoginNonceService.TTL_SECONDS), eq(TimeUnit.SECONDS));
        when(redis.deleteObject(anyString())).thenAnswer(inv -> keys.remove((String) inv.getArgument(0)));
    }

    @Test
    void issuedNonceIs64HexAndStoredUnderItsSha256() {
        String raw = service.issue("198.51.100.20");

        assertTrue(raw.matches("[0-9a-f]{64}"));
        assertTrue(keys.contains("apple:nonce:" + AppleLoginNonceService.sha256Hex(raw)));
    }

    @Test
    void enforceAcceptsOnceThenRejectsReplay() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("enforce");
        String raw = service.issue("ip");
        String claim = AppleLoginNonceService.sha256Hex(raw);

        AppleLoginNonceService.Decision first = service.verify(raw, claim);
        AppleLoginNonceService.Decision replay = service.verify(raw, claim);

        assertTrue(first.isAllowed());
        assertEquals(AppleLoginNonceService.Outcome.OK, first.getOutcome());
        assertFalse(replay.isAllowed());
        assertEquals(AppleLoginNonceService.Outcome.REPLAYED_OR_EXPIRED, replay.getOutcome());
    }

    @Test
    void enforceRejectsMissingAndMismatchedNonce() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("ENFORCE");
        String raw = service.issue("ip");

        assertEquals(AppleLoginNonceService.Outcome.MISSING, service.verify(null, null).getOutcome());
        assertFalse(service.verify(null, null).isAllowed());
        AppleLoginNonceService.Decision mismatch = service.verify(raw, AppleLoginNonceService.sha256Hex("other"));
        assertFalse(mismatch.isAllowed());
        assertEquals(AppleLoginNonceService.Outcome.MISMATCH, mismatch.getOutcome());
        // 不匹配时不消费，正确的那次仍可用
        assertTrue(service.verify(raw, AppleLoginNonceService.sha256Hex(raw)).isAllowed());
    }

    @Test
    void shadowIsDefaultAndOnlyLogs() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn(null);
        assertEquals(AppleLoginNonceService.Mode.SHADOW, service.mode());

        AppleLoginNonceService.Decision missing = service.verify(null, null);
        assertTrue(missing.isAllowed());
        assertEquals(AppleLoginNonceService.Outcome.MISSING, missing.getOutcome());

        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("typo");
        assertEquals(AppleLoginNonceService.Mode.SHADOW, service.mode());
    }

    @Test
    void shadowStillConsumesValidNonce() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("shadow");
        String raw = service.issue("ip");
        String claim = AppleLoginNonceService.sha256Hex(raw);

        assertEquals(AppleLoginNonceService.Outcome.OK, service.verify(raw, claim).getOutcome());
        AppleLoginNonceService.Decision replay = service.verify(raw, claim);
        assertTrue(replay.isAllowed());
        assertEquals(AppleLoginNonceService.Outcome.REPLAYED_OR_EXPIRED, replay.getOutcome());
    }

    @Test
    void offSkipsWithoutTouchingRedis() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("off");

        AppleLoginNonceService.Decision decision = service.verify(null, null);

        assertTrue(decision.isAllowed());
        assertEquals(AppleLoginNonceService.Outcome.SKIPPED, decision.getOutcome());
        verify(redis, never()).deleteObject(anyString());
    }

    @Test
    void enforceFailsClosedWhenRedisIsDown() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("enforce");
        when(redis.deleteObject(anyString())).thenThrow(new IllegalStateException("redis down"));
        String raw = "a".repeat(64);

        AppleLoginNonceService.Decision decision = service.verify(raw, AppleLoginNonceService.sha256Hex(raw));

        assertFalse(decision.isAllowed());
        assertEquals(AppleLoginNonceService.Outcome.STORE_UNAVAILABLE, decision.getOutcome());
    }

    @Test
    void issueIsRateLimitedPerIp() {
        when(redis.incrementWithinWindow(eq("apple:nonce:rate:ip"), anyInt(), eq(TimeUnit.SECONDS)))
                .thenReturn((long) AppleLoginNonceService.RATE_LIMIT_PER_WINDOW + 1);

        assertNull(service.issue("ip"));
        assertTrue(keys.isEmpty());
    }

    /** 一个场地共用一个出口地址:同一地址一分钟内第 120 个仍能拿到,第 121 个才被挡;别的地址不受影响。 */
    @Test
    void sharedVenueAddressGets120NoncesPerMinuteAndThe121stIsRefused() {
        java.util.Map<String, Long> window = new java.util.HashMap<>();
        when(redis.incrementWithinWindow(anyString(), eq(AppleLoginNonceService.RATE_WINDOW_SECONDS),
                eq(TimeUnit.SECONDS))).thenAnswer(inv -> window.merge(inv.getArgument(0), 1L, Long::sum));

        assertEquals(60, AppleLoginNonceService.RATE_WINDOW_SECONDS);
        for (int i = 1; i <= 120; i++) {
            assertTrue(service.issue("venue") != null, "第 " + i + " 个请求不应被限频");
        }
        assertEquals(120, keys.size());
        assertNull(service.issue("venue"), "第 121 个请求必须被限频");
        assertEquals(120, keys.size());
        assertTrue(service.issue("other-venue") != null);
    }
}
