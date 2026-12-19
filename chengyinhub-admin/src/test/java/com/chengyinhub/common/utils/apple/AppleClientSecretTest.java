package com.chengyinhub.common.utils.apple;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.Test;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** ES256 client_secret：用测试时现生成的 P-256 key 签发并验签；仓库里不放任何真实或固定密钥。 */
class AppleClientSecretTest {

    @Test
    void signsEs256SecretWithAppleRequiredClaims() throws Exception {
        KeyPair key = p256();
        String pem = "-----BEGIN PRIVATE KEY-----\\n"
                + Base64.getMimeEncoder().encodeToString(key.getPrivate().getEncoded()).replace("\r\n", "\\n")
                + "\\n-----END PRIVATE KEY-----";
        long now = System.currentTimeMillis();

        String secret = AppleClientSecret.create("TEAM123456", "KEY1234567", "com.chengyin.app", pem, now);

        Jws<Claims> jws = Jwts.parser().setSigningKey(key.getPublic()).parseClaimsJws(secret);
        assertEquals("ES256", jws.getHeader().getAlgorithm());
        assertEquals("KEY1234567", jws.getHeader().getKeyId());
        assertEquals("TEAM123456", jws.getBody().getIssuer());
        assertEquals("com.chengyin.app", jws.getBody().getSubject());
        assertEquals("https://appleid.apple.com", jws.getBody().getAudience());
        assertTrue(jws.getBody().getExpiration().getTime() - now <= AppleClientSecret.LIFETIME_MS);
        // JOSE 签名长度固定 64 字节（不是 DER）
        assertEquals(64, Base64.getUrlDecoder().decode(secret.split("\\.")[2]).length);
    }

    @Test
    void missingOrBadKeyMaterialFailsWithoutEchoingIt() {
        assertThrows(IllegalStateException.class,
                () -> AppleClientSecret.create("T", "K", "c", "", 0L));
        IllegalStateException bad = assertThrows(IllegalStateException.class,
                () -> AppleClientSecret.create("T", "K", "c", "not-a-key-material", 0L));
        assertFalse(bad.getMessage().contains("not-a-key-material"));
    }

    static KeyPair p256() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        return generator.generateKeyPair();
    }
}
