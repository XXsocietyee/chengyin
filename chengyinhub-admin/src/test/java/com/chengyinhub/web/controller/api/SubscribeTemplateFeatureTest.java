package com.chengyinhub.web.controller.api;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** r17-L24 c8 P1-6:召回订阅模板 ID 只在后端已配置时随 /api/config/features 下发,与发送端同一个配置值。 */
class SubscribeTemplateFeatureTest {

    @Test
    void emptyOrMalformedTemplateIsNotSent() {
        ApiConfigController c = new ApiConfigController();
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
        c.tplRoamRecall = " AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abc ";
        assertEquals("AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abc", c.subscribeTemplates().get("roamRecall"));
    }
}
