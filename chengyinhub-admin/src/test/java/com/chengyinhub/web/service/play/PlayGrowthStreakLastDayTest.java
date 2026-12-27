package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.PlayerGrowth;
import com.chengyinhub.business.mapper.PlayerGrowthMapper;
import com.chengyinhub.business.service.impl.PlayerProgressionServiceImpl;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Date;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * streakLastDay:连续打卡最后计入的日历日,与 onNodeDone 判定连续的同一口径(系统时区日历日);
 * 读面只用已读出的成长行,不追加查询。
 */
class PlayGrowthStreakLastDayTest {

    private static Date atNoon(LocalDate day) {
        return Date.from(day.atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant());
    }

    private static PlayerGrowth growth(long memberId, int streak, Date last) {
        PlayerGrowth g = new PlayerGrowth();
        g.setMemberId(memberId); g.setLevel(1); g.setTotalCheckins(streak);
        g.setTotalMileage(BigDecimal.ZERO); g.setStreakDays(streak); g.setLastCheckinDate(last);
        return g;
    }

    private static Fixture fixture(PlayerGrowth row, long memberId) {
        PlayerGrowthMapper mapper = mock(PlayerGrowthMapper.class);
        when(mapper.selectByMember(memberId)).thenReturn(row);
        PlayerProgressionServiceImpl svc = new PlayerProgressionServiceImpl();
        ReflectionTestUtils.setField(svc, "playerGrowthMapper", mapper);
        PlayPlayerQueryApplication app = new PlayPlayerQueryApplication();
        ReflectionTestUtils.setField(app, "playerProgressionService", svc);
        ReflectionTestUtils.setField(app, "memberCollectibleMapper",
                mock(com.chengyinhub.business.mapper.MemberCollectibleMapper.class));
        return new Fixture(app, mapper);
    }

    private record Fixture(PlayPlayerQueryApplication app, PlayerGrowthMapper mapper) {}

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(AjaxResult res) {
        return (Map<String, Object>) res.get(AjaxResult.DATA_TAG);
    }

    @Test
    void countedTodayReportsToday() {
        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        Fixture f = fixture(growth(31L, 3, atNoon(today)), 31L);
        Map<String, Object> growth = data(f.app().growth(31L));
        assertEquals(3, growth.get("streakDays"));
        assertEquals(today.toString(), growth.get("streakLastDay"));
        assertEquals(today.toString(), data(f.app().achievements(31L)).get("streakLastDay"));
    }

    @Test
    void lastCountedYesterdayReportsYesterday() {
        LocalDate yesterday = LocalDate.now(ZoneId.systemDefault()).minusDays(1);
        Fixture f = fixture(growth(32L, 5, atNoon(yesterday)), 32L);
        Map<String, Object> growth = data(f.app().growth(32L));
        assertEquals(yesterday.toString(), growth.get("streakLastDay"));
        assertTrue(growth.get("streakLastDay").toString().matches("\\d{4}-\\d{2}-\\d{2}"));
        // 同一行既给 streakDays 也给 streakLastDay:只读一次成长行
        verify(f.mapper(), times(1)).selectByMember(32L);
    }

    @Test
    void noStreakIsNull() {
        Fixture noRow = fixture(null, 33L);
        Map<String, Object> growth = data(noRow.app().growth(33L));
        assertTrue(growth.containsKey("streakLastDay"));
        assertNull(growth.get("streakLastDay"));
        assertEquals(0, growth.get("streakDays"));

        Fixture zero = fixture(growth(34L, 0, atNoon(LocalDate.now())), 34L);
        assertNull(data(zero.app().achievements(34L)).get("streakLastDay"));

        PlayerProgressionServiceImpl svc = new PlayerProgressionServiceImpl();
        assertNull(svc.streakLastDay(null));
        assertNull(svc.streakLastDay(growth(35L, 2, null)));
    }
}
