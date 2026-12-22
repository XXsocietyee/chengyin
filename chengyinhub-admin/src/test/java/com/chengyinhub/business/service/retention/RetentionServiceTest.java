package com.chengyinhub.business.service.retention;

import com.chengyinhub.business.domain.BizEventLog;
import com.chengyinhub.business.mapper.BizEventLogMapper;
import com.chengyinhub.business.mapper.RetentionActivityMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** r17-L16 §4 每日城谜 + §3 连签来源汇总。biz_event_log 用内存唯一键模拟 uk_biz_event_idem。 */
class RetentionServiceTest {
    private static final long ME = 9104L;
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String POOL = "["
            + "{\"date\":\"2026-12-16\",\"city\":\"*\",\"prompt\":\"示例题面-最早\",\"options\":[{\"id\":\"a\",\"text\":\"示例甲\"},{\"id\":\"b\",\"text\":\"示例乙\"}],\"answerId\":\"a\"},"
            + "{\"date\":\"2026-12-22\",\"city\":\"*\",\"prompt\":\"示例题面-今天\",\"options\":[{\"id\":\"a\",\"text\":\"示例选项一\"},{\"id\":\"b\",\"text\":\"示例选项二\"},{\"id\":\"c\",\"text\":\"示例选项三\"}],\"answerId\":\"b\",\"teaseTopicId\":123},"
            + "{\"date\":\"2026-12-22\",\"city\":\"示例城\",\"prompt\":\"示例题面-本城\",\"options\":[{\"id\":\"x\",\"text\":\"示例城选项一\"},{\"id\":\"y\",\"text\":\"示例城选项二\"}],\"answerId\":\"y\"},"
            + "{\"date\":\"2026-12-23\",\"city\":\"*\",\"prompt\":\"示例题面-明天\",\"options\":[{\"id\":\"a\",\"text\":\"明甲\"},{\"id\":\"b\",\"text\":\"明乙\"}],\"answerId\":\"a\"},"
            + "{\"date\":\"bad\",\"prompt\":\"坏条目\"},"
            + "{\"date\":\"2026-12-21\",\"city\":\"*\",\"prompt\":\"答案不在选项里\",\"options\":[{\"id\":\"a\",\"text\":\"甲\"},{\"id\":\"b\",\"text\":\"乙\"}],\"answerId\":\"z\"}"
            + "]";

    private ISysConfigService config;
    private BizEventLogMapper events;
    private RetentionActivityMapper activity;
    private RetentionService service;
    private final TreeMap<String, BizEventLog> stored = new TreeMap<>();

    @BeforeEach
    void setUp() {
        config = mock(ISysConfigService.class);
        events = mock(BizEventLogMapper.class);
        activity = mock(RetentionActivityMapper.class);
        when(config.selectConfigByKey(RetentionService.POOL_CONFIG_KEY)).thenReturn(POOL);
        when(events.insertBizEventLog(any())).thenAnswer(call -> {
            BizEventLog e = call.getArgument(0);
            String key = e.getEventName() + "|" + e.getActorScope() + "|" + e.getIdempotencyKey();
            if (stored.containsKey(key)) return 0;
            stored.put(key, e);
            return 1;
        });
        when(events.selectIdempotentEventForUpdate(any())).thenAnswer(call -> {
            BizEventLog e = call.getArgument(0);
            return stored.get(e.getEventName() + "|" + e.getActorScope() + "|" + e.getIdempotencyKey());
        });
        when(activity.selectDailyQuestionAnswers(anyLong(), anyString(), anyString(), anyString())).thenAnswer(call -> {
            String scope = call.getArgument(1), from = call.getArgument(2), to = call.getArgument(3);
            List<BizEventLog> out = new ArrayList<>();
            for (BizEventLog e : stored.values()) {
                String k = e.getIdempotencyKey();
                if (scope.equals(e.getActorScope()) && k.compareTo(from) >= 0 && k.compareTo(to) <= 0) out.add(e);
            }
            return out;
        });
        when(activity.selectNodeCompletionDates(anyLong(), any())).thenReturn(Collections.emptyList());
        when(activity.selectDailySignDates(anyLong(), any())).thenReturn(Collections.emptyList());
        service = new RetentionService(config, events, activity);
        service.setClock(Clock.fixed(Instant.parse("2026-12-22T02:00:00Z"), ZoneId.of("Asia/Shanghai")));
    }

    private static String json(Object value) throws Exception {
        return JSON.writeValueAsString(value);
    }

    @Test
    void getNeverCarriesAnswerBeforeAnswering() throws Exception {
        Map<String, Object> view = service.dailyQuestion(ME, null);
        assertEquals("2026-12-22", view.get("date"));
        assertEquals(7, view.get("no"), "题号 = 距题库最早日期的天数 + 1");
        assertEquals("示例题面-今天", view.get("prompt"));
        assertEquals(false, view.get("answered"));
        assertNull(view.get("result"));
        String body = json(view);
        assertFalse(body.contains("answerId"), body);
        assertFalse(body.contains("correct"), body);
        assertFalse(body.contains("teaseTopicId"), body);
        assertEquals(Arrays.asList("id", "text"), new ArrayList<>(((List<Map<String, Object>>) view.get("options")).get(0).keySet()));
    }

    @Test
    void cityQuestionPreferredOverWildcard() {
        Map<String, Object> view = service.dailyQuestion(ME, "示例城");
        assertEquals("示例题面-本城", view.get("prompt"));
        assertEquals("示例城", view.get("city"));
        assertEquals("示例题面-今天", service.dailyQuestion(ME, "别的城").get("prompt"));
        assertEquals("别的城", service.dailyQuestion(ME, "别的城").get("city"));
    }

    @Test
    void neverServesFutureQuestion() {
        LocalDate today = LocalDate.of(2026, 12, 22);
        DailyQuestionPool pool = DailyQuestionPool.parse(POOL);
        assertNull(pool.pick(today.plusDays(1), null, today));
        assertNotNull(pool.pick(today.plusDays(1), null, today.plusDays(1)));
        when(config.selectConfigByKey(RetentionService.POOL_CONFIG_KEY)).thenReturn(
                "[{\"date\":\"2026-12-23\",\"city\":\"*\",\"prompt\":\"明天\",\"options\":[{\"id\":\"a\",\"text\":\"甲\"},{\"id\":\"b\",\"text\":\"乙\"}],\"answerId\":\"a\"}]");
        assertNull(service.dailyQuestion(ME, null));
        assertThrows(ServiceException.class, () -> service.answer(ME, "2026-12-22", "a", null));
    }

    @Test
    void invalidEntriesAreDropped() {
        DailyQuestionPool pool = DailyQuestionPool.parse(POOL);
        assertNull(pool.pick(LocalDate.of(2026, 12, 21), null, LocalDate.of(2026, 12, 22)), "答案不在选项里的条目整条丢弃");
        assertTrue(DailyQuestionPool.parse("not json").isEmpty());
        assertTrue(DailyQuestionPool.parse(null).isEmpty());
    }

    @Test
    void answerMustBeForServerToday() {
        ServiceException tomorrow = assertThrows(ServiceException.class, () -> service.answer(ME, "2026-12-23", "a", null));
        assertEquals("只能回答今天的城谜", tomorrow.getMessage());
        assertThrows(ServiceException.class, () -> service.answer(ME, "2026-12-21", "a", null));
        assertThrows(ServiceException.class, () -> service.answer(ME, "12/22", "a", null));
        assertThrows(ServiceException.class, () -> service.answer(ME, "2026-12-22", "nope", null));
        verify(events, never()).insertBizEventLog(any());
    }

    @Test
    void answerRecordsOnlyOptionCorrectAndNo() throws Exception {
        Map<String, Object> result = service.answer(ME, "2026-12-22", "b", null);
        assertEquals(true, result.get("correct"));
        assertEquals("b", result.get("correctOptionId"));
        assertEquals(123L, result.get("teaseTopicId"));
        assertEquals(false, result.get("alreadyAnswered"));
        BizEventLog row = stored.firstEntry().getValue();
        assertEquals("daily_question_answer", row.getEventName());
        assertEquals("dq:2026-12-22", row.getIdempotencyKey());
        assertEquals("MEMBER:" + ME, row.getActorScope());
        Map<?, ?> props = JSON.readValue(row.getPropertiesJson(), Map.class);
        assertEquals(new java.util.HashSet<>(Arrays.asList("optionId", "correct", "no")), props.keySet());
        assertFalse(row.getPropertiesJson().contains("示例"), "不存题面/选项文本");
    }

    @Test
    void secondAnswerReturnsFirstResultAndCannotChange() {
        Map<String, Object> first = service.answer(ME, "2026-12-22", "a", null);
        assertEquals(false, first.get("correct"));
        Map<String, Object> second = service.answer(ME, "2026-12-22", "b", null);
        assertEquals(false, second.get("correct"));
        assertEquals("a", second.get("optionId"));
        assertEquals(true, second.get("alreadyAnswered"));
        verify(events, times(1)).insertBizEventLog(any());
        assertEquals(1, stored.size());

        Map<String, Object> view = service.dailyQuestion(ME, null);
        assertEquals(true, view.get("answered"));
        Map<?, ?> res = (Map<?, ?>) view.get("result");
        assertEquals(false, res.get("correct"));
        assertEquals("a", res.get("optionId"));
        assertEquals("b", res.get("correctOptionId"));
        assertEquals(123L, res.get("teaseTopicId"));
    }

    @Test
    void concurrentDuplicateReadsBackWinnerRow() {
        // 预检时还没有行，插入时被并发的第一笔抢先 → INSERT IGNORE 返回 0，读回赢家
        BizEventLog winner = new BizEventLog();
        winner.setEventName("daily_question_answer"); winner.setMemberId(ME); winner.setActorScope("MEMBER:" + ME);
        winner.setIdempotencyKey("dq:2026-12-22"); winner.setCityCode("*");
        winner.setPropertiesJson("{\"optionId\":\"c\",\"correct\":false,\"no\":7}");
        org.mockito.Mockito.doReturn(0).when(events).insertBizEventLog(any());
        org.mockito.Mockito.doReturn(winner).when(events).selectIdempotentEventForUpdate(any());
        Map<String, Object> result = service.answer(ME, "2026-12-22", "b", null);
        assertEquals(false, result.get("correct"));
        assertEquals("c", result.get("optionId"));
        assertEquals(true, result.get("alreadyAnswered"));
    }

    @Test
    void gridHasOnlyRightWrongNoPromptOrAnswer() throws Exception {
        service.answer(ME, "2026-12-22", "c", null);
        Map<String, Object> grid = service.grid(ME);
        assertEquals(Arrays.asList("NONE", "MISS", "NONE", "NONE", "NONE", "NONE", "NONE"), grid.get("cells"));
        assertEquals(1, grid.get("streak"));
        assertEquals("城瘾日课 #7 · 连签1周\n\u2B1C\uD83D\uDFE5\u2B1C\u2B1C\u2B1C\u2B1C\u2B1C", grid.get("text"));
        String body = json(grid);
        for (String forbidden : new String[]{"示例题面", "示例选项", "answer", "optionId", "prompt"}) {
            assertFalse(body.contains(forbidden), forbidden + " in " + body);
        }
        Map<String, Object> answered = service.answer(ME, "2026-12-22", "b", null);
        assertEquals(grid, answered.get("grid"));
    }

    @Test
    void gridHitCellAndPastDayFromSameWeek() {
        BizEventLog monday = new BizEventLog();
        monday.setEventName("daily_question_answer"); monday.setMemberId(ME); monday.setActorScope("MEMBER:" + ME);
        monday.setIdempotencyKey("dq:2026-12-21"); monday.setPropertiesJson("{\"optionId\":\"a\",\"correct\":true,\"no\":6}");
        stored.put("seed", monday);
        Map<String, Object> grid = DailyQuestionGrid.build(
                Collections.singletonMap(LocalDate.of(2026, 12, 21), Boolean.TRUE), LocalDate.of(2026, 12, 22), 7, 3);
        assertEquals(Arrays.asList("HIT", "NONE", "NONE", "NONE", "NONE", "NONE", "NONE"), grid.get("cells"));
        assertEquals(Arrays.asList("HIT", "NONE", "NONE", "NONE", "NONE", "NONE", "NONE"), service.grid(ME).get("cells"));
    }

    @Test
    void streakDerivesFromAllThreeSources() {
        when(activity.selectNodeCompletionDates(eq(ME), any())).thenReturn(Arrays.asList("2026-12-08", "2026-12-09"));
        when(activity.selectDailySignDates(eq(ME), any())).thenReturn(Arrays.asList("2026-12-15", "garbage", null));
        service.answer(ME, "2026-12-22", "a", null);
        Map<String, Object> view = service.streak(ME);
        assertEquals("2026-W52", view.get("weekKey"));
        assertEquals(3, view.get("current"));
        assertEquals(true, view.get("thisWeekDone"));
        assertEquals(0, view.get("freezes"));
        assertEquals(2, view.get("freezeMax"));
        assertEquals(8, ((List<?>) view.get("weeks")).size());
    }

    @Test
    void requiresLogin() {
        assertThrows(ServiceException.class, () -> service.streak(null));
        assertThrows(ServiceException.class, () -> service.answer(0L, "2026-12-22", "a", null));
    }
}
