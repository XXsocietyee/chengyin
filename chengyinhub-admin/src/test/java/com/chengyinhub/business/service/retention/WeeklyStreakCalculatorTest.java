package com.chengyinhub.business.service.retention;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L16 §3：ISO 周连签的纯计算。 */
class WeeklyStreakCalculatorTest {
    private static final LocalDate TUE_W52 = LocalDate.of(2026, 12, 22);

    private static Set<String> keys(String... values) {
        return new HashSet<>(Arrays.asList(values));
    }

    /** 从 today 所在周往前连续 n 周（不含本周）的周键。 */
    private static Set<String> pastWeeks(LocalDate today, int n) {
        Set<String> out = new HashSet<>();
        for (int i = 1; i <= n; i++) out.add(WeeklyStreakCalculator.weekKey(today.minusWeeks(i)));
        return out;
    }

    private static List<String> states(WeeklyStreakCalculator.Result result) {
        return result.getWeeks().stream().map(WeeklyStreakCalculator.Week::getState).collect(Collectors.toList());
    }

    @Test
    void isoWeekKeysAcross2026WhichHas53Weeks() {
        assertEquals("2026-W52", WeeklyStreakCalculator.weekKey(TUE_W52));
        assertEquals("2026-W53", WeeklyStreakCalculator.weekKey(LocalDate.of(2026, 12, 28)));
        assertEquals("2026-W53", WeeklyStreakCalculator.weekKey(LocalDate.of(2027, 1, 3)));
        assertEquals("2027-W01", WeeklyStreakCalculator.weekKey(LocalDate.of(2027, 1, 4)));
        assertEquals(LocalDate.of(2026, 12, 28), WeeklyStreakCalculator.parseWeekKey("2026-W53"));
        assertEquals(LocalDate.of(2027, 1, 4), WeeklyStreakCalculator.parseWeekKey("2027-W01"));
        assertNull(WeeklyStreakCalculator.parseWeekKey("2025-W53"), "2025 只有 52 个 ISO 周");
        assertNull(WeeklyStreakCalculator.parseWeekKey("2026-53"));
    }

    @Test
    void streakContinuesAcrossYearBoundaryW53ToW01() {
        LocalDate today = LocalDate.of(2027, 1, 6);
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(
                keys("2026-W52", "2026-W53", "2027-W01"), today);
        assertEquals("2027-W01", r.getWeekKey());
        assertEquals(3, r.getCurrent());
        assertEquals(3, r.getBest());
        assertTrue(r.isThisWeekDone());
        List<WeeklyStreakCalculator.Week> weeks = r.getWeeks();
        assertEquals(8, weeks.size());
        assertEquals("2026-W53", weeks.get(6).getWeekKey());
        assertEquals("2027-W01", weeks.get(7).getWeekKey());
        assertEquals(Arrays.asList("MISS", "MISS", "MISS", "MISS", "MISS", "DONE", "DONE", "DONE"), states(r));
    }

    @Test
    void skippingW53BreaksStreakWhenNoFreeze() {
        LocalDate today = LocalDate.of(2027, 1, 6);
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(keys("2026-W52", "2027-W01"), today);
        assertEquals(1, r.getCurrent());
        assertEquals("MISS", r.getWeeks().get(6).getState());
    }

    @Test
    void currentWeekNotDoneIsOpenAndDoesNotBreak() {
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(pastWeeks(TUE_W52, 3), TUE_W52);
        assertEquals(3, r.getCurrent());
        assertFalse(r.isThisWeekDone());
        assertEquals("OPEN", r.getWeeks().get(7).getState());
        assertEquals("2026-W52", r.getWeekKey());
    }

    @Test
    void earnsOneFreezePerFourConsecutiveDoneWeeksCappedAtTwo() {
        assertEquals(0, WeeklyStreakCalculator.compute(pastWeeks(TUE_W52, 3), TUE_W52).getFreezes());
        assertEquals(1, WeeklyStreakCalculator.compute(pastWeeks(TUE_W52, 4), TUE_W52).getFreezes());
        assertEquals(1, WeeklyStreakCalculator.compute(pastWeeks(TUE_W52, 7), TUE_W52).getFreezes());
        assertEquals(2, WeeklyStreakCalculator.compute(pastWeeks(TUE_W52, 8), TUE_W52).getFreezes());
        WeeklyStreakCalculator.Result capped = WeeklyStreakCalculator.compute(pastWeeks(TUE_W52, 20), TUE_W52);
        assertEquals(2, capped.getFreezes());
        assertEquals(2, capped.getFreezeMax());
        assertEquals(20, capped.getCurrent());
    }

    @Test
    void currentWeekDoneCountsTowardFreeze() {
        Set<String> done = pastWeeks(TUE_W52, 3);
        done.add("2026-W52");
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(done, TUE_W52);
        assertEquals(4, r.getCurrent());
        assertEquals(1, r.getFreezes());
    }

    @Test
    void missedWeekAutoConsumesFreezeAndKeepsStreak() {
        // W44..W47 DONE（得 1 张），W48 缺勤 → FROZEN，W49..W51 DONE，本周 OPEN
        Set<String> done = keys("2026-W44", "2026-W45", "2026-W46", "2026-W47", "2026-W49", "2026-W50", "2026-W51");
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(done, TUE_W52);
        assertEquals(7, r.getCurrent(), "冻结周不断签也不加签");
        assertEquals(0, r.getFreezes(), "消耗后 W49..W51 只连续 3 周，未再得卡");
        assertEquals(Arrays.asList("DONE", "DONE", "DONE", "FROZEN", "DONE", "DONE", "DONE", "OPEN"), states(r));
    }

    @Test
    void secondMissWithoutFreezeBreaksStreak() {
        Set<String> done = keys("2026-W43", "2026-W44", "2026-W45", "2026-W46", "2026-W49", "2026-W50");
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(done, TUE_W52);
        // W47 FROZEN（用掉唯一一张），W48 MISS 归零，W49/W50 DONE，W51 MISS 归零
        assertEquals(0, r.getCurrent());
        assertEquals(4, r.getBest());
    }

    @Test
    void viewIsEightWeeksEndingAtCurrentWeek() {
        Set<String> done = keys("2026-W43", "2026-W44", "2026-W45", "2026-W46", "2026-W49", "2026-W50");
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(done, TUE_W52);
        assertEquals("2026-W45", r.getWeeks().get(0).getWeekKey());
        assertEquals(Arrays.asList("DONE", "DONE", "FROZEN", "MISS", "DONE", "DONE", "MISS", "OPEN"), states(r));
    }

    @Test
    void futureAndMalformedKeysAreIgnored() {
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(
                keys("2026-W53", "2027-W01", "garbage", "2026-W51"), TUE_W52);
        assertEquals(1, r.getCurrent());
        assertFalse(r.isThisWeekDone());
    }

    @Test
    void emptyHistoryIsAllMissWithOpenCurrentWeek() {
        WeeklyStreakCalculator.Result r = WeeklyStreakCalculator.compute(null, TUE_W52);
        assertEquals(0, r.getCurrent());
        assertEquals(0, r.getBest());
        assertEquals(0, r.getFreezes());
        assertEquals(Arrays.asList("MISS", "MISS", "MISS", "MISS", "MISS", "MISS", "MISS", "OPEN"), states(r));
        assertEquals(7, r.toView().size());
    }
}
