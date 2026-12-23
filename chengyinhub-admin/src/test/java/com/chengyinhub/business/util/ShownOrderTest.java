package com.chengyinhub.business.util;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.TreeSet;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

/** 打乱以后不能碰巧就是答案;本来不一样的,先后和以前一条不差。 */
class ShownOrderTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void sortingNeverOpensOnTheAnswer() {
        for (int n = 2; n <= 8; n++) {
            ObjectNode sort = JSON.createObjectNode();
            ArrayNode items = sort.putArray("items");
            for (int i = 1; i <= n; i++) items.addObject().put("id", "item_" + i);
            List<String> before = ids(AdvancedGamePublicProjection.displayOrder(items));
            before.forEach(sort.putArray("answerOrder")::add);
            List<String> after = ids(AdvancedGamePublicProjection.sortOrder(sort));
            assertNotEquals(before, after, n + " 条");
            assertEquals(new TreeSet<>(before), new TreeSet<>(after));
            assertEquals(n, after.size());

            List<String> other = new ArrayList<>(before);
            Collections.swap(other, 0, 1);
            other.forEach(sort.putArray("answerOrder")::add);
            assertEquals(before, ids(AdvancedGamePublicProjection.sortOrder(sort)), "本来不一样的不动");
        }
    }

    @Test
    void matchingNeverOpensWithEveryPairFacing() {
        for (int extra = 0; extra <= 2; extra++) {
            ObjectNode match = JSON.createObjectNode().put("enabled", true).put("prompt", "连起来");
            ArrayNode left = match.putArray("left"), right = match.putArray("right"), more = match.putArray("extra");
            for (int i = 1; i <= 3; i++) {
                left.addObject().put("id", "l" + i).put("label", "左" + i);
                right.addObject().put("id", "r" + i).put("label", "右" + i);
            }
            for (int i = 1; i <= extra; i++) more.addObject().put("id", "x" + i).put("label", "多" + i);
            List<String> before = ids(AdvancedGamePublicProjection.matchRightOrder(match));
            ArrayNode pairs = match.putArray("pairs");
            for (int i = 0; i < 3; i++) pairs.addArray().add("l" + (i + 1)).add(before.get(i));
            List<String> after = ids(AdvancedGamePublicProjection.matchRightOrder(match));
            for (int i = 0; i < 3; i++) assertNotEquals(before.get(i), after.get(i));

            match.putArray("pairs").addArray().add("l1").add(before.get(1));
            assertEquals(before, ids(AdvancedGamePublicProjection.matchRightOrder(match)), "本来不一样的不动");
        }
    }

    private static List<String> ids(List<JsonNode> rows) {
        List<String> out = new ArrayList<>();
        for (JsonNode row : rows) out.add(row.path("id").asText());
        return out;
    }
}
