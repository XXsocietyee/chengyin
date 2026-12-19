package com.chengyinhub.business.service.recap;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.RecapSnapshot;
import com.chengyinhub.business.mapper.RecapMapper;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.common.config.ComplianceProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 回顾:归属、按需补算、隐私(无坐标 / 删除水位 / 同意才进日记)、年报开放时间、任务开关。 */
class RecapServiceTest {
    static final long ME = 9L;
    static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");

    RecapMapper mapper;
    RecapFeatureGate gate;
    IConsentRecordService consent;
    RecapService service;
    Map<String, RecapSnapshot> stored;

    @BeforeEach
    void setUp() {
        mapper = mock(RecapMapper.class);
        gate = mock(RecapFeatureGate.class);
        when(gate.on()).thenReturn(true);
        consent = mock(IConsentRecordService.class);
        ComplianceProperties compliance = new ComplianceProperties();
        compliance.setDocVersions(new HashMap<>(Map.of("privacy_policy", "v7")));
        service = new RecapService(mapper, gate, consent, compliance, "Asia/Shanghai");
        service.setClock(Clock.fixed(NOW, ZoneOffset.UTC));
        stored = new HashMap<>();
        when(mapper.upsertSnapshot(any())).thenAnswer(i -> {
            RecapSnapshot s = i.getArgument(0);
            stored.put(s.getMemberId() + "|" + s.getKind() + "|" + s.getPeriodKey(), s);
            return 1;
        });
        when(mapper.selectSnapshot(anyLong(), anyString(), anyString()))
                .thenAnswer(i -> stored.get(i.getArgument(0) + "|" + i.getArgument(1) + "|" + i.getArgument(2)));
        when(mapper.sumRoamDistance(anyLong(), any(), any())).thenReturn(0L);
    }

    Map<String, Object> session(long id, long member, int status) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("id", id);
        s.put("memberId", member);
        s.put("topicId", 52L);
        s.put("status", status);
        s.put("createTime", LocalDateTime.of(2026, 12, 18, 18, 2, 11));
        s.put("completedAt", status == 1 ? LocalDateTime.of(2026, 12, 18, 19, 48, 40) : null);
        s.put("topicTitle", "外滩夜行");
        return s;
    }

    static Map<String, Object> station(long node, String name, String lng, String lat, LocalDateTime at) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("sessionId", 7001L);
        m.put("nodeId", node);
        m.put("name", name);
        m.put("lng", lng);
        m.put("lat", lat);
        m.put("arrivedAt", at);
        return m;
    }

    @Test
    void featureOffBlocksReadsAndJobIsNoop() {
        doThrow(new RecapException("FEATURE_OFF", "功能未开放")).when(gate).require();
        when(gate.on()).thenReturn(false);
        assertEquals("FEATURE_OFF", assertThrows(RecapException.class, () -> service.game(ME, 7001L)).getErrorCode());
        assertEquals(0, service.runJob());
        verify(mapper, never()).selectSessionsWithoutRecap(any(), anyInt());
    }

    @Test
    void someoneElsesOrUnfinishedGameIsRefused() {
        when(mapper.selectRouteSession(7001L)).thenReturn(session(7001L, 77L, 1));
        assertEquals("NOT_FOUND", assertThrows(RecapException.class, () -> service.game(ME, 7001L)).getErrorCode());
        when(mapper.selectRouteSession(7002L)).thenReturn(session(7002L, ME, 0));
        assertEquals("NOT_FINISHED", assertThrows(RecapException.class, () -> service.game(ME, 7002L)).getErrorCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void gameRecapIsComputedOnDemandWithoutAnyCoordinates() {
        when(mapper.selectRouteSession(7001L)).thenReturn(session(7001L, ME, 1));
        when(mapper.selectSessionStations(ME, List.of(7001L))).thenReturn(List.of(
                station(901, "外白渡桥", "121.4900", "31.2300", LocalDateTime.of(2026, 12, 18, 18, 5)),
                station(902, "外滩源", "121.4900", "31.2310", LocalDateTime.of(2026, 12, 18, 18, 40))));
        when(mapper.countRoamStamps(anyLong(), any(), any())).thenReturn(2);
        when(mapper.selectApprovedPhotos(anyLong(), any(), any(), anyInt())).thenReturn(List.of(Map.of("id", 3301L)));
        Map<String, Object> v = service.game(ME, 7001L);
        assertEquals("GAME", v.get("kind"));
        assertEquals("2026-12-18T10:02:11Z", v.get("startedAt"), "GMT+8 墙钟换成 UTC");
        assertEquals(6389L, ((Number) v.get("durationSec")).longValue());
        assertEquals("STATION_TO_STATION", v.get("distanceSource"));
        assertTrue(((Number) v.get("distanceM")).longValue() > 100);
        assertEquals("NIGHT_WALKER", ((Map<String, Object>) v.get("persona")).get("code"));
        assertNull(((Map<String, Object>) v.get("stamps")).get("passportStamps"), "护照没开不去数 passport_stamp");
        verify(mapper, never()).countPassportStamps(anyLong(), any(), any());
        RecapSnapshot snap = stored.get(ME + "|GAME|route:7001");
        assertNotNull(snap);
        String all = snap.getPayloadJson() + snap.getTraceJson();
        assertFalse(all.contains("121.49") || all.contains("31.23"), "快照里不能有坐标");
        assertTrue(snap.getTraceJson().contains("外白渡桥"));
    }

    @Test
    void afterLocationDeleteOldGamesHaveNoTraceAndSharingIsRevoked() {
        when(mapper.purgeTraces(ME)).thenReturn(4);
        when(consent.hasCurrentAgreement(ME, "privacy_policy", "recap_footprint_share", "v7")).thenReturn(true);
        Map<String, Object> r = service.deleteLocationHistory(ME, "1.2.3.4");
        assertEquals(4, r.get("purgedSnapshots"));
        verify(mapper).upsertPurgedAt(ME, LocalDateTime.ofInstant(NOW, ZoneOffset.UTC));
        verify(consent).record(eq(ME), eq("privacy_policy"), eq("v7"), eq("recap_footprint_share"), eq("REVOKE"), anyString(), eq("1.2.3.4"));

        when(mapper.selectPurgedAt(ME)).thenReturn(LocalDateTime.ofInstant(NOW, ZoneOffset.UTC));
        when(mapper.selectRouteSession(7001L)).thenReturn(session(7001L, ME, 1));
        when(mapper.selectSessionStations(ME, List.of(7001L))).thenReturn(List.of(
                station(901, "外白渡桥", "121.49", "31.23", LocalDateTime.of(2026, 12, 18, 18, 5))));
        Map<String, Object> v = service.game(ME, 7001L);
        assertNull(v.get("trace"), "水位之前结束的局不再生成足迹");
        assertEquals(1, ((Map<?, ?>) v.get("stations")).get("count"), "计数保留");
    }

    @Test
    void currentWeekIsNotReadyAndBadKeyIsRejected() {
        assertEquals("NOT_READY", assertThrows(RecapException.class, () -> service.week(ME, "2026-W51")).getErrorCode());
        assertEquals("BAD_PERIOD", assertThrows(RecapException.class, () -> service.week(ME, "W51")).getErrorCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void weekDefaultsToLastFinishedWeek() {
        Map<String, Object> v = service.week(ME, null);
        assertEquals("2026-W50", v.get("week"));
        assertEquals(7, ((List<Object>) v.get("activeDays")).size());
        assertEquals(List.of(), v.get("photoChoice"));
    }

    @Test
    void photoChoiceOnlyOwnApprovedPhotosOfThatWeek() {
        when(mapper.selectApprovedPhotos(eq(ME), any(), any(), eq(200))).thenReturn(List.of(Map.of("id", 3301L), Map.of("id", 3302L)));
        assertEquals("BAD_PHOTO", assertThrows(RecapException.class,
                () -> service.choosePhotos(ME, "2026-W50", List.of(3301L, 9999L))).getErrorCode());
        assertEquals("TOO_MANY", assertThrows(RecapException.class,
                () -> service.choosePhotos(ME, "2026-W50", List.of(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L, 10L))).getErrorCode());
        service.choosePhotos(ME, "2026-W50", List.of(3302L));
        verify(mapper).updatePhotoChoice(ME, "2026-W50", "[3302]");
    }

    @Test
    @SuppressWarnings("unchecked")
    void crewDiaryShowsOnlyConsentingMembersAndRequiresMembership() {
        when(mapper.selectClubForMember(12L, ME)).thenReturn(null);
        assertEquals("NOT_FOUND", assertThrows(RecapException.class,
                () -> service.crew(ME, "CLUB", 12L, "2026-W50")).getErrorCode(), "不是成员看不到");
        assertEquals("BAD_REQUEST", assertThrows(RecapException.class,
                () -> service.crew(ME, "CITY", 12L, "2026-W50")).getErrorCode());

        when(mapper.selectClubForMember(12L, ME)).thenReturn(Map.of("id", 12L, "name", "外滩夜行俱乐部", "memberCount", 23L));
        when(mapper.selectClubMemberIds(eq(12L), anyInt())).thenReturn(List.of(ME, 10L, 11L));
        when(consent.hasCurrentAgreement(10L, "privacy_policy", "recap_footprint_share", "v7")).thenReturn(true);
        RecapSnapshot s10 = new RecapSnapshot();
        s10.setMemberId(10L);
        s10.setKind("WEEK");
        s10.setPayloadJson(JSON.toJSONString(Map.of("stations", 5, "stamps", 2, "distanceM", 3000,
                "activeDays", List.of(true, false, false, false, false, false, true))));
        s10.setTraceJson(JSON.toJSONString(Map.of("stations", List.of(Map.of("nodeId", 901, "name", "外白渡桥")),
                "places", List.of(Map.of("poiId", 77, "name", "外滩源")))));
        s10.setPhotoChoiceJson("[3301]");
        when(mapper.selectSnapshotsByMembers(List.of(10L), "WEEK", "2026-W50")).thenReturn(List.of(s10));
        when(mapper.selectMemberCards(List.of(10L))).thenReturn(List.of(Map.of("memberId", 10L, "nickname", "阿哲", "avatar", "a.png")));

        Map<String, Object> d = service.crew(ME, "CLUB", 12L, "2026-W50");
        assertEquals(false, d.get("viewerSharing"), "默认不分享 → not-sharing 态");
        assertEquals(1, d.get("sharingCount"));
        List<Map<String, Object>> members = (List<Map<String, Object>>) d.get("members");
        assertEquals(1, members.size());
        assertEquals(List.of("外白渡桥", "外滩源"), members.get(0).get("places"));
        assertEquals(List.of(Map.of("kind", "ROAM_STAMP", "id", 3301L)), members.get(0).get("photos"));
        assertEquals(23, ((Map<String, Object>) d.get("group")).get("memberCount"));
        verify(mapper).selectSnapshotsByMembers(List.of(10L), "WEEK", "2026-W50");
    }

    @Test
    void consentIsAppendOnlyAndIdempotentPerRequest() {
        service.setConsent(ME, true, "req-12345678", "1.2.3.4");
        verify(consent).record(ME, "privacy_policy", "v7", "recap_footprint_share", "AGREE", "req-12345678", "1.2.3.4");
        assertEquals("BAD_REQUEST", assertThrows(RecapException.class, () -> service.setConsent(ME, true, "x", null)).getErrorCode());
    }

    @Test
    void yearReviewOpensOnDecember28Local() {
        RecapException e = assertThrows(RecapException.class, () -> service.year(ME, 2026));
        assertEquals("NOT_READY", e.getErrorCode());
        assertEquals("2026-12-27T16:00:00Z", e.getData().get("readyAt"));
        service.setClock(Clock.fixed(Instant.parse("2026-12-27T16:00:00Z"), ZoneOffset.UTC));
        Map<String, Object> v = service.year(ME, 2026);
        assertEquals(true, v.get("few"), "没有活动 → few 态");
        assertNull(v.get("trace"), "年报不带足迹");
    }

    @Test
    void jobComputesMissingGamesAndLastWeekAndSkipsFailures() {
        when(mapper.selectSessionsWithoutRecap(any(), anyInt())).thenReturn(List.of(7001L, 7002L));
        when(mapper.selectRouteSession(7001L)).thenReturn(session(7001L, ME, 1));
        when(mapper.selectRouteSession(7002L)).thenThrow(new RuntimeException("boom"));
        when(mapper.selectActiveMembersWithoutSnapshot(eq("WEEK"), eq("2026-W50"), any(), any(), anyInt())).thenReturn(List.of(ME));
        assertEquals(2, service.runJob(), "一局 + 一周;失败的那局跳过不阻塞");
        assertNotNull(stored.get(ME + "|GAME|route:7001"));
        assertNotNull(stored.get(ME + "|WEEK|2026-W50"));
        ArgumentCaptor<String> kinds = ArgumentCaptor.forClass(String.class);
        verify(mapper).selectActiveMembersWithoutSnapshot(kinds.capture(), anyString(), any(), any(), anyInt());
        assertEquals("WEEK", kinds.getValue(), "12-28 之前不算年报");
    }
}
