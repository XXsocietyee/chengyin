package com.chengyinhub.business.task;

import com.chengyinhub.business.domain.monitor.PlayStuckHotspot;
import com.chengyinhub.business.mapper.PlayStuckMonitorMapper;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.common.core.redis.RedisCache;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** r17-L04 卡住巡检:每条规则命中 → 告警;未命中 → 安静;静默期内不重复;Redis 不可用退回限频。 */
class PlayStuckMonitorTaskTest {

    private PlayStuckMonitorMapper mapper;
    private AlarmService alarm;
    private RedisCache redis;
    private PlayStuckMonitorTask task;

    @BeforeEach
    void setUp() {
        mapper = mock(PlayStuckMonitorMapper.class);
        alarm = mock(AlarmService.class);
        redis = mock(RedisCache.class);
        when(redis.setIfAbsent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenReturn(true);
        task = new PlayStuckMonitorTask();
        ReflectionTestUtils.setField(task, "mapper", mapper);
        ReflectionTestUtils.setField(task, "alarmService", alarm);
        ReflectionTestUtils.setField(task, "redisCache", redis);
        ReflectionTestUtils.setField(task, "blindEnabled", false);
    }

    private static PlayStuckHotspot h(String kind, long topic, long target, int cnt, int actors, long peak) {
        PlayStuckHotspot row = new PlayStuckHotspot();
        row.setKind(kind); row.setTopicId(topic); row.setTargetId(target); row.setCnt(cnt); row.setActors(actors); row.setPeak(peak);
        return row;
    }

    @Test
    void healthyRunIsQuiet() {
        when(mapper.selectNodeStalls(any(), any(), any())).thenReturn(Collections.singletonList(h("node_stall", 1, 2, 2, 2, 30)));
        when(mapper.selectDeadTaps(any())).thenReturn(Collections.singletonList(h("tap_dead", 1, 9, 1, 1, 0)));
        when(mapper.selectFailLoops(any())).thenReturn(Collections.singletonList(h("fail_loop", 1, 2, 4, 2, 4)));
        when(mapper.countStalePhotoIntents(any(), any())).thenReturn(1);
        task.run();
        verify(alarm, never()).alarm(anyString(), anyString());
        verify(alarm, never()).alarmThrottled(anyString(), anyString(), anyString());
    }

    @Test
    void r1ThreeStalledRunsOnOneNodeAlarmsWithIdsOnly() {
        when(mapper.selectNodeStalls(any(), any(), any())).thenReturn(Collections.singletonList(h("node_stall", 12, 34, 3, 3, 62)));
        task.run();
        verify(alarm).alarm(eq("玩家卡住·节点停滞"), contains("主题12 节点34 停滞3局 最久62分"));
    }

    @Test
    void r1WatchedTopicAlarmsOnSingleLongStall() {
        ReflectionTestUtils.setField(task, "watchTopicIds", " 12, x ,99");
        when(mapper.selectNodeStalls(any(), any(), any())).thenReturn(Arrays.asList(
                h("node_stall", 12, 34, 1, 1, 50), h("node_stall", 13, 1, 1, 1, 200)));
        List<PlayStuckMonitorTask.Finding> findings = task.evaluate(new Date());
        assertEquals(1, findings.size());
        assertEquals("t12:n34", findings.get(0).getKey());
    }

    @Test
    void r1StallWindowIsTwentyToTwoHundredFortyMinutes() {
        Date now = new Date();
        task.evaluate(now);
        verify(mapper).selectNodeStalls(eq(now), eq(new Date(now.getTime() - 240 * 60_000L)), eq(new Date(now.getTime() - 20 * 60_000L)));
    }

    @Test
    void r2FlowDeadEndAlarmsOnFirstOccurrenceAndDeadTapsNeedTwoPlayers() {
        when(mapper.selectDeadTaps(any())).thenReturn(Arrays.asList(
                h("flow_dead_end", 5, 7, 1, 1, 0), h("chapter_continue_tap", 5, 8, 6, 2, 0), h("tap_dead", 5, 9, 3, 1, 0)));
        List<PlayStuckMonitorTask.Finding> findings = task.evaluate(new Date());
        assertEquals(2, findings.size());
        assertEquals("flow_dead_end:t5:c7", findings.get(0).getKey());
        assertEquals("chapter_continue_tap:t5:c8", findings.get(1).getKey());
    }

    @Test
    void r3FailLoopPerRunOrAcrossRuns() {
        when(mapper.selectFailLoops(any())).thenReturn(Arrays.asList(
                h("fail_loop", 1, 2, 5, 1, 5), h("fail_loop", 1, 3, 3, 3, 1), h("fail_loop", 1, 4, 4, 2, 3)));
        List<PlayStuckMonitorTask.Finding> findings = task.evaluate(new Date());
        assertEquals(2, findings.size());
        assertTrue(findings.stream().allMatch(f -> "r3".equals(f.getRule())));
    }

    @Test
    void r4StalePhotoIntentsAndOverdueRuntime() {
        when(mapper.countStalePhotoIntents(any(), any())).thenReturn(2);
        when(mapper.sampleStalePhotoIntentIds(any(), any())).thenReturn(Arrays.asList(5L, null));
        when(mapper.countOverdueRuntimeSessions(any(), any())).thenReturn(3);
        task.run();
        verify(alarm).alarm(eq("玩家卡住·判定卡住"), contains("intentIds=[5,UNKNOWN]"));
        verify(alarm).alarm(eq("玩家卡住·判定卡住"), contains("高级玩法进行中已过截止 3 局"));
    }

    @Test
    void r4LooksOnlyAtTheRecentHorizonSoOldUnknownDoesNotAlarmForever() {
        Date now = new Date();
        task.evaluate(now);
        verify(mapper).countStalePhotoIntents(eq(new Date(now.getTime() - 2 * 60_000L)), eq(new Date(now.getTime() - 24 * 3_600_000L)));
    }

    @Test
    void r5PipelineBlindOnlyInEveningPeak() {
        ReflectionTestUtils.setField(task, "blindEnabled", true);
        when(mapper.countActiveSessionsSince(any())).thenReturn(5);
        when(mapper.countEventsSince(eq("stage_enter"), any())).thenReturn(0);
        Calendar c = Calendar.getInstance();
        c.set(Calendar.HOUR_OF_DAY, 20);
        assertEquals("r5", task.evaluate(c.getTime()).get(0).getRule());
        c.set(Calendar.HOUR_OF_DAY, 10);
        assertTrue(task.evaluate(c.getTime()).isEmpty());
    }

    @Test
    void silencedTargetsAreNotRepeated() {
        when(redis.setIfAbsent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenReturn(false);
        when(mapper.selectNodeStalls(any(), any(), any())).thenReturn(Collections.singletonList(h("node_stall", 12, 34, 9, 9, 60)));
        task.run();
        verify(alarm, never()).alarm(anyString(), anyString());
        verify(redis).setIfAbsent(eq("monitor:play-stuck:r1:t12:n34"), eq("1"), eq(7200), eq(TimeUnit.SECONDS));
    }

    @Test
    void redisFailureFallsBackToThrottledAlarmPerRule() {
        when(redis.setIfAbsent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenThrow(new IllegalStateException("down"));
        when(mapper.selectNodeStalls(any(), any(), any())).thenReturn(Collections.singletonList(h("node_stall", 12, 34, 9, 9, 60)));
        task.run();
        verify(alarm, times(1)).alarmThrottled(eq("monitor.play.stuck.r1"), anyString(), contains("节点34"));
    }

    @Test
    void queryFailureSurfacesAsJobFailure() {
        when(mapper.selectNodeStalls(any(), any(), any())).thenThrow(new RuntimeException("db"));
        assertThrows(IllegalStateException.class, () -> task.run());
    }

    /** 自检:生产未配 ALARM_WEBHOOK 时,真实 AlarmService 只写 error 日志,巡检照常跑完(不抛、不阻断 Quartz),Redis 故障时也一样。 */
    @Test
    void emptyAlarmWebhookStillRunsAndLogsInsteadOfFailing() {
        AlarmService real = new AlarmService();
        ReflectionTestUtils.setField(real, "webhook", "");
        ReflectionTestUtils.setField(real, "failureWebhook", "");
        ReflectionTestUtils.setField(task, "alarmService", real);
        when(mapper.selectNodeStalls(any(), any(), any())).thenReturn(Collections.singletonList(h("node_stall", 12, 34, 9, 9, 60)));
        when(mapper.countStalePhotoIntents(any(), any())).thenReturn(3);
        task.run();
        when(redis.setIfAbsent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenThrow(new IllegalStateException("down"));
        task.run();
        assertEquals(2, task.evaluate(new Date()).size(), "命中仍可由「游玩健康」看板即时读到");
    }
}
