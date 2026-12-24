package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashMap;
import java.util.Map;
import com.chengyinhub.business.domain.PlayPresenceScope;
import org.junit.jupiter.api.Test;

/** 规则 8(personRef)与规则 11(不认识的游戏不建名单)的语法部分。 */
class PlayPresenceScopeAndRefTest
{
    private static Map<String, Object> scope(Object kind, Object id, Object city)
    {
        Map<String, Object> map = new HashMap<>();
        map.put("kind", kind);
        map.put("id", id);
        if (city != null)
        {
            map.put("city", city);
        }
        return map;
    }

    @Test
    void parsesTheThreeKinds()
    {
        assertEquals("TOPIC:12", PlayPresenceScope.parse(scope("TOPIC", 12, null)).listKey());
        assertEquals("EVENT:7", PlayPresenceScope.parse(scope("EVENT", "7", null)).listKey());
        assertEquals("CITY_GAME:mist", PlayPresenceScope.parse(scope("CITY_GAME", "mist", null)).listKey());
        PlayPresenceScope city = PlayPresenceScope.parse(scope("CITY_GAME", "monopoly", "310000"));
        assertEquals("CITY_GAME:monopoly:310000", city.listKey());
        assertEquals("CITY_GAME:monopoly", city.gameKey(), "回答按游戏记,不分城市");
    }

    @Test
    void rule11_unknownKindIdOrCityIsRejectedNotTurnedIntoANewList()
    {
        assertNull(PlayPresenceScope.parse(scope("SECRET", 1, null)));
        assertNull(PlayPresenceScope.parse(scope("topic", 1, null)));
        assertNull(PlayPresenceScope.parse(scope("CITY_GAME", "my-own-game", null)));
        assertNull(PlayPresenceScope.parse(scope("CITY_GAME", "mist", "anything")));
        assertNull(PlayPresenceScope.parse(scope("CITY_GAME", "mist", "310001")), "只认地级代码");
        assertNull(PlayPresenceScope.parse(scope("TOPIC", "abc", null)));
        assertNull(PlayPresenceScope.parse(scope("TOPIC", 0, null)));
        assertNull(PlayPresenceScope.parse(scope("TOPIC", -3, null)));
        assertNull(PlayPresenceScope.parse(scope("TOPIC", 5, "310000")), "TOPIC 不分城市");
        assertNull(PlayPresenceScope.parse(scope("EVENT", "1; drop", null)));
        assertNull(PlayPresenceScope.parse("TOPIC:1"));
        assertNull(PlayPresenceScope.parse(null));
        assertNull(PlayPresenceScope.parse(scope(null, 1, null)));
    }

    @Test
    void rule11_idOutOfLongRangeOrWithAFractionIsA400NotA500()
    {
        // 19 位但超出 long:以前 Long.valueOf 抛异常 → 500
        assertNull(PlayPresenceScope.parse(scope("TOPIC", "9999999999999999999", null)));
        assertNull(PlayPresenceScope.parse(scope("EVENT", new java.math.BigInteger("9999999999999999999"), null)));
        assertNull(PlayPresenceScope.parse(scope("TOPIC", "9223372036854775808", null)));
        assertEquals(Long.MAX_VALUE, PlayPresenceScope.parse(scope("TOPIC", "9223372036854775807", null)).numericId());
        assertEquals(Long.MAX_VALUE, PlayPresenceScope.parse(scope("TOPIC", Long.MAX_VALUE, null)).numericId());
        // JSON 小数:以前 1.5 被读成 topic 1
        assertNull(PlayPresenceScope.parse(scope("TOPIC", 1.5d, null)));
        assertNull(PlayPresenceScope.parse(scope("TOPIC", 1.0d, null)));
        assertNull(PlayPresenceScope.parse(scope("EVENT", new java.math.BigDecimal("12.0"), null)));
        assertNull(PlayPresenceScope.parse(scope("TOPIC", "1.5", null)));
        assertNull(PlayPresenceScope.parse(scope("TOPIC", true, null)));
        assertEquals(12L, PlayPresenceScope.parse(scope("TOPIC", 12, null)).numericId());
        assertEquals(12L, PlayPresenceScope.parse(scope("TOPIC", " 12 ", null)).numericId());
        assertNull(PlayPresenceScope.parse(scope("CITY_GAME", "mist", null)).numericId());
    }

    @Test
    void controllerAnswers400ForAnOverflowingOrFractionalIdRealJson() throws Exception
    {
        com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
        for (String body : new String[] {
                "{\"scope\":{\"kind\":\"TOPIC\",\"id\":9999999999999999999}}",
                "{\"scope\":{\"kind\":\"TOPIC\",\"id\":1.5}}",
                "{\"scope\":{\"kind\":\"EVENT\",\"id\":\"99999999999999999999\"}}"})
        {
            Map<?, ?> parsed = json.readValue(body, Map.class);
            assertNull(PlayPresenceScope.parse(parsed.get("scope")), body);
        }
    }

    @Test
    void rule8_personRefIsViewerScopeAndWindowBound()
    {
        PlayPresenceRefCodec codec = new PlayPresenceRefCodec("unit-test-secret-not-a-real-one");
        long w = PlayPresenceRefCodec.window(1_766_400_000_000L);
        String ref = codec.ref(1, 42, "TOPIC:9", w);
        assertTrue(ref.startsWith("pr1."));
        assertFalse(ref.contains("42"), "不能从 personRef 读出 member id");
        assertEquals(ref, codec.ref(1, 42, "TOPIC:9", w), "同一窗口内稳定");
        assertNotEquals(ref, codec.ref(2, 42, "TOPIC:9", w), "两个观看者之间对不上");
        assertNotEquals(ref, codec.ref(1, 42, "TOPIC:10", w), "只在这个游戏有效");
        assertNotEquals(ref, codec.ref(1, 42, "TOPIC:9", w + 1), "换窗口就换");
        assertTrue(codec.matches(ref, 1, 42, "TOPIC:9", w));
        assertFalse(codec.matches(ref, 2, 42, "TOPIC:9", w));
        assertFalse(codec.matches(null, 1, 42, "TOPIC:9", w));
        assertNotEquals(ref, new PlayPresenceRefCodec("another-secret").ref(1, 42, "TOPIC:9", w));
        assertEquals(600_000L, PlayPresenceRefCodec.WINDOW_MS);
        assertNotNull(codec.orderKey(1, 42, "TOPIC:9"));
        assertEquals(codec.orderKey(1, 42, "TOPIC:9"), codec.orderKey(1, 42, "TOPIC:9"));
        assertNotEquals(codec.orderKey(1, 42, "TOPIC:9"), codec.orderKey(2, 42, "TOPIC:9"));
    }
}
