package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.vo.ClubCustomerVO;
import com.chengyinhub.business.domain.vo.ClubRegistrationRosterVO;
import com.chengyinhub.business.domain.vo.ExploreCompletionVO;
import com.chengyinhub.business.domain.vo.PlayTeamNearbyVO;
import com.chengyinhub.business.domain.vo.PlayTeamSessionVO;
import com.chengyinhub.business.domain.vo.PublicActivitySummaryVO;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import com.chengyinhub.business.domain.vo.SeatInvitationVO;
import com.chengyinhub.business.service.support.ClubEventZone;
import com.chengyinhub.framework.config.ApplicationConfig;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.converter.json.Jackson2ObjectMapperBuilder;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * #1005 / #1006 可选时刻字段的线上形状，用应用自己的 Jackson 配置（ApplicationConfig 定制的 builder）序列化：
 * 时区未知时 timezone 与所有 …Utc 键都不出现（不是 null，也不是空串），原有时间文本键照旧；
 * 时区已知时 …Utc 是同一时刻，夏令时前后两侧（洛杉矶 3/7 19:00 PST、3/14 19:00 PDT）都对，
 * 与服务器默认时区无关。各 VO 已有分散的单测；本类把同一合同一次走遍这两轮新增的全部答复形状。合成数据。
 */
class OptionalEventTimeFieldsWireContractTest {
    private static final String LA = "America/Los_Angeles";
    /** 洛杉矶 2027-03-07 19:00 PST = 2027-03-08T03:00Z（中国时间 03-08 11:00）。 */
    private static final Instant WINTER = Instant.parse("2027-03-08T03:00:00Z");
    /** 洛杉矶 2027-03-14 19:00 PDT = 2027-03-15T02:00Z（中国时间 03-15 10:00）。 */
    private static final Instant SUMMER = Instant.parse("2027-03-15T02:00:00Z");
    private static final long TWO_HOURS = 2 * 3_600_000L;

    /** 一种答复形状：按（时区，开始时刻）造对象，并列出它在时区已知时应带的 …Utc 键与对应时刻。 */
    private record Shape(String name, Function<Object[], Object> build, String[] utcKeys, long[] offsets) { }

    private static List<Shape> shapes() {
        List<Shape> shapes = new ArrayList<>();
        shapes.add(new Shape("PublicActivitySummaryVO", a -> {
            PublicActivitySummaryVO vo = new PublicActivitySummaryVO();
            vo.setStartDate(date(a, 0)); vo.setEndDate(date(a, TWO_HOURS)); vo.setTimezone((String) a[0]);
            return vo;
        }, new String[] {"startAtUtc", "endAtUtc"}, new long[] {0, TWO_HOURS}));
        shapes.add(new Shape("PublicTopicListVO", a -> {
            CmsTopic topic = new CmsTopic();
            topic.setId(1L); topic.setName("tz synthetic");
            topic.setStartDate(date(a, 0)); topic.setEndDate(date(a, TWO_HOURS));
            PublicTopicListVO vo = PublicTopicListVO.from(topic);
            vo.setTimezone((String) a[0]);
            return vo;
        }, new String[] {"startAtUtc", "endAtUtc"}, new long[] {0, TWO_HOURS}));
        shapes.add(new Shape("CmsTopic", a -> {
            CmsTopic topic = new CmsTopic();
            topic.setId(2L);
            topic.setStartDate(date(a, 0)); topic.setEndDate(date(a, TWO_HOURS)); topic.setTimezone((String) a[0]);
            return topic;
        }, new String[] {"startAtUtc", "endAtUtc"}, new long[] {0, TWO_HOURS}));
        shapes.add(new Shape("ExploreCompletionVO.NextEdition", a -> {
            ExploreCompletionVO.NextEdition vo = new ExploreCompletionVO.NextEdition();
            vo.setStartDate(date(a, 0)); vo.setTimezone((String) a[0]);
            return vo;
        }, new String[] {"startAtUtc"}, new long[] {0}));
        shapes.add(new Shape("PlayTeamNearbyVO", a -> {
            PlayTeamNearbyVO vo = new PlayTeamNearbyVO();
            vo.setStartDate(date(a, 0)); vo.setEndDate(date(a, TWO_HOURS)); vo.setTimezone((String) a[0]);
            return vo;
        }, new String[] {"startAtUtc", "endAtUtc"}, new long[] {0, TWO_HOURS}));
        shapes.add(new Shape("PlayTeamSessionVO", a -> {
            PlayTeamSessionVO vo = new PlayTeamSessionVO();
            vo.setStartDate(date(a, 0)); vo.setTimezone((String) a[0]);
            return vo;
        }, new String[] {"startAtUtc"}, new long[] {0}));
        shapes.add(new Shape("SeatInvitationVO", a -> {
            SeatInvitationVO vo = new SeatInvitationVO();
            vo.setUsableUntil(date(a, 0)); vo.setTimezone((String) a[0]);
            return vo;
        }, new String[] {"usableUntilUtc"}, new long[] {0}));
        shapes.add(new Shape("ClubRegistrationRosterVO.Ticket", a -> {
            ClubRegistrationRosterVO.Ticket vo = new ClubRegistrationRosterVO.Ticket();
            vo.setId(3L); vo.setSignupDeadline(date(a, 0)); vo.setTimezone((String) a[0]);
            return vo;
        }, new String[] {"signupDeadlineUtc"}, new long[] {0}));
        shapes.add(new Shape("ClubCustomerVO.CheckinDetail", a -> {
            // 服务端只在时区已知时给 startAtUtc（ClubCrmAppServiceImpl）；这里按同一规则摆值，只验线上形状。
            ClubCustomerVO.CheckinDetail vo = new ClubCustomerVO.CheckinDetail();
            vo.setTimezone((String) a[0]);
            vo.setStartAtUtc(a[0] == null ? null : ClubEventZone.isoUtc(date(a, 0)));
            return vo;
        }, new String[] {"startAtUtc"}, new long[] {0}));
        shapes.add(new Shape("ClubEventZone.putEventTimes(Map)", a -> {
            Map<String, Object> row = new LinkedHashMap<>();
            // JDBC 直出的 LocalDateTime 按存储口径的中国时间。
            row.put("startDate", LocalDateTime.ofInstant(date(a, 0).toInstant(), ZoneId.of("Asia/Shanghai")));
            row.put("endDate", date(a, TWO_HOURS));
            ClubEventZone.putEventTimes(row, (String) a[0], "startDate", "startAtUtc", "endDate", "endAtUtc");
            row.put("startDate", String.valueOf(row.get("startDate")));   // 只看新增键；原值形状不在本类
            row.put("endDate", String.valueOf(row.get("endDate")));
            return row;
        }, new String[] {"startAtUtc", "endAtUtc"}, new long[] {0, TWO_HOURS}));
        return shapes;
    }

    private static Date date(Object[] args, long offset) {
        return new Date(((Instant) args[1]).toEpochMilli() + offset);
    }

    @Test
    void unknownZoneLeavesTimezoneAndEveryUtcKeyOutOfTheAnswerUnderEveryServerZone() throws Exception {
        TimeZone original = TimeZone.getDefault();
        try {
            for (String server : new String[] {"Asia/Shanghai", LA, "UTC"}) {
                TimeZone.setDefault(TimeZone.getTimeZone(server));
                ObjectMapper json = appMapper();
                for (Shape shape : shapes()) {
                    for (Instant at : new Instant[] {WINTER, SUMMER}) {
                        JsonNode answer = json.readTree(json.writeValueAsString(shape.build().apply(new Object[] {null, at})));
                        String where = shape.name() + " server=" + server + " at=" + at;
                        assertFalse(answer.has("timezone"), where + " " + answer);
                        for (Iterator<String> names = answer.fieldNames(); names.hasNext(); ) {
                            String name = names.next();
                            assertFalse(name.endsWith("Utc"), where + " 不得出现 " + name + "：" + answer);
                        }
                    }
                }
            }
        } finally {
            TimeZone.setDefault(original);
        }
    }

    @Test
    void knownZoneGivesTheSameMomentInUtcOnBothSidesOfTheSummerTimeChange() throws Exception {
        TimeZone original = TimeZone.getDefault();
        try {
            for (String server : new String[] {"Asia/Shanghai", LA, "UTC"}) {
                TimeZone.setDefault(TimeZone.getTimeZone(server));
                ObjectMapper json = appMapper();
                for (Shape shape : shapes()) {
                    for (Instant at : new Instant[] {WINTER, SUMMER}) {
                        JsonNode answer = json.readTree(json.writeValueAsString(shape.build().apply(new Object[] {LA, at})));
                        String where = shape.name() + " server=" + server + " at=" + at;
                        assertEquals(LA, answer.path("timezone").textValue(), where + " " + answer);
                        for (int i = 0; i < shape.utcKeys().length; i++) {
                            String expected = Instant.ofEpochMilli(at.toEpochMilli() + shape.offsets()[i]).toString();
                            assertEquals(expected, answer.path(shape.utcKeys()[i]).textValue(), where + " " + shape.utcKeys()[i]);
                        }
                    }
                }
            }
        } finally {
            TimeZone.setDefault(original);
        }
    }

    /** UTC 键配上时区，端上还原的当地时刻在夏令时前后都是同一个 19:00，短名分得开。 */
    @Test
    void utcPlusZoneReadsBackAsTheSameLocalSevenPmBeforeAndAfterTheChange() {
        ZoneId la = ZoneId.of(LA);
        assertEquals("2027-03-07 19:00 PST", ClubEventZone.label(Date.from(WINTER), la, "yyyy-MM-dd HH:mm"));
        assertEquals("2027-03-14 19:00 PDT", ClubEventZone.label(Date.from(SUMMER), la, "yyyy-MM-dd HH:mm"));
        assertEquals("19:00", Instant.parse(ClubEventZone.isoUtc(Date.from(WINTER))).atZone(la).toLocalTime().toString());
        assertEquals("19:00", Instant.parse(ClubEventZone.isoUtc(Date.from(SUMMER))).atZone(la).toLocalTime().toString());
        // 没有时区：中国时间文本与今天逐字相同，无后缀。
        assertEquals("2027-03-08 11:00", ClubEventZone.label(Date.from(WINTER), null, "yyyy-MM-dd HH:mm"));
        assertEquals("2027-03-15 10:00", ClubEventZone.label(Date.from(SUMMER), null, "yyyy-MM-dd HH:mm"));
        Map<String, Object> untouched = new LinkedHashMap<>();
        untouched.put("startDate", Date.from(WINTER));
        ClubEventZone.putEventTimes(untouched, null, "startDate", "startAtUtc");
        assertEquals(List.of("startDate"), new ArrayList<>(untouched.keySet()), "时区未知：原有键与值一字不动");
        assertTrue(untouched.get("startDate") instanceof Date);
    }

    private static ObjectMapper appMapper() {
        Jackson2ObjectMapperBuilder builder = new Jackson2ObjectMapperBuilder();
        new ApplicationConfig().jacksonObjectMapperCustomization().customize(builder);
        return builder.build();
    }
}
