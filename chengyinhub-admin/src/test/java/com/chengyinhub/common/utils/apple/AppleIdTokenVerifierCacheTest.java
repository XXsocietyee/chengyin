package com.chengyinhub.common.utils.apple;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.Date;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** AUTH-PROPOSAL D：JWKS 按 kid 缓存 24h，未命中强制刷新一次（假 Apple JWKS，不联网）。 */
class AppleIdTokenVerifierCacheTest {

    private static final String CLIENT_ID = "com.chengyin.app";

    private final AtomicInteger fetches = new AtomicInteger();
    private final AtomicLong now = new AtomicLong(1_000_000L);
    private final AtomicReference<String> jwks = new AtomicReference<>();
    private KeyPair keyA;
    private KeyPair keyB;

    @BeforeEach
    void setUp() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        keyA = generator.generateKeyPair();
        keyB = generator.generateKeyPair();
        jwks.set(jwks(jwk("kid-a", keyA)));
        AppleIdTokenVerifier.useForTest(() -> {
            fetches.incrementAndGet();
            String body = jwks.get();
            if (body == null) {
                throw new RuntimeException("apple unreachable");
            }
            return body;
        }, now::get);
    }

    @AfterEach
    void tearDown() {
        AppleIdTokenVerifier.resetForTest();
    }

    @Test
    void secondLoginWithinTtlUsesCachedKey() {
        Claims first = AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        Claims second = AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-2"), CLIENT_ID);

        assertEquals("sub-1", first.getSubject());
        assertEquals("sub-2", second.getSubject());
        assertEquals(1, fetches.get());
    }

    @Test
    void appleUnreachableWithinTtlStillVerifies() {
        AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        jwks.set(null);
        now.addAndGet(AppleIdTokenVerifier.KEY_TTL_MS - 1);

        assertEquals("sub-1", AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID).getSubject());
        assertEquals(1, fetches.get());
    }

    @Test
    void expiredEntryIsRefreshedAndFailsClosedWhenAppleIsDown() {
        AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        now.addAndGet(AppleIdTokenVerifier.KEY_TTL_MS);
        AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        assertEquals(2, fetches.get());

        now.addAndGet(AppleIdTokenVerifier.KEY_TTL_MS);
        jwks.set(null);
        assertThrows(RuntimeException.class,
                () -> AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID));
    }

    @Test
    void unknownKidForcesOneRefreshAndPicksUpRotatedKey() {
        AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        jwks.set(jwks(jwk("kid-a", keyA) + "," + jwk("kid-b", keyB)));
        now.addAndGet(AppleIdTokenVerifier.FORCED_REFRESH_MIN_INTERVAL_MS);

        assertEquals("sub-b", AppleIdTokenVerifier.verify(token("kid-b", keyB, "sub-b"), CLIENT_ID).getSubject());
        assertEquals(2, fetches.get());
        // kid-a 仍在新集合里，不需要再拉
        AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        assertEquals(2, fetches.get());
    }

    @Test
    void repeatedUnknownKidsAreThrottled() {
        AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        now.addAndGet(AppleIdTokenVerifier.FORCED_REFRESH_MIN_INTERVAL_MS);

        assertThrows(RuntimeException.class,
                () -> AppleIdTokenVerifier.verify(token("kid-x", keyB, "sub"), CLIENT_ID));
        assertThrows(RuntimeException.class,
                () -> AppleIdTokenVerifier.verify(token("kid-y", keyB, "sub"), CLIENT_ID));
        assertEquals(2, fetches.get());
    }

    @Test
    void wrongAudienceStillRejectedWithCachedKey() {
        AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), CLIENT_ID);
        assertThrows(RuntimeException.class,
                () -> AppleIdTokenVerifier.verify(token("kid-a", keyA, "sub-1"), "com.other.app"));
    }

    private static String token(String kid, KeyPair key, String sub) {
        long t = System.currentTimeMillis();
        return Jwts.builder()
                .setHeaderParam("kid", kid)
                .setIssuer("https://appleid.apple.com")
                .setAudience(CLIENT_ID)
                .setSubject(sub)
                .setIssuedAt(new Date(t))
                .setExpiration(new Date(t + 600_000))
                .signWith(SignatureAlgorithm.RS256, key.getPrivate())
                .compact();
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

    private static String jwks(String keys) {
        return "{\"keys\":[" + keys + "]}";
    }
}
