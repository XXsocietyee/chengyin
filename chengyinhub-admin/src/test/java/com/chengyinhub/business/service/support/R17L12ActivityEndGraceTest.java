package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** r17 D8:结束前开局的本局可在宽限内继续(默认关闭,SQL 种入 120;上限 2 小时);结束后才开局一律不放。 */
class R17L12ActivityEndGraceTest {
    private static final long END = 1_800_000_000_000L, MIN = 60_000L;

    @Test
    void clampKeepsOwnerCap() {
        assertEquals(0, ActivityEndGracePolicy.clampMinutes(null), "键缺失 = 关闭,业主执行 SQL 后才开");
        assertEquals(0, ActivityEndGracePolicy.clampMinutes("abc"));
        assertEquals(120, ActivityEndGracePolicy.clampMinutes("600"));
        assertEquals(0, ActivityEndGracePolicy.clampMinutes("-5"));
        assertEquals(30, ActivityEndGracePolicy.clampMinutes(" 30 "));
    }

    @Test
    void graceIsOffUntilTheOwnerRunsTheSql() {
        assertEquals(0, new ActivityEndGrace().graceMinutes(), "没有配置读侧 = 关闭");
        ActivityEndGrace grace = new ActivityEndGrace();
        ISysConfigService config = mock(ISysConfigService.class);
        ReflectionTestUtils.setField(grace, "configService", config);
        assertEquals(0, grace.graceMinutes(), "键缺失 = 关闭");
        CmsActivity activity = new CmsActivity();
        activity.setId(3L);
        activity.setEndDate(new Date(END));
        assertEquals(END, grace.playUntil(activity, 7L, 5L).getTime(), "关闭时一刀切在 end_date");
        assertFalse(grace.allowsAfterEnd(activity, 7L, 5L, new Date(END + MIN)));
        when(config.selectConfigByKey(ActivityEndGrace.CONFIG_KEY)).thenThrow(new RuntimeException("db"));
        assertEquals(0, grace.graceMinutes(), "读失败也按关闭,不放宽");
        reset(config);
        when(config.selectConfigByKey(ActivityEndGrace.CONFIG_KEY)).thenReturn("120");
        assertEquals(120, grace.graceMinutes(), "执行 SQL 种入 120 后才开");
    }

    @Test
    void startedBeforeEndGetsGrace() {
        Date end = new Date(END), started = new Date(END - 20 * MIN);
        assertEquals(END + 120 * MIN, ActivityEndGracePolicy.playUntil(end, started, 120).getTime());
        assertTrue(ActivityEndGracePolicy.inGrace(end, started, new Date(END + 119 * MIN), 120));
        assertFalse(ActivityEndGracePolicy.inGrace(end, started, new Date(END + 120 * MIN), 120));
        assertFalse(ActivityEndGracePolicy.inGrace(end, started, new Date(END - MIN), 120), "未结束由原闸放行");
    }

    @Test
    void notStartedOrStartedAfterEndGetsNothing() {
        Date end = new Date(END);
        assertFalse(ActivityEndGracePolicy.inGrace(end, null, new Date(END + MIN), 120));
        assertFalse(ActivityEndGracePolicy.inGrace(end, new Date(END + MIN), new Date(END + 2 * MIN), 120));
        assertFalse(ActivityEndGracePolicy.inGrace(end, new Date(END - MIN), new Date(END + MIN), 0), "0 = 关闭宽限");
        assertNull(ActivityEndGracePolicy.playUntil(null, new Date(), 120));
    }

    @Test
    void componentReadsRunStartFromRunningRouteSession() {
        ActivityEndGrace grace = new ActivityEndGrace();
        ISysConfigService config = mock(ISysConfigService.class);
        TopicRouteSessionMapper sessions = mock(TopicRouteSessionMapper.class);
        ReflectionTestUtils.setField(grace, "configService", config);
        ReflectionTestUtils.setField(grace, "routeSessions", sessions);
        when(config.selectConfigByKey(ActivityEndGrace.CONFIG_KEY)).thenReturn("60");
        TopicRouteSession running = new TopicRouteSession();
        running.setStatus(TopicRouteSession.STATUS_RUNNING);
        running.setCreateTime(new Date(END - 10 * MIN));
        when(sessions.selectCurrentByOwner(7L, 8L, 9L)).thenReturn(running);
        CmsActivity activity = new CmsActivity();
        activity.setId(7L);
        activity.setTopicId(8L);
        activity.setEndDate(new Date(END));
        assertTrue(grace.allowsAfterEnd(activity, 9L, 8L, new Date(END + 59 * MIN)));
        assertFalse(grace.allowsAfterEnd(activity, 9L, 8L, new Date(END + 61 * MIN)));
        assertEquals(END + 60 * MIN, grace.playUntil(activity, 9L, 8L).getTime());

        TopicRouteSession done = new TopicRouteSession();
        done.setStatus(TopicRouteSession.STATUS_COMPLETED);
        done.setCreateTime(new Date(END - 10 * MIN));
        when(sessions.selectCurrentByOwner(7L, 8L, 9L)).thenReturn(done);
        assertFalse(grace.allowsAfterEnd(activity, 9L, 8L, new Date(END + MIN)), "已结束的局没有要继续的");
    }
}
