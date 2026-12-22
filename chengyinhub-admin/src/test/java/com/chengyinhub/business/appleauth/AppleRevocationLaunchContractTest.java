package com.chengyinhub.business.appleauth;

import com.chengyinhub.business.appleauth.mapper.UmsMemberAppleTokenMapper;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.system.service.ISysConfigService;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * r17-L30 B8 上架契约：注销后撤销 Sign in with Apple 令牌。
 *
 * 依据 Apple 文档「Revoke tokens」(developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens)：
 * POST https://appleid.apple.com/auth/revoke，form 字段 client_id / client_secret / token / token_type_hint
 * (refresh_token 或 access_token)；200 = 已撤销或早已失效。
 * 这里用真实 AppleSignInClient + AppleTokenService(只替换 HTTP 端口与 mapper)端到端核对：
 * 请求形状符合文档；Apple 不可达时不抛、记一次失败并排下一次重试；密钥只来自配置、仓库里没有。
 */
class AppleRevocationLaunchContractTest {

    private final List<String> urls = new ArrayList<>();
    private final List<Map<String, String>> forms = new ArrayList<>();
    private RuntimeException failure;
    private AppleAuthHttp.Response next = new AppleAuthHttp.Response(200, "");
    private KeyPair key;
    private AppleSignInClient client;

    private final UmsMemberAppleTokenMapper mapper = mock(UmsMemberAppleTokenMapper.class);
    private final BusinessAuditEventMapper audit = mock(BusinessAuditEventMapper.class);
    private final AlarmService alarm = mock(AlarmService.class);
    private final PiiCryptoService pii = new PiiCryptoService(
            Base64.getEncoder().encodeToString(new byte[32]), "hmac");
    private final Date now = new Date(1_800_000_000_000L);

    @BeforeEach
    void setUp() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        key = generator.generateKeyPair();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("apple.clientId")).thenReturn("com.example.app");
        client = new AppleSignInClient();
        ReflectionTestUtils.setField(client, "configService", config);
        ReflectionTestUtils.setField(client, "teamId", "TEAMID0000");
        ReflectionTestUtils.setField(client, "keyId", "KEYID00000");
        ReflectionTestUtils.setField(client, "privateKey",
                Base64.getEncoder().encodeToString(key.getPrivate().getEncoded()));
        client.setClockForTest(now::getTime);
        client.setHttpForTest((url, form) -> {
            urls.add(url);
            forms.add(form);
            if (failure != null) {
                throw failure;
            }
            return next;
        });
    }

    private UmsMemberAppleToken dueRow() {
        UmsMemberAppleToken row = new UmsMemberAppleToken();
        row.setId(31L);
        row.setMemberId(9L);
        row.setRevokeAttempts(0);
        row.setRefreshTokenEnc(pii.encrypt("refresh-from-apple"));
        return row;
    }

    @Test
    void revokeRequestMatchesAppleDocumentation() {
        when(mapper.selectDueRevocations(eq(now), anyInt(), anyInt())).thenReturn(Collections.singletonList(dueRow()));
        when(mapper.markRevoked(eq(31L), eq(now), any())).thenReturn(1);
        AppleTokenService service = new AppleTokenService(mapper, client, pii, audit, alarm);

        assertEquals(1, service.revokeDue(now));

        assertEquals(List.of("https://appleid.apple.com/auth/revoke"), urls);
        Map<String, String> form = forms.get(0);
        assertEquals(Set.of("client_id", "client_secret", "token", "token_type_hint"), form.keySet());
        assertEquals("com.example.app", form.get("client_id"));
        assertEquals("refresh-from-apple", form.get("token"), "撤销的是解密后的 refresh_token 原文");
        assertEquals("refresh_token", form.get("token_type_hint"));
        Jws<Claims> secret = Jwts.parser().setSigningKey(key.getPublic()).parseClaimsJws(form.get("client_secret"));
        assertEquals("ES256", secret.getHeader().getAlgorithm());
        assertEquals("KEYID00000", secret.getHeader().getKeyId());
        assertEquals("TEAMID0000", secret.getBody().getIssuer());
        assertEquals("com.example.app", secret.getBody().getSubject());
        assertEquals("https://appleid.apple.com", secret.getBody().getAudience());
        verify(mapper).markRevoked(eq(31L), eq(now), eq("200"));
    }

    @Test
    void appleUnreachableIsRecordedAndRetriedNeverThrown() {
        failure = new IllegalStateException("connect timed out");
        when(mapper.selectDueRevocations(eq(now), anyInt(), anyInt())).thenReturn(Collections.singletonList(dueRow()));
        when(mapper.markRevokeAttemptFailed(eq(31L), eq(now), any(Date.class), eq("network"), eq(false))).thenReturn(1);
        AppleTokenService service = new AppleTokenService(mapper, client, pii, audit, alarm);

        assertEquals(0, service.revokeDue(now));

        ArgumentCaptor<Date> nextAt = ArgumentCaptor.forClass(Date.class);
        verify(mapper).markRevokeAttemptFailed(eq(31L), eq(now), nextAt.capture(), eq("network"), eq(false));
        assertNotNull(nextAt.getValue());
        assertTrue(nextAt.getValue().after(now), "下一次重试排在以后");
        verify(mapper, never()).markRevoked(anyLong(), any(), any());
        verify(audit).insertBusinessAuditEvent(any());
        verify(alarm, never()).alarm(any(), any());
    }

    @Test
    void missingCredentialsKeepRowPendingWithoutCallingApple() {
        ReflectionTestUtils.setField(client, "privateKey", "");
        when(mapper.selectDueRevocations(eq(now), anyInt(), anyInt())).thenReturn(Collections.singletonList(dueRow()));
        when(mapper.markRevokeAttemptFailed(eq(31L), eq(now), any(Date.class), eq("not_configured"), eq(false)))
                .thenReturn(1);
        AppleTokenService service = new AppleTokenService(mapper, client, pii, audit, alarm);

        assertEquals(0, service.revokeDue(now));
        assertTrue(urls.isEmpty());
        verify(mapper).markRevokeAttemptFailed(eq(31L), eq(now), any(Date.class), eq("not_configured"), eq(false));
    }

    @Test
    void credentialsComeFromConfigurationAndAreNotCommitted() throws IOException {
        Path root = repoRoot();
        String clientSource = new String(Files.readAllBytes(root.resolve(
                "chengyinhub-system/src/main/java/com/chengyinhub/business/appleauth/AppleSignInClient.java")),
                StandardCharsets.UTF_8);
        assertTrue(clientSource.contains("${chengyin.apple.signin.team-id:${APPLE_TEAM_ID:}}"));
        assertTrue(clientSource.contains("${chengyin.apple.signin.key-id:${APPLE_SIGNIN_KEY_ID:}}"));
        assertTrue(clientSource.contains("${chengyin.apple.signin.private-key:${APPLE_SIGNIN_KEY_P8:}}"));

        Pattern pem = Pattern.compile("-----BEGIN (EC )?PRIVATE KEY-----");
        Pattern literalYaml = Pattern.compile("(?m)^\\s*(team-id|key-id|private-key)\\s*:\\s*[^\\s$#]");
        List<String> offenders = new ArrayList<>();
        for (String module : List.of("chengyinhub-admin", "chengyinhub-system", "chengyinhub-common",
                "chengyinhub-framework")) {
            Path main = root.resolve(module).resolve("src/main");
            if (!Files.isDirectory(main)) {
                continue;
            }
            try (Stream<Path> files = Files.walk(main)) {
                for (Path file : (Iterable<Path>) files.filter(Files::isRegularFile)::iterator) {
                    String name = file.getFileName().toString();
                    if (name.endsWith(".p8")) {
                        offenders.add(root.relativize(file).toString());
                        continue;
                    }
                    if (!(name.endsWith(".java") || name.endsWith(".yml") || name.endsWith(".yaml")
                            || name.endsWith(".properties"))) {
                        continue;
                    }
                    String text = new String(Files.readAllBytes(file), StandardCharsets.UTF_8);
                    boolean yaml = !name.endsWith(".java");
                    if (pem.matcher(text).find() || (yaml && text.contains("signin") && literalYaml.matcher(text).find())) {
                        offenders.add(root.relativize(file).toString());
                    }
                }
            }
        }
        assertEquals(List.of(), offenders, "Sign in with Apple 密钥只能来自部署环境，不能进仓库");
        assertFalse(clientSource.contains("BEGIN PRIVATE KEY"));
    }

    private static Path repoRoot() {
        Path dir = Paths.get("").toAbsolutePath();
        while (dir != null && !Files.isDirectory(dir.resolve("chengyinhub-system"))) {
            dir = dir.getParent();
        }
        assertNotNull(dir, "找不到仓库根目录");
        return dir;
    }
}
