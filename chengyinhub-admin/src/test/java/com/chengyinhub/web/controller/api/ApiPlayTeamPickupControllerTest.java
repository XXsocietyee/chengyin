package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.impl.PlayTeamPickupFeatureGate;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 找队友端点:feature.flag.pickupTeams 缺省 / 非 true / 读失败 → 404,且不触达业务服务。 */
class ApiPlayTeamPickupControllerTest {

    private ISysConfigService config;
    private IPlayTeamService service;
    private PlayTeamPickupFeatureGate gate;
    private ApiPlayTeamPickupController controller;

    @BeforeEach
    void setUp() {
        config = mock(ISysConfigService.class);
        service = mock(IPlayTeamService.class);
        gate = new PlayTeamPickupFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        controller = new ApiPlayTeamPickupController();
        ReflectionTestUtils.setField(controller, "featureGate", gate);
        ReflectionTestUtils.setField(controller, "playTeamService", service);
    }

    @Test
    void everyEndpointIs404WhileFlagIsOff() {
        Map<String, Object> body = new HashMap<>();
        body.put("activityId", 10L);
        body.put("teamId", 31L);
        body.put("maxMembers", 4);
        for (String value : new String[]{null, "false", "1", "yes"}) {
            when(config.selectConfigByKey("feature.flag.pickupTeams")).thenReturn(value);
            for (Function<Map<String, Object>, ?> endpoint : endpoints()) {
                ServiceException error = assertThrows(ServiceException.class, () -> endpoint.apply(body));
                assertEquals(Integer.valueOf(HttpStatus.NOT_FOUND), error.getCode());
            }
        }
        verifyNoInteractions(service);
    }

    @Test
    void readFailureKeepsTheFeatureClosed() {
        when(config.selectConfigByKey("feature.flag.pickupTeams")).thenThrow(new RuntimeException("redis down"));
        assertFalse(gate.isEnabled());
        assertThrows(ServiceException.class, () -> controller.list(new HashMap<>()));
        verifyNoInteractions(service);
    }

    @Test
    void onlyStrictTrueOpensTheGate() {
        when(config.selectConfigByKey("feature.flag.pickupTeams")).thenReturn(" TRUE ");
        assertTrue(gate.isEnabled());
    }

    private Function<Map<String, Object>, ?>[] endpoints() {
        @SuppressWarnings("unchecked")
        Function<Map<String, Object>, ?>[] all = new Function[]{
                (Function<Map<String, Object>, Object>) controller::list,
                (Function<Map<String, Object>, Object>) controller::create,
                (Function<Map<String, Object>, Object>) controller::join
        };
        return all;
    }
}
