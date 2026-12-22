package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ApiTopicReactiveControllerTest {
    private ApiTopicReactiveController controller(long member) {
        ApiTopicReactiveController c = Mockito.spy(new ApiTopicReactiveController());
        Mockito.doReturn(member).when(c).getAppUserId();
        return c;
    }

    @Test
    @SuppressWarnings("unchecked")
    void importsCsvAndReturnsTheSameLintAsPublish() {
        AjaxResult r = controller(9L).table(null, "id,concept,channel,conditions,text\nlate,RUN_END,finale,world.hour>=22,夜猫子\n");
        assertEquals(200, r.get(AjaxResult.CODE_TAG));
        Map<String, Object> data = (Map<String, Object>) r.get(AjaxResult.DATA_TAG);
        assertEquals(1, data.get("errors"), "缺兜底:与发布门同一句");
        assertTrue(String.valueOf(data.get("csv")).contains("world.hour>=22"));
    }

    @Test
    void rejectsAnonymousAndUnreadableInput() {
        assertEquals(500, controller(0L).table("{}", null).get(AjaxResult.CODE_TAG));
        assertEquals(500, controller(9L).table("not json", null).get(AjaxResult.CODE_TAG));
        assertEquals(500, controller(9L).table(null, "id,concept\nx,ARRIVE").get(AjaxResult.CODE_TAG));
        assertEquals(200, controller(9L).table(null, null).get(AjaxResult.CODE_TAG));
    }
}
