package com.chengyinhub.web.controller.api;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L24 c8 P1-6:召回订阅模板 ID 只在后端已配置时随 /api/config/features 下发,与发送端同一个配置值。 */
class SubscribeTemplateFeatureTest {

    @Test
    void emptyOrMalformedTemplateIsNotSent() {
        ApiConfigController c = new ApiConfigController();
        c.roamRecallEnabled = true;
        c.tplRoamRecall = "";
        assertTrue(c.subscribeTemplates().isEmpty());
        c.tplRoamRecall = null;
        assertTrue(c.subscribeTemplates().isEmpty());
        c.tplRoamRecall = "bad id with spaces";
        assertTrue(c.subscribeTemplates().isEmpty());
    }

    @Test
    void configuredTemplateIsSentAsIs() {
        ApiConfigController c = new ApiConfigController();
        c.roamRecallEnabled = true;
        c.tplRoamRecall = " AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abc ";
        assertEquals("AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abc", c.subscribeTemplates().get("roamRecall"));
    }

    /** r17 R3B 4:模板配了、召回任务关着 ⇒ 不下发;否则小程序承诺「明天提醒你」却永远不发。 */
    @Test
    void configuredTemplateIsNotSentWhileTheRecallFeatureIsOff() throws Exception {
        ApiConfigController c = new ApiConfigController();
        c.tplRoamRecall = "AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abc";
        assertTrue(c.subscribeTemplates().isEmpty(), "缺省就是关");
        // 与发送端 RoamRecallService 读同一个配置键,缺省都是 false
        String key = "${feature.roamRecall.enabled:false}";
        assertEquals(key, ApiConfigController.class.getDeclaredField("roamRecallEnabled")
                .getAnnotation(org.springframework.beans.factory.annotation.Value.class).value());
        assertEquals(key, com.chengyinhub.business.service.RoamRecallService.class.getDeclaredField("enabled")
                .getAnnotation(org.springframework.beans.factory.annotation.Value.class).value());
    }
}
