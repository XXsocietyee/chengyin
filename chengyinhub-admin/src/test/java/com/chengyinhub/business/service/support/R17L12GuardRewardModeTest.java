package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayArriveGuardLog;
import com.chengyinhub.business.mapper.PlayArriveGuardLogMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** r17 D10:shadow 只记不拦;reward 也放行,只把本局奖励封顶;不封号、不拦人。 */
class R17L12GuardRewardModeTest {
    private static final long NOW = 1_800_000_000_000L;
    private static final double LAT = 31.2304, LNG = 121.4737;
    private ISysConfigService config;
    private PlayArriveGuardLogMapper mapper;
    private ArriveLocationGuard guard;

    @BeforeEach
    void setUp() {
        config = mock(ISysConfigService.class);
        mapper = mock(PlayArriveGuardLogMapper.class);
        guard = new ArriveLocationGuard() { @Override long nowMillis() { return NOW; } };
        ReflectionTestUtils.setField(guard, "configService", config);
        ReflectionTestUtils.setField(guard, "guardLogMapper", mapper);
        when(mapper.selectAcceptedSince(anyLong(), any(), anyInt())).thenReturn(Collections.emptyList());
        PlayArriveGuardLog prev = new PlayArriveGuardLog();
        prev.setNodeLat(BigDecimal.valueOf(LAT + 3_000d / 111_195d));
        prev.setNodeLng(BigDecimal.valueOf(LNG));
        prev.setAccuracyM(BigDecimal.TEN);
        prev.setVerdict("PASS");
        prev.setCreatedAt(new Date(NOW - 10_000L));
        when(mapper.selectLastEvaluated(1L)).thenReturn(prev);
        when(mapper.selectLastAccepted(1L)).thenReturn(prev);
    }

    private String verdictFor(String mode) {
        when(config.selectConfigByKey(ArriveLocationGuard.CONFIG_MODE)).thenReturn(mode);
        ArriveLocationGuard.Result result = guard.check(1L, 2L, 3L, 4L, LAT, LNG, 10d);
        assertFalse(result.rejected(), mode + " 模式不得拦截到达");
        ArgumentCaptor<PlayArriveGuardLog> row = ArgumentCaptor.forClass(PlayArriveGuardLog.class);
        verify(mapper, atLeastOnce()).insertGuardLog(row.capture());
        return row.getValue().getVerdict();
    }

    @Test
    void shadowLogsOnly() {
        assertEquals("SHADOW", verdictFor("shadow"));
    }

    @Test
    void rewardModeLetsThePlayerThroughAndMarksTheRun() {
        assertEquals("REWARD_CAP", verdictFor("reward"));
    }

    @Test
    void rewardCappedReadsLatestStartArrivalOfThisRunOnly() {
        PlayArriveGuardLog capped = new PlayArriveGuardLog();
        capped.setVerdict("REWARD_CAP");
        when(mapper.selectLatestForScope(1L, 2L, 3L)).thenReturn(capped);
        assertTrue(guard.rewardCapped(1L, 2L, 3L));
        PlayArriveGuardLog shadow = new PlayArriveGuardLog();
        shadow.setVerdict("SHADOW");
        when(mapper.selectLatestForScope(1L, 2L, 3L)).thenReturn(shadow);
        assertFalse(guard.rewardCapped(1L, 2L, 3L), "shadow 期只记录,不扣奖励");
        when(mapper.selectLatestForScope(1L, 0L, 5L)).thenThrow(new RuntimeException("db"));
        assertFalse(guard.rewardCapped(1L, null, 5L), "读失败不扣玩家奖励");
    }
}
