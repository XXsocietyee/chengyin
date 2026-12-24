package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.clubloop.ClubEventPhoto;
import com.chengyinhub.business.domain.clubloop.ClubEventRsvp;
import com.chengyinhub.business.domain.clubloop.ClubEventShareLink;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ClubEventRsvpMapper;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** be-clubs 活动回复 / 分享落地页 / 照片墙:开关、可见性、归属与幂等。 */
class ClubEventRsvpServiceImplTest {
    private static final long HOUR = 60L * 60 * 1000;
    private static final long NOW = 1_800_000_000_000L;
    private static final long ACTIVITY = 501L;
    private static final long CLUB = 77L;
    private static final long OWNER = 9L;
    private static final long VIEWER = 42L;
    private static final String TOKEN = "AbCdEfGhIjKlMnOpQrStUv";

    private ClubEventRsvpServiceImpl service;
    private ISysConfigService config;
    private ClubEventRsvpMapper mapper;
    private CmsActivityMapper activities;
    private IClubService clubs;
    private IClubMemberService clubMembers;
    private AppMediaAssetMapper media;
    private AppMediaAssetService mediaService;
    private CmsActivity activity;
    private Club club;
    private PiiCryptoService pii;

    @BeforeEach
    void setUp() {
        config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("feature.flag.clubRsvp")).thenReturn("true");
        when(config.selectConfigByKey("feature.flag.clubGuestReply")).thenReturn("true");
        pii = mock(PiiCryptoService.class);
        when(pii.isEnabled()).thenReturn(true);
        when(pii.encrypt(anyString())).thenAnswer(call -> "v1:enc(" + call.getArgument(0) + ")");
        when(pii.blindIndex(anyString())).thenAnswer(call -> "bi(" + call.getArgument(0) + ")");
        ClubRsvpFeatureGate gate = new ClubRsvpFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        mapper = mock(ClubEventRsvpMapper.class);
        activities = mock(CmsActivityMapper.class);
        clubs = mock(IClubService.class);
        clubMembers = mock(IClubMemberService.class);
        media = mock(AppMediaAssetMapper.class);
        mediaService = mock(AppMediaAssetService.class);
        service = new ClubEventRsvpServiceImpl();
        ReflectionTestUtils.setField(service, "gate", gate);
        ReflectionTestUtils.setField(service, "mapper", mapper);
        ReflectionTestUtils.setField(service, "activityMapper", activities);
        ReflectionTestUtils.setField(service, "clubService", clubs);
        ReflectionTestUtils.setField(service, "clubMemberService", clubMembers);
        ReflectionTestUtils.setField(service, "memberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(service, "mediaAssetMapper", media);
        ReflectionTestUtils.setField(service, "mediaAssetService", mediaService);
        ReflectionTestUtils.setField(service, "pii", pii);
        service.clock = () -> new Date(NOW);
        when(mapper.countVisibleActivity(anyLong(), any())).thenReturn(1);

        activity = new CmsActivity();
        activity.setId(ACTIVITY);
        activity.setClubId(CLUB);
        activity.setMemberId(OWNER);
        activity.setStatus(1L);
        activity.setPublishStatus(1L);
        activity.setDelFlag(0);
        activity.setStartDate(new Date(NOW + 24 * HOUR));
        activity.setEndDate(new Date(NOW + 26 * HOUR));
        when(activities.selectCmsActivityById(ACTIVITY)).thenReturn(activity);

        club = new Club();
        club.setId(CLUB);
        club.setMemberId(OWNER);
        club.setDelFlag(0);
        club.setPublicVisible(1);
        when(clubs.selectClubById(CLUB)).thenReturn(club);
    }

    private static String reason(ServiceException e) {
        Object data = e.getData();
        return data instanceof Map ? String.valueOf(((Map<?, ?>) data).get("reason")) : null;
    }

    private void membersOnlyClub() {
        club.setPublicVisible(0);
    }

    private void activeMember(long memberId) {
        ClubMember m = new ClubMember();
        m.setClubId(CLUB);
        m.setMemberId(memberId);
        m.setStatus(1);
        when(clubMembers.selectMembershipRecord(CLUB, memberId)).thenReturn(m);
    }

    // ----------------------------------------------------------------- flag

    @Test
    void flagOffAnswers404OnEveryEntryWithoutTouchingTheDatabase() {
        when(config.selectConfigByKey("feature.flag.clubRsvp")).thenReturn(null);
        ServiceException rsvp = assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "GOING", null));
        assertEquals(404, rsvp.getCode());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.invite(TOKEN)).getCode());
        assertEquals(404, assertThrows(ServiceException.class,
                () -> service.guestRsvp(TOKEN, "GOING", "小鹿", "EMAIL", "a@b.co")).getCode());
        assertEquals(404, assertThrows(ServiceException.class,
                () -> service.addPhoto(VIEWER, ACTIVITY, 3L)).getCode());
        verify(activities, never()).selectCmsActivityById(anyLong());
        verify(mapper, never()).upsertMemberRsvp(any());
    }

    @Test
    void featureGateOnlyAcceptsTrueOrOne() {
        ClubRsvpFeatureGate gate = new ClubRsvpFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        when(config.selectConfigByKey("feature.flag.clubRsvp")).thenReturn(" TRUE ");
        assertTrue(gate.isEnabled());
        when(config.selectConfigByKey("feature.flag.clubRsvp")).thenReturn("1");
        assertTrue(gate.isEnabled());
        when(config.selectConfigByKey("feature.flag.clubRsvp")).thenReturn("yes");
        assertFalse(gate.isEnabled());
        when(config.selectConfigByKey("feature.flag.clubRsvp")).thenThrow(new RuntimeException("redis down"));
        assertFalse(gate.isEnabled());
    }

    // ----------------------------------------------------------------- RSVP

    @Test
    void rsvpUpsertsOneRowPerMemberWithServerReadClub() {
        Map<String, Object> out = service.rsvp(VIEWER, ACTIVITY, "going", null);
        ArgumentCaptor<ClubEventRsvp> row = ArgumentCaptor.forClass(ClubEventRsvp.class);
        verify(mapper).upsertMemberRsvp(row.capture());
        assertEquals(VIEWER, row.getValue().getMemberId());
        assertEquals(CLUB, row.getValue().getClubId());
        assertEquals("GOING", row.getValue().getResponse());
        assertNull(row.getValue().getShareLinkId());
        assertEquals(ACTIVITY, out.get("activityId"));
        @SuppressWarnings("unchecked")
        Map<String, Integer> counts = (Map<String, Integer>) out.get("counts");
        assertEquals(java.util.Set.of("going", "interested", "cant"), counts.keySet());
    }

    @Test
    void rsvpRecordsTheShareLinkOnlyWhenItBelongsToTheSameEvent() {
        ClubEventShareLink other = new ClubEventShareLink();
        other.setId(5L);
        other.setActivityId(999L);
        other.setToken(TOKEN);
        when(mapper.selectShareLinkByToken(TOKEN)).thenReturn(other);
        service.rsvp(VIEWER, ACTIVITY, "INTERESTED", TOKEN);
        ArgumentCaptor<ClubEventRsvp> row = ArgumentCaptor.forClass(ClubEventRsvp.class);
        verify(mapper).upsertMemberRsvp(row.capture());
        assertNull(row.getValue().getShareLinkId(), "别的活动的链接不能记到这场");
    }

    @Test
    void rsvpRejectsBadResponseCancelledEndedAndMembersOnly() {
        assertEquals("RESPONSE_INVALID", reason(assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "MAYBE", null))));

        activity.setCancelTime(new Date(NOW - HOUR));
        assertEquals("EVENT_CANCELLED", reason(assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "GOING", null))));
        activity.setCancelTime(null);

        activity.setStartDate(new Date(NOW - 5 * HOUR));
        activity.setEndDate(new Date(NOW - HOUR));
        assertEquals("EVENT_ENDED", reason(assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "GOING", null))));
        activity.setStartDate(new Date(NOW + HOUR));
        activity.setEndDate(null);

        membersOnlyClub();
        ServiceException membersOnly = assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "GOING", null));
        assertEquals(403, membersOnly.getCode());
        assertEquals("MEMBERS_ONLY", reason(membersOnly));
        verify(mapper, never()).upsertMemberRsvp(any());

        activeMember(VIEWER);
        service.rsvp(VIEWER, ACTIVITY, "GOING", null);
        verify(mapper).upsertMemberRsvp(any());
    }

    @Test
    void nonClubOrUnpublishedActivityIsNotFound() {
        activity.setClubId(null);
        assertEquals(404, assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "GOING", null)).getCode());
        activity.setClubId(CLUB);
        activity.setPublishStatus(0L);
        assertEquals(404, assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "GOING", null)).getCode());
    }

    @Test
    void eventsUnderAMembersOnlyTopicAreNotFoundForOutsidersAndAnonymousVisitors() {
        when(mapper.countVisibleActivity(ACTIVITY, VIEWER)).thenReturn(0);
        assertEquals("EVENT_NOT_FOUND", reason(assertThrows(ServiceException.class,
                () -> service.rsvp(VIEWER, ACTIVITY, "GOING", null))));
        assertEquals("EVENT_NOT_FOUND", reason(assertThrows(ServiceException.class,
                () -> service.summary(VIEWER, ACTIVITY, null))));

        ClubEventShareLink link = new ClubEventShareLink();
        link.setId(3L);
        link.setActivityId(ACTIVITY);
        link.setToken(TOKEN);
        when(mapper.selectShareLinkByToken(TOKEN)).thenReturn(link);
        when(mapper.countVisibleActivity(ACTIVITY, null)).thenReturn(0);
        assertEquals("EVENT_NOT_FOUND", reason(assertThrows(ServiceException.class, () -> service.invite(TOKEN))));
    }

    @Test
    void guestListIsHiddenUntilTheViewerRepliedAndMasksLinkGuestsForNonHosts() {
        assertEquals("GUESTS_HIDDEN", reason(assertThrows(ServiceException.class,
                () -> service.guests(VIEWER, ACTIVITY, "GOING", null))));

        ClubEventRsvp mine = new ClubEventRsvp();
        mine.setMemberId(VIEWER);
        mine.setResponse("CANT");
        when(mapper.selectMemberRsvp(ACTIVITY, VIEWER)).thenReturn(mine);
        ClubEventRsvp guest = new ClubEventRsvp();
        guest.setId(8L);
        guest.setGuestName("小鹿同学");
        guest.setGuestContactEnc("v1:enc(13800000000)");
        when(mapper.selectGuests(eq(ACTIVITY), eq("GOING"), isNull(), anyInt(), eq(VIEWER))).thenReturn(List.of(guest));

        Map<String, Object> out = service.guests(VIEWER, ACTIVITY, "GOING", null);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) out.get("items");
        assertEquals("小*", items.get(0).get("nickname"));
        assertFalse(items.get(0).containsKey("contact"), "联系方式不出现在名单里");
    }

    @Test
    void aGuestWhoseDetailsWereErasedAfterRetentionShowsAsGuest() {
        ClubEventRsvp mine = new ClubEventRsvp();
        mine.setMemberId(VIEWER);
        when(mapper.selectMemberRsvp(ACTIVITY, VIEWER)).thenReturn(mine);
        ClubEventRsvp erased = new ClubEventRsvp();
        erased.setId(9L);
        erased.setGuestErasedAt(new Date(NOW - HOUR));
        when(mapper.selectGuests(eq(ACTIVITY), eq("GOING"), isNull(), anyInt(), eq(VIEWER))).thenReturn(List.of(erased));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) service.guests(VIEWER, ACTIVITY, "GOING", null).get("items");
        assertEquals("来宾", items.get(0).get("nickname"));
    }

    // ------------------------------------------------------------ share link

    @Test
    void shareLinkIsOnePerMemberAndRotateOnlyTouchesTheOwnersRow() {
        ClubEventShareLink existing = new ClubEventShareLink();
        existing.setId(3L);
        existing.setActivityId(ACTIVITY);
        existing.setCreatedByMemberId(VIEWER);
        existing.setToken(TOKEN);
        existing.setCreateTime(new Date(NOW - HOUR));
        when(mapper.selectShareLinkByOwner(ACTIVITY, VIEWER)).thenReturn(existing);

        Map<String, Object> same = service.shareLink(VIEWER, ACTIVITY, false);
        assertEquals(TOKEN, same.get("token"));
        assertEquals("/e/" + TOKEN, same.get("path"));
        assertEquals(false, same.get("rewarded"), "分享没有奖励");
        verify(mapper, never()).insertShareLink(any());

        when(mapper.rotateShareLink(eq(3L), eq(VIEWER), any(), any())).thenReturn(1);
        Map<String, Object> rotated = service.shareLink(VIEWER, ACTIVITY, true);
        assertNotEquals(TOKEN, rotated.get("token"));
        assertTrue(String.valueOf(rotated.get("token")).matches("^[A-Za-z0-9_-]{22}$"));
    }

    @Test
    void inviteRejectsMalformedTokensWithoutQueryingAndHidesFacesForMembersOnlyClubs() {
        assertEquals("LINK_NOT_FOUND", reason(assertThrows(ServiceException.class,
                () -> service.invite("../../etc"))));
        verify(mapper, never()).selectShareLinkByToken(any());

        ClubEventShareLink link = new ClubEventShareLink();
        link.setId(3L);
        link.setActivityId(ACTIVITY);
        link.setToken(TOKEN);
        when(mapper.selectShareLinkByToken(TOKEN)).thenReturn(link);
        ClubEventRsvp face = new ClubEventRsvp();
        face.setNickname("阿柚");
        when(mapper.selectGoingFaces(ACTIVITY, null, 8)).thenReturn(List.of(face));
        Map<String, Object> row = new HashMap<>();
        row.put("response", "GOING");
        row.put("total", 12L);
        when(mapper.countByResponse(ACTIVITY)).thenReturn(List.of(row));

        Map<String, Object> open = service.invite(TOKEN);
        assertEquals(true, open.get("guestReplyAllowed"));
        assertEquals(1, ((List<?>) open.get("faces")).size());
        assertEquals(12, ((Map<?, ?>) open.get("counts")).get("going"));
        assertFalse(((Map<?, ?>) open.get("counts")).containsKey("cant"), "落地页不出「下次吧」人数");
        assertFalse(((Map<?, ?>) open.get("event")).containsKey("latitude"), "落地页不出精确坐标");

        membersOnlyClub();
        Map<String, Object> closed = service.invite(TOKEN);
        assertEquals(false, closed.get("guestReplyAllowed"));
        assertTrue(((List<?>) closed.get("faces")).isEmpty());
    }

    @Test
    void guestRepliesAreOffWithoutTheirOwnSwitchOrWithoutThePiiKey() {
        ClubEventShareLink link = new ClubEventShareLink();
        link.setId(3L);
        link.setActivityId(ACTIVITY);
        link.setToken(TOKEN);
        when(mapper.selectShareLinkByToken(TOKEN)).thenReturn(link);

        when(config.selectConfigByKey("feature.flag.clubGuestReply")).thenReturn(null);
        assertEquals(false, service.invite(TOKEN).get("guestReplyAllowed"), "无此行 = 关,落地页照常");
        ServiceException off = assertThrows(ServiceException.class, service::requireGuestReplyOpen);
        assertEquals(409, off.getCode().intValue());
        assertEquals("GUEST_REPLY_OFF", reason(off));
        assertEquals("GUEST_REPLY_OFF", reason(assertThrows(ServiceException.class,
                () -> service.guestRsvp(TOKEN, "GOING", "小鹿", "PHONE", "+8613800000000"))));

        when(config.selectConfigByKey("feature.flag.clubGuestReply")).thenReturn("true");
        when(pii.isEnabled()).thenReturn(false);
        assertEquals(false, service.invite(TOKEN).get("guestReplyAllowed"));
        assertEquals("GUEST_REPLY_OFF", reason(assertThrows(ServiceException.class, service::requireGuestReplyOpen)));
        verify(mapper, never()).upsertGuestRsvp(any());
        verify(pii, never()).encrypt(anyString());

        when(config.selectConfigByKey("feature.flag.clubRsvp")).thenReturn("false");
        assertEquals(404, assertThrows(ServiceException.class, service::requireGuestReplyOpen).getCode().intValue(), "总闸关一律 404");
    }

    @Test
    void guestRsvpNormalizesContactAndKeysOnItsHash() {
        ClubEventShareLink link = new ClubEventShareLink();
        link.setId(3L);
        link.setActivityId(ACTIVITY);
        link.setToken(TOKEN);
        when(mapper.selectShareLinkByToken(TOKEN)).thenReturn(link);

        service.guestRsvp(TOKEN, "GOING", "  小鹿 ", "email", " Deer@Example.COM ");
        ArgumentCaptor<ClubEventRsvp> row = ArgumentCaptor.forClass(ClubEventRsvp.class);
        verify(mapper).upsertGuestRsvp(row.capture());
        assertNull(row.getValue().getMemberId());
        assertEquals("小鹿", row.getValue().getGuestName());
        assertEquals("v1:enc(deer@example.com)", row.getValue().getGuestContactEnc(), "只存密文");
        assertEquals("bi(EMAIL:deer@example.com)", row.getValue().getGuestKey(), "盲索引");
        assertEquals(3L, row.getValue().getShareLinkId());

        assertEquals("CONTACT_INVALID", reason(assertThrows(ServiceException.class,
                () -> service.guestRsvp(TOKEN, "GOING", "小鹿", "PHONE", "12ab"))));
        assertEquals("NAME_INVALID", reason(assertThrows(ServiceException.class,
                () -> service.guestRsvp(TOKEN, "GOING", " ", "PHONE", "+8613800000000"))));

        membersOnlyClub();
        assertEquals("LOGIN_REQUIRED", reason(assertThrows(ServiceException.class,
                () -> service.guestRsvp(TOKEN, "GOING", "小鹿", "PHONE", "+8613800000000"))));
    }

    // ------------------------------------------------------------ photo wall

    private void eventHappened() {
        activity.setStartDate(new Date(NOW - 3 * HOUR));
        activity.setEndDate(new Date(NOW - HOUR));
    }

    private void goingRsvp(long memberId) {
        ClubEventRsvp mine = new ClubEventRsvp();
        mine.setMemberId(memberId);
        mine.setResponse("GOING");
        when(mapper.selectMemberRsvp(ACTIVITY, memberId)).thenReturn(mine);
    }

    private Map<String, Object> asset(long owner, String type, String state) {
        Map<String, Object> a = new HashMap<>();
        a.put("id", 3L);
        a.put("memberId", owner);
        a.put("ownerType", "APP");
        a.put("mediaType", type);
        a.put("reviewState", state);
        return a;
    }

    @Test
    void onlyPeopleWhoWereThereOrMembersCanPostAndOnlyTheirOwnImages() {
        eventHappened();
        assertEquals("WALL_HIDDEN", reason(assertThrows(ServiceException.class,
                () -> service.addPhoto(VIEWER, ACTIVITY, 3L))));

        goingRsvp(VIEWER);
        when(media.select(3L)).thenReturn(asset(OWNER, "IMAGE", "APPROVED"));
        assertEquals("MEDIA_NOT_OWNED", reason(assertThrows(ServiceException.class,
                () -> service.addPhoto(VIEWER, ACTIVITY, 3L))));

        when(media.select(3L)).thenReturn(asset(VIEWER, "VIDEO", "APPROVED"));
        assertEquals("MEDIA_TYPE", reason(assertThrows(ServiceException.class,
                () -> service.addPhoto(VIEWER, ACTIVITY, 3L))));

        when(media.select(3L)).thenReturn(asset(VIEWER, "IMAGE", "HOLD"));
        Map<String, Object> out = service.addPhoto(VIEWER, ACTIVITY, 3L);
        assertEquals(false, out.get("visible"), "审核中的照片先不公开");
        ArgumentCaptor<ClubEventPhoto> photo = ArgumentCaptor.forClass(ClubEventPhoto.class);
        verify(mapper).insertPhoto(photo.capture());
        assertEquals(VIEWER, photo.getValue().getMemberId());
        assertEquals(CLUB, photo.getValue().getClubId());
    }

    @Test
    void uploadsWaitUntilTheEventStarts() {
        goingRsvp(VIEWER);
        when(media.select(3L)).thenReturn(asset(VIEWER, "IMAGE", "APPROVED"));
        assertEquals("UPLOAD_CLOSED", reason(assertThrows(ServiceException.class,
                () -> service.addPhoto(VIEWER, ACTIVITY, 3L))));
        verify(mapper, never()).insertPhoto(any());
    }

    @Test
    void removingSomeoneElsesPhotoNeedsClubGovernanceAndOnlyHidesIt() {
        ClubEventPhoto photo = new ClubEventPhoto();
        photo.setId(70L);
        photo.setActivityId(ACTIVITY);
        photo.setClubId(CLUB);
        photo.setMemberId(OWNER);
        photo.setState("VISIBLE");
        when(mapper.selectPhoto(70L)).thenReturn(photo);

        assertEquals(403, assertThrows(ServiceException.class, () -> service.removePhoto(VIEWER, 70L)).getCode());
        verify(mapper, never()).hidePhoto(anyLong(), anyLong(), anyLong(), any());

        when(clubMembers.canGovernClub(club, VIEWER)).thenReturn(true);
        when(mapper.hidePhoto(eq(70L), eq(ACTIVITY), eq(VIEWER), any())).thenReturn(1);
        assertEquals("HIDDEN", service.removePhoto(VIEWER, 70L).get("state"));
        verify(mapper, never()).deleteOwnPhoto(anyLong(), anyLong(), any());

        when(mapper.deleteOwnPhoto(eq(70L), eq(OWNER), any())).thenReturn(1);
        assertEquals("DELETED", service.removePhoto(OWNER, 70L).get("state"));
    }

    @Test
    void wallSkipsPhotosWhoseMediaIsNoLongerApproved() {
        eventHappened();
        activeMember(VIEWER);
        ClubEventPhoto ok = new ClubEventPhoto();
        ok.setId(2L);
        ok.setMemberId(VIEWER);
        ok.setMediaAssetId(20L);
        ClubEventPhoto gone = new ClubEventPhoto();
        gone.setId(1L);
        gone.setMemberId(OWNER);
        gone.setMediaAssetId(10L);
        when(mapper.selectWall(eq(ACTIVITY), any(), isNull(), anyInt())).thenReturn(List.of(ok, gone));
        when(mediaService.approvedUrl(20L)).thenReturn("https://cdn.example/a.jpg");
        when(mediaService.approvedUrl(10L)).thenThrow(new ServiceException("媒体尚未审核通过"));

        Map<String, Object> wall = service.photos(VIEWER, ACTIVITY, null);
        List<?> items = (List<?>) wall.get("items");
        assertEquals(1, items.size());
        assertEquals(true, ((Map<?, ?>) items.get(0)).get("mine"));
        verify(mapper).selectWall(eq(ACTIVITY), eq(VIEWER), isNull(), anyInt()); // 非主理人按拉黑过滤
        verify(mapper).countWall(ACTIVITY, VIEWER);
    }

    @Test
    void eventWithoutASeriesTimezoneSaysUnknownInsteadOfGuessing() {
        when(activities.selectClubEventZones(ACTIVITY)).thenReturn(null);
        assertNull(((Map<?, ?>) service.summary(VIEWER, ACTIVITY, null).get("event")).get("timezone"));
        when(activities.selectClubEventZones(ACTIVITY)).thenReturn(zones(null, "Not/AZone"));
        assertNull(((Map<?, ?>) service.summary(VIEWER, ACTIVITY, null).get("event")).get("timezone"));
        when(activities.selectClubEventZones(ACTIVITY)).thenReturn(zones(null, "Europe/Berlin"));
        assertEquals("Europe/Berlin", ((Map<?, ?>) service.summary(VIEWER, ACTIVITY, null).get("event")).get("timezone"));
    }

    @Test
    void eventColumnWinsOverSeriesAndAnInvalidEventValueFallsBackToTheSeries() {
        when(activities.selectClubEventZones(ACTIVITY)).thenReturn(zones("America/Los_Angeles", "Asia/Shanghai"));
        assertEquals("America/Los_Angeles", ((Map<?, ?>) service.summary(VIEWER, ACTIVITY, null).get("event")).get("timezone"));
        when(activities.selectClubEventZones(ACTIVITY)).thenReturn(zones("+08:00", "Asia/Shanghai"));
        assertEquals("Asia/Shanghai", ((Map<?, ?>) service.summary(VIEWER, ACTIVITY, null).get("event")).get("timezone"));
        when(activities.selectClubEventZones(ACTIVITY)).thenThrow(new org.springframework.jdbc.BadSqlGrammarException(
                "select", "select a.timezone", new java.sql.SQLException("Unknown column 'a.timezone'")));
        assertNull(((Map<?, ?>) service.summary(VIEWER, ACTIVITY, null).get("event")).get("timezone"));
    }

    private static Map<String, Object> zones(String event, String series) {
        Map<String, Object> row = new java.util.HashMap<>();
        row.put("eventTimezone", event);
        row.put("seriesTimezone", series);
        return row;
    }

    @Test
    void helpersAreStable() {
        assertEquals("*", ClubEventRsvpServiceImpl.maskName(null));
        assertEquals("🦌*", ClubEventRsvpServiceImpl.maskName("🦌鹿"));
        assertEquals("+8613800000000", ClubEventRsvpServiceImpl.normalizeContact("PHONE", "+86 138-0000-0000"));
        Date instant = new Date(java.time.Instant.parse("2027-01-15T08:00:00Z").toEpochMilli());
        assertEquals("2027-01-15T08:00:00Z", ClubEventRsvpServiceImpl.iso(instant), "时间一律 UTC ISO-8601");
        assertNull(ClubEventRsvpServiceImpl.iso(null));
    }
}
