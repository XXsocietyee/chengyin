package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.clubloop.ClubCalendarFeed;
import com.chengyinhub.business.mapper.ClubCalendarFeedMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** be-clubs 日历订阅:开关、一次性明文、只存哈希、撤销/换新、失去可见性即失效。 */
class ClubCalendarFeedServiceImplTest {
    private static final long NOW = 1_800_000_000_000L;
    private static final long MEMBER = 42L;
    private static final long CLUB = 77L;

    private ClubCalendarFeedServiceImpl service;
    private ISysConfigService config;
    private ClubCalendarFeedMapper mapper;
    private IClubService clubs;
    private Club club;

    @BeforeEach
    void setUp() {
        config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("feature.flag.clubCalendarFeed")).thenReturn("true");
        ClubCalendarFeedFeatureGate gate = new ClubCalendarFeedFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        mapper = mock(ClubCalendarFeedMapper.class);
        clubs = mock(IClubService.class);
        service = new ClubCalendarFeedServiceImpl();
        ReflectionTestUtils.setField(service, "gate", gate);
        ReflectionTestUtils.setField(service, "mapper", mapper);
        ReflectionTestUtils.setField(service, "clubService", clubs);
        ReflectionTestUtils.setField(service, "clubMemberService", mock(IClubMemberService.class));
        service.clock = () -> new Date(NOW);
        club = new Club();
        club.setId(CLUB);
        club.setMemberId(9L);
        club.setDelFlag(0);
        club.setPublicVisible(1);
        club.setName("外滩夜行俱乐部");
        when(clubs.selectClubById(CLUB)).thenReturn(club);
    }

    private static String reason(ServiceException e) {
        return e.getData() instanceof Map ? String.valueOf(((Map<?, ?>) e.getData()).get("reason")) : null;
    }

    private ClubCalendarFeed feed(String token, Long clubKey) {
        ClubCalendarFeed f = new ClubCalendarFeed();
        f.setId(5L);
        f.setMemberId(MEMBER);
        f.setClubKey(clubKey);
        f.setTokenHash(ClubCalendarFeedServiceImpl.sha256(token));
        f.setCreateTime(new Date(NOW - 1000));
        return f;
    }

    @Test
    void flagOffIs404EverywhereAndFeedNeverQueries() {
        when(config.selectConfigByKey("feature.flag.clubCalendarFeed")).thenReturn("false");
        assertEquals(404, assertThrows(ServiceException.class, () -> service.subscribe(MEMBER, null, false)).getCode());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.feed("x".repeat(32))).getCode());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.events(MEMBER, null, null, null)).getCode());
        verify(mapper, never()).selectFeedByHash(anyString());
    }

    @Test
    void firstSubscribeReturnsThePlainTokenOnceAndStoresOnlyItsHash() {
        Map<String, Object> out = service.subscribe(MEMBER, CLUB, false);
        String token = (String) out.get("token");
        assertTrue(token.matches("^[A-Za-z0-9_-]{32}$"), token);
        assertEquals("/api/club/calendar/feed/" + token + ".ics", out.get("path"));
        assertEquals(true, out.get("issued"));
        assertEquals("CLUB", out.get("scope"));
        ArgumentCaptor<ClubCalendarFeed> row = ArgumentCaptor.forClass(ClubCalendarFeed.class);
        verify(mapper).insertFeed(row.capture());
        assertEquals(ClubCalendarFeedServiceImpl.sha256(token), row.getValue().getTokenHash());
        assertNotEquals(token, row.getValue().getTokenHash());
        assertEquals(CLUB, row.getValue().getClubKey());
    }

    @Test
    void repeatSubscribeDoesNotRevealOrBreakTheExistingFeedButRotateDoes() {
        when(mapper.selectFeedByScope(MEMBER, 0L)).thenReturn(feed("a".repeat(32), 0L));
        Map<String, Object> again = service.subscribe(MEMBER, null, false);
        assertEquals(false, again.get("issued"));
        assertNull(again.get("token"));
        assertEquals(true, again.get("subscribed"));
        verify(mapper, never()).rotateFeed(anyLong(), anyLong(), anyString(), any());

        when(mapper.rotateFeed(eq(5L), eq(MEMBER), anyString(), any())).thenReturn(1);
        Map<String, Object> rotated = service.subscribe(MEMBER, null, true);
        assertEquals(true, rotated.get("issued"));
        assertNotEquals("a".repeat(32), rotated.get("token"));
    }

    @Test
    void membersOnlyClubCannotBeSubscribedByOutsiders() {
        club.setPublicVisible(0);
        assertEquals("MEMBERS_ONLY", reason(assertThrows(ServiceException.class,
                () -> service.subscribe(MEMBER, CLUB, false))));
        verify(mapper, never()).insertFeed(any());
    }

    @Test
    void revokeOnlyTouchesTheCallersRow() {
        when(mapper.revokeFeed(eq(MEMBER), eq(CLUB), any())).thenReturn(1);
        Map<String, Object> out = service.revoke(MEMBER, CLUB);
        assertEquals(true, out.get("revoked"));
        verify(mapper).revokeFeed(eq(MEMBER), eq(CLUB), any());
    }

    @Test
    void feedRejectsMalformedUnknownAndRevokedTokens() {
        assertEquals("FEED_NOT_FOUND", reason(assertThrows(ServiceException.class, () -> service.feed("short.ics"))));
        verify(mapper, never()).selectFeedByHash(anyString());

        String token = "b".repeat(32);
        assertEquals("FEED_NOT_FOUND", reason(assertThrows(ServiceException.class, () -> service.feed(token + ".ics"))));

        ClubCalendarFeed revoked = feed(token, 0L);
        revoked.setRevokedAt(new Date(NOW - 10));
        when(mapper.selectFeedByHash(ClubCalendarFeedServiceImpl.sha256(token))).thenReturn(revoked);
        assertEquals("FEED_NOT_FOUND", reason(assertThrows(ServiceException.class, () -> service.feed(token + ".ics"))));
    }

    @Test
    void timezoneIsNullWhenTheSeriesHasNone() {
        assertNull(ClubCalendarFeedServiceImpl.timezone(null));
        assertNull(ClubCalendarFeedServiceImpl.timezone(" "));
        assertNull(ClubCalendarFeedServiceImpl.timezone("Not/AZone"));
        assertEquals("America/New_York", ClubCalendarFeedServiceImpl.timezone("America/New_York"));
    }

    @Test
    void feedOfADeregisteredSubscriberIsNotFound() {
        String token = "g".repeat(32);
        ClubCalendarFeed gone = feed(token, 0L);
        gone.setSubscriberGone(true);
        when(mapper.selectFeedByHash(ClubCalendarFeedServiceImpl.sha256(token))).thenReturn(gone);
        assertEquals("FEED_NOT_FOUND", reason(assertThrows(ServiceException.class, () -> service.feed(token + ".ics"))));
        verify(mapper, never()).selectCalendarEvents(anyLong(), anyLong(), any(), any(), any(), anyBoolean(),
                anyBoolean(), anyInt());
    }

    @Test
    void clubFeedStopsWhenTheSubscriberCanNoLongerSeeTheClub() {
        String token = "c".repeat(32);
        when(mapper.selectFeedByHash(ClubCalendarFeedServiceImpl.sha256(token))).thenReturn(feed(token, CLUB));
        club.setPublicVisible(0);
        assertEquals("FEED_NOT_FOUND", reason(assertThrows(ServiceException.class, () -> service.feed(token))));
        verify(mapper, never()).selectCalendarEvents(anyLong(), anyLong(), any(), any(), any(), anyBoolean(),
                anyBoolean(), anyInt());
    }

    @Test
    void feedRendersTheSubscribersVisibleEvents() {
        String token = "d".repeat(32);
        when(mapper.selectFeedByHash(ClubCalendarFeedServiceImpl.sha256(token))).thenReturn(feed(token, 0L));
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("activity_id", 501L);
        row.put("name", "外滩夜行");
        row.put("club_name", "外滩夜行俱乐部");
        row.put("start_date", new Date(NOW + 3_600_000L));
        row.put("cancelled", 1);
        when(mapper.selectCalendarEvents(eq(MEMBER), eq(MEMBER), isNull(), any(), any(), eq(false), eq(false),
                eq(500))).thenReturn(List.of(row));
        String ics = service.feed(token + ".ics");
        assertTrue(ics.contains("UID:club-event-501@chengyin"), ics);
        assertTrue(ics.contains("STATUS:CANCELLED"), ics);
        verify(mapper).touchFeed(eq(5L), any(), any());
    }

    @Test
    void listValidatesRangeAndCapsLimit() {
        assertEquals("RANGE_INVALID", reason(assertThrows(ServiceException.class,
                () -> service.events(MEMBER, null, "NEXT", null))));
        Map<String, Object> out = service.events(MEMBER, CLUB, "past", 500);
        assertEquals("PAST", out.get("range"));
        assertFalse((Boolean) out.get("truncated"));
        verify(mapper).selectCalendarEvents(eq(MEMBER), eq(MEMBER), eq(CLUB), any(), any(), eq(true), eq(true), eq(51));
    }
}
