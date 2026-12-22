package com.chengyinhub.business.service.retention;

import com.chengyinhub.business.domain.BizEventLog;
import com.chengyinhub.business.mapper.BizEventLogMapper;
import com.chengyinhub.business.mapper.RetentionActivityMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * r17-L16 §3 每周城市连签 + §4 每日城谜 / 无剧透格。
 *
 * <p>不建表（契约 §0）：连签每次读取时从三类已有权威记录推导——每日城谜作答（biz_event_log）、
 * 路线节点完成（player_node_progress 打卡）、今日城市签（game_runtime_session 局状态）。
 * 作答只写 biz_event_log 一行（唯一键 event_name+actor_scope+idempotency_key 保证一天一次），
 * properties 只有 optionId/correct/no，不存题面或答案文本。冻结卡只由推导规则产生，这里没有任何发放方法。
 */
@Service
public class RetentionService {

    public static final String POOL_CONFIG_KEY = "chengyin.daily.question.pool";
    public static final String EVENT_NAME = "daily_question_answer";
    static final String KEY_PREFIX = "dq:";
    static final int LOOKBACK_WEEKS = 104;
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final ObjectMapper JSON = new ObjectMapper();

    private final ISysConfigService configService;
    private final BizEventLogMapper eventLogMapper;
    private final RetentionActivityMapper activityMapper;
    private Clock clock = Clock.system(ZONE);

    @Autowired
    public RetentionService(ISysConfigService configService, BizEventLogMapper eventLogMapper,
                            RetentionActivityMapper activityMapper) {
        this.configService = configService;
        this.eventLogMapper = eventLogMapper;
        this.activityMapper = activityMapper;
    }

    /** 单测固定时钟。 */
    void setClock(Clock clock) {
        this.clock = clock;
    }

    LocalDate today() {
        return LocalDate.now(clock.withZone(ZONE));
    }

    // ---------------------------------------------------------------- §3 连签

    public Map<String, Object> streak(Long memberId) {
        return computeStreak(requireMember(memberId), today()).toView();
    }

    WeeklyStreakCalculator.Result computeStreak(Long memberId, LocalDate today) {
        LocalDate since = WeeklyStreakCalculator.mondayOf(today).minusWeeks(LOOKBACK_WEEKS);
        Date sinceTime = Date.from(since.atStartOfDay(ZONE).toInstant());
        Set<LocalDate> days = new HashSet<>();
        for (BizEventLog answer : answers(memberId, since, today)) {
            LocalDate day = answerDate(answer);
            if (day != null) days.add(day);
        }
        addDates(days, activityMapper.selectNodeCompletionDates(memberId, sinceTime));
        addDates(days, activityMapper.selectDailySignDates(memberId, sinceTime));
        days.removeIf(day -> day.isBefore(since) || day.isAfter(today));
        return WeeklyStreakCalculator.compute(WeeklyStreakCalculator.weekKeys(days), today);
    }

    // ---------------------------------------------------------------- §4 日课

    /** 今天的题；没有题返回 null。作答前绝不带答案。 */
    public Map<String, Object> dailyQuestion(Long memberId, String city) {
        Long member = requireMember(memberId);
        LocalDate today = today();
        DailyQuestionPool pool = pool();
        BizEventLog answered = answerOn(member, today);
        DailyQuestionPool.Question question = answered != null
                ? pool.pick(today, answered.getCityCode(), today)
                : pool.pick(today, city, today);
        if (question == null) return null;
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("date", today.toString());
        view.put("no", pool.numberOf(question));
        view.put("city", DailyQuestionPool.ANY_CITY.equals(question.getCity()) && city != null && !city.trim().isEmpty()
                ? city.trim() : question.getCity());
        view.put("prompt", question.getPrompt());
        view.put("options", question.publicOptions());
        view.put("answered", answered != null);
        if (answered != null) {
            JsonNode props = properties(answered);
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("correct", props.path("correct").asBoolean(false));
            result.put("optionId", props.path("optionId").asText(""));
            result.put("correctOptionId", question.getAnswerId());
            result.put("teaseTopicId", question.getTeaseTopicId());
            view.put("result", result);
        } else {
            view.put("result", null);
        }
        return view;
    }

    /** 作答：date 必须是服务器今天；同一天第二次作答返回第一次的结果，不可改答。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> answer(Long memberId, String date, String optionId, String city) {
        Long member = requireMember(memberId);
        LocalDate today = today();
        LocalDate requested;
        try {
            requested = LocalDate.parse(date == null ? "" : date.trim());
        } catch (DateTimeParseException invalid) {
            throw new ServiceException("日期格式不正确", 400);
        }
        if (!requested.equals(today)) {
            throw new ServiceException("只能回答今天的城谜", 400);
        }
        DailyQuestionPool pool = pool();
        BizEventLog existing = answerOn(member, today);
        if (existing != null) {
            return answerView(member, pool, existing, today, true);
        }
        DailyQuestionPool.Question question = pool.pick(today, city, today);
        if (question == null) {
            throw new ServiceException("今天没有城谜", 404);
        }
        String option = optionId == null ? "" : optionId.trim();
        if (!question.hasOption(option)) {
            throw new ServiceException("选项不存在", 400);
        }
        boolean correct = question.getAnswerId().equals(option);
        ObjectNode props = JSON.createObjectNode();
        props.put("optionId", option);
        props.put("correct", correct);
        props.put("no", pool.numberOf(question));

        Date now = Date.from(clock.instant());
        BizEventLog event = new BizEventLog();
        event.setEventName(EVENT_NAME);
        event.setMemberId(member);
        event.setAnonymousId("");
        event.setSource("server");
        event.setBizType("daily_question");
        event.setCityCode(question.getCity());
        event.setPropertiesJson(props.toString());
        event.setIdempotencyKey(KEY_PREFIX + today);
        event.setActorScope(actorScope(member));
        event.setOccurredAt(now);
        event.setCreateTime(now);
        int inserted = eventLogMapper.insertBizEventLog(event);
        if (inserted == 1) {
            return answerView(member, pool, event, today, false);
        }
        // 并发的第二次作答：唯一键挡住，读回赢家那一行原样返回。
        BizEventLog winner = eventLogMapper.selectIdempotentEventForUpdate(event);
        if (winner == null || winner.getMemberId() == null || !winner.getMemberId().equals(member)) {
            throw new ServiceException("作答结果待确认，请稍后重试", 409);
        }
        return answerView(member, pool, winner, today, true);
    }

    public Map<String, Object> grid(Long memberId) {
        Long member = requireMember(memberId);
        return grid(member, today(), pool());
    }

    // ---------------------------------------------------------------- internals

    private Map<String, Object> grid(Long member, LocalDate today, DailyQuestionPool pool) {
        LocalDate monday = WeeklyStreakCalculator.mondayOf(today);
        Map<LocalDate, Boolean> correctByDate = new LinkedHashMap<>();
        Integer latestNo = null;
        for (BizEventLog answer : answers(member, monday, today)) {
            LocalDate day = answerDate(answer);
            if (day == null) continue;
            JsonNode props = properties(answer);
            correctByDate.put(day, props.path("correct").asBoolean(false));
            if (props.path("no").canConvertToInt() && props.path("no").asInt() > 0) latestNo = props.path("no").asInt();
        }
        DailyQuestionPool.Question todays = pool.pick(today, DailyQuestionPool.ANY_CITY, today);
        Integer no = todays != null ? Integer.valueOf(pool.numberOf(todays)) : latestNo;
        int streak = computeStreak(member, today).getCurrent();
        return DailyQuestionGrid.build(correctByDate, today, no, streak);
    }

    private Map<String, Object> answerView(Long member, DailyQuestionPool pool, BizEventLog event,
                                           LocalDate today, boolean alreadyAnswered) {
        JsonNode props = properties(event);
        DailyQuestionPool.Question question = pool.pick(today, event.getCityCode(), today);
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("correct", props.path("correct").asBoolean(false));
        view.put("correctOptionId", question == null ? null : question.getAnswerId());
        view.put("optionId", props.path("optionId").asText(""));
        view.put("teaseTopicId", question == null ? null : question.getTeaseTopicId());
        view.put("no", props.path("no").asInt(0));
        view.put("alreadyAnswered", alreadyAnswered);
        view.put("grid", grid(member, today, pool));
        return view;
    }

    private BizEventLog answerOn(Long member, LocalDate day) {
        List<BizEventLog> rows = answers(member, day, day);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private List<BizEventLog> answers(Long member, LocalDate from, LocalDate to) {
        List<BizEventLog> rows = activityMapper.selectDailyQuestionAnswers(member, actorScope(member),
                KEY_PREFIX + from, KEY_PREFIX + to);
        return rows == null ? new ArrayList<>() : rows;
    }

    private DailyQuestionPool pool() {
        return DailyQuestionPool.parse(configService.selectConfigByKey(POOL_CONFIG_KEY));
    }

    private static LocalDate answerDate(BizEventLog answer) {
        String key = answer == null ? null : answer.getIdempotencyKey();
        if (key == null || !key.startsWith(KEY_PREFIX)) return null;
        try {
            return LocalDate.parse(key.substring(KEY_PREFIX.length()));
        } catch (DateTimeParseException invalid) {
            return null;
        }
    }

    private static void addDates(Set<LocalDate> days, List<String> raw) {
        if (raw == null) return;
        for (String value : raw) {
            if (value == null) continue;
            try {
                days.add(LocalDate.parse(value.trim()));
            } catch (DateTimeParseException ignored) {
                // 局状态里写坏的日期不算活动，也不让整个连签读失败
            }
        }
    }

    private static JsonNode properties(BizEventLog event) {
        try {
            JsonNode node = JSON.readTree(event.getPropertiesJson() == null ? "{}" : event.getPropertiesJson());
            return node == null ? JSON.createObjectNode() : node;
        } catch (Exception broken) {
            return JSON.createObjectNode();
        }
    }

    private static String actorScope(Long member) {
        return "MEMBER:" + member;
    }

    private static Long requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw new ServiceException("请先登录", 401);
        return memberId;
    }
}
