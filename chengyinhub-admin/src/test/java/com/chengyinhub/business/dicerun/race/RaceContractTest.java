package com.chengyinhub.business.dicerun.race;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 合同 3660e7fbb(2026-12-23)新加、产品代码还没有的三样。现在会失败,做好以后应当自己变绿。
 * 单独放一个类:它们红不代表重复提交、同时提交有问题。
 */
class RaceContractTest {
    @Test
    void askingTwiceGivesTheThingOnce() {
        try (RaceWorld world = new RaceWorld()) {
            Phone phone = RaceStage.open(world, "路上能掷").copy();
            // 第 4 站第 1 句带着东西
            world.jdbc.update("update topic_route_session set config_snapshot_json=? where id=?", withAsk(phone.row().getConfigSnapshotJson()), phone.row().getId());
            JsonNode before = phone.state().view();
            Phone.Out first = phone.act("ask", "stop", 4, "i", 0), again = phone.act("ask", "stop", 4, "i", 0);
            assertEquals("", first.code(), "合同第 1 节的 ask 接口还没有");
            assertEquals(before.path("items").size() + 1, first.view().path("items").size());
            assertEquals(first.view(), again.view());
        }
    }

    @Test
    void theSideHintIsFreeAndCountsOnce() {
        try (RaceWorld world = new RaceWorld()) {
            Phone phone = RaceStage.open(world, "选择支线").copy();
            String snapshot = phone.row().getConfigSnapshotJson();
            var root = (com.fasterxml.jackson.databind.node.ObjectNode) RaceWorld.read(snapshot);
            ((com.fasterxml.jackson.databind.node.ObjectNode) rules(root).path("side").path("question")).putArray("hints").add("看登记簿。").add("第三行。");
            save(world, phone, root);
            Phone.Out first = phone.act("hint", "stop", 0, "seq", 0), again = phone.act("hint", "stop", 0, "seq", 0);
            assertEquals("", first.code(), "合同第 1 节:hint 的 stop=0 是支线的提示,还没有");
            assertEquals(1, first.view().path("side").path("hints").size());
            assertEquals(first.view(), again.view());
        }
    }

    @Test
    void everyStopCountsItsOwnMisses() {
        try (RaceWorld world = new RaceWorld()) {
            Phone phone = RaceStage.open(world, "路上能掷").copy();
            String wrong = "{\"order\":[\"o2\",\"o1\",\"o3\"]}";
            phone.act("check", "stop", 4, "seq", 0, "payload", wrong);
            JsonNode view = phone.act("check", "stop", 4, "seq", 0, "payload", wrong).view();
            assertTrue(view.has("misses"), "合同第 2 节的 misses 还没有");
            assertEquals("{\"4\":1}", view.path("misses").toString());
        }
    }

    private static String withAsk(String snapshot) {
        var root = (com.fasterxml.jackson.databind.node.ObjectNode) RaceWorld.read(snapshot);
        ((com.fasterxml.jackson.databind.node.ObjectNode) rules(root)).set("petStops", RaceWorld.read(RaceTheme.j(
                "{'4':{'thing':'rail','play':'ask','ask':{'open':'它看着你。','items':[{'q':'这是谁的？','say':'它把东西推过来。','give':{'id':'key','name':'旧钥匙'}}]}}}")));
        return write(root);
    }

    /** 快照里的规则有时是一段文字。 */
    private static JsonNode rules(com.fasterxml.jackson.databind.node.ObjectNode root) {
        if (root.path("journeyRules").isTextual()) root.set("journeyRules", RaceWorld.read(root.path("journeyRules").asText()));
        return root.path("journeyRules").path("diceRun");
    }

    private static void save(RaceWorld world, Phone phone, com.fasterxml.jackson.databind.node.ObjectNode root) {
        world.jdbc.update("update topic_route_session set config_snapshot_json=? where id=?", write(root), phone.row().getId());
    }

    private static String write(JsonNode root) { return root.toString(); }
}
