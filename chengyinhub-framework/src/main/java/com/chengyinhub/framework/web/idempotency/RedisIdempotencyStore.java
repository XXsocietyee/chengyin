package com.chengyinhub.framework.web.idempotency;

import java.time.Duration;
import java.util.Collections;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;

/** Redis 实现:SET NX PX 抢占 + Lua 比较删除。只用既有连接配置,不新增 Redis 配置。 */
public class RedisIdempotencyStore implements IdempotencyStore
{
    private static final DefaultRedisScript<Long> COMPARE_AND_DELETE = new DefaultRedisScript<>(
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            Long.class);

    private final StringRedisTemplate redis;

    public RedisIdempotencyStore(StringRedisTemplate redis)
    {
        this.redis = redis;
    }

    @Override
    public String putIfAbsent(String key, String value, Duration ttl)
    {
        Boolean stored = redis.opsForValue().setIfAbsent(key, value, ttl);
        if (Boolean.TRUE.equals(stored)) return null;
        String existing = redis.opsForValue().get(key);
        // 抢占失败但读到空:前一记录恰好过期,按「处理中」回给客户端,让它稍后重试,而不是并发执行。
        return existing == null ? IdempotencyRecord.processing("expired").encode() : existing;
    }

    @Override
    public void put(String key, String value, Duration ttl)
    {
        redis.opsForValue().set(key, value, ttl);
    }

    @Override
    public void removeIfEquals(String key, String expected)
    {
        redis.execute(COMPARE_AND_DELETE, Collections.singletonList(key), expected);
    }
}
