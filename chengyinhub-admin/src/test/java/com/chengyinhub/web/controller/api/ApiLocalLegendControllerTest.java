package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.ILocalLegendService;
import com.chengyinhub.business.service.impl.LocalLegendFeatureGate;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 闸关(包括没有这一行、值不是严格 true)时每个常客端点都是 404,且不碰业务层。 */
class ApiLocalLegendControllerTest {

    @Test
    void everyEndpointIs404WhenFlagIsOff() {
        for (String value : new String[]{null, "false", "yes"}) {
            ISysConfigService config = mock(ISysConfigService.class);
            when(config.selectConfigByKey("feature.flag.localLegend")).thenReturn(value);
            LocalLegendFeatureGate gate = new LocalLegendFeatureGate();
            ReflectionTestUtils.setField(gate, "configService", config);
            ILocalLegendService service = mock(ILocalLegendService.class);
            ApiLocalLegendController c = new ApiLocalLegendController(service, gate);
            Map<String, Object> body = new HashMap<>();
            body.put("placeType", "STATION");
            body.put("placeId", 7);
            body.put("text", "每月一杯手冲");
            List<Executable> calls = Arrays.asList(
                    () -> c.place(body), () -> c.row(body), c::optOut, c::optIn,
                    () -> c.savePerk(body), () -> c.removePerk(body));
            for (Executable call : calls) {
                ServiceException e = assertThrows(ServiceException.class, call);
                assertEquals(HttpStatus.NOT_FOUND, e.getCode());
            }
            verifyNoInteractions(service);
        }
    }
}
