package com.chengyinhub.business.creator;

import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WalkTrackSimplifierTest {

    private static List<Double> p(double lng, double lat) {
        return Arrays.asList(lng, lat);
    }

    @Test
    void straightHighFrequencyLineCollapsesToEndpointsButKeepsDistance() {
        List<List<Double>> raw = new ArrayList<>();
        for (int i = 0; i <= 1000; i++) raw.add(p(121.48 + i * 0.00001, 31.24));
        WalkTrackSimplifier.Result r = WalkTrackSimplifier.simplify(raw, CoordSys.WGS84);
        assertEquals(2, r.getPoints().size(), "直线只留首尾");
        assertEquals(1001, r.getInputCount());
        // 0.01° 经度 × cos(31.24°) ≈ 951 m
        assertTrue(Math.abs(r.getDistanceM() - 951) <= 5, "距离按原始点算: " + r.getDistanceM());
    }

    @Test
    void cornersSurviveAndOutputIsCappedAt500() {
        List<List<Double>> l = Arrays.asList(p(121.48, 31.24), p(121.481, 31.24), p(121.481, 31.241));
        assertEquals(3, WalkTrackSimplifier.simplify(l, CoordSys.WGS84).getPoints().size(), "直角拐点必须保留");

        List<List<Double>> zigzag = new ArrayList<>();
        for (int i = 0; i < 4000; i++) zigzag.add(p(121.40 + i * 0.0003, 31.20 + (i % 2 == 0 ? 0 : 0.0005)));
        WalkTrackSimplifier.Result r = WalkTrackSimplifier.simplify(zigzag, CoordSys.WGS84);
        assertTrue(r.getPoints().size() <= WalkTrackSimplifier.MAX_STORED_POINTS, "落库点数封顶 500");
        assertTrue(r.getPoints().size() >= 2);
    }

    @Test
    void gcj02InputIsStoredAsWgs84() {
        double[] gcjA = GeoCoordinates.wgs84ToGcj02(121.48, 31.24);
        double[] gcjB = GeoCoordinates.wgs84ToGcj02(121.49, 31.24);
        WalkTrackSimplifier.Result r = WalkTrackSimplifier.simplify(
                Arrays.asList(p(gcjA[0], gcjA[1]), p(gcjB[0], gcjB[1])), CoordSys.GCJ02);
        assertEquals(121.48, r.getPoints().get(0).lng(), 1e-6);
        assertEquals(31.24, r.getPoints().get(0).lat(), 1e-6);
    }

    @Test
    void rejectsBadInputInsteadOfDroppingPoints() {
        assertThrows(IllegalArgumentException.class,
                () -> WalkTrackSimplifier.simplify(Arrays.asList(p(121.48, 31.24)), CoordSys.WGS84));
        assertThrows(IllegalArgumentException.class,
                () -> WalkTrackSimplifier.simplify(Arrays.asList(p(121.48, 31.24), p(0, 0)), CoordSys.WGS84));
        assertThrows(IllegalArgumentException.class,
                () -> WalkTrackSimplifier.simplify(Arrays.asList(p(121.48, 31.24), Arrays.asList(1d)), CoordSys.WGS84));
        assertThrows(IllegalArgumentException.class,
                () -> WalkTrackSimplifier.simplify(Arrays.asList(p(121.48, 31.24), p(121.49, 31.24)), null));
        List<List<Double>> tooMany = new ArrayList<>();
        for (int i = 0; i <= WalkTrackSimplifier.MAX_INPUT_POINTS; i++) tooMany.add(p(121.48, 31.24 + i * 1e-6));
        assertThrows(IllegalArgumentException.class, () -> WalkTrackSimplifier.simplify(tooMany, CoordSys.WGS84));
    }
}
