package com.chengyinhub.business.dicerun;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.business.service.support.AdvancedGameConfigValidator;
import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;

/** 连线右边多出来的几条(match.extra):没填和以前一样;填了混进右边下发,不说哪条是多的。 */
class MatchExtraTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String MATCH = "{\"enabled\":true,\"prompt\":\"这几样东西，原来各是谁的？\","
            + "\"left\":[{\"id\":\"l1\",\"label\":\"铜钥匙\"},{\"id\":\"l2\",\"label\":\"半张车票\"}],"
            + "\"right\":[{\"id\":\"r1\",\"label\":\"看门的老周\"},{\"id\":\"r2\",\"label\":\"没回来的人\"}],"
            + "\"pairs\":[[\"l1\",\"r1\"],[\"l2\",\"r2\"]]}";

    @Test void withoutExtraTheRightSideIsTheVeryArrayTheAuthorWrote() throws Exception {
        JsonNode match = JSON.readTree(MATCH);
        assertSame(match.get("right"), AdvancedGamePublicProjection.matchRight(match));
        assertEquals(AdvancedGamePublicProjection.displayOrder(match.get("right")), AdvancedGamePublicProjection.matchRightOrder(match));
        ((ObjectNode) match).putArray("extra");
        assertSame(match.get("right"), AdvancedGamePublicProjection.matchRight(match));
    }

    @Test void extraIsMixedIntoTheRightSideWithoutSayingWhichOneItIs() throws Exception {
        ObjectNode match = with("送报的小孩");
        JsonNode before = match.deepCopy();
        TreeSet<String> ids = new TreeSet<>();
        AdvancedGamePublicProjection.matchRightOrder(match)
                .forEach(one -> ids.add(one.path("id").asText()));
        assertEquals(new TreeSet<>(java.util.List.of("r1", "r2", "x0")), ids);
        assertEquals(before, match, "算右边的时候不改作者的配置");

        String sent = JSON.readTree(AdvancedGamePublicProjection.safeConfigJson(root(match).toString())).path("match").toString();
        assertTrue(sent.contains("送报的小孩"));
        assertFalse(sent.contains("extra"));
        assertFalse(sent.contains("pairs"));
    }

    @Test void theExtraItemDoesNotSitOnTheSameRowAtEveryStop() throws Exception {
        TreeSet<Integer> rows = new TreeSet<>();
        for (int i = 0; i < 12; i++) {
            ObjectNode match = with("送报的小孩").put("prompt", "第 " + i + " 站");
            java.util.List<JsonNode> order = AdvancedGamePublicProjection.matchRightOrder(match);
            for (int k = 0; k < order.size(); k++) if ("x0".equals(order.get(k).path("id").asText())) rows.add(k);
        }
        assertTrue(rows.size() > 1, "多出来的那条站站同一行:" + rows);
    }

    @Test void validatorTakesUpToSevenOnTheRightAndKeepsTheOldRule() throws Exception {
        AdvancedGameConfigValidator validator = new AdvancedGameConfigValidator();
        validator.validateAndNormalize(root(JSON.readTree(MATCH)).toString());
        validator.validateAndNormalize(root(with("一", "二", "三", "四", "五")).toString());
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateAndNormalize(root(with("一", "二", "三", "四", "五", "六")).toString()));
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(root(with("")).toString()));

        ObjectNode same = with("送报的小孩");
        ((ObjectNode) same.path("extra").get(0)).put("id", "r1");
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(root(same).toString()));

        ObjectNode uneven = (ObjectNode) JSON.readTree(MATCH);
        uneven.withArray("right").addObject().put("id", "r3").put("label", "送报的小孩");
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndNormalize(root(uneven).toString()),
                "多出来的只能写在 extra 里,左右条数相同的老规矩不变");
    }

    private static ObjectNode with(String... labels) throws Exception {
        ObjectNode match = (ObjectNode) JSON.readTree(MATCH);
        for (int i = 0; i < labels.length; i++) match.withArray("extra").addObject().put("id", "x" + i).put("label", labels[i]);
        return match;
    }

    private static ObjectNode root(JsonNode match) {
        ObjectNode root = JSON.createObjectNode().put("schemaVersion", 1);
        root.set("match", match);
        return root;
    }
}
