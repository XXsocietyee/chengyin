package com.chengyinhub.web.service.verify;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** 圣诞颂歌六件东西的排程:同一局同一张表、五件随机各占一段、钥匙固定不进随机表。 */
class XmasCarolItemsTest {
    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> picks(Map<String, Object> plan) { return (List<Map<String, Object>>) plan.get("picks"); }

    @Test
    void sameRunAndPlayerGivesSamePlan() {
        assertEquals(XmasCarolItems.plan(4242L, 7001L).toString(), XmasCarolItems.plan(4242L, 7001L).toString());
        assertNotEquals(XmasCarolItems.plan(4242L, 7001L).toString(), XmasCarolItems.plan(4242L, 7002L).toString());
    }

    @Test
    void fiveRandomItemsOnePerWindowKeyFixed() {
        for (long run = 1; run < 400; run++) {
            Map<String, Object> plan = XmasCarolItems.plan(run, 9000 + run % 7);
            List<Map<String, Object>> picks = picks(plan);
            assertEquals(5, picks.size());
            assertEquals(XmasCarolItems.KEY_WALK_M, plan.get("keyWalkM"));
            Set<String> ids = new HashSet<>();
            for (int w = 0; w < picks.size(); w++) {
                Map<String, Object> p = picks.get(w);
                double at = ((Number) p.get("p")).doubleValue();
                assertTrue(at >= (w + 0.1) / 5 - 1e-9 && at <= (w + 0.9) / 5 + 1e-9, "run " + run + " window " + w + " p=" + at);
                assertTrue("walk".equals(p.get("mode")) || "read".equals(p.get("mode")));
                ids.add((String) p.get("id"));
            }
            assertEquals(Set.of("tile", "scarf", "candle", "shilling", "crutch"), ids);
        }
    }

    @Test
    void catalogHasSixItemsAndOnlyKeyIsKey() {
        assertEquals(6, XmasCarolItems.ITEMS.size());
        assertEquals(1, XmasCarolItems.ITEMS.stream().filter(i -> "key".equals(i.kind)).count());
        assertEquals("也许能打开什么", XmasCarolItems.find("key").hint);
        assertNull(XmasCarolItems.find("nope"));
    }
}
