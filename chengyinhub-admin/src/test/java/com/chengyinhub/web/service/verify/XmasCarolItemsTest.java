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

    @Test
    @SuppressWarnings("unchecked")
    void keyEndingIsTheApprovedChoiceAndAShortEnding() {
        Map<String, Object> end = XmasCarolItems.keyEnding();
        assertEquals("库房里的圣诞", end.get("title"));
        assertEquals(List.of("用库房钥匙打开库房的门", "不进去，往书记员家走"), end.get("opts"));
        List<String> lines = (List<String>) end.get("lines");
        assertTrue(lines.size() >= 3 && lines.size() <= 5, "3–5 段");
        assertTrue(lines.get(0).startsWith("门开了。"));
        assertTrue(lines.get(lines.size() - 1).endsWith("圣诞快乐。"));
        for (String t : lines) assertFalse(t.contains("弗雷德") || t.contains("斯克鲁奇"), t);
        assertThrows(UnsupportedOperationException.class, () -> end.put("title", "x"));
    }
}
