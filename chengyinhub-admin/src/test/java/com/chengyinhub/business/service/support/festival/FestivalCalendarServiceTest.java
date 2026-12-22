package com.chengyinhub.business.service.support.festival;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.JourneyRules;
import com.chengyinhub.business.service.support.JourneyRpg;
import com.chengyinhub.business.service.support.StoryVocabulary;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.chengyinhub.business.service.support.rpg.TopicEnvironmentService;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** r17-L16 §1:节日日历窗口 / 时区边界、sys_config 覆盖回落、覆盖层匹配、festival 环境键、圣诞退役时刻。 */
class FestivalCalendarServiceTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static Instant at(String offsetDateTime) {
        return OffsetDateTime.parse(offsetDateTime).toInstant();
    }

    private static FestivalCalendarService service(String override, String now) {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(FestivalCalendarService.CONFIG_KEY)).thenReturn(override);
        return new FestivalCalendarService(config, Clock.fixed(at(now), ZoneOffset.UTC));
    }

    private static CmsTopic topic(long id, String city) {
        CmsTopic t = new CmsTopic();
        t.setId(id);
        t.setAddressName(city);
        return t;
    }

    // ==================== 内置日历 / 边界 ====================

    @Test
    void builtInCalendarMatchesContractTable() {
        List<Festival> cal = service(null, "2026-12-22T16:11:00+08:00").calendar();
        assertEquals(5, cal.size());
        assertEquals("xmas2026", cal.get(0).getKey());
        assertEquals(at("2026-12-01T00:00:00+08:00"), cal.get(0).getStartAt());
        assertEquals(at("2027-01-04T00:00:00+08:00"), cal.get(0).getEndAt());
        assertEquals(at("2027-02-17T00:00:00+08:00"), cal.get(1).getStartAt());
        assertEquals(at("2027-02-22T00:00:00+08:00"), cal.get(1).getEndAt());
        assertEquals("qixi2027", cal.get(2).getKey());
        assertEquals("zhongyuan2027", cal.get(3).getKey());
        assertEquals("zhongqiu2027", cal.get(4).getKey());
        assertEquals(at("2027-09-16T00:00:00+08:00"), cal.get(4).getEndAt());
    }

    @Test
    void windowIsHalfOpenAndComputedInShanghaiTime() {
        // 元宵窗口 [2027-02-17 00:00, 2027-02-22 00:00) +08:00
        FestivalCalendarService justBefore = service(null, "2027-02-16T15:59:59Z");   // = 02-16 23:59:59 +08
        assertNull(justBefore.activeFor("深圳", 1L, justBefore.now()));
        FestivalCalendarService start = service(null, "2027-02-16T16:00:00Z");        // = 02-17 00:00 +08
        assertEquals("yuanxiao2027", start.activeFor("深圳", 1L, start.now()).getKey());
        FestivalCalendarService lastSecond = service(null, "2027-02-21T23:59:59+08:00");
        assertEquals("yuanxiao2027", lastSecond.activeFor(null, null, lastSecond.now()).getKey());
        FestivalCalendarService end = service(null, "2027-02-22T00:00:00+08:00");
        assertNull(end.activeFor("深圳", 1L, end.now()), "endAt 不含");
        // UTC 日期仍是 02-16,但北京时间已到 02-17:按 Asia/Shanghai 算
        FestivalCalendarService utcDay = service(null, "2027-02-16T20:00:00Z");
        assertEquals("yuanxiao2027", utcDay.activeFor("深圳", 1L, utcDay.now()).getKey());
    }

    @Test
    void calendarViewHasContractFieldsAndXmasRetirementBoundary() throws Exception {
        Map<String, Object> view = service(null, "2026-12-22T16:11:00+08:00").calendarView(null);
        assertEquals("2026-12-22T16:11:00+08:00", view.get("now"));
        @SuppressWarnings("unchecked") Map<String, Object> active = (Map<String, Object>) view.get("active");
        assertEquals("xmas2026", active.get("key"));
        assertEquals("圣诞", active.get("name"));
        assertEquals("2026-12-01T00:00:00+08:00", active.get("startAt"));
        assertEquals("2027-01-04T00:00:00+08:00", active.get("endAt"));
        assertEquals(12L * 86400L + 7L * 3600L + 49L * 60L, active.get("endsInSec"));
        @SuppressWarnings("unchecked") List<Map<String, Object>> upcoming = (List<Map<String, Object>>) view.get("upcoming");
        assertEquals(4, upcoming.size());
        assertEquals("yuanxiao2027", upcoming.get(0).get("key"));
        assertEquals(java.util.Arrays.asList("key", "name", "startAt", "endAt"), new java.util.ArrayList<>(upcoming.get(0).keySet()));
        assertEquals(Boolean.FALSE, view.get("xmasRetired"));
        assertEquals("2027-01-04T00:00:00+08:00", view.get("xmasEndsAt"));
        assertEquals(java.util.Arrays.asList("now", "active", "upcoming", "xmasRetired", "xmasEndsAt"),
                new java.util.ArrayList<>(view.keySet()));

        assertFalse(service(null, "2027-01-03T23:59:59+08:00").xmasRetired());
        assertFalse(service(null, "2027-01-03T15:59:59Z").xmasRetired());
        assertTrue(service(null, "2027-01-03T16:00:00Z").xmasRetired(), "= 2027-01-04T00:00+08:00");
        Map<String, Object> after = service(null, "2027-01-04T00:00:00+08:00").calendarView("深圳");
        assertNull(after.get("active"));
        assertEquals(Boolean.TRUE, after.get("xmasRetired"));
        // JSON 里 active 为 null 时字段仍在(老客户端可判空)
        assertTrue(JSON.writeValueAsString(after).contains("\"active\":null"));
    }

    @Test
    void xmasRetirementCannotBeMovedBySysConfig() {
        String early = "[{\"key\":\"xmas2026\",\"name\":\"圣诞\",\"startAt\":\"2026-12-01T00:00:00+08:00\",\"endAt\":\"2026-12-10T00:00:00+08:00\"}]";
        FestivalCalendarService svc = service(early, "2026-12-22T00:00:00+08:00");
        assertFalse(svc.xmasRetired(), "配置不能提前关闭 carol");
        assertEquals("2027-01-04T00:00:00+08:00", svc.calendarView(null).get("xmasEndsAt"));
    }

    // ==================== sys_config 覆盖 ====================

    @Test
    void overrideMergesByKeyAndBadJsonFallsBackToBuiltIn() {
        String override = "{\"festivals\":[" +
                "{\"key\":\"yuanxiao2027\",\"name\":\"元宵\",\"startAt\":\"2027-02-17T00:00:00+08:00\",\"endAt\":\"2027-02-22T00:00:00+08:00\"," +
                " \"cities\":[\"深圳\"],\"topicIds\":[7],\"lines\":{\"enter\":[\"灯会开始了\"],\"finish\":[\"猜中了\"]},\"badgeSet\":\"festival:yuanxiao2027\"}," +
                "{\"key\":\"qixi2027\",\"enabled\":false}," +
                "{\"key\":\"Bad-Key\",\"name\":\"x\",\"startAt\":\"2027-03-01T00:00:00+08:00\",\"endAt\":\"2027-03-02T00:00:00+08:00\"}," +
                "{\"key\":\"backwards\",\"name\":\"x\",\"startAt\":\"2027-03-02T00:00:00+08:00\",\"endAt\":\"2027-03-01T00:00:00+08:00\"}," +
                "{\"key\":\"dragon2027\",\"name\":\"端午\",\"startAt\":\"2027-06-08T00:00:00+08:00\",\"endAt\":\"2027-06-10T00:00:00+08:00\"}]}";
        FestivalCalendarService svc = service(override, "2027-02-18T12:00:00+08:00");
        List<Festival> cal = svc.calendar();
        assertEquals(java.util.Arrays.asList("xmas2026", "yuanxiao2027", "dragon2027", "zhongyuan2027", "zhongqiu2027"),
                cal.stream().map(Festival::getKey).collect(java.util.stream.Collectors.toList()));
        assertSame(cal, svc.calendar(), "同一份配置不重复解析");
        Festival yuanxiao = cal.get(1);
        assertEquals(java.util.Collections.singletonList("深圳"), yuanxiao.getCities());
        assertEquals(java.util.Collections.singletonList("灯会开始了"), yuanxiao.getLines().get("enter"));
        assertTrue(yuanxiao.getLines().get("checkin_success").isEmpty());

        for (String bad : java.util.Arrays.asList("not-json", "{\"festivals\":3}", "42", "", "   ")) {
            assertEquals(FestivalCalendarService.BUILT_IN, service(bad, "2027-02-18T12:00:00+08:00").calendar(), bad);
        }
        assertEquals(FestivalCalendarService.BUILT_IN, service(null, "2027-02-18T12:00:00+08:00").calendar());
        ISysConfigService down = mock(ISysConfigService.class);
        when(down.selectConfigByKey(FestivalCalendarService.CONFIG_KEY)).thenThrow(new IllegalStateException("redis down"));
        assertEquals(FestivalCalendarService.BUILT_IN, new FestivalCalendarService(down, Clock.systemUTC()).calendar());
    }

    // ==================== 覆盖层匹配 ====================

    private static final String SCOPED = "[{\"key\":\"yuanxiao2027\",\"name\":\"元宵\",\"startAt\":\"2027-02-17T00:00:00+08:00\"," +
            "\"endAt\":\"2027-02-22T00:00:00+08:00\",\"cities\":[\"深圳市\"],\"topicIds\":[7],\"lines\":{\"enter\":[\"灯会开始了\"]}}]";

    @Test
    void overlayMatchesTopicIdAndTopicCity() {
        FestivalCalendarService svc = service(SCOPED, "2027-02-18T12:00:00+08:00");
        Map<String, Object> hit = svc.overlayView(7L, topic(7L, "深圳"), null);
        @SuppressWarnings("unchecked") Map<String, Object> active = (Map<String, Object>) hit.get("active");
        assertEquals("yuanxiao2027", active.get("key"));
        @SuppressWarnings("unchecked") Map<String, List<String>> lines = (Map<String, List<String>>) hit.get("lines");
        assertEquals(java.util.Collections.singletonList("灯会开始了"), lines.get("enter"));
        assertEquals(java.util.Arrays.asList("enter", "checkin_success", "finish"), new java.util.ArrayList<>(lines.keySet()));

        assertNull(svc.overlayView(8L, topic(8L, "深圳"), null).get("active"), "topicIds 非空:只覆盖列出的路线");
        assertNull(svc.overlayView(7L, topic(7L, "杭州"), "深圳").get("active"), "路线城市优先于请求参数");
        assertNull(svc.overlayView(7L, null, "深圳").get("active"), "非公开 / 不存在的路线 = 不在覆盖范围");
        @SuppressWarnings("unchecked") Map<String, List<String>> empty =
                (Map<String, List<String>>) svc.overlayView(8L, topic(8L, "深圳"), null).get("lines");
        assertTrue(empty.get("enter").isEmpty() && empty.get("finish").isEmpty());
        assertEquals("yuanxiao2027",
                ((Map<?, ?>) svc.overlayView(7L, topic(7L, "深圳市南山区"), null).get("active")).get("key"), "地点以城市名开头");

        // topicIds 为空 + cities=* :全部路线
        FestivalCalendarService all = service(null, "2027-02-18T12:00:00+08:00");
        assertEquals("yuanxiao2027", ((Map<?, ?>) all.overlayView(99L, topic(99L, null), null).get("active")).get("key"));
        assertEquals("yuanxiao2027", ((Map<?, ?>) all.overlayView(null, null, null).get("active")).get("key"));
        // 窗口外
        assertNull(service(SCOPED, "2027-02-23T12:00:00+08:00").overlayView(7L, topic(7L, "深圳"), null).get("active"));
        // 城市专属节日:没城市的路线不叠加;日历不传 city 时照常列出
        FestivalCalendarService scoped = service(SCOPED, "2027-02-18T12:00:00+08:00");
        assertNull(scoped.overlayView(null, null, null).get("active"));
        assertEquals("yuanxiao2027", ((Map<?, ?>) scoped.calendarView(null).get("active")).get("key"));
        assertNull(scoped.calendarView("杭州").get("active"));
        assertEquals("yuanxiao2027", ((Map<?, ?>) scoped.calendarView("深圳").get("active")).get("key"));
    }

    // ==================== festival 环境键 ====================

    @Test
    void festivalEnvironmentKeyOnlyWhenListedAndValidatesForEnvIn() throws Exception {
        Clock lantern = Clock.fixed(at("2027-02-20T19:00:00+08:00"), ZoneOffset.UTC);
        TopicEnvironmentService env = new TopicEnvironmentService(city -> "clear", lantern);
        env.setFestivalCalendar(service(SCOPED, "2000-01-01T00:00:00Z"));   // 用环境服务自己的时钟,不用日历的
        JourneyRules listed = JourneyRules.parse("{\"schemaVersion\":1,\"checkEnabled\":true,"
                + "\"rpg\":{\"environment\":{\"enabled\":true,\"keys\":[\"festival\",\"season\"]}}}");
        assertEquals(java.util.Arrays.asList("season", "festival"), JourneyRpg.environmentKeys(listed));

        TopicRouteEngine.State state = new TopicRouteEngine.State();
        env.refresh(topic(7L, "深圳"), listed, state);
        assertEquals("yuanxiao2027", state.getEnvironment().get("festival"));
        assertEquals("winter", state.getEnvironment().get("season"));
        TopicRouteEngine.State other = new TopicRouteEngine.State();
        env.refresh(topic(8L, "深圳"), listed, other);
        assertEquals("none", other.getEnvironment().get("festival"), "不在覆盖范围 = none");

        // 没列 festival(含默认 keys)的老主题:什么新东西都不写
        JourneyRules legacy = JourneyRules.parse("{\"schemaVersion\":1,\"checkEnabled\":true,\"rpg\":{\"environment\":{\"enabled\":true}}}");
        assertEquals(JourneyRpg.ENV_KEYS, JourneyRpg.environmentKeys(legacy));
        TopicRouteEngine.State old = new TopicRouteEngine.State();
        env.refresh(topic(7L, "深圳"), legacy, old);
        assertFalse(old.getEnvironment().containsKey("festival"));

        // 没装配日历:none(fail-open)
        TopicEnvironmentService bare = new TopicEnvironmentService(city -> "clear", lantern);
        TopicRouteEngine.State bareState = new TopicRouteEngine.State();
        bare.refresh(topic(7L, "深圳"), listed, bareState);
        assertEquals("none", bareState.getEnvironment().get("festival"));

        // ENV_IN festival <key> 通过校验并能分支
        StoryVocabulary.validateCondition(JSON.readTree(
                "{\"op\":\"ENV_IN\",\"key\":\"festival\",\"values\":[\"yuanxiao2027\",\"none\"]}"), "c", null, (p, c) -> { });
        assertThrows(IllegalArgumentException.class, () -> StoryVocabulary.validateCondition(JSON.readTree(
                "{\"op\":\"ENV_IN\",\"key\":\"holiday\",\"values\":[\"x\"]}"), "c", null, (p, c) -> { }));
        TopicRouteEngine engine = new TopicRouteEngine();
        assertTrue(engine.conditionsPass(JSON.readTree(
                "[{\"op\":\"ENV_IN\",\"key\":\"festival\",\"values\":[\"yuanxiao2027\"]}]"), state));
        assertFalse(engine.conditionsPass(JSON.readTree(
                "[{\"op\":\"ENV_IN\",\"key\":\"festival\",\"values\":[\"yuanxiao2027\"]}]"), other));
        // 内置节日 key 都是合法的 ENV_IN 取值
        for (Festival f : FestivalCalendarService.BUILT_IN) {
            assertTrue(FestivalCalendarService.KEY_PATTERN.matcher(f.getKey()).matches(), f.getKey());
        }
    }
}
