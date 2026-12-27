package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.vo.ExploreCompletionVO;
import com.chengyinhub.business.domain.vo.PublicActivitySummaryVO;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import com.chengyinhub.business.domain.vo.TopicContentRevisionView;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 主题列表卡、场次摘要、下期预告的可选时区字段,以及按主题批量读已发布路线冻结时区。
 * 洛杉矶冬令时 10:00 PST = 18:00Z,夏令时 10:00 PDT = 17:00Z。
 */
class TopicAnswersTimezoneTest {

    static final String LA = "America/Los_Angeles";
    static final Date WINTER = Date.from(Instant.parse("2027-01-15T18:00:00Z"));
    static final Date WINTER_END = Date.from(Instant.parse("2027-01-15T20:00:00Z"));
    static final Date SUMMER = Date.from(Instant.parse("2027-07-15T17:00:00Z"));
    private static final ObjectMapper JSON = new ObjectMapper();

    static TopicContentRevisionView revision(Long topicId, String manifest) {
        TopicContentRevisionView view = new TopicContentRevisionView();
        view.setTopicId(topicId);
        view.setPublicManifestJson(manifest);
        return view;
    }

    static String manifest(String zone) {
        return "{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\",\"timezone\":\"" + zone + "\"}}";
    }

    private static String offsetIn(String utc) {
        return Instant.parse(utc).atZone(ZoneId.of(LA)).getOffset().getId();
    }

    // ---------- 批量读已发布路线冻结时区 ----------

    @Test
    void routeZonesForAPageComeFromOneQueryOfTheLatestPublishedManifests() {
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectLatestContentRevisionManifestsByTopicIds(any())).thenReturn(Arrays.asList(
                revision(1L, manifest(LA)),
                revision(2L, "{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"CN\"}}"),
                revision(3L, manifest("+08:00")),
                revision(4L, "not json")));
        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(mock(CmsActivityMapper.class), topics);

        Map<Long, String> zones = resolver.routeZoneIdsOf(Arrays.asList(1L, 2L, 3L, 4L, 5L, 1L, null, 0L));

        assertEquals(Collections.singletonMap(1L, LA), zones, "只有冻结了合法地区名的主题有时区;其余不猜");
        verify(topics, times(1)).selectLatestContentRevisionManifestsByTopicIds(any());
    }

    @Test
    void routeZonesSkipTheQueryForAnEmptyPageAndTreatAReadFailureAsUnknown() {
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(mock(CmsActivityMapper.class), topics);
        assertTrue(resolver.routeZoneIdsOf(Collections.emptyList()).isEmpty());
        verify(topics, never()).selectLatestContentRevisionManifestsByTopicIds(any());

        when(topics.selectLatestContentRevisionManifestsByTopicIds(any())).thenThrow(new RuntimeException("no table"));
        assertTrue(resolver.routeZoneIdsOf(Collections.singletonList(1L)).isEmpty());
        assertTrue(new ClubEventTimezoneResolver(mock(CmsActivityMapper.class)).routeZoneIdsOf(
                Collections.singletonList(1L)).isEmpty(), "没有主题 mapper 的旧装配:一律未声明");
    }

    @Test
    void singleRouteZoneReusesTheLatestRevisionHeader() {
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectLatestContentRevisionHeader(7L)).thenReturn(revision(7L, manifest(LA)));
        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(mock(CmsActivityMapper.class), topics);
        assertEquals(LA, resolver.routeZoneIdOf(7L));
        assertNull(resolver.routeZoneIdOf(8L), "没有发布修订 = 未声明");
    }

    @Test
    void agreedZoneNeedsEverySourceDeclaredAndEqual() {
        assertEquals(LA, ClubEventTimezoneResolver.agreed(Arrays.asList(LA, LA)));
        assertNull(ClubEventTimezoneResolver.agreed(Arrays.asList(LA, "Europe/Berlin")), "矛盾不挑一个");
        assertNull(ClubEventTimezoneResolver.agreed(Arrays.asList(LA, null)), "有一个未声明就不算已知");
        assertNull(ClubEventTimezoneResolver.agreed(Collections.emptyList()));
    }

    // ---------- Map 形状的答案 ----------

    @Test
    void mapRowsGetZoneAndUtcMomentsOnlyWhenTheZoneIsKnown() {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", 1L);
        row.put("startTime", WINTER);
        row.put("endTime", null);
        Map<String, Object> before = new LinkedHashMap<>(row);

        ClubEventZone.putEventTimes(row, null, "startTime", "startAtUtc", "endTime", "endAtUtc");
        assertEquals(before, row, "时区未知:一个键都不加");

        ClubEventZone.putEventTimes(row, LA, "startTime", "startAtUtc", "endTime", "endAtUtc");
        assertEquals(LA, row.get("timezone"));
        assertEquals("2027-01-15T18:00:00Z", row.get("startAtUtc"));
        assertFalse(row.containsKey("endAtUtc"), "没有的时刻不造");
        row.remove("timezone");
        row.remove("startAtUtc");
        assertEquals(before, row, "原有键与值一字不动");
    }

    @Test
    void jdbcLocalDateTimeIsReadAsTheStoredChinaClock() {
        assertEquals("2027-07-15T17:00:00Z", ClubEventZone.isoUtcOf(LocalDateTime.parse("2027-07-16T01:00:00")));
        assertEquals("2027-07-15T17:00:00Z", ClubEventZone.isoUtcOf(SUMMER));
        assertNull(ClubEventZone.isoUtcOf("2027-07-16 01:00:00"));
        assertNull(ClubEventZone.isoUtcOf(null));
    }

    // ---------- 主题列表卡 ----------

    private static PublicTopicListVO topicRow(Date start, Date end) {
        CmsTopic topic = new CmsTopic();
        topic.setId(1L);
        topic.setName("路线");
        topic.setStartDate(start);
        topic.setEndDate(end);
        return PublicTopicListVO.from(topic);
    }

    @Test
    void topicCardCarriesRouteZoneWinterAndSummer() throws Exception {
        PublicTopicListVO winter = topicRow(WINTER, WINTER_END);
        winter.setTimezone(LA);
        ObjectNode json = (ObjectNode) JSON.valueToTree(winter);
        assertEquals(LA, json.get("timezone").asText());
        assertEquals("2027-01-15T18:00:00Z", json.get("startAtUtc").asText());
        assertEquals("2027-01-15T20:00:00Z", json.get("endAtUtc").asText());
        assertEquals("-08:00", offsetIn(json.get("startAtUtc").asText()));

        PublicTopicListVO summer = topicRow(SUMMER, null);
        summer.setTimezone(LA);
        ObjectNode summerJson = (ObjectNode) JSON.valueToTree(summer);
        assertEquals("2027-07-15T17:00:00Z", summerJson.get("startAtUtc").asText());
        assertEquals("-07:00", offsetIn(summerJson.get("startAtUtc").asText()));
        assertFalse(summerJson.has("endAtUtc"));
    }

    @Test
    void topicCardWithoutZoneIsByteIdenticalAndExistingFieldsNeverChange() throws Exception {
        String plain = JSON.writeValueAsString(topicRow(WINTER, WINTER_END));
        assertFalse(plain.contains("timezone") || plain.contains("AtUtc"), plain);

        PublicTopicListVO zoned = topicRow(WINTER, WINTER_END);
        zoned.setTimezone(LA);
        ObjectNode stripped = (ObjectNode) JSON.valueToTree(zoned);
        stripped.remove(Arrays.asList("timezone", "startAtUtc", "endAtUtc"));
        assertEquals(plain, JSON.writeValueAsString(stripped));
    }

    // ---------- 场次摘要 ----------

    @Test
    void sessionSummaryCarriesEventZoneOrNothing() throws Exception {
        com.chengyinhub.business.domain.CmsActivity activity = new com.chengyinhub.business.domain.CmsActivity();
        activity.setId(5L);
        activity.setStartDate(SUMMER);
        activity.setEndDate(null);
        PublicActivitySummaryVO plain = PublicActivitySummaryVO.from(activity);
        String plainJson = JSON.writeValueAsString(plain);
        assertFalse(plainJson.contains("timezone") || plainJson.contains("AtUtc"), plainJson);

        PublicActivitySummaryVO zoned = PublicActivitySummaryVO.from(activity);
        zoned.setTimezone(LA);
        ObjectNode json = (ObjectNode) JSON.valueToTree(zoned);
        assertEquals("2027-07-15T17:00:00Z", json.get("startAtUtc").asText());
        assertFalse(json.has("endAtUtc"));
        json.remove(Arrays.asList("timezone", "startAtUtc"));
        assertEquals(plainJson, JSON.writeValueAsString(json));
    }

    // ---------- 下期预告 ----------

    @Test
    void nextEditionCarriesRouteZoneOrNothing() throws Exception {
        ExploreCompletionVO.NextEdition next = new ExploreCompletionVO.NextEdition();
        next.setTopicId(88L);
        next.setName("第二期");
        next.setStartDate(WINTER);
        String plainJson = JSON.writeValueAsString(next);
        assertFalse(plainJson.contains("timezone") || plainJson.contains("AtUtc"), plainJson);

        next.setTimezone(LA);
        ObjectNode json = (ObjectNode) JSON.valueToTree(next);
        assertEquals(LA, json.get("timezone").asText());
        assertEquals("2027-01-15T18:00:00Z", json.get("startAtUtc").asText());
        json.remove(Arrays.asList("timezone", "startAtUtc"));
        assertEquals(plainJson, JSON.writeValueAsString(json));
    }
}
