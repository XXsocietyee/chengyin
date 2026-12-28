package com.chengyinhub.business.util;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** 只用生成的编号核对开局、重进和公开字段。 */
class QuestionOpeningOrderTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static void row(ArrayNode rows, String id) {
        rows.addObject().put("id", id).put("label", id);
    }

    @Test
    void matchingUsesIdsAndRetainsEveryExtra() throws Exception {
        for (int n = 2; n <= 6; n++) {
            for (int total = n; total <= 7; total++) {
                ObjectNode root = JSON.createObjectNode().put("schemaVersion", 1);
                ObjectNode match = root.putObject("match").put("enabled", true);
                ArrayNode left = match.putArray("left"), right = match.putArray("right");
                ArrayNode extra = match.putArray("extra"), pairs = match.putArray("pairs");
                for (int i = 0; i < total; i++) {
                    row(i < n ? right : extra, "r" + i);
                    if (i < n) {
                        row(left, "l" + i);
                        int j = n - 1 - i;
                        pairs.addArray().add("l" + j).add("r" + ((j + 1) % n));
                    }
                }
                String frozen = root.toString();
                for (long seed = 0; seed < 32; seed++) {
                    List<JsonNode> order = AdvancedGamePublicProjection.matchForPlay(match, seed);
                    assertEquals(total, order.size());
                    Set<JsonNode> expected = new HashSet<>();
                    right.forEach(expected::add);
                    extra.forEach(expected::add);
                    assertEquals(expected, new HashSet<>(order));
                    for (int i = 0; i < n; i++) {
                        assertNotEquals("r" + ((i + 1) % n), order.get(i).path("id").asText());
                    }
                    JsonNode shown = JSON.readTree(AdvancedGamePublicProjection.safeConfigJson(frozen, false, seed));
                    assertEquals(JSON.valueToTree(order), shown.path("match").path("right"));
                    assertNull(shown.findValue("pairs"));
                    assertNull(shown.findValue("extra"));
                }
                assertEquals(frozen, root.toString());
                assertEquals(AdvancedGamePublicProjection.matchRightOrder(match),
                        AdvancedGamePublicProjection.matchForPlay(match, null));
            }
        }
    }

    @Test
    void sortDistanceAndMoves() throws Exception {
        for (int n = 2; n <= 8; n++) {
            ObjectNode root = JSON.createObjectNode().put("schemaVersion", 1);
            ObjectNode sort = root.putObject("sort").put("enabled", true);
            ArrayNode items = sort.putArray("items"), order = sort.putArray("answerOrder");
            for (int i = 0; i < n; i++) {
                row(items, Integer.toString((i + 1) % n));
                order.add(Integer.toString(i));
            }
            String frozen = root.toString();
            for (long seed = 0; seed < 32; seed++) {
                List<JsonNode> rows = AdvancedGamePublicProjection.sortForPlay(sort, seed);
                List<Integer> ids = rows.stream().map(row -> Integer.parseInt(row.path("id").asText())).toList();
                assertEquals(n, ids.size());
                assertEquals(n, new HashSet<>(ids).size());
                int distance = 0;
                for (int i = 0; i < n; i++) distance += Math.abs(ids.get(i) - i);
                assertEquals(n * n / 2, distance);
                // 若能一步排好，去掉被拖动的一项，余项应已递增。
                if (n > 2) for (int skip = 0; skip < n; skip++) {
                    int previous = -1;
                    boolean increasing = true;
                    for (int i = 0; i < n; i++) if (i != skip) {
                        if (ids.get(i) < previous) increasing = false;
                        previous = ids.get(i);
                    }
                    assertFalse(increasing);
                }
                JsonNode shown = JSON.readTree(AdvancedGamePublicProjection.safeConfigJson(frozen, false, seed));
                assertEquals(JSON.valueToTree(rows), shown.path("sort").path("items"));
                assertNull(shown.findValue("answerOrder"));
                assertNull(shown.findValue("questionOpeningSeed"));
            }
            assertEquals(frozen, root.toString());
            assertEquals(AdvancedGamePublicProjection.displayOrder(items),
                    AdvancedGamePublicProjection.sortForPlay(sort, null));
        }
    }

    @Test
    void retryRetainsTheOriginalSeedIncludingUnversionedGames() throws Exception {
        ObjectNode start = JSON.createObjectNode(), retry = JSON.createObjectNode();
        AdvancedGamePublicProjection.startOpening(start, null);
        assertNotNull(AdvancedGamePublicProjection.openingSeed(start));
        AdvancedGamePublicProjection.startOpening(retry, JSON.readTree(start.toString()));
        assertEquals(AdvancedGamePublicProjection.openingSeed(start), AdvancedGamePublicProjection.openingSeed(retry));
        ObjectNode legacy = JSON.createObjectNode();
        AdvancedGamePublicProjection.startOpening(legacy, JSON.createObjectNode());
        assertNull(AdvancedGamePublicProjection.openingSeed(legacy));
    }
}
