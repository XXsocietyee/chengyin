package com.chengyinhub.business.creator;

import com.chengyinhub.common.utils.GeoDistanceUtils;
import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import com.chengyinhub.common.utils.geo.Wgs84Point;

import java.util.ArrayList;
import java.util.List;

/**
 * 以走代编的服务端抽稀(纯函数)。
 *
 * <p>客户端上报的高频点只在本次请求内存在:先在边界转一次 WGS-84,算总距离,再用 Douglas–Peucker
 * 抽稀到 ≤ {@link #MAX_STORED_POINTS} 个点后才允许落库。原始点永不持久化(track_draft.raw_oss_url 恒空)。
 */
public final class WalkTrackSimplifier {

    public static final int MAX_INPUT_POINTS = 20000;
    public static final int MAX_STORED_POINTS = 500;
    public static final double BASE_TOLERANCE_M = 8d;

    private WalkTrackSimplifier() {
    }

    /** 抽稀结果:WGS-84 点(lng,lat)、原始点数与按原始点计算的距离。 */
    public static final class Result {
        private final List<Wgs84Point> points;
        private final int inputCount;
        private final int distanceM;

        Result(List<Wgs84Point> points, int inputCount, int distanceM) {
            this.points = points;
            this.inputCount = inputCount;
            this.distanceM = distanceM;
        }

        public List<Wgs84Point> getPoints() { return points; }
        public int getInputCount() { return inputCount; }
        public int getDistanceM() { return distanceM; }
    }

    /**
     * @param raw      [[lng,lat],…],按 coordSys 解释
     * @throws IllegalArgumentException 点数越界或任一点不合法(不静默丢点,避免把坏轨迹当成好轨迹)
     */
    public static Result simplify(List<List<Double>> raw, CoordSys coordSys) {
        if (coordSys == null) throw new IllegalArgumentException("坐标系只能是 WGS84 / GCJ02 / BD09");
        if (raw == null || raw.size() < 2) throw new IllegalArgumentException("轨迹至少需要 2 个点");
        if (raw.size() > MAX_INPUT_POINTS) throw new IllegalArgumentException("轨迹点过多(最多 20000 个)");
        List<Wgs84Point> points = new ArrayList<>(raw.size());
        for (int i = 0; i < raw.size(); i++) {
            List<Double> p = raw.get(i);
            if (p == null || p.size() != 2) throw new IllegalArgumentException("第 " + (i + 1) + " 个轨迹点格式不对");
            GeoCoordinates.Parsed parsed = GeoCoordinates.parse(p.get(0), p.get(1), coordSys);
            if (!parsed.clean()) {
                throw new IllegalArgumentException("第 " + (i + 1) + " 个轨迹点无效:" + parsed.dirtyReason());
            }
            points.add(parsed.point());
        }
        double distance = 0d;
        for (int i = 1; i < points.size(); i++) {
            distance += meters(points.get(i - 1), points.get(i));
        }
        double tolerance = BASE_TOLERANCE_M;
        List<Wgs84Point> kept = douglasPeucker(points, tolerance);
        while (kept.size() > MAX_STORED_POINTS) {
            tolerance *= 1.5d;
            kept = douglasPeucker(points, tolerance);
        }
        return new Result(kept, points.size(), (int) Math.round(distance));
    }

    static List<Wgs84Point> douglasPeucker(List<Wgs84Point> points, double toleranceM) {
        int n = points.size();
        boolean[] keep = new boolean[n];
        keep[0] = true;
        keep[n - 1] = true;
        // 显式栈,避免长轨迹递归过深。
        java.util.ArrayDeque<int[]> stack = new java.util.ArrayDeque<>();
        stack.push(new int[] {0, n - 1});
        while (!stack.isEmpty()) {
            int[] seg = stack.pop();
            int first = seg[0];
            int last = seg[1];
            double maxDist = -1d;
            int index = -1;
            for (int i = first + 1; i < last; i++) {
                double d = perpendicularMeters(points.get(i), points.get(first), points.get(last));
                if (d > maxDist) {
                    maxDist = d;
                    index = i;
                }
            }
            if (index > 0 && maxDist > toleranceM) {
                keep[index] = true;
                stack.push(new int[] {first, index});
                stack.push(new int[] {index, last});
            }
        }
        List<Wgs84Point> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            if (keep[i]) out.add(points.get(i));
        }
        return out;
    }

    /** 局部等距投影下点到线段的距离(米)。步行尺度(&lt; 数十公里)误差可忽略。 */
    static double perpendicularMeters(Wgs84Point p, Wgs84Point a, Wgs84Point b) {
        double latRad = Math.toRadians(a.lat());
        double kx = Math.toRadians(1d) * GeoDistanceUtils.EARTH_RADIUS_METERS * Math.cos(latRad);
        double ky = Math.toRadians(1d) * GeoDistanceUtils.EARTH_RADIUS_METERS;
        double ax = 0d;
        double ay = 0d;
        double bx = (b.lng() - a.lng()) * kx;
        double by = (b.lat() - a.lat()) * ky;
        double px = (p.lng() - a.lng()) * kx;
        double py = (p.lat() - a.lat()) * ky;
        double dx = bx - ax;
        double dy = by - ay;
        double len2 = dx * dx + dy * dy;
        if (len2 == 0d) return Math.hypot(px, py);
        double t = Math.max(0d, Math.min(1d, (px * dx + py * dy) / len2));
        return Math.hypot(px - t * dx, py - t * dy);
    }

    static double meters(Wgs84Point a, Wgs84Point b) {
        return GeoDistanceUtils.haversineMeters(a.lat(), a.lng(), b.lat(), b.lng());
    }
}
