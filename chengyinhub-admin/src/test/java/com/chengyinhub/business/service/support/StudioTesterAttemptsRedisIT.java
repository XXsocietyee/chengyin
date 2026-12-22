package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;

/** Explicit scratch Redis only, same guard as StudioVaultRedisIT. Runs the production Lua for failed tries. */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_STUDIO_REDIS_IT", matches = "1")
class StudioTesterAttemptsRedisIT {
    private LettuceConnectionFactory factory;
    private StringRedisTemplate redis;

    @BeforeEach void setup() {
        assertEquals("github-hosted", System.getenv("RUNNER_ENVIRONMENT"));
        assertEquals("127.0.0.1", System.getenv("CHENGYIN_AI_REDIS_IT_HOST"));
        assertEquals("15", System.getenv("CHENGYIN_AI_REDIS_IT_DATABASE"));
        var config = new RedisStandaloneConfiguration("127.0.0.1", Integer.parseInt(System.getenv("CHENGYIN_AI_REDIS_IT_PORT")));
        config.setDatabase(15);
        String password = System.getenv("CHENGYIN_AI_REDIS_IT_PASSWORD");
        if (password != null && !password.isEmpty()) config.setPassword(password);
        factory = new LettuceConnectionFactory(config);
        factory.afterPropertiesSet();
        redis = new StringRedisTemplate(factory);
    }

    @AfterEach void teardown() {
        if (factory != null) factory.destroy();
    }

    @Test void failuresCountPerMemberAndPerAddressWithAWindow() {
        long member = 900_000_000L + (System.nanoTime() & 0xffffff);
        String address = "198.51.100." + (System.nanoTime() & 0x7f);
        var attempts = new StudioTesterAttempts(redis);
        var keys = StudioTesterAttempts.keys(member, address);
        try {
            for (int i = 0; i < StudioTesterAttempts.MEMBER_LIMIT; i++) {
                assertFalse(attempts.blocked(member, address), "try " + i);
                attempts.fail(member, address);
            }
            assertTrue(attempts.blocked(member, address));
            assertFalse(attempts.blocked(member + 1, "198.51.100.200"), "another person on another address is free");
            assertFalse(attempts.blocked(member + 1, address), "5 failures do not reach the address limit of 20");
            long ttl = redis.getExpire(keys.get(0), java.util.concurrent.TimeUnit.MILLISECONDS);
            assertTrue(ttl > 0 && ttl <= StudioTesterAttempts.WINDOW_MILLIS, Long.toString(ttl));
            assertTrue(redis.getExpire(keys.get(1), java.util.concurrent.TimeUnit.MILLISECONDS) > 0);
            redis.opsForValue().set(keys.get(0), "damaged");
            assertTrue(attempts.blocked(member, address), "an unreadable counter fails closed");
        } finally {
            redis.delete(keys);
        }
    }
}
