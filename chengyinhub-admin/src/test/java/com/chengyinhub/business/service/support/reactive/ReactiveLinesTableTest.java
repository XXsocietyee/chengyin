package com.chengyinhub.business.service.support.reactive;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** L13 作者端台词表:CSV 往返逐字节、短语语法、行号报错、表格投影与发布门同一套检查。 */
class ReactiveLinesTableTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void csvRoundTripIsExactForBothGoldenTopics() throws Exception {
        for (String name : new String[] { "topic-old-street.json", "topic-night-market.json" }) {
            JsonNode reactive = ReactiveLineEngineTest.fixture(name).path("reactive");
            String csv = ReactiveLinesTable.toCsv(reactive);
            assertTrue(csv.startsWith("\uFEFFid,concept,channel"), csv);
            assertEquals(reactive.toString(), ReactiveLinesTable.fromCsv(csv).toString(), name);
        }
    }

    @Test
    void phraseSyntax() {
        assertEquals("[{\"op\":\"GTE\",\"var\":\"event.mistakes\",\"value\":2},{\"op\":\"HAS_TAG\",\"value\":\"tag.met_li\"},"
                + "{\"op\":\"NOT\",\"condition\":{\"op\":\"HAS_TAG\",\"value\":\"member.first\"}},"
                + "{\"op\":\"ENV_IN\",\"key\":\"weather\",\"values\":[\"rain\",\"snow\"]},{\"op\":\"NODE_COMPLETED\",\"nodeId\":501}]",
                ReactiveLinesTable.parseConditions("event.mistakes>=2 & has tag.met_li & not has member.first & env weather=rain|snow & done 501").toString());
        assertEquals("[{\"op\":\"INC\",\"var\":\"counter.help\",\"value\":1},{\"op\":\"SET\",\"var\":\"relation.li\",\"value\":-1},{\"op\":\"ADD_TAG\",\"value\":\"tag.heard\"}]",
                ReactiveLinesTable.parseEffects("counter.help+=1; relation.li=-1; tag tag.heard").toString());
        String nested = "[{\"op\":\"OR\",\"conditions\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.a\"},{\"op\":\"HAS_TAG\",\"value\":\"tag.b\"}]}]";
        assertEquals(nested, ReactiveLinesTable.parseConditions(ReactiveLinesTable.formatConditions(readTree(nested))).toString());
        assertThrows(IllegalArgumentException.class, () -> ReactiveLinesTable.parseConditions("event.mistakes ~ 2"));
        assertThrows(IllegalArgumentException.class, () -> ReactiveLinesTable.parseConditions("event.mistakes >= many"));
    }

    @Test
    void importErrorsCarryRowNumbers() {
        IllegalArgumentException missingId = assertThrows(IllegalArgumentException.class,
                () -> ReactiveLinesTable.fromCsv("id,concept,channel,text\n,ARRIVE,npc,hi"));
        assertTrue(missingId.getMessage().contains("第 2 行"), missingId.getMessage());
        IllegalArgumentException badPhrase = assertThrows(IllegalArgumentException.class,
                () -> ReactiveLinesTable.fromCsv("id,concept,channel,conditions,text\nx,ARRIVE,npc,what is this,hi"));
        assertTrue(badPhrase.getMessage().contains("第 2 行") && badPhrase.getMessage().contains("看不懂的条件"), badPhrase.getMessage());
        assertTrue(assertThrows(IllegalArgumentException.class, () -> ReactiveLinesTable.fromCsv("id,concept\nx,ARRIVE"))
                .getMessage().contains("缺少列"));
    }

    @Test
    void quotesCommasNewlinesAndAutoLineIds() {
        JsonNode reactive = ReactiveLinesTable.fromCsv("id,concept,channel,text\r\nq,ARRIVE,npc,\"他说:\"\"到了,\n歇会儿\"\"\"\r\nq,ARRIVE,npc,第二句\r\n");
        assertEquals("他说:\"到了,\n歇会儿\"", reactive.path("rules").get(0).path("lines").get(0).path("text").asText());
        assertEquals("b", reactive.path("rules").get(0).path("lines").get(1).path("id").asText());
        assertEquals(reactive.toString(), ReactiveLinesTable.fromCsv(ReactiveLinesTable.toCsv(reactive)).toString());
    }

    @Test
    @SuppressWarnings("unchecked")
    void viewUsesThePublishGateLintAndSaveGate() throws Exception {
        Map<String, Object> ok = ReactiveLinesTable.view(ReactiveLineEngineTest.fixture("topic-old-street.json").path("reactive"));
        assertEquals(0, ok.get("errors"));
        assertEquals("", ok.get("shapeError"));
        List<Map<String, Object>> rows = (List<Map<String, Object>>) ok.get("rows");
        assertEquals(7, rows.size());
        assertEquals("答错 · 答错回复 · 兜底", rows.get(0).get("slot"));
        assertEquals(1, rows.get(1).get("more"));

        Map<String, Object> bad = ReactiveLinesTable.view(readTree("{\"version\":1,\"rules\":[{\"id\":\"q\",\"concept\":\"ARRIVE\",\"channel\":\"npc\","
                + "\"criteria\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.x\"}],\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]},"
                + "{\"id\":\"z\",\"concept\":\"NOPE\",\"channel\":\"npc\",\"lines\":[{\"id\":\"a\",\"text\":\"hi\"}]}]}"));
        assertTrue(((String) bad.get("shapeError")).contains("不支持的触发点"));
        assertTrue((Integer) bad.get("errors") >= 1);
        assertEquals("", ((List<Map<String, Object>>) bad.get("rows")).get(0).get("flag"));

        Map<String, Object> empty = ReactiveLinesTable.view(null);
        assertEquals(0, ((List<?>) empty.get("rows")).size());
    }

    private static JsonNode readTree(String s) {
        try { return JSON.readTree(s); } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
