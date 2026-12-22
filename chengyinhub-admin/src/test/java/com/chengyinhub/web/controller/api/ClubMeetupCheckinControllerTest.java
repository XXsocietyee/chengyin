package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.impl.ClubMeetupCheckinFeatureGate;
import com.chengyinhub.business.service.support.ClubMeetupCheckinFlow;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** /api/club/lead/checkin* 与 /medals/my:开关关 = 404 且不碰业务;登录必需;请求体按约定映射。 */
class ClubMeetupCheckinControllerTest {
    private ApiClubLeadController controller;
    private ISysConfigService configService;
    private ClubMeetupCheckinFlow flow;

    @BeforeEach
    void setUp() {
        controller = spy(new ApiClubLeadController());
        doReturn(7L).when(controller).getAppUserId();
        configService = mock(ISysConfigService.class);
        ClubMeetupCheckinFeatureGate gate = new ClubMeetupCheckinFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", configService);
        flow = mock(ClubMeetupCheckinFlow.class);
        ReflectionTestUtils.setField(controller, "meetupCheckinFeatureGate", gate);
        ReflectionTestUtils.setField(controller, "meetupCheckinFlow", flow);
    }

    private static Map<String, Object> body(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(String.valueOf(kv[i]), kv[i + 1]);
        return m;
    }

    private static void assert404(Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call);
        assertEquals(404, e.getCode().intValue());
    }

    @Test
    void everyEndpointIs404WhenFlagMissingFalseOrUnreadable() {
        when(configService.selectConfigByKey("feature.flag.clubMeetupCheckin")).thenReturn(null, "false", "yes");
        assert404(() -> controller.meetupCheckin(body("activityId", 100)));
        assert404(() -> controller.meetupCheckinByCode(body("activityId", 100, "code", "ABCDEF")));
        assert404(() -> controller.meetupCheckinLeader(body("activityId", 100, "issueCode", true)));
        doThrow(new IllegalStateException("config down")).when(configService).selectConfigByKey("feature.flag.clubMeetupCheckin");
        assert404(() -> controller.meetupMedalsMy());
        verifyNoInteractions(flow);
    }

    @Test
    void flagOffIs404EvenBeforeLogin() {
        doThrow(new IllegalStateException("未登录")).when(controller).getAppUserId();
        assert404(() -> controller.meetupMedalsMy());
        verifyNoInteractions(flow);
    }

    @Test
    void loginRequiredWhenFlagOn() {
        when(configService.selectConfigByKey("feature.flag.clubMeetupCheckin")).thenReturn("true");
        doThrow(new IllegalStateException("未登录")).when(controller).getAppUserId();
        AjaxResult r = controller.meetupCheckin(body("activityId", 100));
        assertFalse(Integer.valueOf(200).equals(r.get("code")));
        assertTrue(String.valueOf(r.get("msg")).contains("登录"));
        verifyNoInteractions(flow);
    }

    @Test
    void flagOnPassesTheLoggedInMemberNotABodyMemberId() {
        when(configService.selectConfigByKey("feature.flag.clubMeetupCheckin")).thenReturn(" TRUE ");
        when(flow.checkInByLocation(anyLong(), anyLong(), any(), any(), any(), any(), any())).thenReturn(new HashMap<>());
        when(flow.leaderView(anyLong(), anyLong(), anyBoolean(), any())).thenReturn(new HashMap<>());

        AjaxResult r = controller.meetupCheckin(body("activityId", "100", "memberId", 999, "lng", 121.48,
                "lat", "31.24", "coordSystem", "GCJ02", "accuracyM", 18));
        assertEquals(200, r.get("code"));
        verify(flow).checkInByLocation(eq(7L), eq(100L), eq(121.48), eq(31.24), eq("GCJ02"), eq(18D), any(Date.class));

        controller.meetupCheckinLeader(body("activityId", 100, "issueCode", "true"));
        verify(flow).leaderView(eq(7L), eq(100L), eq(true), any(Date.class));
    }
}
