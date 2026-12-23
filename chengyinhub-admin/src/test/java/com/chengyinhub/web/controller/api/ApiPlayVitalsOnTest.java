package com.chengyinhub.web.controller.api;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** 故事开局「初始状态」页:只列作者真开了的精力 / 幸运。 */
class ApiPlayVitalsOnTest {

    @Test
    void 初始状态开着_按项给开关() {
        Map<String, Object> on = com.chengyinhub.web.service.play.PlayNodeQueryApplication.vitalsOn(
                "{\"schemaVersion\":1,\"stateEnabled\":true,\"hp\":{\"enabled\":true,\"init\":10,\"max\":10},\"luck\":{\"enabled\":false,\"init\":3,\"max\":3}}");
        assertEquals(Boolean.TRUE, on.get("hp"));
        assertEquals(Boolean.FALSE, on.get("luck"));
    }

    /** 掷骰一局:故事页只看快照里开没开,别的一个字都不带。 */
    @Test
    void 掷骰只说开没开() {
        String on = "{\"journeyRules\":{\"schemaVersion\":1,\"diceRun\":{\"enabled\":true,\"clue\":\"伞柄刻着名字\"}}}";
        assertEquals(Map.of("enabled", true, "v", 1), com.chengyinhub.web.service.play.PlayNodeQueryApplication.diceRun(on));
        assertNull(com.chengyinhub.web.service.play.PlayNodeQueryApplication.diceRun("{\"journeyRules\":{\"schemaVersion\":1}}"));
        assertNull(com.chengyinhub.web.service.play.PlayNodeQueryApplication.diceRun("{}"));
    }

    @Test
    void 没开初始状态_或没配_或读不出_一律不给() {
        assertNull(com.chengyinhub.web.service.play.PlayNodeQueryApplication.vitalsOn(
                "{\"schemaVersion\":1,\"stateEnabled\":false,\"hp\":{\"enabled\":true,\"init\":10,\"max\":10}}"));
        assertNull(com.chengyinhub.web.service.play.PlayNodeQueryApplication.vitalsOn(null));
        assertNull(com.chengyinhub.web.service.play.PlayNodeQueryApplication.vitalsOn("{坏的"));
    }
}
