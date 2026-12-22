package com.chengyinhub.framework.web.health;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

class ReadinessProbeTest {
    private final AtomicLong now = new AtomicLong();

    private ReadinessProbe probe(java.util.function.BooleanSupplier db, java.util.function.BooleanSupplier redis) {
        return new ReadinessProbe(db, redis, () -> false, Duration.ofMillis(200), Duration.ofSeconds(2), now::get);
    }

    @Test
    void readyWhenCriticalDependenciesUp() {
        ReadinessProbe.Result result = probe(() -> true, () -> true).check();
        assertTrue(result.ready);
        assertEquals(ReadinessProbe.State.UP, result.checks.get("db"));
        assertEquals(ReadinessProbe.State.UP, result.checks.get("im"));
        assertEquals(ReadinessProbe.State.NOT_CONFIGURED, result.checks.get("oss"));
    }

    @Test
    void databaseFailureOrExceptionMeansNotReady() {
        ReadinessProbe.Result result = probe(() -> { throw new IllegalStateException("synthetic"); }, () -> true).check();
        assertFalse(result.ready);
        assertEquals(ReadinessProbe.State.DOWN, result.checks.get("db"));
        assertEquals(ReadinessProbe.State.DOWN, result.checks.get("im"));
    }

    @Test
    void hangingRedisTimesOutInsteadOfBlocking() {
        long started = System.nanoTime();
        ReadinessProbe.Result result = probe(() -> true, () -> {
            try { Thread.sleep(5_000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            return true;
        }).check();
        assertFalse(result.ready);
        assertEquals(ReadinessProbe.State.TIMEOUT, result.checks.get("redis"));
        assertTrue(System.nanoTime() - started < Duration.ofSeconds(2).toNanos());
    }

    @Test
    void resultIsCachedToProtectDependencies() {
        AtomicInteger calls = new AtomicInteger();
        ReadinessProbe probe = probe(() -> { calls.incrementAndGet(); return true; }, () -> true);
        probe.check();
        probe.check();
        assertEquals(1, calls.get());
        now.addAndGet(Duration.ofSeconds(3).toNanos());
        probe.check();
        assertEquals(2, calls.get());
    }
}
