package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.common.core.redis.RedisCache;
import org.junit.jupiter.api.Test;

import java.util.Date;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** r17 L23 / c7-P1-5:部署停机空窗按心跳顺延进行中限时站的截止;多实例只补一次,抖动和长停服不补。 */
class TimedStationDowntimeCompensatorTest {
    private static final long NOW = 1_800_000_000_000L;
    private final GameRuntimeSessionMapper sessions = mock(GameRuntimeSessionMapper.class);
    private final RedisCache redis = mock(RedisCache.class);
    private final TimedStationDowntimeCompensator compensator =
            new TimedStationDowntimeCompensator(sessions, redis, () -> NOW, 20_000L, 1_800_000L);

    @Test
    void deployGapShiftsRunningDeadlinesOnceByTheGap() {
        String last = String.valueOf(NOW - 75_000L);
        when(redis.getCacheObject(TimedStationDowntimeCompensator.HEARTBEAT_KEY)).thenReturn(last);
        when(redis.compareAndSet(TimedStationDowntimeCompensator.HEARTBEAT_KEY, last, String.valueOf(NOW), 1, TimeUnit.DAYS)).thenReturn(true);
        when(sessions.extendRunningDeadlines(any(), anyLong(), any())).thenReturn(3);

        assertEquals(3, compensator.compensate());
        verify(sessions).extendRunningDeadlines(new Date(NOW - 75_000L), 75_000L, new Date(NOW));
    }

    @Test
    void anotherInstanceAlreadyCompensatedSoNoDoubleShift() {
        String last = String.valueOf(NOW - 75_000L);
        when(redis.getCacheObject(TimedStationDowntimeCompensator.HEARTBEAT_KEY)).thenReturn(last);
        when(redis.compareAndSet(any(), any(), any(), any(), any())).thenReturn(false);

        assertEquals(0, compensator.compensate());
        verify(sessions, never()).extendRunningDeadlines(any(), anyLong(), any());
    }

    @Test
    void shortJitterLongOutageAndMissingHeartbeatAreNotCompensated() {
        for (String last : new String[] {String.valueOf(NOW - 5_000L), String.valueOf(NOW - 3_600_000L), null, "junk"}) {
            when(redis.getCacheObject(TimedStationDowntimeCompensator.HEARTBEAT_KEY)).thenReturn(last);
            assertEquals(0, compensator.compensate());
        }
        verify(sessions, never()).extendRunningDeadlines(any(), anyLong(), any());
        verify(redis, org.mockito.Mockito.atLeastOnce()).setCacheObject(eq(TimedStationDowntimeCompensator.HEARTBEAT_KEY), eq(String.valueOf(NOW)), eq(1), eq(TimeUnit.DAYS));
    }
}
