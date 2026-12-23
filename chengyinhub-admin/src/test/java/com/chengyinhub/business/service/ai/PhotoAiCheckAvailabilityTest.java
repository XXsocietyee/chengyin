package com.chengyinhub.business.service.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 每一条规则一行:开关、供应商(客户端 + key)、路线冻结国家;供应商此刻不回话不算「不跑」。 */
public class PhotoAiCheckAvailabilityTest {
    private final ObjectMapper json = new ObjectMapper();

    public static VisionModelConfig config(boolean enabled, String key) {
        VisionModelConfig config = new VisionModelConfig();
        ReflectionTestUtils.setField(config, "enabled", enabled);
        ReflectionTestUtils.setField(config, "apiKey", key);
        ReflectionTestUtils.setField(config, "model", "unit-vision");
        ReflectionTestUtils.setField(config, "timeoutMs", 1000);
        return config;
    }

    /** 开关开、有客户端、有 key 的判定;客户端是 mock,判定从不调用它。 */
    static PhotoAiCheckAvailability on(LlmClient client) {
        return new PhotoAiCheckAvailability(config(true, "unit-key"), client);
    }

    @Test void runsWhenSwitchOnProviderConfiguredAndRouteNotUs() {
        LlmClient client = mock(LlmClient.class);
        PhotoAiCheckAvailability rule = on(client);
        assertTrue(rule.runsFor("CN"));
        assertTrue(rule.runsFor("JP"));
        verifyNoInteractions(client);
    }

    @Test void switchOffMeansNoCheck() {
        assertFalse(new PhotoAiCheckAvailability(config(false, "unit-key"), mock(LlmClient.class)).runsFor("CN"));
        assertFalse(new PhotoAiCheckAvailability(config(false, "unit-key"), mock(LlmClient.class)).runsFor(null));
    }

    @Test void noClientMeansNoCheck() {
        assertFalse(new PhotoAiCheckAvailability(config(true, "unit-key"), null).runsFor("CN"));
    }

    @Test void noKeyMeansNoCheck() {
        assertFalse(new PhotoAiCheckAvailability(config(true, null), mock(LlmClient.class)).runsFor("CN"));
        assertFalse(new PhotoAiCheckAvailability(config(true, ""), mock(LlmClient.class)).runsFor("CN"));
        assertFalse(new PhotoAiCheckAvailability(config(true, "   "), mock(LlmClient.class)).runsFor("CN"));
    }

    @Test void missingConfigMeansNoCheck() {
        assertFalse(new PhotoAiCheckAvailability(null, mock(LlmClient.class)).runsFor("CN"));
    }

    @Test void usRouteMeansNoCheckEvenWithAiOn() {
        PhotoAiCheckAvailability rule = on(mock(LlmClient.class));
        assertFalse(rule.runsFor("US"));
        assertFalse(rule.runsFor(" us "));
    }

    @Test void unknownCountryIsNotUs() {
        PhotoAiCheckAvailability rule = on(mock(LlmClient.class));
        assertTrue(rule.runsFor(null));
        assertTrue(rule.runsFor(""));
        assertTrue(rule.runsFor("  "));
    }

    /** 配好了但此刻不回话:判定只看本地配置,不探测供应商,所以仍是「会跑」(之后照旧降级并要同意)。 */
    @Test void failingProviderIsNotTreatedAsOff() {
        LlmClient failing = mock(LlmClient.class);
        when(failing.chatVision(anyString(), anyString(), anyString())).thenThrow(new AiProviderNotSentException());
        assertTrue(on(failing).runsFor("CN"));
        OpenAiCompatibleLlmClient unreachable = new OpenAiCompatibleLlmClient("vision", "https://vision.invalid/v1",
                "unit-key", "unit-vision", true, 1000);
        assertTrue(new PhotoAiCheckAvailability(config(true, "unit-key"), unreachable).runsFor("CN"));
        verifyNoInteractions(failing);
    }

    @Test void countryIsReadOnlyFromFrozenContentGeography() throws Exception {
        ObjectNode snapshot = (ObjectNode) json.readTree("{\"themeConfig\":{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"us\",\"cityCode\":\"x\"}}}");
        assertEquals("US", PhotoAiCheckAvailability.countryOf(snapshot));
        assertNull(PhotoAiCheckAvailability.countryOf(json.readTree("{\"themeConfig\":{}}")));
        assertNull(PhotoAiCheckAvailability.countryOf(json.readTree("{\"contentGeography\":{\"countryCode\":\"US\"}}")));
        assertNull(PhotoAiCheckAvailability.countryOf(json.readTree("{\"themeConfig\":{\"contentGeography\":{\"countryCode\":1}}}")));
        assertNull(PhotoAiCheckAvailability.countryOf(null));
    }
}
