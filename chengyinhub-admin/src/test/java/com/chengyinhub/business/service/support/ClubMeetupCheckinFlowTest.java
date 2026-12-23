package com.chengyinhub.business.service.support;

import com.chengyinhub.business.access.club.ClubEventLeadResolver;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubLeadCheckin;
import com.chengyinhub.business.domain.ClubLeadState;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.mapper.ClubLeadMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;

import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 到场签到编排:资格、幂等、团码(领队专属 + 哈希存储)、不懒建 state、勋章不重复。 */
class ClubMeetupCheckinFlowTest {
    private static final long ACT = 100L;
    private static final long CLUB = 5L;
    private static final long LEADER = 9L;
    private static final long MEMBER = 7L;
    private static final long OUTSIDER = 66L;
    private static final double LNG = 121.4855;
    private static final double LAT = 31.2442;

    private ClubLeadMapper leadMapper;
    private ICmsActivityService activities;
    private ClubEventLeadResolver resolver;
    private IClubMemberService clubMembers;
    private PlayerBadgeMapper badges;
    private ClubMeetupCheckinFlow flow;
    private CmsActivity activity;
    private Date now;

    @BeforeEach
    void setUp() {
        leadMapper = mock(ClubLeadMapper.class);
        activities = mock(ICmsActivityService.class);
        resolver = mock(ClubEventLeadResolver.class);
        IClubService clubs = mock(IClubService.class);
        clubMembers = mock(IClubMemberService.class);
        badges = mock(PlayerBadgeMapper.class);
        flow = new ClubMeetupCheckinFlow(leadMapper, activities, resolver, clubs, clubMembers,
                new ClubMeetupCheckinPolicy(), new ClubAttendanceMedals(badges));

        double[] gcj = GeoCoordinates.wgs84ToGcj02(LNG, LAT);
        now = new Date();
        activity = new CmsActivity();
        activity.setId(ACT);
        activity.setClubId(CLUB);
        activity.setName("外滩夜行 · 周五夜游");
        activity.setDelFlag(0);
        activity.setStatus(1L);
        activity.setLongitude(String.valueOf(gcj[0]));
        activity.setLatitude(String.valueOf(gcj[1]));
        activity.setStartDate(new Date(now.getTime() + 10 * 60_000L));
        activity.setEndDate(new Date(now.getTime() + 2 * 3_600_000L));
        when(activities.selectCmsActivityById(ACT)).thenReturn(activity);
        when(resolver.resolveLeaderMemberId(activity)).thenReturn(LEADER);
        Club club = new Club();
        club.setId(CLUB);
        club.setName("外滩夜行俱乐部");
        when(clubs.selectClubById(CLUB)).thenReturn(club);
        when(leadMapper.countPaidRegistration(ACT, MEMBER)).thenReturn(1);
        when(leadMapper.insertMeetupCheckin(any())).thenReturn(1);
        when(leadMapper.countEffectiveCheckins(MEMBER)).thenReturn(1);
        when(badges.insertPlayerBadge(any())).thenReturn(1);
    }

    private static String code(Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call);
        return String.valueOf(((Map<?, ?>) e.getData()).get("errorCode"));
    }

    @Test
    void inRangeCheckinStoresMethodAndDistanceButNoCoordinatesAndGrantsStamp() {
        Map<String, Object> out = flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", 20D, now);

        ArgumentCaptor<ClubLeadCheckin> saved = ArgumentCaptor.forClass(ClubLeadCheckin.class);
        verify(leadMapper).insertMeetupCheckin(saved.capture());
        assertEquals("SELF_GPS", saved.getValue().getMethod());
        assertTrue(saved.getValue().getDistanceM() <= 2);
        assertEquals(now, saved.getValue().getArrivedAt());
        assertEquals(false, out.get("alreadyCheckedIn"));
        assertEquals("亲临现场", ((Map<?, ?>) out.get("stamp")).get("title"));
        assertEquals("外滩夜行俱乐部", ((Map<?, ?>) out.get("stamp")).get("clubName"));
        assertTrue(String.valueOf(out.get("checkedInAt")).endsWith("Z"));
        assertEquals(Collections.singletonList("CLUB_INPERSON_BRONZE"), out.get("newlyUnlocked"));
        verify(leadMapper, never()).insertClubLeadState(any());
        verify(leadMapper, never()).insertCheckin(any());
    }

    @Test
    void stampNamesTheEventZoneWhileAllTimesStayUtc() {
        Map<String, Object> without = flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", 20D, now);
        assertNull(((Map<?, ?>) without.get("stamp")).get("eventTimezone"), "没有解析器/没有时区:null");

        ClubEventTimezoneResolver zones = mock(ClubEventTimezoneResolver.class);
        when(zones.zoneIdOf(ACT)).thenReturn("America/Los_Angeles");
        flow.setZoneResolver(zones);
        Map<String, Object> out = flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", 20D, now);
        assertEquals("America/Los_Angeles", ((Map<?, ?>) out.get("stamp")).get("eventTimezone"));
        assertEquals("UTC", out.get("timezone"), "时刻字段的格式说明不变");
        assertTrue(String.valueOf(((Map<?, ?>) out.get("stamp")).get("eventStartAt")).endsWith("Z"));
    }

    @Test
    void repeatCheckinReturnsTheSameStampWithoutAnotherWriteOrBadge() {
        ClubLeadCheckin existing = new ClubLeadCheckin();
        existing.setActivityId(ACT);
        existing.setMemberId(MEMBER);
        existing.setArrivedAt(new Date(now.getTime() - 60_000L));
        existing.setMethod("SELF_GPS");
        existing.setDistanceM(12);
        when(leadMapper.selectMemberCheckin(ACT, MEMBER)).thenReturn(existing);
        when(badges.countByMemberAndCode(MEMBER, "CLUB_INPERSON_BRONZE")).thenReturn(1);

        // 第二次即使已经走远也返回原印章:幂等以已落库事实为准。
        Map<String, Object> out = flow.checkInByLocation(MEMBER, ACT, LNG + 0.05, LAT, "WGS84", null, now);

        assertEquals(true, out.get("alreadyCheckedIn"));
        assertEquals(12, out.get("distanceM"));
        assertEquals(existing.getArrivedAt().getTime(), out.get("checkedInAtMs"));
        assertEquals(Collections.emptyList(), out.get("newlyUnlocked"));
        verify(leadMapper, never()).insertMeetupCheckin(any());
        verify(badges, never()).insertPlayerBadge(any());
    }

    @Test
    void concurrentDuplicateInsertFallsBackToTheWinningRow() {
        ClubLeadCheckin winner = new ClubLeadCheckin();
        winner.setActivityId(ACT);
        winner.setMemberId(MEMBER);
        winner.setArrivedAt(now);
        winner.setMethod("GROUP_CODE");
        when(leadMapper.selectMemberCheckin(ACT, MEMBER)).thenReturn(null, winner);
        when(leadMapper.insertMeetupCheckin(any())).thenThrow(new DuplicateKeyException("uk_arrive"));

        Map<String, Object> out = flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", null, now);

        assertEquals(true, out.get("alreadyCheckedIn"));
        assertEquals("GROUP_CODE", out.get("method"));
    }

    @Test
    void notRegisteredOutsiderCannotCheckInEvenAtTheMeetingPoint() {
        assertEquals("CHECKIN_NOT_ELIGIBLE", code(() -> flow.checkInByLocation(OUTSIDER, ACT, LNG, LAT, "WGS84", null, now)));
        verify(leadMapper, never()).insertMeetupCheckin(any());
    }

    @Test
    void tooFarTooEarlyBadCoordSystemAndSettledRunWriteNothing() {
        assertEquals("CHECKIN_TOO_FAR", code(() -> flow.checkInByLocation(MEMBER, ACT, LNG + 0.01, LAT, "WGS84", null, now)));
        assertEquals("CHECKIN_COORD_SYSTEM_UNSUPPORTED", code(() -> flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "bd09", null, now)));
        activity.setStartDate(new Date(now.getTime() + 45 * 60_000L));
        assertEquals("CHECKIN_TOO_EARLY", code(() -> flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", null, now)));
        activity.setStartDate(new Date(now.getTime() + 10 * 60_000L));
        ClubLeadState settled = new ClubLeadState();
        settled.setActivityId(ACT);
        settled.setStatus(3);
        when(leadMapper.selectByActivity(ACT)).thenReturn(settled);
        assertEquals("CHECKIN_CLOSED", code(() -> flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", null, now)));
        activity.setCancelTime(now);
        assertEquals("CHECKIN_EVENT_UNAVAILABLE", code(() -> flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", null, now)));
        verify(leadMapper, never()).insertMeetupCheckin(any());
        verify(badges, never()).insertPlayerBadge(any());
    }

    @Test
    void nonClubEventIs404() {
        activity.setClubId(null);
        ServiceException e = assertThrows(ServiceException.class,
                () -> flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", null, now));
        assertEquals(404, e.getCode().intValue());
    }

    @Test
    void leaderOnlyEndpointRejectsMembersAndOutsidersAndIssuesNoCode() {
        when(clubMembers.canGovernClub(CLUB, MEMBER)).thenReturn(false);
        when(clubMembers.canGovernClub(CLUB, OUTSIDER)).thenReturn(false);
        assertEquals("CHECKIN_LEADER_ONLY", code(() -> flow.leaderView(MEMBER, ACT, true, now)));
        assertEquals("CHECKIN_LEADER_ONLY", code(() -> flow.leaderView(OUTSIDER, ACT, true, now)));
        verify(leadMapper, never()).updateCheckinCode(anyLong(), anyString(), any());
        verify(leadMapper, never()).insertClubLeadState(any());
        verify(leadMapper, never()).selectMeetupRoster(anyLong());
    }

    @Test
    void leaderIssuesCodeStoredOnlyAsHashAndMemberChecksInWithIt() {
        ClubLeadState gathering = new ClubLeadState();
        gathering.setActivityId(ACT);
        gathering.setStatus(1);
        when(leadMapper.selectByActivity(ACT)).thenReturn(gathering);
        when(leadMapper.updateCheckinCode(eq(ACT), anyString(), any())).thenReturn(1);
        when(leadMapper.selectMeetupRoster(ACT)).thenReturn(Collections.emptyList());

        Map<String, Object> view = flow.leaderView(LEADER, ACT, true, now);

        String plain = String.valueOf(((Map<?, ?>) view.get("groupCode")).get("code"));
        assertEquals(6, plain.length());
        ArgumentCaptor<String> hash = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Date> expires = ArgumentCaptor.forClass(Date.class);
        verify(leadMapper).updateCheckinCode(eq(ACT), hash.capture(), expires.capture());
        assertEquals(ClubMeetupCheckinFlow.codeHash(ACT, plain), hash.getValue());
        assertEquals(64, hash.getValue().length(), "库里只存 SHA-256 十六进制");
        assertEquals(activity.getEndDate(), expires.getValue(), "团码在签到窗口结束时失效");
        verify(leadMapper, never()).insertClubLeadState(any());

        Map<String, Object> stored = new HashMap<>();
        stored.put("codeHash", hash.getValue());
        stored.put("expiresAt", expires.getValue());
        when(leadMapper.selectCheckinCode(ACT)).thenReturn(stored);

        assertEquals("CHECKIN_CODE_INVALID", code(() -> flow.checkInByGroupCode(MEMBER, ACT, "ZZZZZZ".equals(plain) ? "YYYYYY" : "ZZZZZZ", now)));
        Map<String, Object> out = flow.checkInByGroupCode(MEMBER, ACT, plain.toLowerCase(), now);
        assertEquals("GROUP_CODE", out.get("method"));
        assertNull(out.get("distanceM"));
        assertEquals("CHECKIN_NOT_ELIGIBLE", code(() -> flow.checkInByGroupCode(OUTSIDER, ACT, plain, now)),
                "拿到团码的非报名者也不能签到");
    }

    @Test
    void expiredCodeIsRejected() {
        Map<String, Object> stored = new HashMap<>();
        stored.put("codeHash", ClubMeetupCheckinFlow.codeHash(ACT, "ABCDEF"));
        stored.put("expiresAt", new Date(now.getTime() - 1));
        when(leadMapper.selectCheckinCode(ACT)).thenReturn(stored);
        assertEquals("CHECKIN_CODE_INVALID", code(() -> flow.checkInByGroupCode(MEMBER, ACT, "ABCDEF", now)));
        verify(leadMapper, never()).insertMeetupCheckin(any());
    }

    @Test
    void governorWithoutStateLazilyCreatesItOnceToHoldTheCode() {
        when(clubMembers.canGovernClub(CLUB, 42L)).thenReturn(true);
        when(leadMapper.updateCheckinCode(eq(ACT), anyString(), any())).thenReturn(1);
        when(leadMapper.selectMeetupRoster(ACT)).thenReturn(Collections.emptyList());

        Map<String, Object> view = flow.leaderView(42L, ACT, true, now);

        assertNotNull(view.get("groupCode"));
        ArgumentCaptor<ClubLeadState> created = ArgumentCaptor.forClass(ClubLeadState.class);
        verify(leadMapper, times(1)).insertClubLeadState(created.capture());
        assertEquals(LEADER, created.getValue().getLeaderMemberId().longValue(), "state 记本场领队,不是开码的管理员");
        assertEquals(1, created.getValue().getStatus().intValue());
        assertEquals(false, view.get("isLeader"));
    }

    @Test
    void otherMembersCheckinTriggersLeaderMedalButLeaderOwnCheckinDoesNot() {
        when(leadMapper.countLedEvents(LEADER, 3)).thenReturn(3);
        flow.checkInByLocation(MEMBER, ACT, LNG, LAT, "WGS84", null, now);
        ArgumentCaptor<com.chengyinhub.business.domain.PlayerBadge> saved =
                ArgumentCaptor.forClass(com.chengyinhub.business.domain.PlayerBadge.class);
        verify(badges, times(2)).insertPlayerBadge(saved.capture());
        List<com.chengyinhub.business.domain.PlayerBadge> all = saved.getAllValues();
        assertTrue(all.stream().anyMatch(b -> b.getMemberId() == LEADER && "CLUB_LEADER_BRONZE".equals(b.getBadgeCode())));
        assertTrue(all.stream().anyMatch(b -> b.getMemberId() == MEMBER && "CLUB_INPERSON_BRONZE".equals(b.getBadgeCode())));

        when(leadMapper.countEffectiveCheckins(LEADER)).thenReturn(1);
        flow.checkInByLocation(LEADER, ACT, LNG, LAT, "WGS84", null, now);
        verify(leadMapper, times(1)).countLedEvents(eq(LEADER), anyInt());
    }

    @Test
    void myMedalsReportsBothLaddersAndStampsInUtc() {
        when(leadMapper.countEffectiveCheckins(MEMBER)).thenReturn(10);
        when(leadMapper.countLedEvents(MEMBER, 3)).thenReturn(0);
        Map<String, Object> row = new HashMap<>();
        row.put("activityId", ACT);
        row.put("eventName", "外滩夜行");
        row.put("arrivedAt", java.time.LocalDateTime.of(2026, 12, 20, 19, 31));
        when(leadMapper.selectMemberStamps(MEMBER, 50)).thenReturn(Collections.singletonList(row));

        Map<String, Object> out = flow.myMedals(MEMBER, now);

        assertEquals(10L, ((Number) ((Map<?, ?>) out.get("inPerson")).get("count")).longValue());
        assertEquals(java.util.Arrays.asList("CLUB_INPERSON_BRONZE", "CLUB_INPERSON_SILVER"), out.get("newlyUnlocked"));
        List<?> stamps = (List<?>) out.get("stamps");
        assertTrue(String.valueOf(((Map<?, ?>) stamps.get(0)).get("checkedInAt")).endsWith("Z"));
        assertEquals(3, ((Map<?, ?>) out.get("leader")).get("minCheckinsPerEvent"));
    }

    @Test
    void codeNormalisation() {
        assertEquals("ABC234", ClubMeetupCheckinFlow.normalizeCode(" abc-234 "));
        assertNull(ClubMeetupCheckinFlow.normalizeCode("ABCDE"));
        assertNull(ClubMeetupCheckinFlow.normalizeCode("ABCDE0"), "0/O/1/I 不在字母表里");
        assertNull(ClubMeetupCheckinFlow.normalizeCode(null));
    }
}
