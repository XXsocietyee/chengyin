package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IApiMapService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;

import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** K3-1224:玩家地图不得靠省略/改写 status 拿到待审、驳回点位的坐标。 */
class ApiMapNearbyVisibilityTest {

    @Test
    void omittedStatusStillOnlyReturnsApprovedNodes() {
        IApiMapService service = mock(IApiMapService.class);
        when(service.nearbyNodes(anyDouble(), anyDouble(), anyDouble(), anyInt(), eq(1), isNull()))
                .thenReturn(Collections.emptyList());
        ApiMapController controller = new ApiMapController();
        ReflectionTestUtils.setField(controller, "apiMapService", service);

        controller.nearby("121.47", "31.23", "800", "20", null);

        verify(service).nearbyNodes(anyDouble(), anyDouble(), anyDouble(), anyInt(), eq(1), isNull());
    }

    @Test
    void clientCannotRequestPendingOrRejectedNodesViaStatusParameter() throws Exception {
        // status 已不是方法参数:Spring 绑定时客户端传 status=0/2 会被直接忽略。
        boolean takesStatus = java.util.Arrays.stream(ApiMapController.class.getDeclaredMethod("nearby",
                        String.class, String.class, String.class, String.class, String.class).getParameters())
                .anyMatch(p -> "status".equals(p.getName()));
        org.junit.jupiter.api.Assertions.assertFalse(takesStatus);
    }
}
