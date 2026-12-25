package com.chengyinhub.business.dicerun.regress;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.web.controller.api.ApiAdvancedPlayController;
import com.chengyinhub.web.controller.api.ApiPlayCheckController;
import com.chengyinhub.web.controller.api.ApiPlayJourneyController;
import com.chengyinhub.web.controller.api.ApiPlayProgressController;
import com.chengyinhub.web.controller.api.ApiTemplateController;
import com.chengyinhub.web.controller.api.ApiTopicController;
import com.chengyinhub.web.controller.business.AuditWorkbenchController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * 掷输给的伞和明信片,和后面记得这件事的八句(contract/dice-run/regress/lose.json):存草稿 → 发布 → 走到结局,全走真接口。
 * 每一句输赢各走一遍;没有这一掷的记录的局,两边都不出。
 */
@ExtendWith(OwnClasses.class)
class DiceLoseTest {

    private static final long AUTHOR = 7001, PLAYER = 7002;
    private static final String BOOK_LOST = "倒数第二行多了一条：伞一把，已归还。名字那一栏是空的。", BOOK_WON = "倒数第二行还是那张纸条上的话：有三样东西，不用等人来领。",
            PET_LOST = "那把伞是我拖出来的，你记得吧。", PET_WON = "那张纸条，我看了三遍呢。",
            STAY_LOST = "你把伞递过去。她摸了摸那张小签，说：「这是我还的。那天我来过。」", STAY_WON = "你给她找了条干毛巾。她擦着头发，说：「那天我来过的。」",
            GO_LOST = "她把伞挂到门后，说：「这是我还的。那天我去过。」", GO_WON = "她往河那边看了一眼，说：「那天我去过的。」";

    private Stage stage;
    private JsonNode theme;
    private long topicId;
    private int request;
    private final Map<String, Long> chapters = new LinkedHashMap<>();
    private final List<Long> stops = new ArrayList<>();
    private final List<JsonNode> hits = new ArrayList<>();
    private String mid, say, book, ending;
    private List<String> got;
    private JsonNode last;

    @Test void everyLineIsHeardOnItsOwnSideOnly() throws Exception {
        play(false, "o1", true, false);
        assertEquals(List.of("还回来的伞"), got);
        assertEquals(mid, last.path("miss").asText(), "以后再看还是这一段");
        assertEquals(List.of(BOOK_LOST), heard(book));
        assertEquals(PET_LOST, say);
        assertEquals(List.of(STAY_LOST), heard(ending));

        play(true, "o1", true, false);
        assertEquals(List.of(), got);
        assertEquals("", mid);
        assertEquals(List.of(BOOK_WON), heard(book));
        assertEquals(PET_WON, say);
        assertEquals(List.of(STAY_WON), heard(ending));

        play(false, "o2", true, false);
        assertEquals(List.of(GO_LOST), heard(ending));
        play(true, "o2", true, false);
        assertEquals(List.of(GO_WON), heard(ending));
    }

    @Test void losingTheLastRollGivesThePostcardOnce() throws Exception {
        play(false, "o1", false, false);
        assertEquals(List.of("还回来的伞", "对岸寄来的明信片"), got);
        assertEquals(theme.path("dice").path("miss").asText().replace("{pet}", "阿蓬"), mid);
        assertEquals(lines("WAIT"), words(last.path("ending").path("lines")));
        assertEquals(7, last.path("ending").path("lines").size());
        assertEquals(List.of(), heard(ending), "换成遗憾那一版,她没有来");

        play(true, "o2", false, false);
        assertEquals(List.of("对岸寄来的明信片"), got);
        assertEquals(lines("GO"), words(last.path("ending").path("lines")));
        assertEquals("桥绕了三公里，你到对岸的时候，那盏灯已经灭了。", last.path("ending").path("lines").path(0).asText());
    }

    /** 这一掷没留下记录:两边都不出,别的正文照旧。 */
    @Test void aRunWithoutTheRecordHearsNeither() throws Exception {
        play(false, "o1", true, true);
        assertEquals(List.of(), heard(book));
        assertTrue(book.contains("过了很久，对岸传来一声：「听得见。」"));
        assertEquals(List.of(), heard(ending));
        assertTrue(ending.contains("她的头发还是湿的"));
    }

    private void play(boolean midWin, String pick, boolean endWin, boolean forget) throws Exception {
        theme = OldTheme.JSON.readTree(Golden.home().resolve("lose.json").toFile());
        try (Stage opened = new Stage()) {
            stage = opened;
            stage.inside(() -> { run(midWin, pick, endWin, forget); return null; });
        }
    }

    private void run(boolean midWin, String pick, boolean endWin, boolean forget) throws Exception {
        FixedWorld.on(OldTheme.START);
        stage.db.clear();
        Stage.FakeRedis.DATA.clear();
        OldTheme.people(stage);
        write();
        stage.admin();
        for (Map<String, Object> task : stage.db.rows("SELECT id FROM audit_task WHERE status=0 ORDER BY CASE biz_type WHEN 'TOPIC' THEN 0 ELSE 1 END, id")) {
            data(stage.body(AuditWorkbenchController.class, "/business/audit/review", OldTheme.JSON.createObjectNode()
                    .put("taskId", Long.parseLong((String) task.get("id"))).put("status", 1).put("requestId", "r1").toString()));
        }
        stage.login(PLAYER);
        stage.db.insert("cms_registration", OldTheme.row("registration_no", "R1", "member_id", PLAYER, "owner_type", 1, "owner_id", topicId,
                "topic_id", topicId, "ticket_id", 0, "ticket_price", 0, "registration_status", 2, "payment_status", 2, "purchase_kind", 2, "original_amount", 0,
                "total_amount", 0, "payable_amount", 0, "order_num", 1, "pay_expire_time", "2026-12-21 00:00:00", "create_time", "2026-12-20 09:00:00", "expires_at", "2027-03-01 00:00:00"));
        FixedWorld.dice(5, midWin ? 20 : 6, endWin ? 20 : 6);
        JsonNode suggest = dice("POST", "start", "pet", "peng").path("suggest");
        dice("POST", "points", "hp", suggest.path("hp").asText(), "sta", suggest.path("sta").asText(), "luck", suggest.path("luck").asText());
        for (int i = 0; i < stops.size(); i++) {
            stop(stops.get(i), hits.get(i), pick);
            if (i + 1 == theme.path("dice").path("afterStop").asInt()) {
                roll("mid", midWin);
                mid = last.path("miss").asText("");
                assertEquals("", last.path("say").path("end").asText(), "还没轮到结尾");
                if (forget) forget();
            }
            if (i == 5) assertEquals(List.of(), heard(nodes()), "还没走到,一句都不提前给");
            if (i == 6) book = nodes();
        }
        say = dice("GET", "state").path("say").path("end").asText();
        roll("end", endWin);
        got = names();
        // 重发「认了」不多给
        for (String at : new String[]{"mid", "end"}) dice("POST", "accept", "at", at);
        assertEquals(got, names());
        for (String all : new String[]{nodes(), dice("GET", "state").toString()}) assertFalse(all.contains("loseGive"), "作者的配置不下发");
        ending = call(stage.form(ApiPlayJourneyController.class, "GET", "/api/play/journey/ending", "topicId", topicId, "activityId", 0));
    }

    /** 定下以前不给。 */
    private void roll(String at, boolean win) throws Exception {
        heal();
        int had = names().size();
        last = dice("POST", "roll", "at", at);
        if (last.path(at).path("canReroll").asBoolean()) {
            assertEquals(had, names().size(), "还能再掷,不给");
            last = dice("POST", "accept", "at", at);
        }
        assertEquals(win, last.path(at).path("ok").asBoolean());
        assertEquals(had + (win ? 0 : 1), names().size());
    }

    /** 以前的局:这一掷以后没有打标签。 */
    private void forget() throws Exception {
        Map<String, Object> row = stage.db.rows("SELECT id, state_json FROM topic_route_session WHERE member_id=?", PLAYER).get(0);
        ObjectNode state = (ObjectNode) OldTheme.JSON.readTree((String) row.get("state_json"));
        assertTrue(state.path("tags").toString().contains("tag.umbrella_kept"));
        state.putArray("tags");
        stage.db.run("UPDATE topic_route_session SET state_json=? WHERE id=?", state.toString(), Long.parseLong((String) row.get("id")));
    }

    private String nodes() throws Exception { return call(stage.form(ApiPlayProgressController.class, "GET", "/api/play/nodes", "topicId", topicId, "activityId", 0)); }

    /** 八句里听得到哪几句。 */
    private static List<String> heard(String text) {
        List<String> out = new ArrayList<>();
        for (String one : new String[]{BOOK_LOST, BOOK_WON, PET_LOST, PET_WON, STAY_LOST, STAY_WON, GO_LOST, GO_WON}) if (text.contains(one)) out.add(one);
        return out;
    }

    private List<String> names() throws Exception {
        List<String> out = new ArrayList<>();
        for (JsonNode one : dice("GET", "state").path("items")) {
            if (!"mid".equals(one.path("from").asText()) && !"end".equals(one.path("from").asText())) continue;
            assertEquals("bag", one.path("in").asText());
            out.add(one.path("name").asText());
        }
        return out;
    }

    private List<String> lines(String code) {
        for (JsonNode one : theme.path("dice").path("bad")) if (code.equals(one.path("endingId").asText())) return words(one.path("lines"));
        throw new AssertionError(code);
    }

    private static List<String> words(JsonNode lines) {
        List<String> out = new ArrayList<>();
        for (JsonNode one : lines) out.add(one.asText().replace("{pet}", "阿蓬"));
        return out;
    }

    /** 存草稿 → 补上骰子、状态、结局再存 → 用新的号原样再存 → 发布。 */
    private void write() throws Exception {
        stage.login(AUTHOR);
        stops.clear();
        hits.clear();
        ObjectNode topic = OldTheme.JSON.createObjectNode().put("saveDraft", 1).put("publishMode", "simple").put("productType", 1)
                .put("startDate", "2026-12-19 00:00:00").put("endDate", "2026-12-31 00:00:00").put("selfPlay", 1).put("selfPlayPrice", 0).put("routeMode", "LINEAR");
        topic.setAll((ObjectNode) theme.path("topic").deepCopy());
        topic.put("look", theme.path("topic").path("look").toString());
        ArrayNode list = topic.putArray("chapters");
        for (JsonNode chapter : theme.path("chapters")) {
            ObjectNode c = chapter.deepCopy();
            c.remove("key");
            c.put("schemaVersion", 1);
            ArrayNode mine = c.putArray("nodes");
            for (JsonNode node : chapter.path("nodes")) {
                ObjectNode t = node.path("template").deepCopy();
                t.put("isSync", 0).put("validationMethod", 0).put("advancedConfigJson", t.remove("config").toString());
                ObjectNode n = mine.addObject().put("clientNodeKey", node.path("key").asText())
                        .put("templateId", data(stage.body(ApiTemplateController.class, "/api/template/draft", t.toString())).asLong());
                if (here(chapter, mine.size() - 1)) n.put("latitude", "31.2304").put("longitude", "121.4737");
                for (String k : new String[]{"name", "address", "description", "imgUrl", "nodeTime"}) n.set(k, node.path(k));
                hits.add(node.path("hit").path(0));
            }
            list.add(c);
        }
        topicId = data(stage.body(ApiTopicController.class, "/api/topic/v2/create", topic.toString())).path("topicId").asLong();
        for (JsonNode key : theme.path("keys")) {
            stage.db.insert("theme_state_key", OldTheme.row("topic_id", topicId, "state_key", key.path("key").asText(), "key_type", key.path("type").asText(),
                    "scope", "run", "label", key.path("label").asText()));
        }
        for (int again = 0; again < 2; again++) {
            JsonNode saved = data(stage.form(ApiTopicController.class, "POST", "/api/topic/edit-detail", "id", topicId));
            int c = 0;
            for (JsonNode chapter : saved.path("chapters")) {
                ObjectNode mine = (ObjectNode) topic.path("chapters").get(c);
                chapters.put(theme.path("chapters").path(c++).path("key").asText(), chapter.path("id").asLong());
                mine.put("id", chapter.path("id").asLong());
                int n = 0;
                for (JsonNode node : chapter.path("cmsTopicNodeList")) ((ObjectNode) mine.path("nodes").get(n++)).put("id", node.path("id").asLong());
            }
            ObjectNode rules = theme.path("rules").deepCopy(), dice = theme.path("dice").deepCopy(), story = theme.path("story").deepCopy();
            dice.put("afterChapter", String.valueOf(chapters.get(dice.path("afterChapter").asText().substring(1))));
            rules.set("diceRun", dice);
            for (JsonNode end : story.path("ending").path("endings")) ((ObjectNode) end).put("chapterId", chapters.get(end.path("chapterId").asText().substring(1)));
            topic.put("id", topicId).put("configVersion", saved.path("topic").path("configVersion").asLong()).put("journeyRules", rules.toString()).put("journeyStory", story.toString());
            data(stage.body(ApiTopicController.class, "/api/topic/v2/update", topic.toString()));
        }
        data(stage.form(ApiTopicController.class, "POST", "/api/topic/publish-draft", "id", topicId));
        for (Map<String, Object> row : stage.db.rows("SELECT n.id FROM cms_topic_node n JOIN cms_topic_chapter c ON c.id=n.chapter_id WHERE n.topic_id=? ORDER BY c.sort_id, n.sort_id, n.id", topicId)) {
            stops.add(Long.parseLong((String) row.get("id")));
        }
        assertEquals(hits.size(), stops.size());
    }

    private static boolean here(JsonNode chapter, int index) {
        for (JsonNode block : chapter.path("blocks")) if (block.path("nodeIndex").asInt(-1) == index) return block.path("locationRequired").asBoolean(true);
        return true;
    }

    private void stop(Long id, JsonNode hit, String pick) throws Exception {
        FixedWorld.pass(120);
        long session = data(stage.body(ApiAdvancedPlayController.class, "/api/play/advanced/start",
                OldTheme.JSON.createObjectNode().put("topicId", topicId).put("nodeId", id).put("activityId", 0).toString())).path("sessionId").asLong();
        FixedWorld.pass(60);
        ObjectNode body = OldTheme.JSON.createObjectNode().put("sessionId", session).put("idempotencyKey", "k" + ++request).put("action", hit.path(0).asText())
                .put("version", Integer.parseInt((String) stage.db.rows("SELECT version FROM game_runtime_session WHERE id=?", session).get(0).get("version")));
        body.set("payload", OldTheme.JSON.readTree(hit.path(1).toString().replace("{pick}", pick)));
        data(stage.body(ApiAdvancedPlayController.class, "/api/play/advanced/action", body.toString()));
        JsonNode at = data(stage.form(ApiPlayProgressController.class, "GET", "/api/play/action-context", "nodeId", id, "topicId", topicId, "activityId", 0));
        List<Object> q = new ArrayList<>(List.of("nodeId", id, "topicId", topicId, "activityId", 0, "routeActionId", "go" + ++request,
                "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10", "locationTimestamp", String.valueOf(FixedWorld.at())));
        for (String k : new String[]{"expectedRouteVersion", "routeSessionId", "runtimeInstance", "authorityEpoch"}) if (at.hasNonNull(k)) { q.add(k); q.add(at.path(k).asText()); }
        data(stage.form(ApiPlayProgressController.class, "POST", "/api/play/arrive", q.toArray()));
        heal();
    }

    private void heal() throws Exception {
        JsonNode now = dice("GET", "state");
        if (!now.path("zero").isEmpty()) dice("POST", "heal", "what", "all", "seq", now.path("heals").path("hp").asInt() + now.path("heals").path("sta").asInt());
    }

    private JsonNode dice(String method, String op, Object... more) throws Exception {
        List<Object> q = new ArrayList<>(List.of("topicId", topicId, "activityId", 0));
        q.addAll(List.of(more));
        return data(stage.form(ApiPlayCheckController.class, method, "/api/play/check/run/" + op, q.toArray()));
    }

    /** 不是 200 就停在这里,报后端那一句。 */
    private static String call(String text) throws Exception {
        assertTrue(text.startsWith("200 ") && OldTheme.JSON.readTree(text.substring(4)).path("code").asInt() == 200, text);
        return text;
    }

    private static JsonNode data(String text) throws Exception { return OldTheme.JSON.readTree(call(text).substring(4)).path("data"); }
}
