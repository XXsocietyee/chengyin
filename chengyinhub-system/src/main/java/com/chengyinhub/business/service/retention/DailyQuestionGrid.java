package com.chengyinhub.business.service.retention;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * r17-L16 §4 无剧透格：本 ISO 周周一到周日，每天 HIT / MISS / NONE。纯函数。
 * 只有对错，不含题目、选项或答案，可直接拿去分享。
 */
public final class DailyQuestionGrid {

    public static final String HIT = "HIT";
    public static final String MISS = "MISS";
    public static final String NONE = "NONE";

    private static final String HIT_EMOJI = "\uD83D\uDFE9";   // 🟩
    private static final String MISS_EMOJI = "\uD83D\uDFE5";  // 🟥
    private static final String NONE_EMOJI = "\u2B1C";        // ⬜

    private DailyQuestionGrid() {
    }

    /**
     * @param correctByDate 本周已作答的日期 → 是否答对（未作答的日期不在 map 里）
     * @param today         服务器今天
     * @param no            标题里的题号；null/≤0 时不写 #
     * @param streak        当前连签周数（与 /api/retention/streak 的 current 同源）
     */
    public static Map<String, Object> build(Map<LocalDate, Boolean> correctByDate, LocalDate today, Integer no, int streak) {
        LocalDate monday = WeeklyStreakCalculator.mondayOf(today);
        List<String> cells = new ArrayList<>(7);
        StringBuilder emoji = new StringBuilder();
        for (int i = 0; i < 7; i++) {
            LocalDate day = monday.plusDays(i);
            Boolean correct = day.isAfter(today) || correctByDate == null ? null : correctByDate.get(day);
            if (correct == null) {
                cells.add(NONE);
                emoji.append(NONE_EMOJI);
            } else if (correct) {
                cells.add(HIT);
                emoji.append(HIT_EMOJI);
            } else {
                cells.add(MISS);
                emoji.append(MISS_EMOJI);
            }
        }
        StringBuilder text = new StringBuilder("城瘾日课");
        if (no != null && no > 0) text.append(" #").append(no);
        text.append(" · 连签").append(streak).append("周\n").append(emoji);
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("text", text.toString());
        view.put("cells", cells);
        view.put("streak", streak);
        return view;
    }
}
