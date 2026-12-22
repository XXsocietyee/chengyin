package com.chengyinhub.common.utils.apple;

import io.jsonwebtoken.JwtBuilder;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.Date;

/**
 * 测试用假 Apple:运行时生成 RSA 密钥,把公钥作为 JWKS 交给真的 {@link AppleIdTokenVerifier},
 * 再按需签出 identityToken(sub / aud / iat / nonce 可控)。不联网,不含任何真实密钥。
 * 用完必须 {@link #close()},恢复默认 JWKS 来源。
 */
public final class FakeAppleIdentity implements AutoCloseable {

    public static final String KID = "fake-kid";
    private final KeyPair key;
    private final KeyPair otherKey;

    public FakeAppleIdentity() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        key = generator.generateKeyPair();
        otherKey = generator.generateKeyPair();
        String jwks = "{\"keys\":[" + jwk(KID, key) + "]}";
        AppleIdTokenVerifier.useForTest(() -> jwks, System::currentTimeMillis);
    }

    /** 由假 Apple 签名、iss 正确的 identityToken。 */
    public String token(String audience, String sub, long issuedAtMillis, String nonceClaim) {
        return builder(audience, sub, issuedAtMillis, nonceClaim).signWith(SignatureAlgorithm.RS256, key.getPrivate()).compact();
    }

    /** 同样内容,但用不在 JWKS 里的另一把密钥签名(验签必须失败)。 */
    public String tokenSignedByOtherKey(String audience, String sub, long issuedAtMillis, String nonceClaim) {
        return builder(audience, sub, issuedAtMillis, nonceClaim).signWith(SignatureAlgorithm.RS256, otherKey.getPrivate()).compact();
    }

    private static JwtBuilder builder(String audience, String sub, long issuedAtMillis, String nonceClaim) {
        JwtBuilder builder = Jwts.builder()
                .setHeaderParam("kid", KID)
                .setIssuer("https://appleid.apple.com")
                .setAudience(audience)
                .setSubject(sub)
                .setIssuedAt(new Date(issuedAtMillis))
                .setExpiration(new Date(System.currentTimeMillis() + 600_000));
        if (nonceClaim != null) {
            builder.claim("nonce", nonceClaim);
        }
        return builder;
    }

    @Override
    public void close() {
        AppleIdTokenVerifier.resetForTest();
    }

    private static String jwk(String kid, KeyPair key) {
        RSAPublicKey pub = (RSAPublicKey) key.getPublic();
        Base64.Encoder enc = Base64.getUrlEncoder().withoutPadding();
        return "{\"kty\":\"RSA\",\"kid\":\"" + kid + "\",\"use\":\"sig\",\"alg\":\"RS256\",\"n\":\""
                + enc.encodeToString(unsigned(pub.getModulus().toByteArray())) + "\",\"e\":\""
                + enc.encodeToString(unsigned(pub.getPublicExponent().toByteArray())) + "\"}";
    }

    private static byte[] unsigned(byte[] bytes) {
        if (bytes.length > 1 && bytes[0] == 0) {
            byte[] out = new byte[bytes.length - 1];
            System.arraycopy(bytes, 1, out, 0, out.length);
            return out;
        }
        return bytes;
    }
}
