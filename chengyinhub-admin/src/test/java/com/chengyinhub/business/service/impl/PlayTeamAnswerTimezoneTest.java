package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.domain.vo.PlayTeamNearbyVO;
import com.chengyinhub.business.domain.vo.PlayTeamSessionVO;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.support.ClubEventTimezoneResolver;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * /api/team/nearby 与 /api/team/info 的 session 块:场次当地时区(活动列,否则系列,否则已发布路线冻结的值)
 * 与 UTC 时刻。只在时区已知时下发;原字段、谁能看到都不变;一页一次查询。
 */
class PlayTeamAnswerTimezoneTest {

    static final Date WINTER = new Date(1_798_761_600_000L); // 2027-01-01T00:00:00Z = 洛杉矶 12-31 16:00 PST
    static final Date SUMMER = new Date(1_814_400_000_000L); // 2027-07-01T00:00:00Z = 洛杉矶 06-30 17:00 PDT
    static final String LA = "America/Los_Angeles";

    private final ObjectMapper json = new ObjectMapper();
    private PlayTeamServiceImpl service;
    private PlayTeamMapper teamMapper;
    private CmsActivityMapper activityMapper;
    private CmsTopicMapper topicMapper;

    @BeforeEach
    void setUp() {
        service = new PlayTeamServiceImpl();
        teamMapper = mock(PlayTeamMapper.class);
        activityMapper = mock(CmsActivityMapper.class);
        topicMapper = mock(CmsTopicMapper.class);
        ReflectionTestUtils.setField(service, "teamMapper", teamMapper);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activityMapper);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", topicMapper);
        ReflectionTestUtils.setField(service, "blockMapper", mock(com.chengyinhub.business.mapper.ImBlockMapper.class));
        ReflectionTestUtils.setField(service, "imService", mock(com.chengyinhub.business.service.IImService.class));
        ReflectionTestUtils.setField(service, "notifyService", mock(com.chengyinhub.business.service.INotifyService.class));
        ReflectionTestUtils.setField(service, "umsMemberService", mock(com.chengyinhub.business.service.IUmsMemberService.class));
        ReflectionTestUtils.setField(service, "wxContentSecurityService", mock(com.chengyinhub.business.service.IWxContentSecurityService.class));
    }

    private void wireResolver() {
        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(activityMapper);
        resolver.setTopicMapper(topicMapper);
        ReflectionTestUtils.setField(service, "placeZoneResolver", resolver);
    }

    static Map<String, Object> eventZoneRow(long activityId, String eventZone, String seriesZone) {
        Map<String, Object> row = new HashMap<>();
        row.put("activityId", activityId);
        row.put("eventTimezone", eventZone);
        row.put("seriesTimezone", seriesZone);
        return row;
    }

    private static PlayTeamNearbyVO nearbyRow(long teamId, Long activityId, Long topicId, Date start) {
        PlayTeamNearbyVO row = new PlayTeamNearbyVO();
        row.setTeamId(teamId);
        row.setActivityId(activityId);
        row.setTopicId(topicId);
        row.setStartDate(start);
        row.setEndDate(start == null ? null : new Date(start.getTime() + 3_600_000L));
        row.setViewerStatus("NONE");
        row.setViewerHasTicket(Boolean.TRUE);
        row.setPendingCount(2);
        return row;
    }

    private List<PlayTeamNearbyVO> page() {
        return new ArrayList<>(Arrays.asList(
                nearbyRow(1L, 11L, 101L, WINTER),   // 活动自己的时区
                nearbyRow(2L, 12L, 102L, SUMMER),   // 系列时区
                nearbyRow(3L, 13L, 103L, SUMMER),   // 活动无时区 → 路线冻结时区
                nearbyRow(4L, 14L, 104L, WINTER))); // 什么都没有
    }

    private void stubNearby(List<PlayTeamNearbyVO> rows) {
        when(topicMapper.selectNearbyPublicTeams(any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(),
                anyDouble(), anyDouble(), anyInt(), any(), anyInt())).thenReturn(rows);
    }

    private void stubZones() {
        when(activityMapper.selectClubEventZonesByIds(any())).thenReturn(Arrays.asList(
                eventZoneRow(11L, LA, null), eventZoneRow(12L, null, LA),
                eventZoneRow(13L, null, null), eventZoneRow(14L, null, null)));
        com.chengyinhub.business.domain.vo.TopicContentRevisionView frozen =
                new com.chengyinhub.business.domain.vo.TopicContentRevisionView();
        frozen.setTopicId(103L);
        frozen.setPublicManifestJson("{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\",\"timezone\":\"" + LA + "\"}}");
        when(topicMapper.selectLatestContentRevisionManifestsByTopicIds(any())).thenReturn(Arrays.asList(frozen));
    }

    @Test
    void nearbyRowsCarryTheZoneAndUtcMomentsInWinterAndSummerAndOnlyWhenKnown() throws Exception {
        wireResolver();
        stubZones();
        stubNearby(page());

        List<PlayTeamNearbyVO> rows = service.nearby(7L, 34.2, 108.9, 0);

        ObjectNode winter = (ObjectNode) json.valueToTree(rows.get(0));
        assertEquals(LA, winter.get("timezone").textValue());
        assertEquals("2027-01-01T00:00:00Z", winter.get("startAtUtc").textValue());
        assertEquals("2027-01-01T01:00:00Z", winter.get("endAtUtc").textValue());
        ObjectNode summer = (ObjectNode) json.valueToTree(rows.get(1));
        assertEquals(LA, summer.get("timezone").textValue());
        assertEquals("2027-07-01T00:00:00Z", summer.get("startAtUtc").textValue());
        assertEquals(LA, rows.get(2).getTimezone(), "活动无时区时认已发布路线冻结的值");
        ObjectNode unknown = (ObjectNode) json.valueToTree(rows.get(3));
        assertFalse(unknown.has("timezone"), "未声明不下发,不猜");
        assertFalse(unknown.has("startAtUtc"));
        assertFalse(unknown.has("endAtUtc"));
    }

    @Test
    void nearbyReadsZonesInOneQueryPerSourceNeverPerRow() {
        wireResolver();
        stubZones();
        stubNearby(page());

        service.nearby(7L, 34.2, 108.9, 0);

        verify(activityMapper, times(1)).selectClubEventZonesByIds(any(Collection.class));
        verify(activityMapper, never()).selectClubEventZones(anyLong());
        verify(topicMapper, times(1)).selectLatestContentRevisionManifestsByTopicIds(
                org.mockito.ArgumentMatchers.argThat(ids -> ids.size() == 2 && ids.contains(103L) && ids.contains(104L)));
        verify(topicMapper, never()).selectLatestContentRevisionHeader(any());
    }

    @Test
    void nearbyExistingFieldsAndGuestMaskingAreUnchanged() throws Exception {
        stubNearby(page());
        ObjectNode before = (ObjectNode) json.valueToTree(service.nearby(0L, 34.2, 108.9, 0).get(0));

        wireResolver();
        stubZones();
        stubNearby(page());
        List<PlayTeamNearbyVO> guest = service.nearby(0L, 34.2, 108.9, 0);
        ObjectNode after = (ObjectNode) json.valueToTree(guest.get(0));
        assertEquals(LA, after.get("timezone").textValue(), "开始时间今天就对游客可见,时区同样可见");
        after.remove(Arrays.asList("timezone", "startAtUtc", "endAtUtc"));
        assertEquals(before, after, "原字段逐个不变");
        assertNull(guest.get(0).getViewerStatus(), "游客仍不带按查看者算的字段");
        assertNull(guest.get(0).getPendingCount());

        stubNearby(page());
        PlayTeamNearbyVO member = service.nearby(7L, 34.2, 108.9, 0).get(0);
        assertEquals("NONE", member.getViewerStatus());
        assertEquals(Integer.valueOf(2), member.getPendingCount());
    }

    // ---- /api/team/info 的 session 块 ----

    private PlayTeam sessionTeam() {
        PlayTeam team = new PlayTeam();
        team.setId(31L);
        team.setLeaderMemberId(7L);
        team.setStatus(PlayTeam.STATUS_RECRUITING);
        team.setJoinedCount(1);
        team.setMaxMembers(4);
        team.setOwnerType(2);
        team.setOwnerId(9L);
        team.setInviteCode("session-invite");
        return team;
    }

    private static CmsActivity activity(Date start) {
        CmsActivity activity = new CmsActivity();
        activity.setId(9L);
        activity.setTopicId(41L);
        activity.setName("夜游老城");
        activity.setStartDate(start);
        activity.setAddressName("钟楼广场");
        activity.setDelFlag(0);
        return activity;
    }

    private Map<String, Object> memberInfo(Date start) {
        PlayTeamMember leader = new PlayTeamMember();
        leader.setTeamId(31L);
        leader.setMemberId(7L);
        leader.setRole(1);
        leader.setStatus(PlayTeamMember.STATUS_JOINED);
        when(teamMapper.selectPlayTeamById(31L)).thenReturn(sessionTeam());
        when(teamMapper.selectPlayTeamByInviteCode("session-invite")).thenReturn(sessionTeam());
        when(teamMapper.selectActiveMember(31L, 7L)).thenReturn(leader);
        when(teamMapper.selectActiveMembers(31L)).thenReturn(Arrays.asList(leader));
        when(activityMapper.selectCmsActivityById(9L)).thenReturn(activity(start));
        return service.info(31L, null, 7L);
    }

    @Test
    void sessionBlockCarriesTheZoneAndUtcStartInWinterAndSummer() throws Exception {
        wireResolver();
        when(activityMapper.selectClubEventZonesByIds(any())).thenReturn(Arrays.asList(eventZoneRow(9L, LA, null)));
        for (Date start : Arrays.asList(WINTER, SUMMER)) {
            ObjectNode session = (ObjectNode) json.valueToTree(memberInfo(start).get("session"));
            assertEquals(LA, session.get("timezone").textValue());
            assertEquals(start.equals(WINTER) ? "2027-01-01T00:00:00Z" : "2027-07-01T00:00:00Z",
                    session.get("startAtUtc").textValue());
        }
        verify(topicMapper, never()).selectLatestContentRevisionManifestsByTopicIds(any());
    }

    @Test
    void sessionBlockFallsBackToTheFrozenRouteZoneAndOtherwiseStaysAsToday() throws Exception {
        Map<String, Object> today = memberInfo(WINTER);
        ObjectNode before = (ObjectNode) json.valueToTree(today.get("session"));
        assertEquals(java.util.Set.of("activityId", "name", "startDate", "placeName"),
                new java.util.HashSet<>(iterable(before)), "未装配时与今天逐字相同");

        wireResolver();
        when(activityMapper.selectClubEventZonesByIds(any())).thenReturn(Arrays.asList(eventZoneRow(9L, null, null)));
        ObjectNode unknown = (ObjectNode) json.valueToTree(memberInfo(WINTER).get("session"));
        assertEquals(before, unknown, "活动、系列、路线都没有时区:不下发,不猜");

        com.chengyinhub.business.domain.vo.TopicContentRevisionView frozen =
                new com.chengyinhub.business.domain.vo.TopicContentRevisionView();
        frozen.setTopicId(41L);
        frozen.setPublicManifestJson("{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\",\"timezone\":\"" + LA + "\"}}");
        when(topicMapper.selectLatestContentRevisionManifestsByTopicIds(any())).thenReturn(Arrays.asList(frozen));
        ObjectNode route = (ObjectNode) json.valueToTree(memberInfo(WINTER).get("session"));
        assertEquals(LA, route.get("timezone").textValue());
        route.remove(Arrays.asList("timezone", "startAtUtc"));
        assertEquals(before, route, "原字段不变");
    }

    @Test
    void inviteePreviewStillHasNoSessionAndNoZone() {
        wireResolver();
        when(activityMapper.selectClubEventZonesByIds(any())).thenReturn(Arrays.asList(eventZoneRow(9L, LA, null)));
        memberInfo(WINTER);
        when(teamMapper.selectActiveMember(31L, 8L)).thenReturn(null);
        Map<String, Object> preview = service.info(null, "session-invite", 8L);
        assertFalse(preview.containsKey("session"), "非成员今天看不到场次时间,也看不到时区");
        assertTrue(!String.valueOf(preview).contains(LA));
    }

    private static List<String> iterable(ObjectNode node) {
        List<String> names = new ArrayList<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }
}
