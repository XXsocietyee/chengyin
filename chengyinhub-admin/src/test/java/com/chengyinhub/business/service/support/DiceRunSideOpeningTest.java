package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** 支线的排序题:发下去的题和答案是哪一种没有关系。 */
class DiceRunSideOpeningTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String[] ANSWERS = {"a,b,c", "a,c,b", "b,a,c", "b,c,a", "c,a,b", "c,b,a"};

    @Test
    void theOpeningIsTheSameWhateverTheAnswer() throws Exception {
        assertEquals(1, shown("末班船").size());
        String one = shown("末班船").iterator().next();
        assertTrue(JSON.readTree(one).path("config").path("hasWord").asBoolean());
        for (String no : new String[]{"末", "班", "船", "answerOrder", "peek", "\"first\""}) assertFalse(one.contains(no), no);
    }

    @Test
    void withoutAWordNothingIsAdded() throws Exception {
        for (String none : new String[]{null, "  ", "一二三四五六七"}) {
            assertEquals(1, shown(none).size());
            assertFalse(shown(none).iterator().next().contains("hasWord"), String.valueOf(none));
        }
    }

    private static Set<String> shown(String word) throws Exception {
        Set<String> out = new HashSet<>();
        for (String answer : ANSWERS) {
            ObjectNode sort = JSON.createObjectNode().put("enabled", true).put("prompt", "排一排");
            for (String id : "a,b,c".split(",")) sort.withArray("items").addObject().put("id", id).put("label", "第" + id);
            for (String id : answer.split(",")) sort.withArray("answerOrder").add(id);
            if (word != null) sort.put("word", word);
            ObjectNode side = JSON.createObjectNode().put("kind", "order").put("kit", "sort");
            side.set("config", sort);
            JsonNode question = DiceRunSide.question(side, JSON.createObjectNode(), 7L);
            out.add(question.toString());
        }
        return out;
    }
}
