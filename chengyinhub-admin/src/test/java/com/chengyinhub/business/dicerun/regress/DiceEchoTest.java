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
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * 掷输是另一段戏,后面有人记得:只用现有的配置,不加字段。怎么配见 docs/delivery/dice-run/echo-how.md。
 * 路上掷完打标签 → 正文换一段;输了得到一个念头,结尾那一掷多一点;后面的正文和结局章按掷输过、帮过、信任高低换。
 * 甲乙丙丁…是占位,不是稿子。全走真接口,不碰表(开局资格和状态键除外)。
 */
@ExtendWith(OwnClasses.class)
class DiceEchoTest {

    private static final long AUTHOR = 7001, PLAYER = 7002;
    /** 会换的那几句。别的正文人人都看得到,不比。 */
    private static final String SPOKEN = "甲乙丙丁戊己庚辛壬癸";

    private static final String LOST = "{'op':'HAS_TAG','value':'tag.echo_lost'}", WON = "{'op':'HAS_TAG','value':'tag.echo_won'}",
            HELPED = "{'op':'HAS_TAG','value':'tag.helped'}", TRUSTED = "{'op':'GTE','var':'relation.keeper','value':1}";

    /** 第 2 站以后掷;骰子放在「底下压着半张船票」后面,换的那一段接在它后面。 */
    private static final String THEME = "{'name':'最后一件失物','subtitle':'还剩一盘带子','description':'失物招领处的最后一夜','imgUrl':'/images/cover.png',"
            + "'saveDraft':1,'publishMode':'simple','productType':1,'startDate':'2026-12-19 00:00:00','endDate':'2026-12-31 00:00:00',"
            + "'selfPlay':1,'selfPlayPrice':0,'routeMode':'LINEAR','chapters':[{'name':'关门以前','schemaVersion':1,'blocks':["
            + text("t1", "架子空了。", null) + ",{'type':'node','nodeIndex':0}," + text("t2", "录音机自己转了起来。", null) + ",{'type':'node','nodeIndex':1},"
            + text("t3", "底下压着半张船票。", null) + "," + text("a", "甲", LOST) + "," + text("b", "乙", WON) + ",{'type':'node','nodeIndex':2},"
            // 结局前第一处:两件事合在一起,和「没做过」
            + text("c", "丙", "{'op':'AND','conditions':[" + LOST + "," + HELPED + "]}") + "," + text("d", "丁", not(HELPED)) + ",{'type':'node','nodeIndex':3},"
            // 结局前第二处:信任高低,掷输掷赢
            + text("e", "戊", TRUSTED) + "," + text("f", "己", not(TRUSTED)) + "," + text("g", "庚", LOST) + "," + text("h", "辛", WON) + "]},"
            + "{'name':'天亮','schemaVersion':1,'nodes':[],'blocks':[" + text("z", "灯灭了。", null) + "," + text("i", "壬", LOST) + "," + text("j", "癸", HELPED) + "]}]}";

    private static final String QA = "{'schemaVersion':1,'qa':{'enabled':true,'mode':'PICK','title':'哪一样，只有她认得？','options':["
            + "{'id':'a','label':'带子里的那句话','correct':true},{'id':'b','label':'窗边的灯','correct':false}]}}";

    private static final String STORY = "{'schemaVersion':1,'branch':{'enabled':true,'startStepId':'go','steps':["
            + "{'id':'go','title':'还有十分钟','body':'录音机还放在窗台上。','options':["
            + "{'id':'help','label':'帮','nextStepId':'end','effects':[{'op':'ADD_TAG','value':'tag.helped'},{'op':'INC','var':'relation.keeper','value':1}]},"
            + "{'id':'leave','label':'不帮','nextStepId':'end','effects':[{'op':'INC','var':'relation.keeper','value':-1}]}]},"
            + "{'id':'end','title':'门没有锁','body':'你坐在门槛上。','terminal':true,'options':[]}]}}";

    /** 只有掷输才得到的念头:得到和想通是同一条。想通的念头给下一掷加 1。 */
    private static final String RULES = "{'schemaVersion':1,'stateEnabled':true,'thoughts':[{'key':'loss','name':'输了才有的','when':[" + LOST + "],'doneWhen':[" + LOST + "]}],"
            + "'diceRun':{'enabled':true,'afterStop':2,'afterLine':1,'thoughtBonus':1,'outcomeTags':{'mid':{'ok':'tag.echo_won','no':'tag.echo_lost'}}}}";

    private Stage stage;
    private long topicId;
    private int request;

    @Test void whatThePlayerDidComesBackInTheText() throws Exception {
        try (Stage opened = new Stage()) {
            stage = opened;
            play(false, "help", "甲", "甲丙", "甲丙戊庚", "壬癸");
            play(true, "leave", "乙", "乙丁", "乙丁己辛", "");
            // 掷输和帮没帮各算各的
            play(false, "leave", "甲", "甲丁", "甲丁己庚", "壬");
        }
    }

    /** 从存草稿玩到结局。后四样:掷完、选完、最后一站以后、结局章,各看得到哪几句。 */
    private void play(boolean win, String pick, String rolled, String chosen, String walked, String ending) throws Exception {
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
        // 开局、路上、结尾。路上的 6 比幸运大、加上生命也不到 16,一定输;1～5 可能落进幸运面算赢
        FixedWorld.dice(5, win ? 20 : 6, 20);
        JsonNode suggest = dice("POST", "start", "pet", "peng").path("suggest");
        dice("POST", "points", "hp", suggest.path("hp").asText(), "sta", suggest.path("sta").asText(), "luck", suggest.path("luck").asText());

        stop(stops.get(0), "SUBMIT_QA", "a");
        stop(stops.get(1), "SUBMIT_QA", "a");
        assertEquals("", said(), "还没掷,两段都不给");
        JsonNode mid = dice("POST", "roll", "at", "mid").path("mid");
        assertEquals(win, mid.path("ok").asBoolean());
        assertEquals(win, mid.path("final").asBoolean());
        if (!win) {
            assertEquals("", said(), "还能再掷,没认以前不算输");
            assertTrue(thoughts().isEmpty());
            dice("POST", "accept", "at", "mid");
            dice("POST", "accept", "at", "mid");
        }
        assertEquals(rolled, said());
        assertEquals(win ? "" : "loss", thoughts(), "输了才有的念头,赢了一个字都看不到");

        stop(stops.get(2), "CHOOSE", pick);
        assertEquals(chosen, said());
        stop(stops.get(3), "SUBMIT_QA", "a");
        assertEquals(walked, said());

        JsonNode end = dice("POST", "roll", "at", "end").path("end");
        assertTrue(end.path("final").asBoolean());
        List<String> bonus = new ArrayList<>();
        for (JsonNode one : end.path("bonus")) if ("thought".equals(one.path("k").asText())) bonus.add(one.path("key").asText() + "+" + one.path("n").asInt());
        assertEquals(win ? List.of() : List.of("loss+1"), bonus, "输来的那个念头,结尾加一点");
        assertEquals(ending, spoken(data(stage.form(ApiPlayJourneyController.class, "GET", "/api/play/journey/ending", "topicId", topicId, "activityId", 0)).path("chapter").path("blocks")));
    }

    /** 现在重新取一次正文,会换的那几句里看得到哪几句,照先后连起来。 */
    private String said() throws Exception {
        StringBuilder out = new StringBuilder();
        for (JsonNode chapter : data(stage.form(ApiPlayProgressController.class, "GET", "/api/play/nodes", "topicId", topicId, "activityId", 0)).path("chapters")) {
            out.append(spoken(chapter.path("blocks")));
        }
        return out.toString();
    }

    private static String spoken(JsonNode blocks) {
        assertTrue(blocks.isArray() && !blocks.isEmpty(), "正文没下发");
        StringBuilder out = new StringBuilder();
        for (JsonNode block : blocks) {
            String content = block.path("content").asText();
            if (content.length() == 1 && SPOKEN.contains(content)) out.append(content);
        }
        return out.toString();
    }

    /** 玩家手里的念头。 */
    private String thoughts() throws Exception {
        List<String> out = new ArrayList<>();
        for (JsonNode one : data(stage.form(ApiPlayProgressController.class, "GET", "/api/play/route-state", "topicId", topicId, "activityId", 0)).path("thoughts")) out.add(one.path("key").asText());
        return String.join(",", out);
    }

    /** 存草稿 → 读回 → 补上骰子、念头、结局再存 → 用新的号原样再存 → 发布。回四站的 id。 */
    private List<Long> write() throws Exception {
        stage.login(AUTHOR);
        ObjectNode topic = (ObjectNode) OldTheme.JSON.readTree(j(THEME));
        ArrayNode nodes = ((ObjectNode) topic.path("chapters").path(0)).putArray("nodes");
        for (String config : new String[]{QA, QA, STORY, QA}) {
            String name = "第 " + (nodes.size() + 1) + " 站";
            long template = data(stage.body(ApiTemplateController.class, "/api/template/draft", OldTheme.JSON.createObjectNode().put("title", name)
                    .put("description", "看清楚再答").put("isSync", 0).put("validationMethod", 0).put("advancedConfigJson", j(config)).toString())).asLong();
            nodes.addObject().put("clientNodeKey", "n" + nodes.size()).put("name", name)
                    .put("templateId", template).put("nodeTime", 0).put("latitude", "31.2304").put("longitude", "121.4737").put("address", "旧街 1 号");
        }
        topicId = data(stage.body(ApiTopicController.class, "/api/topic/v2/create", topic.toString())).path("topicId").asLong();
        for (String[] key : new String[][]{{"tag.echo_lost", "tag"}, {"tag.echo_won", "tag"}, {"tag.helped", "tag"}, {"relation.keeper", "relation"}}) {
            stage.db.insert("theme_state_key", OldTheme.row("topic_id", topicId, "state_key", key[0], "key_type", key[1], "scope", "run", "label", "占位"));
        }
        topic.put("id", topicId).put("journeyRules", j(RULES));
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
            story.putObject("ending").putArray("endings").addObject().put("code", "DAWN").put("title", "天亮").put("summary", "灯灭了。")
                    .put("chapterId", topic.path("chapters").path(1).path("id").asLong()).put("fallback", true);
            topic.put("journeyStory", story.toString()).put("configVersion", saved.path("topic").path("configVersion").asLong());
            data(stage.body(ApiTopicController.class, "/api/topic/v2/update", topic.toString()));
        }
        data(stage.form(ApiTopicController.class, "POST", "/api/topic/publish-draft", "id", topicId));
        List<Long> stops = new ArrayList<>();
        for (Map<String, Object> row : stage.db.rows("SELECT id FROM cms_topic_node WHERE topic_id=? ORDER BY sort_id, id", topicId)) stops.add(Long.parseLong((String) row.get("id")));
        assertEquals(4, stops.size());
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
        JsonNode now = dice("GET", "state");
        if (!now.path("zero").isEmpty()) dice("POST", "heal", "what", "all", "seq", now.path("heals").path("hp").asInt() + now.path("heals").path("sta").asInt());
    }

    private JsonNode dice(String method, String op, Object... more) throws Exception {
        List<Object> q = new ArrayList<>(List.of("topicId", topicId, "activityId", 0));
        q.addAll(List.of(more));
        return data(stage.form(ApiPlayCheckController.class, method, "/api/play/check/run/" + op, q.toArray()));
    }

    /** 不是 200 就停在这里,报后端那一句。 */
    private static JsonNode data(String text) throws Exception {
        assertTrue(text.startsWith("200 ") && OldTheme.JSON.readTree(text.substring(4)).path("code").asInt() == 200, text);
        return OldTheme.JSON.readTree(text.substring(4)).path("data");
    }

    private static String text(String key, String content, String when) {
        return "{'type':'text','key':'" + key + "','content':'" + content + "'" + (when == null ? "" : ",'when':" + when) + "}";
    }

    private static String not(String condition) { return "{'op':'NOT','condition':" + condition + "}"; }

    private static String j(String quoted) { return quoted.replace('\'', '"'); }
}
