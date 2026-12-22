package com.chengyinhub.business.appleauth;

import com.chengyinhub.business.appleauth.AppleDeregistrationProofService.Outcome;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.apple.FakeAppleIdentity;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 注销页 Apple 本人确认:真验签(假 Apple JWKS)、真 nonce 服务(内存 Redis)。每个拒绝分支各一条。 */
class AppleDeregistrationProofServiceTest {

    static final String CLIENT_ID = "com.example.app";
    static final String SUB = "fixture-sub-owner";

    private final ISysConfigService config = mock(ISysConfigService.class);
    private final RedisCache redis = mock(RedisCache.class);
    private final Set<String> keys = new HashSet<>();
    private final AppleLoginNonceService nonces = new AppleLoginNonceService();
    private FakeAppleIdentity apple;
    private AppleDeregistrationProofService service;

    @BeforeEach
    void setUp() throws Exception {
        apple = new FakeAppleIdentity();
        when(config.selectConfigByKey("apple.clientId")).thenReturn(CLIENT_ID);
        // 登录 nonce 模式设为 off:注销确认仍必须带 nonce。
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("off");
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        doAnswer(inv -> keys.add(inv.getArgument(0))).when(redis)
                .setCacheObject(anyString(), any(), anyInt(), eq(TimeUnit.SECONDS));
        when(redis.deleteObject(anyString())).thenAnswer(inv -> keys.remove((String) inv.getArgument(0)));
        ReflectionTestUtils.setField(nonces, "redisCache", redis);
        ReflectionTestUtils.setField(nonces, "configService", config);
        service = new AppleDeregistrationProofService(config, nonces);
    }

    @AfterEach
    void tearDown() {
        apple.close();
    }

    private String nonce() {
        String raw = nonces.issue("ip");
        assertNotNull(raw);
        return raw;
    }

    private String freshToken(String sub, String raw) {
        return apple.token(CLIENT_ID, sub, System.currentTimeMillis() - 1_000, AppleLoginNonceService.sha256Hex(raw));
    }

    @Test
    void freshProofOfThisAppleIdWithNonceIsAccepted() {
        String raw = nonce();
        assertEquals(Outcome.OK, service.verify(1L, SUB, freshToken(SUB, raw), raw));
    }

    @Test
    void proofOfAnotherAppleIdIsRefused() {
        String raw = nonce();
        assertEquals(Outcome.WRONG_ACCOUNT, service.verify(1L, SUB, freshToken("fixture-sub-someone-else", raw), raw));
    }

    @Test
    void proofIssuedMoreThanFiveMinutesAgoIsRefused() {
        String raw = nonce();
        String old = apple.token(CLIENT_ID, SUB, System.currentTimeMillis() - 5 * 60_000 - 5_000,
                AppleLoginNonceService.sha256Hex(raw));
        assertEquals(Outcome.STALE, service.verify(1L, SUB, old, raw));
        String raw2 = nonce();
        String future = apple.token(CLIENT_ID, SUB, System.currentTimeMillis() + 5 * 60_000,
                AppleLoginNonceService.sha256Hex(raw2));
        assertEquals(Outcome.STALE, service.verify(1L, SUB, future, raw2));
    }

    @Test
    void reusedNonceIsRefused() {
        String raw = nonce();
        String token = freshToken(SUB, raw);
        assertEquals(Outcome.OK, service.verify(1L, SUB, token, raw));
        assertEquals(Outcome.NONCE_REPLAYED_OR_EXPIRED, service.verify(1L, SUB, token, raw));
    }

    @Test
    void proofWithoutNonceIsRefusedEvenWhenLoginNonceModeIsOff() {
        String noNonceClaim = apple.token(CLIENT_ID, SUB, System.currentTimeMillis() - 1_000, null);
        assertEquals(Outcome.NONCE_MISSING, service.verify(1L, SUB, noNonceClaim, nonce()));
        String raw = nonce();
        assertEquals(Outcome.NONCE_MISSING, service.verify(1L, SUB, freshToken(SUB, raw), null));
        assertEquals(Outcome.NONCE_MISMATCH, service.verify(1L, SUB, freshToken(SUB, raw), nonce()));
    }

    @Test
    void nonceThatWasNeverIssuedIsRefused() {
        String forged = "ab".repeat(32);
        assertEquals(Outcome.NONCE_REPLAYED_OR_EXPIRED, service.verify(1L, SUB, freshToken(SUB, forged), forged));
    }

    @Test
    void badSignatureWrongAudienceAndMissingTokenAreRefused() {
        String raw = nonce();
        String hashed = AppleLoginNonceService.sha256Hex(raw);
        long now = System.currentTimeMillis();
        assertEquals(Outcome.INVALID_TOKEN, service.verify(1L, SUB, apple.tokenSignedByOtherKey(CLIENT_ID, SUB, now, hashed), raw));
        assertEquals(Outcome.INVALID_TOKEN, service.verify(1L, SUB, apple.token("com.other.app", SUB, now, hashed), raw));
        assertEquals(Outcome.INVALID_TOKEN, service.verify(1L, SUB, "not-a-jwt", raw));
        assertEquals(Outcome.MISSING_TOKEN, service.verify(1L, SUB, " ", raw));
        // 验签失败不消费 nonce:同一个 nonce 仍能用于随后真正的确认。
        assertEquals(Outcome.OK, service.verify(1L, SUB, freshToken(SUB, raw), raw));
    }

    @Test
    void missingClientIdOrMemberAppleIdFailsClosed() {
        String raw = nonce();
        assertEquals(Outcome.WRONG_ACCOUNT, service.verify(1L, null, freshToken(SUB, raw), raw));
        when(config.selectConfigByKey("apple.clientId")).thenReturn("");
        assertEquals(Outcome.NOT_CONFIGURED, service.verify(1L, SUB, freshToken(SUB, raw), raw));
    }

    @Test
    void everyRefusalHasAStableErrorCodeAndChineseMessage() {
        for (Outcome outcome : Outcome.values()) {
            if (outcome == Outcome.OK) {
                continue;
            }
            assertNotNull(outcome.getErrorCode());
            assertEquals(true, outcome.getErrorCode().matches("DEREGISTER_APPLE_[A-Z_]+"), outcome.name());
            assertEquals(true, outcome.getMessage().matches(".*[\\u4e00-\\u9fa5].*"), outcome.name());
        }
    }
}
