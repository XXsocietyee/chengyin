package com.chengyinhub.business.service.support;

/**
 * 专业发布站点位置的国家规则：作者显式选定的国家（{@code placeCountryCode}）决定站点坐标允许落在哪里。
 *
 * <p>坐标按作者发来的原文存、原文判，这里只读不改：境外点就是 WGS-84，不做任何偏移。
 * <ul>
 *   <li>未选国家或选 CN：与原先完全一致的中国 GCJ-02 外框；框外且未选国家时单独提示「请选择国家」。</li>
 *   <li>选 US：本土 48 州、阿拉斯加（含 180° 经线以西的阿留申群岛）、夏威夷（含西北群岛）、波多黎各与美属维尔京群岛。
 *       目的只是拦下经纬度填反和忘了在地图上选点，不是精确国界。</li>
 *   <li>其他国家/地区（含 HK、MO、TW）：合法的全球经纬度、非 0/0。中国外框覆盖了周边多国与港澳台，
 *       所以框内的点不按「看起来像中国」拒绝，真实地点一律放行。</li>
 * </ul>
 * 编辑器默认位置（未动过的地图兜底点）对所有国家都拒绝。
 */
public final class StopPositionRule {

    public enum Verdict {
        /** 通过。 */
        OK,
        /** 纬度不是可用数字（空、非数字、非有限、原规则下的 0、超出 ±90）。 */
        LATITUDE_INVALID,
        /** 经度不是可用数字（同上，超出 ±180）。 */
        LONGITUDE_INVALID,
        /** 0/0：没填被 coerce 出来的默认值。 */
        ZERO,
        /** 编辑器地图未动过的兜底位置。 */
        EDITOR_DEFAULT,
        /** 未选国家且不在中国范围：需要作者先选国家。 */
        COUNTRY_REQUIRED,
        /** 不在所选国家的合理范围内（含经纬度填反）。 */
        OUTSIDE_COUNTRY
    }

    /** 与 GeoCoordinates.outOfChina 同一外框；改这里等于改中国路线的发布结果。 */
    static final double CN_MIN_LAT = 0.8293d;
    static final double CN_MAX_LAT = 55.8271d;
    static final double CN_MIN_LNG = 72.004d;
    static final double CN_MAX_LNG = 137.8347d;

    /** {minLat, maxLat, minLng, maxLng}；都留了几十公里余量，避免拦下海岸与离岛上的真实地点。 */
    private static final double[][] US_AREAS = {
            {24.3d, 49.5d, -125.0d, -66.5d},     // 本土 48 州（含佛州群岛、华盛顿州海岸、缅因州）
            {51.0d, 71.6d, -180.0d, -129.5d},    // 阿拉斯加（180° 以东部分）
            {51.0d, 53.2d, 172.0d, 180.0d},      // 阿留申群岛（180° 以西，东经）
            {18.5d, 28.6d, -178.6d, -154.5d},    // 夏威夷与西北夏威夷群岛
            {17.5d, 18.7d, -68.0d, -64.5d},      // 波多黎各与美属维尔京群岛
    };

    private StopPositionRule() {
    }

    /**
     * @param countryCode 作者选的 ISO 3166-1 alpha-2（已规范化大写）；null = 未选，不推断
     * @param latitude    原文纬度
     * @param longitude   原文经度
     */
    public static Verdict check(String countryCode, String latitude, String longitude) {
        if (countryCode == null || "CN".equals(countryCode)) {
            return checkChina(countryCode == null, latitude, longitude);
        }
        Double lat = finite(latitude);
        if (lat == null || Math.abs(lat) > 90d) return Verdict.LATITUDE_INVALID;
        Double lng = finite(longitude);
        if (lng == null || Math.abs(lng) > 180d) return Verdict.LONGITUDE_INVALID;
        if (lat == 0d && lng == 0d) return Verdict.ZERO;
        if (TopicBundleReviewService.isUntouchedEditorDefault(lat, lng)) return Verdict.EDITOR_DEFAULT;
        if ("US".equals(countryCode) && !inAny(US_AREAS, lat, lng)) return Verdict.OUTSIDE_COUNTRY;
        return Verdict.OK;
    }

    /** 原规则逐字保留：任一边为 0 即无效；框内才看默认位置。 */
    private static Verdict checkChina(boolean countryUnknown, String latitude, String longitude) {
        Double lat = finite(latitude);
        if (lat == null || lat == 0d) return Verdict.LATITUDE_INVALID;
        Double lng = finite(longitude);
        if (lng == null || lng == 0d) return Verdict.LONGITUDE_INVALID;
        if (lat < CN_MIN_LAT || lat > CN_MAX_LAT || lng < CN_MIN_LNG || lng > CN_MAX_LNG) {
            return countryUnknown ? Verdict.COUNTRY_REQUIRED : Verdict.OUTSIDE_COUNTRY;
        }
        if (TopicBundleReviewService.isUntouchedEditorDefault(lat, lng)) return Verdict.EDITOR_DEFAULT;
        return Verdict.OK;
    }

    private static boolean inAny(double[][] areas, double lat, double lng) {
        for (double[] area : areas) {
            if (lat >= area[0] && lat <= area[1] && lng >= area[2] && lng <= area[3]) return true;
        }
        return false;
    }

    private static Double finite(String raw) {
        if (raw == null) return null;
        try {
            double value = Double.parseDouble(raw.trim());
            return Double.isFinite(value) ? value : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
