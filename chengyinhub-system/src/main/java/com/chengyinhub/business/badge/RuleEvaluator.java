package com.chengyinhub.business.badge;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/**
 * 纯函数规则求值器:解析 unlock_rule_json + 判定。无副作用,可单测。
 *
 * <p>P0 路径({@link #isThresholdMet}):调用方按业务预聚合出 observedValue 再传入,只做阈值比较;
 * 老规则(含 {@code window:{type:natural_day_streak}} + {@code aggregate:distinct})仍走这条路,行为不变。
 *
 * <p>v2 路径({@link #evaluate}):对一组事实就地聚合 —— aggregate {@code count | sum | distinct_count},
 * window {@code natural_day_streak | iso_week_streak | rolling_days(window_days)},
 * 或 {@code type:"set"} + {@code items}(全部拥有才授予)。自然日 / ISO 周一律按 Asia/Shanghai 切分。
 * 任何不认识的取值、缺阈值、解析失败一律不授予(fail-closed)。
 */
@Component
public class RuleEvaluator {

    public static final String AGG_COUNT = "count";
    public static final String AGG_SUM = "sum";
    public static final String AGG_DISTINCT_COUNT = "distinct_count";
    public static final String WINDOW_DAY_STREAK = "natural_day_streak";
    public static final String WINDOW_WEEK_STREAK = "iso_week_streak";
    public static final String WINDOW_ROLLING_DAYS = "rolling_days";
    /** window_days 上限:防止配置写错导致无意义的超长窗口。 */
    public static final int MAX_WINDOW_DAYS = 3660;
    public static final int MAX_SET_ITEMS = 200;

    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final ObjectMapper OM = new ObjectMapper();
    private static final Set<String> V2_AGGREGATES = new HashSet<String>(Arrays.asList(AGG_COUNT, AGG_DISTINCT_COUNT));
    private static final Set<String> V2_WINDOWS = new HashSet<String>(Arrays.asList(WINDOW_WEEK_STREAK, WINDOW_ROLLING_DAYS));

    /** 解析失败/空 → 安全默认(threshold=MAX、items 空,永不授予)。 */
    public BadgeRule parse(String json) {
        BadgeRule r = new BadgeRule();
        r.setThreshold(Long.MAX_VALUE);
        if (json == null || json.trim().isEmpty()) return r;
        try {
            JsonNode n = OM.readTree(json);
            if (n == null || !n.isObject()) return r;
            BadgeRule parsed = new BadgeRule();
            parsed.setThreshold(Long.MAX_VALUE);
            if (n.hasNonNull("aggregate")) parsed.setAggregate(n.get("aggregate").asText());
            if (n.hasNonNull("aggregate_field")) parsed.setAggregateField(n.get("aggregate_field").asText());
            if (n.hasNonNull("threshold")) parsed.setThreshold(n.get("threshold").asLong(Long.MAX_VALUE));
            if (n.hasNonNull("type")) parsed.setType(n.get("type").asText());
            JsonNode window = n.get("window");
            if (window != null && !window.isNull()) {
                if (window.isTextual()) {
                    parsed.setWindow(window.asText());
                } else if (window.isObject()) {
                    // 老 def 写法 {"type":"natural_day_streak"};也接受 {"type":..., "days":N}
                    if (window.hasNonNull("type")) parsed.setWindow(window.get("type").asText());
                    if (window.hasNonNull("days")) parsed.setWindowDays(window.get("days").asInt(0));
                }
            }
            if (n.hasNonNull("window_days")) parsed.setWindowDays(n.get("window_days").asInt(0));
            JsonNode items = n.get("items");
            if (items != null && items.isArray()) {
                List<String> list = new ArrayList<String>();
                boolean ok = items.size() <= MAX_SET_ITEMS;
                for (JsonNode item : items) {
                    if (!item.isTextual() || item.asText().trim().isEmpty()) { ok = false; break; }
                    list.add(item.asText().trim());
                }
                if (ok) parsed.setItems(list);
            }
            r = parsed;
        } catch (Exception ignore) {
            // 非法 json → 保持安全默认
        }
        return r;
    }

    /** observedValue 由调用方按 aggregate 预聚合后传入;此处只做阈值比较。 */
    public boolean isThresholdMet(BadgeRule rule, long observedValue) {
        if (rule == null) return false;
        return observedValue >= rule.getThreshold();
    }

    /**
     * 规则是否需要 v2 事实求值(而不是老的预聚合路径):set、count / distinct_count、iso_week_streak / rolling_days。
     * 老 def(exists / sum / distinct + natural_day_streak)返回 false,调用方继续走原路径。
     */
    public boolean isV2(BadgeRule rule) {
        if (rule == null) return false;
        return rule.isSet()
                || (rule.getAggregate() != null && V2_AGGREGATES.contains(rule.getAggregate()))
                || (rule.getWindow() != null && V2_WINDOWS.contains(rule.getWindow()));
    }

    /**
     * v2 纯函数判定。
     *
     * @param events 本人相关事实(发生在 now 之后的忽略)
     * @param owned  本人已拥有的资产,形如 {@code medal:CODE / card:ID / stamp:ID}(只 set 用)
     * @param now    服务器时刻
     */
    public boolean evaluate(BadgeRule rule, Collection<BadgeEvent> events, Collection<String> owned, Instant now) {
        if (rule == null) return false;
        if (rule.isSet()) {
            List<String> items = rule.getItems();
            if (items.isEmpty() || owned == null) return false;
            return new HashSet<String>(owned).containsAll(items);
        }
        if (rule.getType() != null && !rule.getType().trim().isEmpty()) return false;   // 未知 type
        long threshold = rule.getThreshold();
        if (threshold == Long.MAX_VALUE || threshold <= 0) return false;
        Long observed = observe(rule, events, now);
        return observed != null && observed >= threshold;
    }

    /**
     * v2 观测值(进度展示与判定共用):set 返回已拥有项数;streak 返回最长连续天 / 周数;
     * 其它返回窗口内聚合值。规则形状不被支持时返回 null(调用方不得据此授予)。
     */
    public Long observe(BadgeRule rule, Collection<BadgeEvent> events, Instant now) {
        return observe(rule, events, Collections.<String>emptySet(), now);
    }

    public Long observe(BadgeRule rule, Collection<BadgeEvent> events, Collection<String> owned, Instant now) {
        if (rule == null || now == null) return null;
        if (rule.isSet()) {
            if (rule.getItems().isEmpty()) return null;
            Set<String> mine = owned == null ? Collections.<String>emptySet() : new HashSet<String>(owned);
            long have = 0;
            for (String item : new LinkedHashSet<String>(rule.getItems())) if (mine.contains(item)) have++;
            return have;
        }
        String aggregate = rule.getAggregate() == null ? AGG_COUNT : rule.getAggregate();
        if (!AGG_COUNT.equals(aggregate) && !AGG_SUM.equals(aggregate) && !AGG_DISTINCT_COUNT.equals(aggregate)) {
            return null;
        }
        List<BadgeEvent> past = new ArrayList<BadgeEvent>();
        if (events != null) {
            for (BadgeEvent e : events) {
                if (e != null && e.getOccurredAt() != null && !e.getOccurredAt().isAfter(now)) past.add(e);
            }
        }
        String window = rule.getWindow();
        if (window == null || window.trim().isEmpty()) return aggregate(aggregate, past);
        switch (window) {
            case WINDOW_ROLLING_DAYS: {
                int days = rule.getWindowDays();
                if (days < 1 || days > MAX_WINDOW_DAYS) return null;
                Instant from = now.minus(Duration.ofDays(days));
                List<BadgeEvent> inWindow = new ArrayList<BadgeEvent>();
                for (BadgeEvent e : past) if (e.getOccurredAt().isAfter(from)) inWindow.add(e);
                return aggregate(aggregate, inWindow);
            }
            case WINDOW_DAY_STREAK: {
                TreeSet<LocalDate> days = new TreeSet<LocalDate>();
                for (BadgeEvent e : past) days.add(e.getOccurredAt().atZone(ZONE).toLocalDate());
                return longestRun(days, 1);
            }
            case WINDOW_WEEK_STREAK: {
                TreeSet<LocalDate> weeks = new TreeSet<LocalDate>();
                for (BadgeEvent e : past) {
                    weeks.add(e.getOccurredAt().atZone(ZONE).toLocalDate()
                            .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)));
                }
                return longestRun(weeks, 7);
            }
            default:
                return null;
        }
    }

    private static long aggregate(String aggregate, List<BadgeEvent> events) {
        if (AGG_SUM.equals(aggregate)) {
            long sum = 0;
            for (BadgeEvent e : events) sum += e.getValue();
            return sum;
        }
        if (AGG_DISTINCT_COUNT.equals(aggregate)) {
            Set<String> keys = new HashSet<String>();
            for (BadgeEvent e : events) if (e.getKey() != null) keys.add(e.getKey());
            return keys.size();
        }
        return events.size();
    }

    /** 有序日期集合里步长 stepDays 的最长连续段长度(周用周一日期 + 7 天步长,天然跨 ISO 年边界)。 */
    private static long longestRun(TreeSet<LocalDate> units, int stepDays) {
        long best = 0;
        long run = 0;
        LocalDate prev = null;
        for (LocalDate unit : units) {
            run = prev != null && prev.plusDays(stepDays).equals(unit) ? run + 1 : 1;
            best = Math.max(best, run);
            prev = unit;
        }
        return best;
    }
}
