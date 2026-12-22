package com.chengyinhub.common.utils.apple;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.common.utils.http.HttpUtils;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.Jwts;

import java.math.BigInteger;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

/**
 * Sign in with Apple 的 identityToken（JWT，RS256）校验工具。
 *
 * 纯逻辑、无 Spring 依赖；clientId（App bundleId / Service ID）由调用方传入作 aud 校验。
 * 流程：
 *   1. 解析 JWT header 取 kid；
 *   2. 按 kid 取 Apple 公钥：先查进程内缓存（每个 kid 缓存 24 小时），未命中或过期才拉
 *      Apple 公钥集 JWKS（https://appleid.apple.com/auth/keys）并整体刷新缓存；
 *   3. 用 key 的 n/e（base64url）构造 RSAPublicKey；
 *   4. jjwt 验签（exp 由 jjwt 自动校验），并校验 iss / aud。
 *
 * JWKS 缓存（AUTH-PROPOSAL D）：Apple 端抖动时，缓存期内登录不受影响。kid 未命中时强制刷新一次；
 * 为防随机 kid 把每次请求都放大成一次 Apple 拉取，未命中触发的强制刷新最短间隔 {@link #FORCED_REFRESH_MIN_INTERVAL_MS}。
 *
 * jjwt 版本为 0.9.1：用 Jwts.parser().setSigningKey(PublicKey) 风格（非 0.11+ 的 parserBuilder）。
 *
 * @author chengyin
 */
public class AppleIdTokenVerifier {

    private static final String APPLE_ISS = "https://appleid.apple.com";
    private static final String APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

    /** 每个 kid 的公钥缓存时长：24 小时。 */
    static final long KEY_TTL_MS = 24L * 60 * 60 * 1000;
    /** kid 未命中触发强制刷新的最短间隔。 */
    static final long FORCED_REFRESH_MIN_INTERVAL_MS = 60L * 1000;

    private static final Map<String, CachedKey> KEY_CACHE = new ConcurrentHashMap<>();
    private static final Object REFRESH_LOCK = new Object();
    private static volatile long lastForcedRefreshAt = Long.MIN_VALUE / 2;

    private static volatile Supplier<String> jwksFetcher = () -> HttpUtils.sendGetWithRetry(APPLE_KEYS_URL);
    private static volatile LongSupplier clock = System::currentTimeMillis;

    private static final class CachedKey {
        final PublicKey key;
        final long fetchedAt;

        CachedKey(PublicKey key, long fetchedAt) {
            this.key = key;
            this.fetchedAt = fetchedAt;
        }
    }

    /**
     * 校验 Apple identityToken，校验通过返回 Claims（含 sub=appleId、email、nonce 等）。
     * 任意一步失败抛 RuntimeException，调用方捕获后返回友好错误。
     *
     * @param identityToken 客户端 Apple 登录回传的 identityToken（JWT）
     * @param clientId      期望的 aud（App 的 bundleId / Service ID）
     * @return 验签通过的 Claims
     */
    public static Claims verify(String identityToken, String clientId) {
        if (identityToken == null || identityToken.isEmpty()) {
            throw new RuntimeException("identityToken 为空");
        }

        // 1. 取 header.kid（不验签解析 header）
        String kid = parseKid(identityToken);
        if (kid == null || kid.isEmpty()) {
            throw new RuntimeException("identityToken 缺少 kid");
        }

        // 2. 按 kid 取公钥（24h 缓存，未命中强制刷新一次）
        PublicKey publicKey = publicKeyFor(kid);
        if (publicKey == null) {
            throw new RuntimeException("未在 Apple JWKS 中找到匹配的公钥");
        }

        // 3. jjwt 验签（exp 自动校验），取 Claims
        Claims claims;
        try {
            Jws<Claims> jws = Jwts.parser()
                    .setSigningKey(publicKey)
                    .parseClaimsJws(identityToken);
            claims = jws.getBody();
        } catch (Exception e) {
            throw new RuntimeException("identityToken 验签失败: " + e.getMessage());
        }

        // 校验 iss / aud
        if (!APPLE_ISS.equals(claims.getIssuer())) {
            throw new RuntimeException("identityToken iss 非法");
        }
        if (clientId == null || !clientId.equals(claims.getAudience())) {
            throw new RuntimeException("identityToken aud 与 clientId 不匹配");
        }

        return claims;
    }

    /**
     * 按 kid 取公钥：缓存命中且未过期直接返回；否则刷新一次 JWKS 再查。
     * 刷新失败时抛出（调用方按「Apple 身份校验失败」处理），不会用过期公钥兜底。
     */
    static PublicKey publicKeyFor(String kid) {
        long now = clock.getAsLong();
        CachedKey cached = KEY_CACHE.get(kid);
        if (cached != null && now - cached.fetchedAt < KEY_TTL_MS) {
            return cached.key;
        }
        synchronized (REFRESH_LOCK) {
            now = clock.getAsLong();
            cached = KEY_CACHE.get(kid);
            if (cached != null && now - cached.fetchedAt < KEY_TTL_MS) {
                return cached.key; // 其他线程刚刷新过
            }
            boolean expiredHit = cached != null;
            if (!expiredHit && now - lastForcedRefreshAt < FORCED_REFRESH_MIN_INTERVAL_MS) {
                return null; // 未知 kid，且刚强制刷新过：不再放大到 Apple
            }
            refreshKeys(now);
            if (!expiredHit) {
                lastForcedRefreshAt = now;
            }
            CachedKey fresh = KEY_CACHE.get(kid);
            return fresh != null && now - fresh.fetchedAt < KEY_TTL_MS ? fresh.key : null;
        }
    }

    /** 拉 JWKS 并整体替换缓存（Apple 已轮换掉的 kid 随之移除）。 */
    private static void refreshKeys(long now) {
        String result = jwksFetcher.get();
        if (result == null || result.isEmpty()) {
            throw new RuntimeException("获取 Apple 公钥失败");
        }
        JSONObject root = JSON.parseObject(result);
        JSONArray keys = root == null ? null : root.getJSONArray("keys");
        if (keys == null) {
            throw new RuntimeException("Apple JWKS 格式异常");
        }
        Map<String, CachedKey> next = new ConcurrentHashMap<>();
        for (int i = 0; i < keys.size(); i++) {
            JSONObject key = keys.getJSONObject(i);
            String kid = key.getString("kid");
            if (kid == null || kid.isEmpty()) {
                continue;
            }
            next.put(kid, new CachedKey(buildPublicKey(key.getString("n"), key.getString("e")), now));
        }
        if (next.isEmpty()) {
            throw new RuntimeException("Apple JWKS 为空");
        }
        KEY_CACHE.clear();
        KEY_CACHE.putAll(next);
    }

    /**
     * 解析 JWT header（第一段 base64url）取 kid。
     */
    private static String parseKid(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length < 2) {
                throw new RuntimeException("identityToken 格式非法");
            }
            String headerJson = new String(Base64.getUrlDecoder().decode(parts[0]));
            JSONObject header = JSON.parseObject(headerJson);
            return header.getString("kid");
        } catch (Exception e) {
            throw new RuntimeException("解析 identityToken header 失败: " + e.getMessage());
        }
    }

    /**
     * 用 JWK 的 n/e（base64url 编码）构造 RSA 公钥。
     */
    private static PublicKey buildPublicKey(String n, String e) {
        try {
            BigInteger modulus = new BigInteger(1, Base64.getUrlDecoder().decode(n));
            BigInteger exponent = new BigInteger(1, Base64.getUrlDecoder().decode(e));
            RSAPublicKeySpec spec = new RSAPublicKeySpec(modulus, exponent);
            return KeyFactory.getInstance("RSA").generatePublic(spec);
        } catch (Exception ex) {
            throw new RuntimeException("构造 Apple 公钥失败: " + ex.getMessage());
        }
    }

    // ---- 仅测试使用：替换 JWKS 来源与时钟、清空缓存 ----

    static void useForTest(Supplier<String> fetcher, LongSupplier testClock) {
        jwksFetcher = fetcher;
        clock = testClock;
        resetCacheForTest();
    }

    static void resetForTest() {
        jwksFetcher = () -> HttpUtils.sendGetWithRetry(APPLE_KEYS_URL);
        clock = System::currentTimeMillis;
        resetCacheForTest();
    }

    private static void resetCacheForTest() {
        synchronized (REFRESH_LOCK) {
            KEY_CACHE.clear();
            lastForcedRefreshAt = Long.MIN_VALUE / 2;
        }
    }
}
