package com.chengyinhub.business.service.impl;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.function.LongSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

/**
 * 在场名单只活在 Redis 里。
 *
 * <ul>
 *   <li>名单 {@code play:presence:v1:list:<kind>:<id>[:<city>]}:ZSET,成员 = 会员 id,分数 = 最后一次心跳毫秒。
 *       每次写都先清掉 150 秒前的条目、再按最旧裁到 {@link #MAX_LIST} 人、再续 150 秒过期。</li>
 *   <li>本人索引 {@code play:presence:v1:member:<id>}:ZSET,本人当前在哪几份名单里(最多 {@link #MAX_OWN_LISTS} 份),
 *       只用于「不让看 / 注销」时把本人从名单里摘掉;同样 150 秒过期。</li>
 *   <li>限流 {@code play:presence:v1:rate:<id>}:60 秒固定窗口计数。</li>
 * </ul>
 * 每个 key 都带过期。名单里被展示的人<b>不</b>额外建 key(personRef 是算出来的,不存)。
 *
 * <p>Redis 不可用时所有方法返回 {@code null} / 安静失败,并在 {@link #BREAKER_MS} 内不再碰 Redis;
 * 同时最多 {@link #MAX_CONCURRENT} 个请求在用 Redis,拿不到许可直接按不可用处理 —— 不占满共享连接池、不拖慢别的接口。
 * 日志只写异常类型,不写 key、会员 id 或名单。
 */
@Component
public class PlayPresenceRedisStore
{
    private static final Logger log = LoggerFactory.getLogger(PlayPresenceRedisStore.class);

    public static final String PREFIX = "play:presence:v1:";
    public static final long TTL_MS = 150_000L;
    public static final int MAX_LIST = 5000;
    public static final int MAX_OWN_LISTS = 8;
    public static final int RATE_WINDOW_MS = 60_000;
    /** 60 秒内每人最多这么多次(两台设备各一次心跳 + 切换回答 + 离开,留足余量) */
    public static final int RATE_MAX = 10;
    public static final long BREAKER_MS = 30_000L;
    public static final int MAX_CONCURRENT = 4;

    /** KEYS: rate;ARGV: windowMs, max → 1 放行 / 0 超限 */
    static final DefaultRedisScript<Long> RATE = new DefaultRedisScript<>(
            "local n = redis.call('INCR', KEYS[1]) "
            + "if n == 1 then redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1])) end "
            + "if n > tonumber(ARGV[2]) then return 0 end return 1", Long.class);

    /**
     * KEYS: list, ownIndex;ARGV: now, ttl, maxList, maxOwn, limit, me, mates...
     * → {newest(按最后心跳倒序,最多 limit 人), 在场的队友}
     */
    @SuppressWarnings("rawtypes")
    static final DefaultRedisScript<List> HEARTBEAT = new DefaultRedisScript<>(
            "local now = tonumber(ARGV[1]) local ttl = tonumber(ARGV[2]) local cutoff = now - ttl "
            + "redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', cutoff) "
            + "redis.call('ZADD', KEYS[1], now, ARGV[6]) "
            + "local size = redis.call('ZCARD', KEYS[1]) local max = tonumber(ARGV[3]) "
            + "if size > max then redis.call('ZREMRANGEBYRANK', KEYS[1], 0, size - max - 1) end "
            + "redis.call('PEXPIRE', KEYS[1], ttl) "
            + "redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', cutoff) "
            + "redis.call('ZADD', KEYS[2], now, KEYS[1]) "
            + "local own = redis.call('ZCARD', KEYS[2]) local maxOwn = tonumber(ARGV[4]) "
            + "if own > maxOwn then redis.call('ZREMRANGEBYRANK', KEYS[2], 0, own - maxOwn - 1) end "
            + "redis.call('PEXPIRE', KEYS[2], ttl) "
            + "local newest = redis.call('ZREVRANGEBYSCORE', KEYS[1], '+inf', '(' .. cutoff, 'LIMIT', 0, tonumber(ARGV[5])) "
            + "local mates = {} "
            + "for i = 7, #ARGV do local s = redis.call('ZSCORE', KEYS[1], ARGV[i]) "
            + "if s and tonumber(s) > cutoff then mates[#mates + 1] = ARGV[i] end end "
            + "return {newest, mates}", List.class);

    /** 只读版(邀请 PR 反查 personRef 用):KEYS: list;ARGV: now, ttl, limit, mates... */
    @SuppressWarnings("rawtypes")
    static final DefaultRedisScript<List> PEEK = new DefaultRedisScript<>(
            "local cutoff = tonumber(ARGV[1]) - tonumber(ARGV[2]) "
            + "local newest = redis.call('ZREVRANGEBYSCORE', KEYS[1], '+inf', '(' .. cutoff, 'LIMIT', 0, tonumber(ARGV[3])) "
            + "local mates = {} "
            + "for i = 4, #ARGV do local s = redis.call('ZSCORE', KEYS[1], ARGV[i]) "
            + "if s and tonumber(s) > cutoff then mates[#mates + 1] = ARGV[i] end end "
            + "return {newest, mates}", List.class);

    /** KEYS: ownIndex, lists...;ARGV: me, dropIndex(1/0) → 从这些名单摘掉本人,并从索引里去掉这些名单 */
    static final DefaultRedisScript<Long> REMOVE = new DefaultRedisScript<>(
            "for i = 2, #KEYS do redis.call('ZREM', KEYS[i], ARGV[1]) redis.call('ZREM', KEYS[1], KEYS[i]) end "
            + "if ARGV[2] == '1' then redis.call('DEL', KEYS[1]) end return #KEYS - 1", Long.class);

    @Autowired
    private StringRedisTemplate redis;

    private LongSupplier clock = System::currentTimeMillis;
    private final Semaphore permits = new Semaphore(MAX_CONCURRENT);
    private volatile long downUntil;

    public PlayPresenceRedisStore()
    {
    }

    PlayPresenceRedisStore(StringRedisTemplate redis, LongSupplier clock)
    {
        this.redis = redis;
        this.clock = clock;
    }

    public static String listKey(String scopeListKey)
    {
        return PREFIX + "list:" + scopeListKey;
    }

    static String ownKey(long memberId)
    {
        return PREFIX + "member:" + memberId;
    }

    static String rateKey(long memberId)
    {
        return PREFIX + "rate:" + memberId;
    }

    /** 心跳 / 读名单的结果:最新的候选人 + 在场的队友。 */
    public static final class Snapshot
    {
        public final List<Long> newest;
        public final List<Long> presentTeammates;

        Snapshot(List<Long> newest, List<Long> presentTeammates)
        {
            this.newest = newest;
            this.presentTeammates = presentTeammates;
        }
    }

    /** 限流:true 放行,false 超限,null Redis 不可用。 */
    public Boolean tryAcquireRate(long memberId)
    {
        return guarded(() -> {
            Long ok = redis.execute(RATE, List.of(rateKey(memberId)),
                    String.valueOf(RATE_WINDOW_MS), String.valueOf(RATE_MAX));
            return ok != null && ok == 1L;
        });
    }

    /** 记一次「我在这」并取名单;null = Redis 不可用。 */
    public Snapshot heartbeat(String scopeListKey, long memberId, Collection<Long> teammates, int limit)
    {
        return guarded(() -> {
            String list = listKey(scopeListKey);
            List<String> args = new ArrayList<>();
            args.add(String.valueOf(clock.getAsLong()));
            args.add(String.valueOf(TTL_MS));
            args.add(String.valueOf(MAX_LIST));
            args.add(String.valueOf(MAX_OWN_LISTS));
            args.add(String.valueOf(limit));
            args.add(String.valueOf(memberId));
            for (Long mate : teammates)
            {
                args.add(String.valueOf(mate));
            }
            return snapshot(redis.execute(HEARTBEAT, List.of(list, ownKey(memberId)), args.toArray()));
        });
    }

    /** 只读取名单,不记本人在场;null = Redis 不可用。 */
    public Snapshot peek(String scopeListKey, Collection<Long> teammates, int limit)
    {
        return guarded(() -> {
            List<String> args = new ArrayList<>();
            args.add(String.valueOf(clock.getAsLong()));
            args.add(String.valueOf(TTL_MS));
            args.add(String.valueOf(limit));
            for (Long mate : teammates)
            {
                args.add(String.valueOf(mate));
            }
            return snapshot(redis.execute(PEEK, List.of(listKey(scopeListKey)), args.toArray()));
        });
    }

    /** 离开一份名单。 */
    public void leave(String scopeListKey, long memberId)
    {
        guarded(() -> redis.execute(REMOVE, List.of(ownKey(memberId), listKey(scopeListKey)),
                String.valueOf(memberId), "0"));
    }

    /** 从这个游戏的所有名单(各城市)里摘掉本人。 */
    public void removeFromGame(String gameKey, long memberId)
    {
        String exact = listKey(gameKey);
        removeWhere(memberId, key -> key.equals(exact) || key.startsWith(exact + ":"), false);
    }

    /** 账号注销:从所有名单里摘掉本人,删掉本人的索引与限流计数。 */
    public void eraseMember(long memberId)
    {
        removeWhere(memberId, key -> key.startsWith(PREFIX + "list:"), true);
        guarded(() -> redis.delete(rateKey(memberId)));
    }

    private void removeWhere(long memberId, java.util.function.Predicate<String> match, boolean dropIndex)
    {
        guarded(() -> {
            String own = ownKey(memberId);
            Set<String> lists = redis.opsForZSet().range(own, 0, -1);
            List<String> keys = new ArrayList<>();
            keys.add(own);
            if (lists != null)
            {
                for (String key : lists)
                {
                    if (match.test(key))
                    {
                        keys.add(key);
                    }
                }
            }
            if (keys.size() > 1 || dropIndex)
            {
                redis.execute(REMOVE, keys, String.valueOf(memberId), dropIndex ? "1" : "0");
            }
            return Boolean.TRUE;
        });
    }

    private static Snapshot snapshot(List<?> raw)
    {
        if (raw == null || raw.size() < 2)
        {
            return new Snapshot(Collections.emptyList(), Collections.emptyList());
        }
        return new Snapshot(ids(raw.get(0)), ids(raw.get(1)));
    }

    private static List<Long> ids(Object raw)
    {
        if (!(raw instanceof List))
        {
            return Collections.emptyList();
        }
        List<Long> out = new ArrayList<>();
        for (Object value : (List<?>) raw)
        {
            try
            {
                out.add(Long.valueOf(String.valueOf(value)));
            }
            catch (NumberFormatException ignored)
            {
                // 名单里只会有会员 id;别的东西跳过
            }
        }
        return out;
    }

    public boolean isAvailable()
    {
        return clock.getAsLong() >= downUntil;
    }

    private <T> T guarded(java.util.function.Supplier<T> call)
    {
        if (!isAvailable() || !permits.tryAcquire())
        {
            return null;
        }
        try
        {
            return call.get();
        }
        catch (RuntimeException failure)
        {
            downUntil = clock.getAsLong() + BREAKER_MS;
            log.warn("play presence redis unavailable: {}", failure.getClass().getSimpleName());
            return null;
        }
        finally
        {
            permits.release();
        }
    }
}
