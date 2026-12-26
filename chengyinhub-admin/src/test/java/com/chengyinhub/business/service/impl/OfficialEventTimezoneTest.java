package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.OfficialEvent;
import com.chengyinhub.business.mapper.EventSignupMapper;
import com.chengyinhub.business.mapper.OfficialEventMapper;
import com.chengyinhub.business.mapper.OfficialEventV2Mapper;
import com.chengyinhub.business.service.IOfficialEventV2Service;
import com.chengyinhub.business.service.support.ClubEventTimezoneResolver;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 官方活动列表 / 详情 / 我的 / roam 入口补 timezone 与 startAtUtc / endAtUtc / signupStartUtc。
 * 官方活动没有自己的时区列:取引用主题的已发布路线冻结时区,全部已声明且一致才给。
 * 洛杉矶冬令时 10:00 PST = 18:00Z,夏令时 10:00 PDT = 17:00Z。
 */
class OfficialEventTimezoneTest {

    private static final String LA = "America/Los_Angeles";
    private static final Date WINTER = Date.from(Instant.parse("2027-01-15T18:00:00Z"));
    private static final Date SUMMER = Date.from(Instant.parse("2027-07-15T17:00:00Z"));
    private static final List<String> NEW_KEYS = Arrays.asList("timezone", "startAtUtc", "endAtUtc", "signupStartUtc");

    private final OfficialEventMapper events = mock(OfficialEventMapper.class);
    private final EventSignupMapper signups = mock(EventSignupMapper.class);
    private final IOfficialEventV2Service v2 = mock(IOfficialEventV2Service.class);
    private final OfficialEventV2Mapper bindings = mock(OfficialEventV2Mapper.class);
    private final ClubEventTimezoneResolver zones = mock(ClubEventTimezoneResolver.class);

    private static OfficialEvent v1(long id, String topicIds) {
        OfficialEvent e = new OfficialEvent();
        e.setId(id);
        e.setTitle("官方" + id);
        e.setContractVersion(1);
        e.setStatus(OfficialEvent.ST_SIGNUP);
        e.setSignupStart(WINTER);
        e.setActivityStart(WINTER);
        e.setActivityEnd(SUMMER);
        e.setContentJson(topicIds == null ? null : "{\"roam\":true,\"topic_ids\":" + topicIds + "}");
        return e;
    }

    private static Map<String, Object> v2Row(long id) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", id);
        row.put("title", "V2-" + id);
        // resultType=map 直出的 DATETIME:墙钟按中国时间存。2027-07-16 01:00 北京 = 2027-07-15 17:00Z。
        row.put("activityStart", LocalDateTime.parse("2027-07-16T01:00:00"));
        row.put("activityEnd", null);
        return row;
    }

    private OfficialEventServiceImpl service(boolean withZones) {
        OfficialEventServiceImpl svc = new OfficialEventServiceImpl();
        ReflectionTestUtils.setField(svc, "eventMapper", events);
        ReflectionTestUtils.setField(svc, "signupMapper", signups);
        ReflectionTestUtils.setField(svc, "officialEventV2Service", v2);
        if (withZones) {
            ReflectionTestUtils.setField(svc, "zoneBindingMapper", bindings);
            ReflectionTestUtils.setField(svc, "zoneResolver", zones);
        }
        return svc;
    }

    private void stubPage() {
        when(events.selectPublicList(null)).thenReturn(Arrays.asList(
                v1(1, "[10]"), v1(2, "[11]"), v1(3, "[10,12]"), v1(4, null)));
        when(signups.selectStatsByEvents(any())).thenReturn(Collections.emptyList());
        when(v2.listPublic(null, 0L)).thenAnswer(call -> new ArrayList<>(Arrays.asList(v2Row(20), v2Row(21))));
        when(v2.activeForRoam(null, 0L)).thenAnswer(call -> new ArrayList<>(Collections.singletonList(v2Row(20))));
        Map<String, Object> ref = new LinkedHashMap<>();
        ref.put("eventId", 20L);
        ref.put("topicId", 10L);
        when(bindings.selectActiveThemeRefsByEvents(any())).thenReturn(Collections.singletonList(ref));
        Map<Long, String> route = new HashMap<>();
        route.put(10L, LA);
        route.put(12L, "Europe/Berlin");
        when(zones.routeZoneIdsOf(any())).thenReturn(route);
    }

    private static Map<String, Object> row(List<Map<String, Object>> rows, long id) {
        for (Map<String, Object> r : rows) if (Long.valueOf(id).equals(r.get("id"))) return r;
        throw new AssertionError("没有活动 " + id);
    }

    private static void assertNoNewKeys(Map<String, Object> row) {
        for (String key : NEW_KEYS) assertFalse(row.containsKey(key), "时区未知不猜、不给 UTC:" + row);
    }

    @Test
    @SuppressWarnings("unchecked")
    void publicListCarriesRouteZoneWinterAndSummerWithOneQueryPerSource() {
        stubPage();

        List<Map<String, Object>> rows = service(true).listPublic(null, 0L);

        Map<String, Object> winter = row(rows, 1);
        assertEquals(LA, winter.get("timezone"));
        assertEquals("2027-01-15T18:00:00Z", winter.get("startAtUtc"));
        assertEquals("2027-07-15T17:00:00Z", winter.get("endAtUtc"));
        assertEquals("2027-01-15T18:00:00Z", winter.get("signupStartUtc"));
        Map<String, Object> summer = row(rows, 20);
        assertEquals(LA, summer.get("timezone"), "V2 取 ACTIVE 的 THEME 引用");
        assertEquals("2027-07-15T17:00:00Z", summer.get("startAtUtc"));
        assertFalse(summer.containsKey("endAtUtc"));
        assertNoNewKeys(row(rows, 2));
        assertNoNewKeys(row(rows, 3));
        assertNoNewKeys(row(rows, 4));
        assertNoNewKeys(row(rows, 21));

        org.mockito.ArgumentCaptor<Collection<Long>> v2Ids = org.mockito.ArgumentCaptor.forClass(Collection.class);
        verify(bindings, times(1)).selectActiveThemeRefsByEvents(v2Ids.capture());
        assertEquals(Arrays.asList(20L, 21L), new ArrayList<>(v2Ids.getValue()), "只给 V2 行查引用,V1 用自己的 topic_ids");
        verify(zones, times(1)).routeZoneIdsOf(any());
    }

    @Test
    void existingFieldsStayTheSameAndNothingChangesWithoutAZoneSource() {
        stubPage();
        List<Map<String, Object>> before = service(false).listPublic(null, 0L);
        List<Map<String, Object>> after = service(true).listPublic(null, 0L);

        assertEquals(before.size(), after.size());
        for (int i = 0; i < after.size(); i++) {
            assertFalse(before.get(i).containsKey("timezone"), "没有来源时与今天的答案相同");
            Map<String, Object> stripped = new LinkedHashMap<>(after.get(i));
            for (String key : NEW_KEYS) stripped.remove(key);
            assertEquals(before.get(i), stripped, "原有键与值一字不动");
        }
    }

    @Test
    void detailMyEventsAndRoamCarryTheSameFields() {
        stubPage();
        OfficialEvent legacy = v1(1, "[10]");
        when(events.selectOfficialEventById(1L)).thenReturn(legacy);
        OfficialEvent modern = new OfficialEvent();
        modern.setId(20L);
        modern.setContractVersion(2);
        when(events.selectOfficialEventById(20L)).thenReturn(modern);
        when(v2.detail(20L, 0L)).thenReturn(v2Row(20));
        when(signups.selectByMember(anyLong())).thenReturn(Collections.emptyList());
        OfficialEventServiceImpl svc = service(true);

        Map<String, Object> v1Detail = svc.detail(1L, 0L);
        assertEquals(LA, v1Detail.get("timezone"));
        assertEquals("2027-01-15T18:00:00Z", v1Detail.get("startAtUtc"));
        Map<String, Object> v2Detail = svc.detail(20L, 0L);
        assertEquals(LA, v2Detail.get("timezone"));
        assertEquals("2027-07-15T17:00:00Z", v2Detail.get("startAtUtc"));

        List<Map<String, Object>> roam = svc.activeForRoam(null, 0L);
        assertEquals(LA, row(roam, 1).get("timezone"));
        assertEquals(LA, row(roam, 20).get("timezone"));
        assertNoNewKeys(row(roam, 2));

        when(v2.myEvents(9L)).thenReturn(new ArrayList<>(Collections.singletonList(v2Row(20))));
        assertEquals(LA, row(svc.myEvents(9L), 20).get("timezone"));
    }
}
