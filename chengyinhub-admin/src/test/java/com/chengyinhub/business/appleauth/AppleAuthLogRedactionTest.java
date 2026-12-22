package com.chengyinhub.business.appleauth;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.core.read.ListAppender;
import com.chengyinhub.business.appleauth.mapper.UmsMemberAppleTokenMapper;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 日志里不得出现 Apple 的 identityToken / authorizationCode / refresh_token / rawNonce / Apple id(sub)。
 * 走一遍 Apple 相关的失败与成功路径(假 Apple 故意在 error 字段回显敏感值),抓下所有日志逐条比对。
 */
class AppleAuthLogRedactionTest {

    static final String CODE = "SENTINEL-CODE-c0de";
    static final String REFRESH = "SENTINEL-REFRESH-7e57";
    static final String SUB = "SENTINEL-SUB-000123.abc";
    static final String OTHER_SUB = "SENTINEL-OTHER-SUB-999";
    static final String RAW_NONCE = "SENTINEL-NONCE-" + "ab".repeat(20);
    static final String ID_TOKEN = "SENTINEL-IDTOKEN.eyJzdWIiOiJ4In0.sig";

    private final List<String> lines = new ArrayList<>();
    private final List<Logger> loggers = new ArrayList<>();
    private final ListAppender<ILoggingEvent> appender = new ListAppender<>();

    @BeforeEach
    void capture() {
        appender.start();
        for (Class<?> type : List.of(AppleTokenService.class, AppleLoginNonceService.class, AppleSignInClient.class,
                AppleDeregistrationProofService.class, com.chengyinhub.common.utils.apple.AppleIdTokenVerifier.class)) {
            Logger logger = (Logger) LoggerFactory.getLogger(type);
            logger.setLevel(Level.TRACE);
            logger.addAppender(appender);
            loggers.add(logger);
        }
    }

    @AfterEach
    void release() {
        loggers.forEach(logger -> {
            logger.detachAppender(appender);
            logger.setLevel(null);
        });
    }

    @Test
    void appleFlowsNeverLogTokensCodesNoncesOrAppleIds() throws Exception {
        tokenCaptureAndRevokePaths();
        noncePaths();
        deregisterProofPaths();

        for (ILoggingEvent event : appender.list) {
            lines.add(event.getFormattedMessage());
            for (IThrowableProxy t = event.getThrowableProxy(); t != null; t = t.getCause()) {
                lines.add(t.getClassName() + ": " + t.getMessage());
            }
        }
        assertFalse(lines.isEmpty(), "负控前提:这些路径确实写了日志");
        assertNoSecrets(lines);
    }

    static void assertNoSecrets(List<String> lines) {
        for (String line : lines) {
            for (String secret : List.of(CODE, REFRESH, SUB, OTHER_SUB, RAW_NONCE, ID_TOKEN, "SENTINEL")) {
                assertFalse(line != null && line.contains(secret), "日志泄露敏感值: " + line);
            }
        }
    }

    private void tokenCaptureAndRevokePaths() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair key = generator.generateKeyPair();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("apple.clientId")).thenReturn("com.example.app");
        AppleSignInClient client = new AppleSignInClient();
        ReflectionTestUtils.setField(client, "configService", config);
        ReflectionTestUtils.setField(client, "teamId", "FIXTURETEAM");
        ReflectionTestUtils.setField(client, "keyId", "FIXTUREKEY");
        ReflectionTestUtils.setField(client, "privateKey", Base64.getEncoder().encodeToString(key.getPrivate().getEncoded()));
        List<AppleAuthHttp.Response> replies = new ArrayList<>(List.of(
                // 1) Apple 拒绝,error 字段回显 code(敏感值必须被折叠)
                new AppleAuthHttp.Response(400, "{\"error\":\"bad code " + CODE + "\"}"),
                // 2) 换到的是别人的 sub
                new AppleAuthHttp.Response(200, "{\"refresh_token\":\"" + REFRESH + "\",\"id_token\":\"h."
                        + Base64.getUrlEncoder().withoutPadding().encodeToString(("{\"sub\":\"" + OTHER_SUB + "\"}").getBytes())
                        + ".s\"}"),
                // 3) 撤销失败,error 回显 refresh_token
                new AppleAuthHttp.Response(500, "{\"error\":\"" + REFRESH + "\"}")));
        client.setHttpForTest((url, form) -> replies.remove(0));

        PiiCryptoService crypto = mock(PiiCryptoService.class);
        when(crypto.isEnabled()).thenReturn(true);
        when(crypto.encrypt(anyString())).thenReturn("v1:cipher");
        when(crypto.decrypt(anyString())).thenReturn(REFRESH);
        UmsMemberAppleTokenMapper mapper = mock(UmsMemberAppleTokenMapper.class);
        UmsMemberAppleToken row = new UmsMemberAppleToken();
        row.setId(5L);
        row.setMemberId(42L);
        row.setAppleSub(SUB);
        row.setRefreshTokenEnc("v1:cipher");
        row.setRevokeAttempts(0);
        when(mapper.selectDueRevocations(any(Date.class), anyInt(), anyInt())).thenReturn(Collections.singletonList(row));
        when(mapper.markRevokeAttemptFailed(any(), any(), any(), any(), eq(false))).thenReturn(1);
        AppleTokenService service = new AppleTokenService(mapper, client, crypto, mock(BusinessAuditEventMapper.class),
                mock(AlarmService.class));

        assertFalse(service.captureFromCode(42L, SUB, CODE, AppleTokenService.SOURCE_LOGIN));
        assertFalse(service.captureFromCode(42L, SUB, CODE, AppleTokenService.SOURCE_DEREGISTER));
        service.revokeDue(new Date());
        when(crypto.isEnabled()).thenReturn(false);
        assertFalse(service.captureFromCode(42L, SUB, CODE, AppleTokenService.SOURCE_LOGIN));
        when(mapper.selectDueRevocations(any(Date.class), anyInt(), anyInt())).thenThrow(new IllegalStateException(SUB));
        service.revokeDue(new Date());
    }

    private void deregisterProofPaths() throws Exception {
        RedisCache redis = mock(RedisCache.class);
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("apple.clientId")).thenReturn("com.example.app");
        when(redis.deleteObject(anyString())).thenReturn(true, false);
        AppleLoginNonceService nonce = new AppleLoginNonceService();
        ReflectionTestUtils.setField(nonce, "redisCache", redis);
        ReflectionTestUtils.setField(nonce, "configService", config);
        AppleDeregistrationProofService proofs = new AppleDeregistrationProofService(config, nonce);
        String hashed = AppleLoginNonceService.sha256Hex(RAW_NONCE);
        try (com.chengyinhub.common.utils.apple.FakeAppleIdentity apple = new com.chengyinhub.common.utils.apple.FakeAppleIdentity()) {
            long now = System.currentTimeMillis();
            proofs.verify(42L, SUB, apple.token("com.example.app", SUB, now, hashed), RAW_NONCE);
            proofs.verify(42L, SUB, apple.token("com.example.app", SUB, now, hashed), RAW_NONCE);
            proofs.verify(42L, SUB, apple.token("com.example.app", OTHER_SUB, now, hashed), RAW_NONCE);
            proofs.verify(42L, SUB, apple.tokenSignedByOtherKey("com.example.app", SUB, now, hashed), RAW_NONCE);
            proofs.verify(42L, SUB, ID_TOKEN, RAW_NONCE);
            proofs.verify(42L, SUB, apple.token("com.example.app", SUB, now - 600_000, hashed), null);
        }
        assertTrue(appender.list.stream().anyMatch(e -> e.getFormattedMessage().startsWith("apple deregister proof ")));
    }

    private void noncePaths() {
        RedisCache redis = mock(RedisCache.class);
        ISysConfigService config = mock(ISysConfigService.class);
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        when(redis.deleteObject(anyString())).thenReturn(true, false);
        AppleLoginNonceService nonce = new AppleLoginNonceService();
        ReflectionTestUtils.setField(nonce, "redisCache", redis);
        ReflectionTestUtils.setField(nonce, "configService", config);
        String hashed = AppleLoginNonceService.sha256Hex(RAW_NONCE);
        for (String mode : new String[]{"shadow", "enforce"}) {
            when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn(mode);
            nonce.verify(RAW_NONCE, hashed);
            nonce.verify(RAW_NONCE, "0".repeat(64));
            nonce.verify(null, hashed);
            nonce.verify(RAW_NONCE + "x".repeat(200), hashed);
        }
        assertTrue(appender.list.stream().anyMatch(e -> e.getFormattedMessage().startsWith("apple login nonce check ")));
    }
}
