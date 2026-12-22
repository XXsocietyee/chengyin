package com.chengyinhub.business.appleauth;

import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.system.service.ISysConfigService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.concurrent.TimeUnit;

/**
 * Sign in with Apple 登录 nonce（AUTH-PROPOSAL A，防 identityToken 重放）。
 *
 * 下发：32 字节随机数的 64 位小写 hex 作 rawNonce；Redis 键 {@code apple:nonce:<sha256hex(rawNonce)>} 存 5 分钟。
 * iOS：request.nonce = sha256hex(rawNonce)，Apple 把它原样写进 identityToken 的 nonce claim；登录时上送 rawNonce。
 * 校验：claims.nonce 必须等于 sha256hex(rawNonce)，且 Redis 键能被本次请求原子删除（DEL 返回 1 = 一次性）。
 *
 * 模式：sys_config {@code apple.login.nonce.mode} = off | shadow | enforce，缺省/非法值按 shadow。
 *   off     —— 不校验、不消费；
 *   shadow  —— 照常校验并消费，任何不通过只记日志，放行（给旧版 iOS 过渡）；
 *   enforce —— 任何不通过都拒绝登录。
 */
@Service
public class AppleLoginNonceService {

    private static final Logger log = LoggerFactory.getLogger(AppleLoginNonceService.class);

    public static final String CONFIG_KEY = "apple.login.nonce.mode";
    static final String KEY_PREFIX = "apple:nonce:";
    static final String RATE_PREFIX = "apple:nonce:rate:";
    static final int TTL_SECONDS = 300;
    static final int RATE_WINDOW_SECONDS = 60;
    /**
     * 同一出口地址每分钟上限。线下活动场地的玩家共用一个出口地址,按单人频率设会把一场活动的人挡在门外;
     * 与 /api/login/apple 的洪泛兜底(#448:60 秒 120 次,按 IP)保持一致。
     */
    static final int RATE_LIMIT_PER_WINDOW = 120;
    private static final SecureRandom RANDOM = new SecureRandom();

    public enum Mode { OFF, SHADOW, ENFORCE }

    /** 校验结论。OK 之外都是「不通过」的原因码（写日志 / 对外 errorCode）。 */
    public enum Outcome { OK, SKIPPED, MISSING, MALFORMED, MISMATCH, REPLAYED_OR_EXPIRED, STORE_UNAVAILABLE }

    public static final class Decision {
        private final Mode mode;
        private final Outcome outcome;

        Decision(Mode mode, Outcome outcome) {
            this.mode = mode;
            this.outcome = outcome;
        }

        public Mode getMode() { return mode; }
        public Outcome getOutcome() { return outcome; }
        /** enforce 下只有 OK 放行；off/shadow 一律放行。 */
        public boolean isAllowed() { return mode != Mode.ENFORCE || outcome == Outcome.OK; }
    }

    @Autowired
    private RedisCache redisCache;
    @Autowired
    private ISysConfigService configService;

    /** 下发 rawNonce；同一客户端 IP 每分钟最多 {@link #RATE_LIMIT_PER_WINDOW} 个，超出返回 null（调用方回 429 语义错误）。 */
    public String issue(String clientIp) {
        String ip = clientIp == null || clientIp.isEmpty() ? "unknown" : clientIp;
        Long count = redisCache.incrementWithinWindow(RATE_PREFIX + ip, RATE_WINDOW_SECONDS, TimeUnit.SECONDS);
        if (count != null && count > RATE_LIMIT_PER_WINDOW) {
            return null;
        }
        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String rawNonce = HexFormat.of().formatHex(raw);
        redisCache.setCacheObject(KEY_PREFIX + sha256Hex(rawNonce), "1", TTL_SECONDS, TimeUnit.SECONDS);
        return rawNonce;
    }

    public Mode mode() {
        String value = configService.selectConfigByKey(CONFIG_KEY);
        if (value == null) {
            return Mode.SHADOW;
        }
        switch (value.trim().toLowerCase()) {
            case "off": return Mode.OFF;
            case "enforce": return Mode.ENFORCE;
            default: return Mode.SHADOW;
        }
    }

    /**
     * @param rawNonce    客户端上送的 rawNonce（可空：旧版 iOS）
     * @param claimNonce  已验签 identityToken 的 nonce claim（可空）
     */
    public Decision verify(String rawNonce, Object claimNonce) {
        Mode mode = mode();
        if (mode == Mode.OFF) {
            return new Decision(mode, Outcome.SKIPPED);
        }
        Outcome outcome = evaluate(rawNonce, claimNonce == null ? null : claimNonce.toString());
        // 每次 Apple 登录恰好一行(off 除外),切 enforce 前按它数「不带 nonce 的登录占比」:
        //   outcome=MISSING 行数 / 全部 "apple login nonce check" 行数。见 docs/api/apple-auth.md 第 7 节。
        if (outcome == Outcome.OK) {
            log.info("apple login nonce check mode={} outcome={}", mode, outcome);
        } else {
            log.warn("apple login nonce check mode={} outcome={}", mode, outcome);
        }
        return new Decision(mode, outcome);
    }

    /**
     * 必须本人在场的场景(注销申请的 Apple 本人确认):不看 {@code apple.login.nonce.mode},nonce 永远必填、一次性。
     * 不写 "apple login nonce check" 日志行,免得混进登录的 MISSING 占比统计;由调用方记录结论。
     */
    public Outcome verifyRequired(String rawNonce, Object claimNonce) {
        return evaluate(rawNonce, claimNonce == null ? null : claimNonce.toString());
    }

    private Outcome evaluate(String rawNonce, String claimNonce) {
        if (rawNonce == null || rawNonce.trim().isEmpty() || claimNonce == null || claimNonce.isEmpty()) {
            return Outcome.MISSING;
        }
        String raw = rawNonce.trim();
        if (raw.length() > 128) {
            return Outcome.MALFORMED;
        }
        String hashed = sha256Hex(raw);
        if (!MessageDigest.isEqual(hashed.getBytes(StandardCharsets.US_ASCII),
                claimNonce.toLowerCase().getBytes(StandardCharsets.US_ASCII))) {
            return Outcome.MISMATCH;
        }
        try {
            // DEL 原子返回是否真的删到了：同一 rawNonce 第二次登录必为 false
            return redisCache.deleteObject(KEY_PREFIX + hashed) ? Outcome.OK : Outcome.REPLAYED_OR_EXPIRED;
        } catch (RuntimeException e) {
            return Outcome.STORE_UNAVAILABLE;
        }
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
