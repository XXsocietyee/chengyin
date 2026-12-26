package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.vo.PublicActivitySummaryVO;
import com.chengyinhub.business.domain.vo.TopicInfoVO;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * 主题详情里的场次摘要(activityList)补 timezone / startAtUtc / endAtUtc:来源 = 活动列,否则所属系列
 * (ClubEventTimezoneResolver,与 #963 活动答案同一口径)。H2 + 生产 mapper XML,按 statement 计数。
 */
class TopicInfoSessionTimezoneTest {

    private static final String LA = "America/Los_Angeles";
    private static final ObjectMapper JSON = new ObjectMapper().setTimeZone(TimeZone.getDefault());

    /** 库里的墙钟时间按 JVM 时区读出(与 golden 用例同一说明),期望的 UTC 文本也按它算。 */
    private static String utcOf(String wallClock) {
        return DateTimeFormatter.ISO_INSTANT.format(LocalDateTime.parse(wallClock.replace(' ', 'T'))
                .atZone(ZoneId.systemDefault()).toInstant());
    }

    private static String offsetIn(String utc) {
        return java.time.Instant.parse(utc).atZone(ZoneId.of(LA)).getOffset().getId();
    }

    private static void seedZones(TopicInfoReadFixture fixture) {
        fixture.sql("alter table cms_activity add column timezone varchar(64)");
        fixture.sql("create table club_event_series (id bigint primary key, timezone varchar(64))");
        fixture.sql("create table club_event_occurrence (id bigint primary key, series_id bigint, activity_id bigint)");
        // 场次 10000:活动列 = 洛杉矶,冬令时;10001:活动列为空,系列 = 洛杉矶,夏令时;其余未声明。
        fixture.sql("update cms_activity set timezone = '" + LA + "', start_date = '2098-01-15 10:00:00',"
                + " end_date = '2098-01-15 12:00:00' where id = 10000");
        fixture.sql("update cms_activity set start_date = '2098-07-15 10:00:00', end_date = '2098-07-15 12:00:00' where id = 10001");
        fixture.sql("insert into club_event_series(id, timezone) values (1, '" + LA + "')");
        fixture.sql("insert into club_event_occurrence(id, series_id, activity_id) values (1, 1, 10001)");
    }

    private static Map<Long, PublicActivitySummaryVO> byId(AjaxResult result) {
        Map<Long, PublicActivitySummaryVO> out = new HashMap<>();
        List<PublicActivitySummaryVO> list = ((TopicInfoVO) result.get(AjaxResult.DATA_TAG)).getActivityList();
        for (PublicActivitySummaryVO row : list) out.put(row.getId(), row);
        return out;
    }

    @Test
    void sessionsCarryTheirOwnZoneAndUtcMomentsWithOneQueryForTheWholeList() throws Exception {
        try (TopicInfoReadFixture fixture = new TopicInfoReadFixture()) {
            fixture.seedTopic(1, 3, 9, 4, 5, false);
            seedZones(fixture);
            fixture.zoneResolver = fixture.realZoneResolver();

            AjaxResult result = fixture.topicInfo(TopicInfoReadFixture.topic(1, 1), TopicInfoReadFixture.PLAYER);

            assertEquals(200, result.get(AjaxResult.CODE_TAG), String.valueOf(result));
            assertEquals(Integer.valueOf(1), fixture.statements.get("CmsActivityMapper.selectClubEventZonesByIds"),
                    "整页场次的时区一次查询,不逐场查 " + fixture.statements);
            Map<Long, PublicActivitySummaryVO> rows = byId(result);
            PublicActivitySummaryVO winter = rows.get(10000L);
            assertEquals(LA, winter.getTimezone());
            assertEquals(utcOf("2098-01-15 10:00:00"), winter.getStartAtUtc());
            assertEquals(utcOf("2098-01-15 12:00:00"), winter.getEndAtUtc());
            PublicActivitySummaryVO summer = rows.get(10001L);
            assertEquals(LA, summer.getTimezone(), "活动列为空时取所属系列");
            assertEquals(utcOf("2098-07-15 10:00:00"), summer.getStartAtUtc());
            assertEquals("-08:00", offsetIn(winter.getStartAtUtc()), "冬令时 PST");
            assertEquals("-07:00", offsetIn(summer.getStartAtUtc()), "夏令时 PDT");
            PublicActivitySummaryVO unknown = rows.get(10002L);
            assertNull(unknown.getTimezone(), "未声明时不猜");
            assertNull(unknown.getStartAtUtc(), "时区未知时不给 UTC 时刻");
            String unknownJson = JSON.writeValueAsString(unknown);
            assertFalse(unknownJson.contains("timezone") || unknownJson.contains("AtUtc"), unknownJson);
        }
    }

    @Test
    void existingSessionFieldsStayByteIdentical() throws Exception {
        String before;
        try (TopicInfoReadFixture fixture = new TopicInfoReadFixture()) {
            fixture.seedTopic(1, 3, 9, 4, 5, false);
            seedZones(fixture);
            before = JSON.writeValueAsString(fixture.topicInfo(TopicInfoReadFixture.topic(1, 1), TopicInfoReadFixture.PLAYER)
                    .get(AjaxResult.DATA_TAG));
        }
        String after;
        try (TopicInfoReadFixture fixture = new TopicInfoReadFixture()) {
            fixture.seedTopic(1, 3, 9, 4, 5, false);
            seedZones(fixture);
            fixture.zoneResolver = fixture.realZoneResolver();
            after = JSON.writeValueAsString(fixture.topicInfo(TopicInfoReadFixture.topic(1, 1), TopicInfoReadFixture.PLAYER)
                    .get(AjaxResult.DATA_TAG));
        }
        ObjectNode stripped = (ObjectNode) JSON.readTree(after);
        for (com.fasterxml.jackson.databind.JsonNode row : (ArrayNode) stripped.get("activityList")) {
            ((ObjectNode) row).remove("timezone");
            ((ObjectNode) row).remove("startAtUtc");
            ((ObjectNode) row).remove("endAtUtc");
        }
        assertEquals(JSON.readTree(before), stripped, "去掉三个新键后,答案与不装时区来源时逐项相同");
        assertFalse(before.equals(after), "装上来源后已知时区的场次确实多了字段");
    }
}
