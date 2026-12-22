package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;

import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 勋章等级阈值(到场 1/10/25/50,领队 3/10/30)与 player_badge 幂等补发。 */
class ClubAttendanceMedalsTest {

    private static List<String> codes(List<ClubAttendanceMedals.Level> levels) {
        return levels.stream().map(ClubAttendanceMedals.Level::code).collect(Collectors.toList());
    }

    @Test
    void inPersonThresholds() {
        List<ClubAttendanceMedals.Level> ladder = ClubAttendanceMedals.IN_PERSON;
        assertEquals(Collections.emptyList(), codes(ClubAttendanceMedals.reached(ladder, 0)));
        assertEquals(Arrays.asList("CLUB_INPERSON_BRONZE"), codes(ClubAttendanceMedals.reached(ladder, 1)));
        assertEquals(Arrays.asList("CLUB_INPERSON_BRONZE"), codes(ClubAttendanceMedals.reached(ladder, 9)));
        assertEquals(Arrays.asList("CLUB_INPERSON_BRONZE", "CLUB_INPERSON_SILVER"), codes(ClubAttendanceMedals.reached(ladder, 10)));
        assertEquals(3, ClubAttendanceMedals.reached(ladder, 25).size());
        assertEquals(3, ClubAttendanceMedals.reached(ladder, 49).size());
        assertEquals(4, ClubAttendanceMedals.reached(ladder, 50).size());
        assertNull(ClubAttendanceMedals.next(ladder, 50));
        assertEquals("CLUB_INPERSON_SILVER", ClubAttendanceMedals.next(ladder, 7).code());
    }

    @Test
    void leaderThresholds() {
        List<ClubAttendanceMedals.Level> ladder = ClubAttendanceMedals.LEADER;
        assertEquals(0, ClubAttendanceMedals.reached(ladder, 2).size());
        assertEquals(Arrays.asList("CLUB_LEADER_BRONZE"), codes(ClubAttendanceMedals.reached(ladder, 3)));
        assertEquals(2, ClubAttendanceMedals.reached(ladder, 10).size());
        assertEquals(2, ClubAttendanceMedals.reached(ladder, 29).size());
        assertEquals(3, ClubAttendanceMedals.reached(ladder, 30).size());
        assertEquals(3, ClubAttendanceMedals.LEADER_MIN_CHECKINS);
    }

    @Test
    void progressMatchesPrototypeCopy() {
        // 原型:「第 7 次亲临现场 · 再来 3 次升银章」;领队「已带 7 场 · 再带 3 场升银章」。
        Map<String, Object> p = ClubAttendanceMedals.progress(ClubAttendanceMedals.IN_PERSON, 7, "次");
        assertEquals("CLUB_INPERSON_BRONZE", p.get("currentCode"));
        assertEquals("CLUB_INPERSON_SILVER", p.get("nextCode"));
        assertEquals(3L, ((Number) p.get("remainingToNext")).longValue());
        Map<String, Object> l = ClubAttendanceMedals.progress(ClubAttendanceMedals.LEADER, 7, "场");
        assertEquals("CLUB_LEADER_SILVER", l.get("nextCode"));
        assertEquals(3L, ((Number) l.get("remainingToNext")).longValue());
    }

    @Test
    void syncInsertsOnlyMissingReachedLevelsAsClubLevelBadges() {
        PlayerBadgeMapper mapper = mock(PlayerBadgeMapper.class);
        when(mapper.countByMemberAndCode(7L, "CLUB_INPERSON_BRONZE")).thenReturn(1);
        when(mapper.insertPlayerBadge(any())).thenReturn(1);
        Date now = new Date();

        List<String> unlocked = new ClubAttendanceMedals(mapper).sync(7L, ClubAttendanceMedals.IN_PERSON, 10, now);

        assertEquals(Arrays.asList("CLUB_INPERSON_SILVER"), unlocked);
        ArgumentCaptor<PlayerBadge> saved = ArgumentCaptor.forClass(PlayerBadge.class);
        verify(mapper, times(1)).insertPlayerBadge(saved.capture());
        assertEquals("CLUB_INPERSON_SILVER", saved.getValue().getBadgeCode());
        assertEquals(6, saved.getValue().getSourceType().intValue());
        assertEquals(0L, saved.getValue().getSourceId().longValue(), "等级勋章 source_id 固定 0,唯一键才幂等");
        assertEquals(now, saved.getValue().getObtainTime());
    }

    @Test
    void concurrentDuplicateIsNotReportedAsNewAndBelowThresholdWritesNothing() {
        PlayerBadgeMapper mapper = mock(PlayerBadgeMapper.class);
        when(mapper.countByMemberAndCode(anyLong(), anyString())).thenReturn(0);
        when(mapper.insertPlayerBadge(any())).thenThrow(new DuplicateKeyException("uk_member_badge"));
        ClubAttendanceMedals medals = new ClubAttendanceMedals(mapper);

        assertTrue(medals.sync(7L, ClubAttendanceMedals.IN_PERSON, 1, new Date()).isEmpty());
        assertTrue(medals.sync(8L, ClubAttendanceMedals.LEADER, 2, new Date()).isEmpty());
        verify(mapper, never()).countByMemberAndCode(eq(8L), anyString());
    }
}
