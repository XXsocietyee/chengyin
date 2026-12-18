package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import java.util.Date;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 到场签到纯规则:时间窗、坐标系、集合点 200 米(GCJ-02 存量点换 WGS-84 后比较)。 */
class ClubMeetupCheckinPolicyTest {
    /** 外白渡桥附近的真实 WGS-84 点;集合点按存量口径存 GCJ-02。 */
    private static final double WGS_LNG = 121.4855;
    private static final double WGS_LAT = 31.2442;
    private static final long START = 1_766_230_200_000L; // 任意固定时刻

    private final ClubMeetupCheckinPolicy policy = new ClubMeetupCheckinPolicy();
    private CmsActivity activity;

    @BeforeEach
    void setUp() {
        double[] gcj = GeoCoordinates.wgs84ToGcj02(WGS_LNG, WGS_LAT);
        activity = new CmsActivity();
        activity.setId(100L);
        activity.setClubId(5L);
        activity.setDelFlag(0);
        activity.setStatus(1L);
        activity.setLongitude(String.valueOf(gcj[0]));
        activity.setLatitude(String.valueOf(gcj[1]));
        activity.setStartDate(new Date(START));
        activity.setEndDate(new Date(START + 2 * 3_600_000L));
    }

    private static String code(Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call);
        return String.valueOf(((Map<?, ?>) e.getData()).get("errorCode"));
    }

    @Test
    void wgs84ClientAtTheStoredGcjPointIsInsideAndRawGcjMislabelledAsWgs84IsNot() {
        int meters = policy.distanceMeters(activity, WGS_LNG, WGS_LAT, "WGS84", 15D);
        assertTrue(meters <= 2, "同一物理点换算后应几乎重合,实际 " + meters);

        double[] gcj = GeoCoordinates.wgs84ToGcj02(WGS_LNG, WGS_LAT);
        assertTrue(policy.distanceMeters(activity, gcj[0], gcj[1], "GCJ02", null) <= 2, "声明 GCJ02 时同样换算");
        // 上海的 GCJ-02 偏移约 500 米:把 GCJ 坐标谎报成 WGS84 必须被 200 米拦下,并带回距离。
        ServiceException e = assertThrows(ServiceException.class,
                () -> policy.distanceMeters(activity, gcj[0], gcj[1], "WGS84", null));
        Map<?, ?> data = (Map<?, ?>) e.getData();
        assertEquals("CHECKIN_TOO_FAR", data.get("errorCode"));
        assertEquals(200, data.get("radiusM"));
        assertTrue(((Integer) data.get("distanceM")) > 200);
    }

    @Test
    void justInsideAndJustOutsideTheRadius() {
        // 纬度 1 度约 111.2 km:向北 190 米在内、210 米在外。
        assertTrue(policy.distanceMeters(activity, WGS_LNG, WGS_LAT + 190 / 111_195D, "WGS84", null) <= 200);
        assertEquals("CHECKIN_TOO_FAR", code(() -> policy.distanceMeters(activity, WGS_LNG, WGS_LAT + 210 / 111_195D, "WGS84", null)));
    }

    @Test
    void unknownOrMissingCoordSystemAndBadCoordinatesAreRejected() {
        assertEquals("CHECKIN_COORD_SYSTEM_UNSUPPORTED", code(() -> policy.distanceMeters(activity, WGS_LNG, WGS_LAT, null, null)));
        assertEquals("CHECKIN_COORD_SYSTEM_UNSUPPORTED", code(() -> policy.distanceMeters(activity, WGS_LNG, WGS_LAT, "MARS", null)));
        assertEquals("CHECKIN_COORD_SYSTEM_UNSUPPORTED", code(() -> policy.distanceMeters(activity, WGS_LNG, WGS_LAT, "BD09", null)),
                "客户端只允许 WGS84 / GCJ02");
        assertEquals("CHECKIN_LOCATION_INVALID", code(() -> policy.distanceMeters(activity, null, WGS_LAT, "WGS84", null)));
        assertEquals("CHECKIN_LOCATION_INVALID", code(() -> policy.distanceMeters(activity, Double.NaN, WGS_LAT, "WGS84", null)));
        assertEquals("CHECKIN_LOCATION_INACCURATE", code(() -> policy.distanceMeters(activity, WGS_LNG, WGS_LAT, "WGS84", 500D)));
        activity.setLatitude(null);
        assertEquals("CHECKIN_MEETING_POINT_MISSING", code(() -> policy.distanceMeters(activity, WGS_LNG, WGS_LAT, "WGS84", null)));
    }

    @Test
    void windowOpensThirtyMinutesBeforeStartAndClosesAtEnd() {
        assertEquals("CHECKIN_TOO_EARLY", code(() -> policy.requireOpen(activity, new Date(START - 31 * 60_000L))));
        policy.requireOpen(activity, new Date(START - 30 * 60_000L));
        policy.requireOpen(activity, new Date(START + 2 * 3_600_000L - 1));
        assertEquals("CHECKIN_CLOSED", code(() -> policy.requireOpen(activity, new Date(START + 2 * 3_600_000L))));
    }

    @Test
    void missingEndClosesFourHoursAfterStartAndBrokenTimesAreRejected() {
        activity.setEndDate(null);
        policy.requireOpen(activity, new Date(START + 4 * 3_600_000L - 1));
        assertEquals("CHECKIN_CLOSED", code(() -> policy.requireOpen(activity, new Date(START + 4 * 3_600_000L))));
        activity.setEndDate(new Date(START - 1));
        assertEquals("CHECKIN_TIME_NOT_CONFIGURED", code(() -> policy.requireOpen(activity, new Date(START))));
        activity.setEndDate(null);
        activity.setStartDate(null);
        assertEquals("CHECKIN_TIME_NOT_CONFIGURED", code(() -> policy.requireOpen(activity, new Date(START))));
    }

    @Test
    void cancelledDeletedUnapprovedAndNonClubEventsAreRejected() {
        policy.requireAvailable(activity);
        activity.setCancelTime(new Date());
        assertEquals("CHECKIN_EVENT_UNAVAILABLE", code(() -> policy.requireAvailable(activity)));
        activity.setCancelTime(null);
        activity.setDelFlag(2);
        assertEquals("CHECKIN_EVENT_UNAVAILABLE", code(() -> policy.requireAvailable(activity)));
        activity.setDelFlag(0);
        activity.setStatus(0L);
        assertEquals("CHECKIN_EVENT_UNAVAILABLE", code(() -> policy.requireAvailable(activity)));
        activity.setStatus(1L);
        activity.setClubId(null);
        ServiceException e = assertThrows(ServiceException.class, () -> policy.requireAvailable(activity));
        assertEquals(404, e.getCode().intValue());
        assertEquals("CHECKIN_NOT_CLUB_EVENT", ((Map<?, ?>) e.getData()).get("errorCode"));
    }
}
