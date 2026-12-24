package com.chengyinhub.business.util;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** 排序、连线摆出来的先后只看条目:答案换成哪一种,先后都一条不差。 */
class ShownOrderTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void sortingOrderDoesNotDependOnTheAnswer() throws Exception {
        for (int n = 2; n <= 5; n++) {
            ObjectNode root = JSON.createObjectNode();
            ObjectNode sort = root.putObject("sort").put("enabled", true).put("prompt", "排一排");
            ArrayNode items = sort.putArray("items");
            List<String> all = new ArrayList<>();
            for (int i = 1; i <= n; i++) {
                items.addObject().put("id", "item_" + i).put("label", "第" + i);
                all.add("item_" + i);
            }
            List<String> order = ids(AdvancedGamePublicProjection.displayOrder(items));
            for (List<String> answer : everyOrder(all)) {
                ArrayNode to = sort.putArray("answerOrder");
                answer.forEach(to::add);
                assertEquals(order, ids(JSON.readTree(AdvancedGamePublicProjection.safeConfigJson(root.toString())).path("sort").path("items")), n + " 条 " + answer);
            }
        }
    }

    @Test
    void matchingOrderDoesNotDependOnTheAnswer() {
        for (int extra = 0; extra <= 2; extra++) {
            ObjectNode match = JSON.createObjectNode().put("enabled", true).put("prompt", "连起来");
            ArrayNode left = match.putArray("left"), right = match.putArray("right"), more = match.putArray("extra");
            for (int i = 1; i <= 3; i++) {
                left.addObject().put("id", "l" + i).put("label", "左" + i);
                right.addObject().put("id", "r" + i).put("label", "右" + i);
            }
            for (int i = 1; i <= extra; i++) more.addObject().put("id", "x" + i).put("label", "多" + i);
            List<String> before = ids(AdvancedGamePublicProjection.matchRightOrder(match));
            for (List<String> answer : everyOrder(List.of("r1", "r2", "r3"))) {
                ArrayNode pairs = match.putArray("pairs");
                for (int i = 0; i < 3; i++) pairs.addArray().add("l" + (i + 1)).add(answer.get(i));
                assertEquals(before, ids(AdvancedGamePublicProjection.matchRightOrder(match)));
            }
        }
    }

    private static List<List<String>> everyOrder(List<String> of) {
        List<List<String>> out = new ArrayList<>();
        if (of.isEmpty()) out.add(new ArrayList<>());
        for (String one : of) {
            List<String> rest = new ArrayList<>(of);
            rest.remove(one);
            for (List<String> tail : everyOrder(rest)) {
                tail.add(0, one);
                out.add(tail);
            }
        }
        return out;
    }

    private static List<String> ids(Iterable<JsonNode> rows) {
        List<String> out = new ArrayList<>();
        for (JsonNode row : rows) out.add(row.path("id").asText());
        return out;
    }
}
