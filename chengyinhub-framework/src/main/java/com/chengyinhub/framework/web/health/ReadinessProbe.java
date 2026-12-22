package com.chengyinhub.framework.web.health;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.BooleanSupplier;
import java.util.function.LongSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 就绪探针(K4-1224):逐项检查依赖,每项有硬超时,结果短暂缓存,防止探针本身打垮数据库。
 *
 * <p>关键依赖(DB、Redis)任一不可用 ⇒ 未就绪(HTTP 503,负载均衡摘流);非关键依赖(OSS 配置)只报告状态,
 * 不影响就绪。IM 为站内实现,随 DB/Redis 状态推导。输出只有组件名与 UP/DOWN 等枚举,不含主机、库名、异常文案。</p>
 */
public class ReadinessProbe
{
    public enum State { UP, DOWN, TIMEOUT, CONFIGURED, NOT_CONFIGURED }

    public static final class Result
    {
        public final boolean ready;
        public final Map<String, State> checks;

        Result(boolean ready, Map<String, State> checks)
        {
            this.ready = ready;
            this.checks = Map.copyOf(checks);
        }
    }

    private static final Logger log = LoggerFactory.getLogger(ReadinessProbe.class);

    private final BooleanSupplier database;
    private final BooleanSupplier redis;
    private final BooleanSupplier ossConfigured;
    private final Duration timeout;
    private final Duration cacheFor;
    private final LongSupplier clock;
    private final ExecutorService executor;
    private volatile Result cached;
    private volatile long cachedAt;

    public ReadinessProbe(BooleanSupplier database, BooleanSupplier redis, BooleanSupplier ossConfigured,
            Duration timeout, Duration cacheFor, LongSupplier clock)
    {
        this.database = database;
        this.redis = redis;
        this.ossConfigured = ossConfigured;
        this.timeout = timeout;
        this.cacheFor = cacheFor;
        this.clock = clock;
        this.executor = Executors.newFixedThreadPool(2, r -> {
            Thread t = new Thread(r, "readiness-probe");
            t.setDaemon(true);
            return t;
        });
    }

    public Result check()
    {
        long now = clock.getAsLong();
        Result current = cached;
        if (current != null && now - cachedAt < cacheFor.toNanos()) return current;
        synchronized (this)
        {
            if (cached != null && clock.getAsLong() - cachedAt < cacheFor.toNanos()) return cached;
            Future<State> db = executor.submit(() -> probe(database));
            Future<State> cache = executor.submit(() -> probe(redis));
            State dbState = await("db", db);
            State redisState = await("redis", cache);
            Map<String, State> checks = new LinkedHashMap<>();
            checks.put("db", dbState);
            checks.put("redis", redisState);
            checks.put("oss", configured());
            checks.put("im", dbState == State.UP && redisState == State.UP ? State.UP : State.DOWN);
            Result result = new Result(dbState == State.UP && redisState == State.UP, checks);
            if (!result.ready) log.warn("event=readiness.down checks={}", checks);
            cached = result;
            cachedAt = clock.getAsLong();
            return result;
        }
    }

    private State configured()
    {
        try
        {
            return ossConfigured != null && ossConfigured.getAsBoolean() ? State.CONFIGURED : State.NOT_CONFIGURED;
        }
        catch (RuntimeException e)
        {
            return State.NOT_CONFIGURED;
        }
    }

    private static State probe(BooleanSupplier check)
    {
        try
        {
            return check != null && check.getAsBoolean() ? State.UP : State.DOWN;
        }
        catch (RuntimeException e)
        {
            return State.DOWN;
        }
    }

    private State await(String name, Future<State> future)
    {
        try
        {
            return future.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
        }
        catch (TimeoutException e)
        {
            future.cancel(true);
            return State.TIMEOUT;
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
            return State.DOWN;
        }
        catch (Exception e)
        {
            log.debug("readiness probe {} failed type={}", name, e.getClass().getSimpleName());
            return State.DOWN;
        }
    }
}
