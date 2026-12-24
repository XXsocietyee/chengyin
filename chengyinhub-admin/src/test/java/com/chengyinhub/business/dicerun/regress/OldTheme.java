package com.chengyinhub.business.dicerun.regress;

import com.chengyinhub.web.controller.api.ApiAdvancedPlayController;
import com.chengyinhub.web.controller.api.ApiPlayCharacterController;
import com.chengyinhub.web.controller.api.ApiPlayCheckController;
import com.chengyinhub.web.controller.api.ApiPlayEncounterController;
import com.chengyinhub.web.controller.api.ApiPlayHelpController;
import com.chengyinhub.web.controller.api.ApiPlayJourneyController;
import com.chengyinhub.web.controller.api.ApiPlayJourneyReadController;
import com.chengyinhub.web.controller.api.ApiPlayProgressController;
import com.chengyinhub.web.controller.api.ApiPlayRunSessionController;
import com.chengyinhub.web.controller.api.ApiPlayTeamController;
import com.chengyinhub.web.controller.api.ApiPlayerJourneyController;
import com.chengyinhub.web.controller.api.ApiTemplateController;
import com.chengyinhub.web.controller.api.ApiTopicController;
import com.chengyinhub.web.controller.business.AuditWorkbenchController;
import com.chengyinhub.web.controller.business.CmsTopicController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 一条老主题从写到玩完,每一步都走真的接口,记下回来的整段文本和这一步发出去的每一条 SQL(连参数)。
 * 录标准答案和比对用的是这同一段。
 */
final class OldTheme {

    static final ObjectMapper JSON = new ObjectMapper();
    static final Instant START = Instant.parse("2026-12-20T02:00:00Z");
    private static final long AUTHOR = 7001, PLAYER = 7002, MATE = 7003;

    private final Stage stage;
    private final JsonNode theme;
    private final Map<String, JsonNode> kits;
    private final List<Step> steps = new ArrayList<>();
    /** 站的代号 → 站的 id(按站序)。 */
    private final Map<String, Long> nodes = new LinkedHashMap<>();
    private final List<Long> chapters = new ArrayList<>();
    private long topicId;
    private long activityId;
    private int request;
    private boolean later;
    /** 第二个人在分岔口选另一条。 */
    private JsonNode other = JSON.createObjectNode();
    /** name 是哪一步,text 是回来的整段文本,sql 是这一步发出去的语句。 */
    record Step(String name, String text, List<String> sql) { }

    private OldTheme(Stage stage, JsonNode theme, Map<String, JsonNode> kits) { this.stage = stage; this.theme = theme; this.kits = kits; }

    /** later:「老局」那一份,开局以后主题才开了骰子。录标准答案时不开。 */
    static List<Step> play(Stage stage, JsonNode theme, Map<String, JsonNode> kits, boolean later) throws Exception {
        OldTheme run = new OldTheme(stage, theme, kits);
        run.later = later;
        FixedWorld.on(START);
        stage.db.clear();
        Stage.FakeRedis.DATA.clear();
        people(stage);
        stage.db.counting(true);
        try {
            run.write();
            run.read();
            if (theme.path("team").asBoolean()) run.team();
            else run.solo(PLAYER);
            if (theme.has("second")) { run.other = theme.path("second"); stage.login(MATE); run.solo(MATE); }
        } finally {
            stage.db.counting(false);
            stage.db.take();
        }
        return run.steps;
    }

    // ---------- 人 ----------
    static void people(Stage stage) throws Exception {
        Map<String, Object> may = new LinkedHashMap<>(row("role", "player"));
        for (Map<String, Object> c : stage.db.rows("SELECT column_name AS n FROM information_schema.columns WHERE table_name='user_permission'")) {
            String n = (String) c.get("n");
            if (n.startsWith("can_") || n.startsWith("max_")) may.put(n, n.startsWith("can_") ? 1 : 999);
        }
        stage.db.insert("user_permission", may);
        stage.db.insert("ums_member_identity", row("member_id", AUTHOR, "real_name", "x", "id_card", "x", "id_card_hash", "x"));
        for (long id : new long[]{AUTHOR, PLAYER, MATE}) {
            stage.db.insert("ums_member", row("id", id, "nickname", "玩家" + id, "status", 1, "role", "player", "wx_open_id", "open-" + id));
        }
    }

    // ---------- 作者 ----------
    private void write() throws Exception {
        stage.login(AUTHOR);
        ObjectNode topic = JSON.createObjectNode().put("name", theme.path("name").asText()).put("subtitle", "雨天").put("description", "失物招领处最后一天")
                .put("imgUrl", "/images/cover.png").put("saveDraft", 1).put("publishMode", "simple").put("productType", theme.path("productType").asInt(1))
                .put("startDate", "2026-12-19 00:00:00").put("endDate", "2026-12-31 00:00:00")
                .put("selfPlay", 1).put("selfPlayPrice", 0).put("routeMode", theme.path("routeMode").asText("LINEAR"));
        if (theme.has("recruitDeadline")) topic.put("recruitDeadline", theme.path("recruitDeadline").asText());
        if (theme.path("team").asBoolean()) topic.put("teamMode", 1).put("teamMaxMembers", 2);
        if (theme.has("rules")) topic.put("journeyRules", theme.path("rules").toString());
        if (theme.has("graph")) topic.put("routeGraphJson", theme.path("graph").toString());
        ArrayNode list = topic.putArray("chapters");
        for (JsonNode chapter : theme.path("chapters")) {
            ObjectNode c = list.addObject().put("name", chapter.path("name").asText()).put("schemaVersion", 1);
            ArrayNode stops = c.putArray("nodes"), blocks = c.putArray("blocks");
            blocks.addObject().put("type", "text").put("content", chapter.path("text").asText());
            int index = 0;
            for (JsonNode node : chapter.path("nodes")) {
                stops.addObject().put("clientNodeKey", node.path("key").asText()).put("name", node.path("name").asText())
                        .put("templateId", template(node)).put("nodeTime", 0).put("latitude", "31.2304").put("longitude", "121.4737").put("address", "旧街 1 号");
                blocks.addObject().put("type", "node").put("nodeIndex", index++);
            }
        }
        JsonNode made = data(post("保存草稿", ApiTopicController.class, "/api/topic/v2/create", topic));
        topicId = made.path("topicId").asLong();
        for (JsonNode key : theme.path("keys")) {
            stage.db.insert("theme_state_key", row("topic_id", topicId, "state_key", key.path("key").asText(), "key_type", key.path("type").asText(),
                    "scope", "run", "label", key.path("label").asText()));
        }
        JsonNode saved = data(form("编辑页读回", ApiTopicController.class, "POST", "/api/topic/edit-detail", "id", topicId));
        ids(saved);
        topic.put("id", topicId).put("configVersion", saved.path("topic").path("configVersion").asLong());
        if (theme.has("story")) {
            ObjectNode story = theme.path("story").deepCopy();
            ArrayNode stages = story.putArray("stages");
            for (Long chapter : chapters) {
                ObjectNode end = stages.addObject().put("chapterId", chapter).put("question", "怀表是谁的？").putObject("end");
                end.put("open", "还有人没来");
                end.putArray("changed").addObject().put("text", "架子空了一格");
            }
            topic.put("journeyStory", story.toString());
        }
        int c = 0;
        for (JsonNode chapter : saved.path("chapters")) {
            ObjectNode mine = (ObjectNode) list.get(c++);
            mine.put("id", chapter.path("id").asLong());
            int n = 0;
            for (JsonNode node : chapter.path("cmsTopicNodeList")) ((ObjectNode) mine.path("nodes").get(n++)).put("id", node.path("id").asLong());
        }
        post("再存一次", ApiTopicController.class, "/api/topic/v2/update", topic);
        ids(data(form("编辑页再读回", ApiTopicController.class, "POST", "/api/topic/edit-detail", "id", topicId)));
        rows("存好以后的主题", "SELECT * FROM cms_topic WHERE id=?", topicId);
        rows("存好以后的章节", "SELECT * FROM cms_topic_chapter WHERE topic_id=? ORDER BY id", topicId);
        rows("存好以后的站", "SELECT * FROM cms_topic_node WHERE topic_id=? ORDER BY id", topicId);
        rows("存好以后的玩法", "SELECT * FROM cms_member_template ORDER BY id");
        form("发布", ApiTopicController.class, "POST", "/api/topic/publish-draft", "id", topicId);
        rows("发布以后的主题", "SELECT * FROM cms_topic WHERE id=?", topicId);
        rows("发布留的底", "SELECT * FROM cms_topic_content_revision WHERE topic_id=?", topicId);
        rows("发布以后的审核单", "SELECT * FROM audit_task ORDER BY id");
    }

    private long template(JsonNode node) throws Exception {
        ObjectNode t = JSON.createObjectNode().put("title", theme.path("name").asText() + "-" + node.path("key").asText()).put("description", "找一找")
                .put("ruleInstructions", "看清楚再答").put("isSync", 0);
        if (node.has("basic")) t.setAll((ObjectNode) node.path("basic"));
        else {
            ObjectNode config = kits.get(node.path("kit").asText()).path("config").deepCopy();
            if (node.has("effects")) config.set("effects", node.path("effects"));
            if (node.has("check")) config.set("check", JSON.createObjectNode().put("enabled", true).put("checkId", "c_" + node.path("key").asText())
                    .put("skill", "观察").put("tier", node.path("check").asText()).put("successText", "看清了").put("failText", "看漏了"));
            t.put("validationMethod", 0).put("advancedConfigJson", config.toString());
        }
        return data(post("存玩法 " + node.path("key").asText(), ApiTemplateController.class, "/api/template/draft", t)).asLong();
    }

    private void ids(JsonNode saved) {
        nodes.clear();
        chapters.clear();
        int c = 0;
        for (JsonNode chapter : saved.path("chapters")) {
            chapters.add(chapter.path("id").asLong());
            int n = 0;
            for (JsonNode node : chapter.path("cmsTopicNodeList")) nodes.put(theme.path("chapters").path(c).path("nodes").path(n++).path("key").asText(), node.path("id").asLong());
            c++;
        }
    }

    // ---------- 后台和详情 ----------
    private void read() throws Exception {
        stage.admin();
        form("后台主题详情", CmsTopicController.class, "GET", "/business/topic/" + topicId);
        for (Map<String, Object> task : stage.db.rows("SELECT id FROM audit_task ORDER BY id")) {
            form("审核后台详情", AuditWorkbenchController.class, "GET", "/business/audit/" + task.get("id") + "/detail");
        }
        for (Map<String, Object> task : stage.db.rows("SELECT id FROM audit_task WHERE status=0 ORDER BY CASE biz_type WHEN 'TOPIC' THEN 0 ELSE 1 END, id")) {
            post("审核通过", AuditWorkbenchController.class, "/business/audit/review", JSON.createObjectNode().put("taskId", Long.parseLong((String) task.get("id"))).put("status", 1).put("requestId", "r1"));
        }
        stage.login(PLAYER);
        form("主题详情", ApiTopicController.class, "POST", "/api/topic/info-to-user", "id", topicId);
    }

    // ---------- 一个人玩 ----------
    private void solo(long who) throws Exception {
        pass(who);
        open();
        if (later) {
            stage.db.run("UPDATE cms_topic SET journey_rules_json=? WHERE id=?", theme.path("later").toString(), topicId);
            stage.db.take();
        }
        if (theme.has("dice")) for (JsonNode n : theme.path("dice")) FixedWorld.dice(n.asInt());
        boolean first = true;
        for (JsonNode chapter : theme.path("chapters")) for (JsonNode node : chapter.path("nodes")) {
            // 有分岔的:没走到的那条路不去
            if (theme.has("graph") && stage.db.rows("SELECT id FROM topic_route_session WHERE member_id=? AND current_node_id=?", who, nodes.get(node.path("key").asText())).isEmpty()) continue;
            stop(node);
            if (first) resume();
            first = false;
        }
        finish(who);
    }

    private void open() throws Exception {
        form("开局", ApiPlayProgressController.class, "GET", "/api/play/route-state", "topicId", topicId, "activityId", activity());
        form("站点列表", ApiPlayProgressController.class, "GET", "/api/play/nodes", "topicId", topicId, "activityId", activity());
        form("角色", ApiPlayCharacterController.class, "GET", "/api/play/character", "topicId", topicId, "activityId", activity());
        rows("开局存的", "SELECT * FROM topic_route_session ORDER BY id");
    }

    private void resume() throws Exception {
        FixedWorld.pass(3600);
        form("回来接着玩", ApiPlayProgressController.class, "GET", "/api/play/route-state", "topicId", topicId, "activityId", activity());
        form("回来看站点", ApiPlayProgressController.class, "GET", "/api/play/nodes", "topicId", topicId, "activityId", activity());
        form("没走完的局", ApiPlayRunSessionController.class, "GET", "/api/play/run-session/list");
        form("线索本", ApiPlayJourneyReadController.class, "GET", "/api/play/journey/casebook", "topicId", topicId, "activityId", activity());
        form("背包", ApiPlayJourneyReadController.class, "GET", "/api/play/journey/backpack", "topicId", topicId, "activityId", activity());
    }

    private void stop(JsonNode node) throws Exception {
        String key = node.path("key").asText();
        Long id = nodes.get(key);
        FixedWorld.pass(120);
        form(key + " 这一站", ApiPlayEncounterController.class, "GET", "/api/play/encounter", "topicId", topicId, "activityId", activity(), "nodeId", id);
        if (node.has("basic")) { basic(node, key, id); return; }
        if (node.has("check") && !node.has("checkAfter")) check(key, id);
        JsonNode kit = kits.get(node.path("kit").asText());
        JsonNode opened = data(post(key + " 打开", ApiAdvancedPlayController.class, "/api/play/advanced/start",
                JSON.createObjectNode().put("topicId", topicId).put("nodeId", id).put("activityId", activityId)));
        long session = opened.path("sessionId").asLong();
        for (JsonNode m : kit.path("miss")) act(key + " 答错", session, m);
        if (kit.path("miss").size() > 0) act(key + " 再答错", session, kit.path("miss").get(kit.path("miss").size() - 1));
        if (node.has("hint")) {
            form(key + " 看有什么提示", ApiPlayHelpController.class, "GET", "/api/play/help/advanced", "sessionId", session, "nodeId", id);
            for (int level = 1; level <= 2; level++) {
                post(key + " 看提示" + level, ApiPlayHelpController.class, "/api/play/help/advanced/use", JSON.createObjectNode()
                        .put("sessionId", session).put("nodeId", id).put("level", level).put("action", "HELP").put("requestId", "h" + ++request));
            }
        }
        if (node.has("skip")) {
            post(key + " 跳过", ApiPlayHelpController.class, "/api/play/help/advanced/skip",
                    JSON.createObjectNode().put("sessionId", session).put("nodeId", id).put("requestId", "s" + ++request));
        } else for (JsonNode h : other.has(key) ? other.path(key) : kit.path("hit")) act(key + " 答对", session, h);
        form(key + " 重新打开", ApiAdvancedPlayController.class, "GET", "/api/play/advanced/state", "sessionId", session);
        arrive(key, id);
        if (node.has("checkAfter")) { check(key, id); arrive(key + " 检定以后", id); }
    }

    private void act(String name, long session, JsonNode one) throws Exception {
        FixedWorld.pass(30);
        List<Map<String, Object>> at = stage.db.rows("SELECT version FROM game_runtime_session WHERE id=?", session);
        ObjectNode body = JSON.createObjectNode().put("sessionId", session).put("idempotencyKey", "k" + ++request).put("action", one.get(0).asText());
        if (!at.isEmpty()) body.put("version", Integer.parseInt((String) at.get(0).get("version")));
        String payload = one.get(1).toString();
        if (payload.contains("{attempt}")) {
            String id = attempt(session, one.get(1).path("game").asText());
            payload = id.isEmpty() ? payload.replace(",\"attemptId\":\"{attempt}\"", "") : payload.replace("\"{attempt}\"", id);
        }
        if (payload.contains("{code}")) payload = payload.replace("{code}", (String) stage.db.rows(
                "SELECT n.checkin_code AS c FROM cms_topic_node n JOIN game_runtime_session s ON s.node_id=n.id WHERE s.id=?", session).get(0).get("c"));
        body.set("payload", JSON.readTree(payload));
        post(name, ApiAdvancedPlayController.class, "/api/play/advanced/action", body);
    }

    /** 开表时服务器发的那个号,手机原样带回去。 */
    private String attempt(long session, String game) throws Exception {
        JsonNode state = JSON.readTree((String) stage.db.rows("SELECT state_json AS s FROM game_runtime_session WHERE id=?", session).get(0).get("s"));
        return state.path(game).path("attempt").path("id").toString();
    }

    /** 答题、到站都要先问一次当前版本,和手机一样。 */
    private String move(String name, String path, Long id, Object... more) throws Exception {
        JsonNode at = data(form(name + " 之前", ApiPlayProgressController.class, "GET", "/api/play/action-context", "nodeId", id, "topicId", topicId, "activityId", activity()));
        List<Object> q = new ArrayList<>(List.of("nodeId", id, "topicId", topicId, "activityId", activity(), "routeActionId", "go" + ++request));
        for (String k : new String[]{"expectedRouteVersion", "routeSessionId", "runtimeInstance", "authorityEpoch"}) if (at.hasNonNull(k)) { q.add(k); q.add(at.path(k).asText()); }
        q.addAll(List.of(more));
        return form(name, ApiPlayProgressController.class, "POST", path, q.toArray());
    }

    private void basic(JsonNode node, String key, Long id) throws Exception {
        JsonNode b = node.path("basic");
        switch (b.path("validationMethod").asInt()) {
            case 1 -> {
                form(key + " 提示", ApiPlayProgressController.class, "POST", "/api/play/hint/unlock", "nodeId", id, "topicId", topicId, "activityId", activity());
                move(key + " 答错", "/api/play/answer", id, "answer", "不知道", "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10");
                move(key + " 答对", "/api/play/answer", id, "answer", b.path("questionAnswer").asText(), "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10");
            }
            case 3 -> {
                form(key + " 提示", ApiPlayProgressController.class, "POST", "/api/play/puzzle/hint", "nodeId", id, "topicId", topicId, "activityId", activity(), "level", 1);
                move(key + " 答错", "/api/play/answer", id, "answer", "A", "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10");
                move(key + " 答对", "/api/play/answer", id, "answer", b.path("correctAnswer").asText(), "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10");
            }
            default -> arrive(key, id);
        }
    }

    private void check(String key, Long id) throws Exception {
        for (String op : new String[]{"roll", "roll", "reroll", "settle", "rest"}) {
            form(key + " 检定 " + op, ApiPlayCheckController.class, "POST", "/api/play/check/" + op, "topicId", topicId, "activityId", activity(), "nodeId", id, "checkId", "c_" + key);
        }
    }

    private void arrive(String key, Long id) throws Exception {
        move(key + " 到站", "/api/play/arrive", id, "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10", "locationTimestamp", String.valueOf(FixedWorld.at()));
    }

    private void finish(long member) throws Exception {
        List<Map<String, Object>> mine = stage.db.rows("SELECT id FROM topic_route_session WHERE member_id=? ORDER BY id DESC LIMIT 1", member);
        Object runId = mine.isEmpty() ? null : mine.get(0).get("id");
        for (Long chapter : chapters) form("章末", ApiPlayJourneyController.class, "GET", "/api/play/journey/stage-end", "topicId", topicId, "activityId", activity(), "chapterId", chapter);
        form("走完以后的路线", ApiPlayProgressController.class, "GET", "/api/play/route-state", "topicId", topicId, "activityId", activity());
        form("走完以后的站点", ApiPlayProgressController.class, "GET", "/api/play/nodes", "topicId", topicId, "activityId", activity());
        form("结局", ApiPlayProgressController.class, "GET", "/api/play/ending", "topicId", topicId, "activityId", activity());
        form("故事结局", ApiPlayJourneyController.class, "GET", "/api/play/journey/ending", "topicId", topicId, "activityId", activity());
        for (String card : new String[]{"report", "choices", "memory"}) {
            form("纪念卡 " + card, ApiPlayerJourneyController.class, "GET", "/api/play/player-journey/" + card, "topicId", topicId, "activityId", activity(), "runId", runId);
        }
        form("历史", ApiPlayProgressController.class, "GET", "/api/play/history", "topicId", topicId, "activityId", activityId, "routeSessionId", runId);
        form("我玩过的", ApiPlayProgressController.class, "POST", "/api/play/my-completed");
        rows("这一局存的", "SELECT * FROM topic_route_session ORDER BY id");
        rows("这一局的动作", "SELECT * FROM topic_route_action ORDER BY id");
        rows("这一局的进度", "SELECT * FROM player_node_progress ORDER BY id");
        rows("这一局的玩法", "SELECT * FROM game_runtime_session ORDER BY id");
    }

    // ---------- 组队 ----------
    private void team() throws Exception {
        activityId = 8001;
        stage.db.insert("cms_activity", row("id", activityId, "member_id", AUTHOR, "topic_id", topicId, "name", "周六一起找", "status", 1, "publish_status", 1,
                "del_flag", 0, "start_date", "2026-12-20 09:00:00", "end_date", "2026-12-20 20:00:00"));
        pass(PLAYER);
        pass(MATE);
        JsonNode team = data(post("建队", ApiPlayTeamController.class, "/api/team/create", JSON.createObjectNode().put("ownerType", 2).put("ownerId", activityId).put("maxMembers", 2).put("joinMode", 1)));
        stage.login(MATE);
        post("进队", ApiPlayTeamController.class, "/api/team/join", JSON.createObjectNode().put("inviteCode", team.path("team").path("inviteCode").asText()));
        for (long who : new long[]{PLAYER, MATE}) {
            stage.login(who);
            open();
            for (JsonNode chapter : theme.path("chapters")) for (JsonNode node : chapter.path("nodes")) stop(node);
            finish(who);
        }
    }

    private void pass(long member) throws Exception {
        boolean own = activityId == 0;
        stage.db.insert("cms_registration", row("registration_no", "R" + member, "member_id", member, "owner_type", own ? 1 : 2, "owner_id", own ? topicId : activityId,
                "topic_id", topicId, "ticket_id", 0, "ticket_price", 0, "registration_status", 2, "payment_status", 2, "purchase_kind", own ? 2 : 1, "original_amount", 0,
                "total_amount", 0, "payable_amount", 0, "order_num", 1, "pay_expire_time", "2026-12-21 00:00:00", "create_time", "2026-12-20 09:00:00", "expires_at", "2027-03-01 00:00:00"));
    }

    private Long activity() { return activityId; }

    // ---------- 记 ----------
    private String form(String name, Class<?> to, String method, String path, Object... pairs) throws Exception { return keep(name, stage.form(to, method, path, pairs)); }

    private String post(String name, Class<?> to, String path, ObjectNode body) throws Exception { return keep(name, stage.body(to, path, body.toString())); }

    private String keep(String name, String text) {
        steps.add(new Step(String.format("%03d %s", steps.size() + 1, name), text, stage.db.take()));
        return text;
    }

    private void rows(String name, String sql, Object... args) throws Exception {
        ArrayNode out = JSON.createArrayNode();
        for (Map<String, Object> row : stage.db.rows(sql, args)) {
            ObjectNode one = out.addObject();
            row.forEach((k, v) -> { if (v != null) one.put(k, String.valueOf(v)); });
        }
        steps.add(new Step(String.format("%03d 库 %s", steps.size() + 1, name), out.toString(), List.of()));
    }

    private static JsonNode data(String text) throws Exception { return JSON.readTree(text.substring(4)).path("data"); }

    static Map<String, Object> row(Object... pairs) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) out.put((String) pairs[i], pairs[i + 1]);
        return out;
    }
}
