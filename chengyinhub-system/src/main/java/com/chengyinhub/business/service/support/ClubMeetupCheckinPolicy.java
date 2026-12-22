package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.GeoDistanceUtils;
import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import com.chengyinhub.common.utils.geo.Wgs84Point;
import org.springframework.stereotype.Component;

import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 俱乐部聚会到场签到的纯规则(无 IO):场次可用性、签到时间窗、集合点距离。
 *
 * <ul>
 *   <li>时间窗:开始前 {@value #OPEN_BEFORE_MINUTES} 分钟 ~ 结束时间;没有结束时间时为开始后
 *       {@value #DEFAULT_DURATION_HOURS} 小时。比旧 /arrive(开始前 60 分钟、500 米)更严,是原型给玩家的承诺。</li>
 *   <li>距离:集合点 = cms_activity.longitude/latitude(GCJ-02,来自 wx.getLocation/高德),统一换成 WGS-84 后
 *       与客户端点比较,半径 {@value #RADIUS_METERS} 米。客户端必须声明 coordSystem(WGS84 | GCJ02)。</li>
 *   <li>客户端坐标只在内存里用一次;调用方只落 {@link #distanceMeters} 的整数米数。</li>
 * </ul>
 * 输入坐标不是已认证的设备证明(同 {@link ClubGatherArrivalPolicy}),只防「不在现场也能点」。
 */
@Component
public class ClubMeetupCheckinPolicy {
    public static final int RADIUS_METERS = 200;
    public static final int OPEN_BEFORE_MINUTES = 30;
    public static final int DEFAULT_DURATION_HOURS = 4;
    /** 定位精度比半径还粗时无法判断是否在 200 米内,直接请用户重新定位。 */
    public static final double MAX_ACCURACY_METERS = 200D;

    public static final String METHOD_GPS = "SELF_GPS";
    public static final String METHOD_GROUP_CODE = "GROUP_CODE";

    /** 签到窗口 [opensAt, closesAt)。 */
    public static final class Window {
        private final Date opensAt;
        private final Date closesAt;

        Window(Date opensAt, Date closesAt) {
            this.opensAt = opensAt;
            this.closesAt = closesAt;
        }

        public Date opensAt() { return opensAt; }

        public Date closesAt() { return closesAt; }
    }

    /** 俱乐部活动(club_id 非空)才进入本功能;否则按不存在处理。 */
    public void requireClubEvent(CmsActivity activity) {
        if (activity == null || activity.getClubId() == null || activity.getClubId() <= 0) {
            throw reject(HttpStatus.NOT_FOUND, "CHECKIN_NOT_CLUB_EVENT", "场次不存在或不是俱乐部活动", null);
        }
    }

    /** 已删除、已取消、未审核通过的场次不能签到,也不能签发团码。 */
    public void requireAvailable(CmsActivity activity) {
        requireClubEvent(activity);
        if (!Integer.valueOf(0).equals(activity.getDelFlag()) || activity.getCancelTime() != null) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_EVENT_UNAVAILABLE", "该场次已取消或删除", null);
        }
        if (!Long.valueOf(1L).equals(activity.getStatus())) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_EVENT_UNAVAILABLE", "该场次尚未审核通过", null);
        }
    }

    public Window window(CmsActivity activity) {
        Date start = activity.getStartDate();
        if (start == null || start.getTime() <= 0) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_TIME_NOT_CONFIGURED", "集合时间未配置，请联系领队", null);
        }
        Date end = activity.getEndDate();
        if (end != null && !end.after(start)) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_TIME_NOT_CONFIGURED", "场次时间配置不完整，请联系领队", null);
        }
        Date opensAt = new Date(start.getTime() - OPEN_BEFORE_MINUTES * 60_000L);
        Date closesAt = end != null ? end : new Date(start.getTime() + DEFAULT_DURATION_HOURS * 3_600_000L);
        return new Window(opensAt, closesAt);
    }

    /** now 必须在 [opensAt, closesAt) 内。 */
    public Window requireOpen(CmsActivity activity, Date now) {
        Window w = window(activity);
        if (now.before(w.opensAt())) {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("opensAt", iso(w.opensAt()));
            data.put("opensAtMs", w.opensAt().getTime());
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_TOO_EARLY",
                    "开始前" + OPEN_BEFORE_MINUTES + "分钟开放签到", data);
        }
        if (!now.before(w.closesAt())) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_CLOSED", "该场次签到已结束", null);
        }
        return w;
    }

    /**
     * 校验客户端一次性定位并返回距集合点的整数米数;超出半径时拒绝并带回距离。
     *
     * @param coordSystem 客户端声明的坐标系,只认 WGS84 / GCJ02
     * @param accuracyM   可空;给了且比 {@link #MAX_ACCURACY_METERS} 还粗则拒绝
     */
    public int distanceMeters(CmsActivity activity, Double lng, Double lat, String coordSystem, Double accuracyM) {
        CoordSys clientSys = CoordSys.parse(coordSystem);
        if (clientSys != CoordSys.WGS84 && clientSys != CoordSys.GCJ02) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_COORD_SYSTEM_UNSUPPORTED",
                    "请声明定位坐标系(WGS84 或 GCJ02)", null);
        }
        GeoCoordinates.Parsed client = GeoCoordinates.parse(lng, lat, clientSys);
        if (!client.clean()) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_LOCATION_INVALID", "当前位置无效，请重新定位", null);
        }
        if (accuracyM != null && (!Double.isFinite(accuracyM) || accuracyM < 0 || accuracyM > MAX_ACCURACY_METERS)) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_LOCATION_INACCURATE", "定位精度不足，请到开阔处重新定位", null);
        }
        GeoCoordinates.Parsed point = GeoCoordinates.parse(activity.getLongitude(), activity.getLatitude(), CoordSys.GCJ02);
        if (!point.clean()) {
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_MEETING_POINT_MISSING", "集合点未配置，请联系领队", null);
        }
        Wgs84Point me = client.point();
        Wgs84Point target = point.point();
        // 硬边界用未舍入米数;对外只给整数米。
        double meters = GeoDistanceUtils.haversineMeters(me.lat(), me.lng(), target.lat(), target.lng());
        int rounded = (int) Math.round(meters);
        if (meters > RADIUS_METERS) {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("distanceM", rounded);
            data.put("radiusM", RADIUS_METERS);
            throw reject(HttpStatus.BAD_REQUEST, "CHECKIN_TOO_FAR", "请到集合点" + RADIUS_METERS + "米内签到", data);
        }
        return rounded;
    }

    /** UTC ISO-8601(以 Z 结尾);null 原样返回。 */
    public static String iso(Date date) {
        return date == null ? null : date.toInstant().toString();
    }

    /** 统一的拒绝:HTTP 语义码 + 稳定 errorCode(客户端按它切原型状态)。 */
    public static ServiceException reject(int httpCode, String errorCode, String message, Map<String, Object> extra) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("errorCode", errorCode);
        if (extra != null) data.putAll(extra);
        return new ServiceException(message, httpCode).setData(data);
    }
}
