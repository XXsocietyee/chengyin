package com.chengyinhub.business.service.support;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

/**
 * Failed tester-code attempts per member and per client address. Only failures count, so a guesser who is
 * over the limit learns nothing even from a correct code. The address is stored as a hash, never in clear.
 */
@Component
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioTesterAttempts {
    static final int MEMBER_LIMIT = 5, ADDRESS_LIMIT = 20;
    static final long WINDOW_MILLIS = 15 * 60 * 1000L;
    private static final String PREFIX = "studio:tester:fail:";
    private static final DefaultRedisScript<Long> FAIL = new DefaultRedisScript<>("""
        for i, key in ipairs(KEYS) do
            if redis.call('INCR', key) == 1 then redis.call('PEXPIRE', key, ARGV[1]) end
            if redis.call('PTTL', key) < 0 then redis.call('PEXPIRE', key, ARGV[1]) end
        end
        return 1
        """, Long.class);

    private final StringRedisTemplate redis;

    public StudioTesterAttempts(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public boolean blocked(long member, String address) {
        var values = redis.opsForValue().multiGet(keys(member, address));
        return values == null || over(values.get(0), MEMBER_LIMIT) || over(values.get(1), ADDRESS_LIMIT);
    }

    public void fail(long member, String address) {
        redis.execute(FAIL, keys(member, address), Long.toString(WINDOW_MILLIS));
    }

    private static boolean over(String value, int limit) {
        if (value == null) return false;
        try {
            return Long.parseLong(value) >= limit;
        } catch (NumberFormatException damaged) {
            return true;
        }
    }

    static List<String> keys(long member, String address) {
        String where = address == null || address.isBlank() ? "unknown" : address.strip();
        return List.of(PREFIX + "m:" + member, PREFIX + "a:" + sha256(where));
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(("studio.tester.address.v1\n" + value).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
