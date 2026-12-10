package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.GameRuntimeSession;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 找东西运行期视图 {@code playKit.hiddenObject} 要带作者提示 {@code hint}。
 *
 * <p>小程序 pickPlayKit 读 {@code seg.hint},第三次没点中时在玩法里露出(原型 KIT.hidden tries === 3);
 * 模板投影 {@code AdvancedGamePublicProjection.copyHiddenObject} 一直发 hint,运行期 {@code playKitRuntime} 漏了,
 * 线上这句提示永远出不来(FEEDBACK 1210 · HARNESS-FIXTURES-AUDIT-1210 「hidden hint」)。
 * 坐标仍然一个都不发。
 */
class PlayKitHiddenHintRuntimeTest {

    private final ObjectMapper om = new ObjectMapper();

    @SuppressWarnings("unchecked")
    private Map<String, Object> hidden(String configJson) throws Exception {
        AdvancedGameRuntimeServiceImpl service = new AdvancedGameRuntimeServiceImpl();
        JsonNode config = om.readTree(configJson);
        ObjectNode state = om.createObjectNode();
        Map<String, Object> kit = ReflectionTestUtils.invokeMethod(service, "playKitRuntime",
                config, state, new GameRuntimeSession(), 7L);
        assertNotNull(kit);
        Map<String, Object> value = (Map<String, Object>) kit.get("hiddenObject");
        assertNotNull(value, "开了找东西就有 hiddenObject 段");
        return value;
    }

    @Test
    void 作者写了提示_运行期视图带hint_坐标照旧不发() throws Exception {
        Map<String, Object> v = hidden("{\"hiddenObject\":{\"enabled\":true,\"title\":\"找到藏起来的猫\","
                + "\"hint\":\"看看窗台底下\",\"imageUrl\":\"https://x/a.jpg\",\"maxTries\":5,"
                + "\"hotspots\":[{\"id\":\"t0\",\"label\":\"猫\",\"x\":0.4,\"y\":0.6,\"r\":0.08}]}}");
        assertEquals("看看窗台底下", v.get("hint"));
        assertEquals("找到藏起来的猫", v.get("title"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> targets = (List<Map<String, Object>>) v.get("targets");
        assertEquals(1, targets.size());
        assertFalse(targets.get(0).containsKey("x"), "坐标不下发");
        assertFalse(targets.get(0).containsKey("y"));
        assertFalse(targets.get(0).containsKey("r"));
    }

    @Test
    void 没写提示_不发空hint() throws Exception {
        Map<String, Object> v = hidden("{\"hiddenObject\":{\"enabled\":true,\"title\":\"找\","
                + "\"hotspots\":[{\"id\":\"t0\",\"label\":\"猫\",\"x\":0.1,\"y\":0.1,\"r\":0.1}]}}");
        assertFalse(v.containsKey("hint"));
        assertTrue(v.containsKey("targets"));
    }
}
