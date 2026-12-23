package com.chengyinhub.business.service.support;

import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** 排序开场:只给最上面那一条自己那一截大字的轮廓。 */
class WordStripTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int HIGH = 92;

    @Test
    void noWordNoStrip() throws Exception {
        assertNull(first(null, "a", "b", "c", "d"));
        assertNull(first("  ", "a", "b", "c", "d"));
        assertNull(first("一二三四五六七", "a", "b", "c", "d"), "太长的老内容不能让整屏打不开");
        assertNull(first("灯\uD840\uDC00", "a", "b", "c", "d"), "有字没有轮廓就不给");
    }

    @Test
    void theFourPiecesMakeTheWholeWord() throws Exception {
        for (String face : new String[]{"kai", "song", "line"}) {
            double top = 9, bottom = -9, left = 1000, right = 0;
            for (int place = 0; place < 4; place++) {
                for (JsonNode ring : at("等她来", place).path(face)) {
                    assertEquals(0, ring.size() % 2);
                    for (int i = 0; i < ring.size(); i += 2) {
                        int x = ring.get(i).asInt(), y = ring.get(i + 1).asInt();
                        assertTrue(x >= 0 && x <= 1000 && y >= -40 && y <= 1040, "只给这一截");
                        left = Math.min(left, x);
                        right = Math.max(right, x);
                        top = Math.min(top, place + y / 1000.0);
                        bottom = Math.max(bottom, place + y / 1000.0);
                    }
                }
            }
            assertTrue(top > 0 && top < .4 && bottom > 3.6 && bottom < 4, "拼起来占满四条,四周留边");
            assertEquals(1000, left + right, 60, "左右居中");
        }
    }

    @Test
    void theStripFollowsTheAnswerNotTheScreen() throws Exception {
        assertNotEquals(at("回家", 0), at("回家", 1));
        assertNotEquals(at("回家", 1), at("回家", 2));
        assertEquals(at("回家", 2), at("回家", 2));
    }

    /** 「回」里面的口是空心框套空心框:外框两道、里框两道。 */
    @Test
    void holesWindTheOtherWay() throws Exception {
        JsonNode rings = at("回家", 1).path("line");
        StringBuilder seen = new StringBuilder();
        for (int x = 0; x <= 1000; x += 2) {
            char now = winding(rings, x + .5, 500.5) != 0 ? '1' : '0';
            if (seen.length() == 0 || seen.charAt(seen.length() - 1) != now) seen.append(now);
        }
        assertEquals("010101010", seen.toString());
    }

    @Test
    void englishLiesDownInOneLine() throws Exception {
        double top = 9, bottom = -9;
        for (int place = 0; place < 4; place++) {
            for (JsonNode ring : at("SLOW", place).path("kai")) for (int i = 1; i < ring.size(); i += 2) {
                top = Math.min(top, place + ring.get(i).asInt() / 1000.0);
                bottom = Math.max(bottom, place + ring.get(i).asInt() / 1000.0);
            }
        }
        assertEquals(8.0 / HIGH, top, .01);
        assertEquals(4 - 8.0 / HIGH, bottom, .01);
    }

    @Test
    void neitherTheWordNorThePlaceIsSaid() throws Exception {
        ObjectNode strip = at("等她来", 2);
        List<String> faces = new ArrayList<>();
        strip.fieldNames().forEachRemaining(faces::add);
        assertEquals(List.of("kai", "song", "line"), faces);
        assertFalse(strip.toString().matches(".*[等她来].*"));
    }

    @Test
    void theSideQuestionHasItToo() throws Exception {
        ObjectNode side = JSON.createObjectNode().put("kind", "order").put("kit", "sort");
        side.set("config", sort("灯", "a", "b", "c", "d"));
        JsonNode shown = DiceRunSide.question(side, JSON.createObjectNode(), 7L).path("config");
        assertTrue(shown.path("first").path("song").size() > 0);
        assertTrue(shown.path("hasWord").asBoolean());
        assertFalse(shown.has("word"));
        assertFalse(shown.has("answerOrder"));
        side.set("config", sort(null, "a", "b", "c", "d"));
        shown = DiceRunSide.question(side, JSON.createObjectNode(), 7L).path("config");
        assertFalse(shown.has("first"));
        assertEquals("false", shown.path("hasWord").toString());
    }

    private static ObjectNode sort(String word, String... order) throws Exception {
        ObjectNode sort = (ObjectNode) JSON.readTree("{'enabled':true,'items':[{'id':'a','label':'甲'},{'id':'b','label':'乙'},{'id':'c','label':'丙'},{'id':'d','label':'丁'}]}".replace('\'', '"'));
        for (String id : order) sort.withArray("answerOrder").add(id);
        if (word != null) sort.put("word", word);
        return sort;
    }

    private static ObjectNode first(String word, String... order) throws Exception {
        ObjectNode sort = sort(word, order);
        return WordStrip.first(sort, AdvancedGamePublicProjection.displayOrder(sort.path("items")));
    }

    /** 最上面那一条的答案在第 place 条时下发的那一截。 */
    private static ObjectNode at(String word, int place) throws Exception {
        ObjectNode sort = sort(word);
        List<JsonNode> shown = AdvancedGamePublicProjection.displayOrder(sort.path("items"));
        int rest = 1;
        for (int i = 0; i < 4; i++) sort.withArray("answerOrder").add(shown.get(i == place ? 0 : rest++).path("id").asText());
        return WordStrip.first(sort, shown);
    }

    private static int winding(JsonNode rings, double x, double y) {
        int n = 0;
        for (JsonNode r : rings) for (int i = 0; i < r.size(); i += 2) {
            int p = i == 0 ? r.size() - 2 : i - 2;
            double x0 = r.get(p).asInt(), y0 = r.get(p + 1).asInt(), x1 = r.get(i).asInt(), y1 = r.get(i + 1).asInt();
            if (y0 <= y == y1 <= y) continue;
            if (x0 + (y - y0) / (y1 - y0) * (x1 - x0) > x) n += y1 > y0 ? 1 : -1;
        }
        return n;
    }
}
