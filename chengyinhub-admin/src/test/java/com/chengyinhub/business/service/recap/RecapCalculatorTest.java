package com.chengyinhub.business.service.recap;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RecapCalculatorTest {
    static final ZoneId SH = ZoneId.of("Asia/Shanghai");
    static final ZoneId NY = ZoneId.of("America/New_York");

    @Test
    void isoWeeksAreCutInTheRecapZone() {
        RecapCalculator.Period w51 = RecapCalculator.week("2026-W51", SH);
        assertEquals(Instant.parse("2026-12-13T16:00:00Z"), w51.start());
        assertEquals(Instant.parse("2026-12-20T16:00:00Z"), w51.end());
        RecapCalculator.Period ny = RecapCalculator.week("2026-W51", NY);
        assertEquals(Instant.parse("2026-12-14T05:00:00Z"), ny.start(), "美区按纽约时间切周");
        assertEquals(Instant.parse("2026-12-28T00:00:00+08:00"), RecapCalculator.week("2026-W53", SH).start(), "2026 有 53 周");
        assertNull(RecapCalculator.week("2025-W53", SH), "2025 只有 52 周");
        assertNull(RecapCalculator.week("2026-51", SH));
        assertNull(RecapCalculator.week("2026-W00", SH));
        assertEquals("2026-W50", RecapCalculator.lastFinishedWeek(Instant.parse("2026-12-18T12:00:00Z"), SH));
    }

    @Test
    void yearAndReadyDate() {
        RecapCalculator.Period y = RecapCalculator.year(2026, SH);
        assertEquals(Instant.parse("2025-12-31T16:00:00Z"), y.start());
        assertEquals(Instant.parse("2026-12-31T16:00:00Z"), y.end());
        assertEquals(Instant.parse("2026-12-27T16:00:00Z"), RecapCalculator.yearReadyAt(2026, SH));
    }

    @Test
    void legacyDatetimeColumnsAreGmtPlus8WallClock() {
        assertEquals(Instant.parse("2026-12-18T02:00:00Z"), RecapCalculator.fromDb(LocalDateTime.of(2026, 12, 18, 10, 0)));
        assertEquals(LocalDateTime.of(2026, 12, 18, 10, 0), RecapCalculator.toDb(Instant.parse("2026-12-18T02:00:00Z")));
        assertEquals(LocalDateTime.of(2026, 12, 18, 2, 0), RecapCalculator.toUtc(Instant.parse("2026-12-18T02:00:00Z")));
        assertNull(RecapCalculator.fromDb(null));
    }

    @Test
    void stationDistanceSkipsDirtyPointsAndAbsurdLegs() {
        List<Map<String, Object>> route = List.of(
                Map.of("lng", "121.4900", "lat", "31.2300"),
                Map.of("lng", "0", "lat", "0"),
                Map.of("lng", "121.4900", "lat", "31.2310"),
                Map.of("lng", "not-a-number", "lat", "31.2"),
                Map.of("lng", "121.4900", "lat", "31.2320"),
                Map.of("lng", "116.40", "lat", "39.90"));
        long m = RecapCalculator.stationDistanceMeters(route);
        assertTrue(m > 215 && m < 230, "两段约 111 米,北京那段超长丢弃: " + m);
        assertEquals(0, RecapCalculator.stationDistanceMeters(List.of()));
    }

    @Test
    void activeDaysMapMondayToSunday() {
        RecapCalculator.Period w = RecapCalculator.week("2026-W51", SH);
        boolean[] days = RecapCalculator.activeDays(List.of(
                Instant.parse("2026-12-13T16:30:00Z"),   // 周一 00:30
                Instant.parse("2026-12-17T12:00:00Z"),   // 周四 20:00
                Instant.parse("2026-12-20T15:59:00Z"),   // 周日 23:59
                Instant.parse("2026-12-20T16:00:00Z")),  // 下周一,不算
                w, SH);
        assertArrayEquals(new boolean[] {true, false, false, true, false, false, true}, days);
    }

    @Test
    void personaIsDeterministicWithEvidence() {
        List<Instant> nights = List.of(Instant.parse("2026-12-17T12:00:00Z"), Instant.parse("2026-12-18T13:00:00Z"),
                Instant.parse("2026-12-19T14:00:00Z"));
        Map<String, Object> p = RecapCalculator.persona("WEEK", nights, SH, 0, 0, 0);
        assertEquals("NIGHT_WALKER", p.get("code"));
        assertEquals(Map.of("nightShare", 1.0), p.get("evidence"));
        List<Instant> noon = List.of(Instant.parse("2026-12-17T04:00:00Z"));
        assertEquals("LONG_HAULER", RecapCalculator.persona("WEEK", noon, SH, 25_000, 0, 0).get("code"));
        assertEquals("STAMP_COLLECTOR", RecapCalculator.persona("WEEK", noon, SH, 0, 8, 0).get("code"));
        assertEquals("STATION_HOPPER", RecapCalculator.persona("WEEK", noon, SH, 0, 0, 12).get("code"));
        assertEquals("EXPLORER", RecapCalculator.persona("WEEK", noon, SH, 0, 0, 0).get("code"));
        assertEquals("EARLY_BIRD", RecapCalculator.persona("GAME", List.of(Instant.parse("2026-12-17T23:30:00Z")), SH, 0, 0, 0).get("code"));
    }

    @Test
    void shareMetadataCarriesNoReward() {
        Map<String, Object> s = RecapCalculator.share("外滩夜行", "城瘾 · 本局回顾");
        assertEquals(150, s.get("trimStartEndMeters"));
        assertEquals(List.of("916", "34"), s.get("ratios"));
        assertTrue(s.keySet().stream().noneMatch(k -> k.toLowerCase().contains("reward") || k.toLowerCase().contains("point")));
    }

    @Test
    void topMonthAndDistinctDays() {
        List<Instant> t = List.of(Instant.parse("2026-10-01T04:00:00Z"), Instant.parse("2026-10-01T05:00:00Z"),
                Instant.parse("2026-10-02T04:00:00Z"), Instant.parse("2026-03-01T04:00:00Z"));
        assertEquals(10, RecapCalculator.topMonth(t, SH));
        assertEquals(3, RecapCalculator.distinctDays(t, SH));
        assertNull(RecapCalculator.topMonth(List.of(), SH));
    }
}
