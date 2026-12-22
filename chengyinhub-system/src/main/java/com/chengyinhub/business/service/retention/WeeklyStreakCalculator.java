package com.chengyinhub.business.service.retention;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * r17-L16 §3 每周城市连签：纯计算，不读库、不读时钟。
 *
 * <p>输入 = 有合格动作的 ISO 周键集合（{@code 2026-W52}）+ 服务器今天；输出 = 连签视图。
 * 规则（契约 §3）：
 * <ul>
 *   <li>单位 = ISO 周；本周任一合格动作即 DONE。</li>
 *   <li>每连续 4 个 DONE 周得 1 张冻结卡，最多 {@link #FREEZE_MAX} 张。</li>
 *   <li>过去某周缺勤：有卡 → 自动消耗 1 张标 FROZEN，连签不断（冻结周不加连签数，且重新开始数 4 周）；
 *       无卡 → MISS，连签归零。</li>
 *   <li>当前周未完成 → OPEN，不算断。</li>
 * </ul>
 * 冻结卡只能由这条推导规则产生；不存在购买 / 兑换 / 发放入口。
 */
public final class WeeklyStreakCalculator {

    public static final int FREEZE_MAX = 2;
    public static final int WEEKS_PER_FREEZE = 4;
    public static final int VIEW_WEEKS = 8;

    public static final String DONE = "DONE";
    public static final String FROZEN = "FROZEN";
    public static final String MISS = "MISS";
    public static final String OPEN = "OPEN";

    private WeeklyStreakCalculator() {
    }

    /** ISO 周键，例如 2026-12-31 → {@code 2026-W53}，2027-01-04 → {@code 2027-W01}。 */
    public static String weekKey(LocalDate date) {
        int year = date.get(IsoFields.WEEK_BASED_YEAR);
        int week = date.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
        return String.format("%04d-W%02d", year, week);
    }

    /** 日期集合 → 周键集合。null 元素忽略。 */
    public static Set<String> weekKeys(Collection<LocalDate> dates) {
        Set<String> keys = new HashSet<>();
        if (dates == null) return keys;
        for (LocalDate date : dates) {
            if (date != null) keys.add(weekKey(date));
        }
        return keys;
    }

    public static LocalDate mondayOf(LocalDate date) {
        return date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    /**
     * @param doneWeeks 有合格动作的周键（任意顺序；晚于本周的键被忽略，防客户端/脏数据把未来算进来）
     * @param today     服务器今天（Asia/Shanghai）
     */
    public static Result compute(Set<String> doneWeeks, LocalDate today) {
        if (today == null) throw new IllegalArgumentException("today required");
        Set<String> done = doneWeeks == null ? Collections.<String>emptySet() : doneWeeks;
        LocalDate currentMonday = mondayOf(today);
        String currentKey = weekKey(currentMonday);

        // 从最早一个（不晚于本周的）活跃周开始逐周推进；更早的周都是 MISS。
        LocalDate first = null;
        for (String key : done) {
            LocalDate monday = parseWeekKey(key);
            if (monday == null || monday.isAfter(currentMonday)) continue;
            if (first == null || monday.isBefore(first)) first = monday;
        }

        Map<String, String> states = new LinkedHashMap<>();
        int current = 0;
        int best = 0;
        int freezes = 0;
        int doneRun = 0;
        if (first != null) {
            for (LocalDate monday = first; monday.isBefore(currentMonday); monday = monday.plusWeeks(1)) {
                String key = weekKey(monday);
                if (done.contains(key)) {
                    current++;
                    doneRun++;
                    if (doneRun % WEEKS_PER_FREEZE == 0 && freezes < FREEZE_MAX) freezes++;
                    states.put(key, DONE);
                } else if (freezes > 0) {
                    freezes--;
                    doneRun = 0;
                    states.put(key, FROZEN);
                } else {
                    current = 0;
                    doneRun = 0;
                    states.put(key, MISS);
                }
                best = Math.max(best, current);
            }
        }
        boolean thisWeekDone = done.contains(currentKey);
        if (thisWeekDone) {
            current++;
            doneRun++;
            if (doneRun % WEEKS_PER_FREEZE == 0 && freezes < FREEZE_MAX) freezes++;
            states.put(currentKey, DONE);
        } else {
            states.put(currentKey, OPEN);
        }
        best = Math.max(best, current);

        List<Week> weeks = new ArrayList<>(VIEW_WEEKS);
        for (int i = VIEW_WEEKS - 1; i >= 0; i--) {
            String key = weekKey(currentMonday.minusWeeks(i));
            String state = states.get(key);
            weeks.add(new Week(key, state == null ? MISS : state));
        }
        return new Result(currentKey, current, best, freezes, FREEZE_MAX, thisWeekDone, weeks);
    }

    /** {@code yyyy-Www} → 该 ISO 周的周一；格式不对返回 null。 */
    public static LocalDate parseWeekKey(String key) {
        if (key == null || !key.matches("\\d{4}-W\\d{2}")) return null;
        int year = Integer.parseInt(key.substring(0, 4));
        int week = Integer.parseInt(key.substring(6));
        LocalDate anchor = LocalDate.of(year, 1, 4); // 1 月 4 日恒在第 1 周
        long maxWeek = anchor.range(IsoFields.WEEK_OF_WEEK_BASED_YEAR).getMaximum();
        if (week < 1 || week > maxWeek) return null;
        return mondayOf(anchor).plusWeeks(week - 1L);
    }

    public static final class Week {
        private final String weekKey;
        private final String state;

        public Week(String weekKey, String state) {
            this.weekKey = weekKey;
            this.state = state;
        }

        public String getWeekKey() { return weekKey; }
        public String getState() { return state; }
    }

    public static final class Result {
        private final String weekKey;
        private final int current;
        private final int best;
        private final int freezes;
        private final int freezeMax;
        private final boolean thisWeekDone;
        private final List<Week> weeks;

        public Result(String weekKey, int current, int best, int freezes, int freezeMax,
                      boolean thisWeekDone, List<Week> weeks) {
            this.weekKey = weekKey;
            this.current = current;
            this.best = best;
            this.freezes = freezes;
            this.freezeMax = freezeMax;
            this.thisWeekDone = thisWeekDone;
            this.weeks = Collections.unmodifiableList(weeks);
        }

        public String getWeekKey() { return weekKey; }
        public int getCurrent() { return current; }
        public int getBest() { return best; }
        public int getFreezes() { return freezes; }
        public int getFreezeMax() { return freezeMax; }
        public boolean isThisWeekDone() { return thisWeekDone; }
        public List<Week> getWeeks() { return weeks; }

        /** 契约 §3 的响应形状。 */
        public Map<String, Object> toView() {
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("weekKey", weekKey);
            view.put("current", current);
            view.put("best", best);
            view.put("freezes", freezes);
            view.put("freezeMax", freezeMax);
            view.put("thisWeekDone", thisWeekDone);
            List<Map<String, Object>> list = new ArrayList<>();
            for (Week week : weeks) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("weekKey", week.getWeekKey());
                item.put("state", week.getState());
                list.add(item);
            }
            view.put("weeks", list);
            return view;
        }
    }
}
