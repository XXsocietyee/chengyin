package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.common.core.redis.RedisCache;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Date;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;

/**
 * r17 L23 / c7-P1-5 + I-5:部署(先停后启,≥60 秒)期间限时站的截止时间照走,玩家恢复网络后提交只会拿到超时,
 * r5 配置还会把超时写成永久 FAIL。这里用一条 Redis 心跳记住服务最后在线的时刻;启动后若发现停机空窗,
 * 把停机前仍未到期的进行中限时站截止时间整体顺延这段空窗。
 *
 * <ul>
 *   <li>多实例:另一实例仍在写心跳时空窗很小,不触发;只有心跳 CAS 成功的一方执行顺延,不会叠加。</li>
 *   <li>空窗太短(&lt; {@code minGapMs})视作正常抖动,交给 5 秒收件宽限;太长(&gt; {@code maxGapMs})视作长时间停服,不补。</li>
 *   <li>只改 deadline_at,不动 version / state,客户端下次拉视图即拿到新截止。</li>
 * </ul>
 */
@Component
public class TimedStationDowntimeCompensator {
    static final String HEARTBEAT_KEY = "chengyin:runtime:heartbeat";
    private static final Logger log = LoggerFactory.getLogger(TimedStationDowntimeCompensator.class);

    private final GameRuntimeSessionMapper sessions;
    private final RedisCache redis;
    private final LongSupplier clock;
    private final long minGapMs;
    private final long maxGapMs;

    @org.springframework.beans.factory.annotation.Autowired
    public TimedStationDowntimeCompensator(GameRuntimeSessionMapper sessions, RedisCache redis,
            @Value("${chengyin.play.downtime-compensation.min-gap-ms:20000}") long minGapMs,
            @Value("${chengyin.play.downtime-compensation.max-gap-ms:1800000}") long maxGapMs) {
        this(sessions, redis, System::currentTimeMillis, minGapMs, maxGapMs);
    }

    TimedStationDowntimeCompensator(GameRuntimeSessionMapper sessions, RedisCache redis, LongSupplier clock,
            long minGapMs, long maxGapMs) {
        this.sessions = sessions; this.redis = redis; this.clock = clock;
        this.minGapMs = minGapMs; this.maxGapMs = maxGapMs;
    }

    @Scheduled(fixedDelayString = "${chengyin.play.downtime-compensation.heartbeat-ms:10000}",
            initialDelayString = "${chengyin.play.downtime-compensation.heartbeat-ms:10000}")
    public void heartbeat() {
        try {
            redis.setCacheObject(HEARTBEAT_KEY, String.valueOf(clock.getAsLong()), 1, TimeUnit.DAYS);
        } catch (RuntimeException failure) {
            log.warn("runtime heartbeat skipped failureType={}", failure.getClass().getSimpleName());
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onReady() {
        try {
            compensate();
        } catch (RuntimeException failure) {
            // 补偿失败不阻断启动;最坏情况等同未补偿(仍有 5 秒收件宽限)。
            log.warn("timed station downtime compensation skipped failureType={}", failure.getClass().getSimpleName());
        }
    }

    /** @return 被顺延的进行中限时站数量;未触发返回 0。 */
    int compensate() {
        long now = clock.getAsLong();
        String last = redis.getCacheObject(HEARTBEAT_KEY);
        long lastSeen = parse(last);
        if (lastSeen <= 0) {
            heartbeat();
            return 0;
        }
        long gap = now - lastSeen;
        if (gap < minGapMs || gap > maxGapMs) {
            heartbeat();
            return 0;
        }
        // 只有把心跳从「旧值」换成「现在」的那个实例负责顺延,多实例同时启动也只补一次。
        if (!redis.compareAndSet(HEARTBEAT_KEY, last, String.valueOf(now), 1, TimeUnit.DAYS)) return 0;
        int shifted = sessions.extendRunningDeadlines(new Date(lastSeen), gap, new Date(now));
        log.info("timed station downtime compensated gapMs={} sessions={}", gap, shifted);
        return shifted;
    }

    private static long parse(String value) {
        if (value == null) return 0L;
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }
}
