package com.chengyinhub.framework.web.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * 密码登录的尝试次数。先占用一次机会再比对密码，并发请求因此不能多试；占用与上锁在同一段脚本里完成。
 * 计不了数就不放行：Redis 异常一律抛 {@link Unavailable}。
 */
@Component
public class PasswordSignInLimiter {
    private static final Logger log = LoggerFactory.getLogger(PasswordSignInLimiter.class);
    private static final int PHONE_TRIES = 5;
    private static final long PHONE_LOCK_MILLIS = 10 * 60_000L;
    private static final int ADDRESS_TRIES = 10;
    private static final long ADDRESS_WINDOW_MILLIS = 60_000L;

    /** 返回 0 = 已占用一次；大于 0 = 已用完，值为剩余毫秒。用掉最后一次时重新计时，所以锁从第五次开始算。 */
    private static final DefaultRedisScript<Long> TAKE = new DefaultRedisScript<>(
            "local limit = tonumber(ARGV[1]) "
                    + "if tonumber(redis.call('get', KEYS[1]) or '0') >= limit then "
                    + "local left = redis.call('pttl', KEYS[1]) "
                    + "if left < 0 then redis.call('pexpire', KEYS[1], ARGV[2]); left = tonumber(ARGV[2]) end "
                    + "return math.max(left, 1) end "
                    + "local used = redis.call('incr', KEYS[1]) "
                    + "if used == 1 or used == limit then redis.call('pexpire', KEYS[1], ARGV[2]) end "
                    + "return 0",
            Long.class);

    private final StringRedisTemplate redis;

    public PasswordSignInLimiter(StringRedisTemplate redis) {
        this.redis = redis;
    }

    /** @return 0 = 可以继续；否则为多少秒后再试 */
    public long takeForAddress(String address) {
        return take("password_sign_in_address_" + address, ADDRESS_TRIES, ADDRESS_WINDOW_MILLIS);
    }

    /** 号码是否存在都照样计数，锁定因此不透露任何信息。 */
    public long takeForPhone(String phone) {
        return take(phoneKey(phone), PHONE_TRIES, PHONE_LOCK_MILLIS);
    }

    public void clearPhone(String phone) {
        try {
            redis.delete(phoneKey(phone));
        } catch (RuntimeException failure) {
            throw unavailable(failure);
        }
    }

    private long take(String key, int limit, long millis) {
        Long left;
        try {
            left = redis.execute(TAKE, List.of(key), Integer.toString(limit), Long.toString(millis));
        } catch (RuntimeException failure) {
            throw unavailable(failure);
        }
        if (left == null) {
            throw new Unavailable();
        }
        return (left + 999) / 1000;
    }

    private static Unavailable unavailable(RuntimeException failure) {
        // 键里有手机号，异常消息可能带键：只记类型。
        log.error("密码登录计数不可用，已拒绝登录: type={}", failure.getClass().getSimpleName());
        return new Unavailable();
    }

    private static String phoneKey(String phone) {
        return "password_sign_in_phone_" + phone;
    }

    public static final class Unavailable extends RuntimeException {
        private static final long serialVersionUID = 1L;
    }
}
