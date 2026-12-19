package com.chengyinhub.business.appleauth;

import com.chengyinhub.system.service.ISysConfigService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 假 Apple：记录 form、按预设回包；验证 /auth/token 与 /auth/revoke 的请求与结果映射。 */
class AppleSignInClientTest {

    private final List<String> urls = new ArrayList<>();
    private final List<Map<String, String>> forms = new ArrayList<>();
    private AppleAuthHttp.Response next;
    private RuntimeException failure;
    private KeyPair key;
    private AppleSignInClient client;

    @BeforeEach
    void setUp() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        key = generator.generateKeyPair();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("apple.clientId")).thenReturn("com.chengyin.app");
        client = new AppleSignInClient();
        ReflectionTestUtils.setField(client, "configService", config);
        ReflectionTestUtils.setField(client, "teamId", "TEAM123456");
        ReflectionTestUtils.setField(client, "keyId", "KEY1234567");
        ReflectionTestUtils.setField(client, "privateKey",
                Base64.getEncoder().encodeToString(key.getPrivate().getEncoded()));
        client.setHttpForTest((url, form) -> {
            urls.add(url);
            forms.add(form);
            if (failure != null) {
                throw failure;
            }
            return next;
        });
    }

    @Test
    void exchangeSendsSignedSecretAndReturnsRefreshTokenAndSub() {
        next = new AppleAuthHttp.Response(200, "{\"access_token\":\"a\",\"refresh_token\":\"r-123\",\"id_token\":\""
                + idToken("apple-sub-1") + "\"}");

        AppleSignInClient.TokenResult result = client.exchangeCode("code-1");

        assertTrue(result.isOk());
        assertEquals("r-123", result.getRefreshToken());
        assertEquals("apple-sub-1", result.getSubject());
        assertEquals(AppleSignInClient.TOKEN_URL, urls.get(0));
        Map<String, String> form = forms.get(0);
        assertEquals("com.chengyin.app", form.get("client_id"));
        assertEquals("authorization_code", form.get("grant_type"));
        assertEquals("code-1", form.get("code"));
        Claims secret = Jwts.parser().setSigningKey(key.getPublic()).parseClaimsJws(form.get("client_secret")).getBody();
        assertEquals("TEAM123456", secret.getIssuer());
        assertEquals("com.chengyin.app", secret.getSubject());
    }

    @Test
    void exchangeFailureReportsAppleErrorOnly() {
        next = new AppleAuthHttp.Response(400, "{\"error\":\"invalid_grant\"}");
        AppleSignInClient.TokenResult result = client.exchangeCode("used-code");
        assertFalse(result.isOk());
        assertEquals("invalid_grant", result.getError());

        failure = new IllegalStateException("timeout");
        assertEquals("network", client.exchangeCode("code").getError());
    }

    @Test
    void notConfiguredSkipsAppleEntirely() {
        ReflectionTestUtils.setField(client, "privateKey", "");

        assertFalse(client.isConfigured());
        assertEquals("not_configured", client.exchangeCode("code").getError());
        assertEquals(AppleSignInClient.RevokeOutcome.RETRY, client.revokeRefreshToken("r").getOutcome());
        assertTrue(urls.isEmpty());
    }

    @Test
    void revokeMapsAppleResponses() {
        next = new AppleAuthHttp.Response(200, "");
        assertEquals(AppleSignInClient.RevokeOutcome.REVOKED, client.revokeRefreshToken("r-123").getOutcome());
        assertEquals(AppleSignInClient.REVOKE_URL, urls.get(0));
        assertEquals("r-123", forms.get(0).get("token"));
        assertEquals("refresh_token", forms.get(0).get("token_type_hint"));

        next = new AppleAuthHttp.Response(400, "{\"error\":\"invalid_grant\"}");
        assertEquals(AppleSignInClient.RevokeOutcome.ALREADY_INVALID, client.revokeRefreshToken("r").getOutcome());

        next = new AppleAuthHttp.Response(400, "{\"error\":\"invalid_client\"}");
        AppleSignInClient.RevokeResult invalidClient = client.revokeRefreshToken("r");
        assertEquals(AppleSignInClient.RevokeOutcome.RETRY, invalidClient.getOutcome());
        assertEquals("invalid_client", invalidClient.getDetail());

        next = new AppleAuthHttp.Response(503, "<html>");
        assertEquals("http_503", client.revokeRefreshToken("r").getDetail());
    }

    private static String idToken(String sub) {
        Base64.Encoder enc = Base64.getUrlEncoder().withoutPadding();
        return enc.encodeToString("{\"alg\":\"RS256\"}".getBytes(StandardCharsets.UTF_8)) + "."
                + enc.encodeToString(("{\"sub\":\"" + sub + "\"}").getBytes(StandardCharsets.UTF_8)) + ".sig";
    }
}
