package com.chengyinhub.business.dicerun.regress;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.web.controller.api.ApiAdvancedPlayController;
import com.chengyinhub.web.controller.api.ApiPlayCheckController;
import com.chengyinhub.web.controller.api.ApiPlayJourneyController;
import com.chengyinhub.web.controller.api.ApiPlayProgressController;
import com.chengyinhub.web.controller.api.ApiTemplateController;
import com.chengyinhub.web.controller.api.ApiTopicController;
import com.chengyinhub.web.controller.business.AuditWorkbenchController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * 掷骰和本局状态同时开着,站上有答对答错的话,最后一站是剧情选择:能存、能发、真的掷,选了哪一项记进状态、决定结局。
 * 全走真接口,不碰表(开局资格和状态键除外)。
 */
@ExtendWith(OwnClasses.class)
class DiceWithStateTest {

    private static final long AUTHOR = 7001, PLAYER = 7002;

    private static final String THEME = """
            {"name":"最后一件失物","subtitle":"还剩一盘带子","description":"失物招领处的最后一夜","imgUrl":"/images/cover.png",
             "saveDraft":1,"publishMode":"simple","productType":1,"startDate":"2026-12-19 00:00:00","endDate":"2026-12-31 00:00:00",
             "selfPlay":1,"selfPlayPrice":0,"routeMode":"LINEAR","chapters":[
              {"name":"关门以前","schemaVersion":1,"blocks":[{"type":"text","key":"t1","content":"架子空了。"},{"type":"node","nodeIndex":0},
                {"type":"text","key":"t2","content":"录音机自己转了起来。"},{"type":"node","nodeIndex":1},{"type":"text","key":"t3","content":"底下压着半张船票。"},
                {"type":"node","nodeIndex":2}]},
              {"name":"她来了","schemaVersion":1,"nodes":[],"blocks":[{"type":"text","key":"a1","content":"七点五十，有人推门。"}]},
              {"name":"你去了","schemaVersion":1,"nodes":[],"blocks":[{"type":"text","key":"b1","content":"灯下摆着一只空盒子。"}]}]}""";

    private static final String QA = """
            {"schemaVersion":1,"qa":{"enabled":true,"mode":"PICK","title":"哪一样，只有她认得？","options":[{"id":"a","label":"带子里的那句话","correct":true},
             {"id":"b","label":"窗边的灯","correct":false}]},"outcomeRules":{"version":1,"pass":{"reply":"她自己的声音，从窗口飘了出去。"},"fail":{"reply":"这个谁都认得。"}}}""";

    private static final String STORY = """
            {"schemaVersion":1,"branch":{"enabled":true,"startStepId":"go","steps":[
              {"id":"go","title":"还有十分钟","body":"录音机还放在窗台上。","options":[
                {"id":"o1","label":"等她自己来拿","nextStepId":"e1","effects":[{"op":"SET","var":"counter.leave","value":1}]},
                {"id":"o2","label":"给她送过河去","nextStepId":"e2","effects":[{"op":"SET","var":"counter.leave","value":2}]}]},
              {"id":"e1","title":"门没有锁","body":"你坐在门槛上。","terminal":true,"outcomeCode":"WAIT","outcomeLabel":"她坐了头班船","options":[]},
              {"id":"e2","title":"桥要绕三公里","body":"你走在前面。","terminal":true,"outcomeCode":"GO","outcomeLabel":"桥上有风","options":[]}]}}""";

    private static final String RULES = """
            {"schemaVersion":1,"stateEnabled":true,"diceRun":{"enabled":true,"afterStop":2,"afterLine":1,
             "clue":"船票的日期是十一年前的今天。","win":["窗台上留着一台录音机。"],"lose":["架子空着。"]}}""";

    private Stage stage;
    private long topicId;
    private int request;

    @Test void storyChoiceDecidesTheEndingInARealDiceRun() throws Exception {
        try (Stage opened = new Stage()) {
            stage = opened;
            for (String[] one : new String[][]{{"o1", "她自己来拿"}, {"o2", "你送过了河"}}) {
                assertTrue(play(one[0]).contains(one[1]), "选 " + one[0] + " 该到「" + one[1] + "」");
            }
        }
    }

    /** 从存草稿玩到结局,回结局那一页的整段文本。 */
    private String play(String pick) throws Exception {
        FixedWorld.on(OldTheme.START);
        stage.db.clear();
        Stage.FakeRedis.DATA.clear();
        OldTheme.people(stage);
        List<Long> stops = write();
        stage.admin();
        for (Map<String, Object> task : stage.db.rows("SELECT id FROM audit_task WHERE status=0 ORDER BY CASE biz_type WHEN 'TOPIC' THEN 0 ELSE 1 END, id")) {
            data(stage.body(AuditWorkbenchController.class, "/business/audit/review", OldTheme.JSON.createObjectNode()
                    .put("taskId", Long.parseLong((String) task.get("id"))).put("status", 1).put("requestId", "r1").toString()));
        }
        stage.login(PLAYER);
        stage.db.insert("cms_registration", OldTheme.row("registration_no", "R1", "member_id", PLAYER, "owner_type", 1, "owner_id", topicId,
                "topic_id", topicId, "ticket_id", 0, "ticket_price", 0, "registration_status", 2, "payment_status", 2, "purchase_kind", 2, "original_amount", 0,
                "total_amount", 0, "payable_amount", 0, "order_num", 1, "pay_expire_time", "2026-12-21 00:00:00", "create_time", "2026-12-20 09:00:00", "expires_at", "2027-03-01 00:00:00"));
        // 开局没掷到,没拿到线索,路上才有那一掷
        FixedWorld.dice(5, 20, 20);
        assertTrue(dice("GET", "state").path("enabled").asBoolean(), "开了状态,骰子照样要掷");
        JsonNode suggest = dice("POST", "start", "pet", "peng").path("suggest");
        dice("POST", "points", "hp", suggest.path("hp").asText(), "sta", suggest.path("sta").asText(), "luck", suggest.path("luck").asText());
        for (int i = 0; i < stops.size(); i++) {
            stop(stops.get(i), i < 2 ? "SUBMIT_QA" : "CHOOSE", i < 2 ? "a" : pick);
            if (i == 1) roll("mid");
        }
        assertEquals("1".equals(pick.substring(1)) ? 1 : 2, leave());
        roll("end");
        return call(stage.form(ApiPlayJourneyController.class, "GET", "/api/play/journey/ending", "topicId", topicId, "activityId", 0));
    }

    /** 存草稿 → 读回 → 补上骰子、状态、结局再存 → 用新的号原样再存 → 发布。回三站的 id。 */
    private List<Long> write() throws Exception {
        stage.login(AUTHOR);
        ObjectNode topic = (ObjectNode) OldTheme.JSON.readTree(THEME);
        for (String config : new String[]{QA, QA, STORY}) {
            int i = topic.path("chapters").path(0).path("nodes").size();
            long template = data(stage.body(ApiTemplateController.class, "/api/template/draft", OldTheme.JSON.createObjectNode().put("title", "第 " + (i + 1) + " 站")
                    .put("description", "看清楚再答").put("isSync", 0).put("validationMethod", 0).put("advancedConfigJson", config).toString())).asLong();
            ((ObjectNode) topic.path("chapters").path(0)).withArray("nodes").addObject().put("clientNodeKey", "n" + i).put("name", "第 " + (i + 1) + " 站")
                    .put("templateId", template).put("nodeTime", 0).put("latitude", "31.2304").put("longitude", "121.4737").put("address", "旧街 1 号");
        }
        topicId = data(stage.body(ApiTopicController.class, "/api/topic/v2/create", topic.toString())).path("topicId").asLong();
        stage.db.insert("theme_state_key", OldTheme.row("topic_id", topicId, "state_key", "counter.leave", "key_type", "counter", "scope", "run", "label", "怎么还"));
        topic.put("id", topicId).put("journeyRules", RULES);
        List<Long> stops = new ArrayList<>();
        for (int again = 0; again < 2; again++) {
            JsonNode saved = data(stage.form(ApiTopicController.class, "POST", "/api/topic/edit-detail", "id", topicId));
            int c = 0;
            for (JsonNode chapter : saved.path("chapters")) {
                ObjectNode mine = (ObjectNode) topic.path("chapters").get(c++);
                mine.put("id", chapter.path("id").asLong());
                int n = 0;
                for (JsonNode node : chapter.path("cmsTopicNodeList")) ((ObjectNode) mine.path("nodes").get(n++)).put("id", node.path("id").asLong());
            }
            ObjectNode story = OldTheme.JSON.createObjectNode().put("schemaVersion", 1);
            com.fasterxml.jackson.databind.node.ArrayNode ends = story.putObject("ending").putArray("endings");
            ends.addObject().put("code", "WAIT").put("title", "她自己来拿").put("summary", "有人推门进来。").put("chapterId", topic.path("chapters").path(1).path("id").asLong())
                    .putArray("when").addObject().put("var", "counter.leave").put("op", "EQ").put("value", 1);
            ends.addObject().put("code", "GO").put("title", "你送过了河").put("summary", "盒子大小刚刚好。").put("chapterId", topic.path("chapters").path(2).path("id").asLong())
                    .put("fallback", true);
            topic.put("journeyStory", story.toString()).put("configVersion", saved.path("topic").path("configVersion").asLong());
            data(stage.body(ApiTopicController.class, "/api/topic/v2/update", topic.toString()));
        }
        data(stage.form(ApiTopicController.class, "POST", "/api/topic/publish-draft", "id", topicId));
        for (Map<String, Object> row : stage.db.rows("SELECT id FROM cms_topic_node WHERE topic_id=? ORDER BY sort_id, id", topicId)) stops.add(Long.parseLong((String) row.get("id")));
        assertEquals(3, stops.size());
        return stops;
    }

    private void stop(Long id, String action, String option) throws Exception {
        FixedWorld.pass(120);
        long session = data(stage.body(ApiAdvancedPlayController.class, "/api/play/advanced/start",
                OldTheme.JSON.createObjectNode().put("topicId", topicId).put("nodeId", id).put("activityId", 0).toString())).path("sessionId").asLong();
        FixedWorld.pass(60);
        ObjectNode body = OldTheme.JSON.createObjectNode().put("sessionId", session).put("idempotencyKey", "k" + ++request).put("action", action)
                .put("version", Integer.parseInt((String) stage.db.rows("SELECT version FROM game_runtime_session WHERE id=?", session).get(0).get("version")));
        body.putObject("payload").put("optionId", option);
        data(stage.body(ApiAdvancedPlayController.class, "/api/play/advanced/action", body.toString()));
        JsonNode at = data(stage.form(ApiPlayProgressController.class, "GET", "/api/play/action-context", "nodeId", id, "topicId", topicId, "activityId", 0));
        List<Object> q = new ArrayList<>(List.of("nodeId", id, "topicId", topicId, "activityId", 0, "routeActionId", "go" + ++request,
                "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10", "locationTimestamp", String.valueOf(FixedWorld.at())));
        for (String k : new String[]{"expectedRouteVersion", "routeSessionId", "runtimeInstance", "authorityEpoch"}) if (at.hasNonNull(k)) { q.add(k); q.add(at.path(k).asText()); }
        data(stage.form(ApiPlayProgressController.class, "POST", "/api/play/arrive", q.toArray()));
        heal();
    }

    private void roll(String at) throws Exception {
        heal();
        if (dice("POST", "roll", "at", at).path(at).path("canReroll").asBoolean()) dice("POST", "accept", "at", at);
    }

    private void heal() throws Exception {
        JsonNode now = dice("GET", "state");
        if (!now.path("zero").isEmpty()) dice("POST", "heal", "what", "all", "seq", now.path("heals").path("hp").asInt() + now.path("heals").path("sta").asInt());
    }

    /** 存在本局里的「怎么还」。 */
    private int leave() throws Exception {
        String state = (String) stage.db.rows("SELECT state_json FROM topic_route_session WHERE member_id=?", PLAYER).get(0).get("state_json");
        JsonNode found = OldTheme.JSON.readTree(state).findValue("counter.leave");
        return found == null ? 0 : found.asInt();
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
