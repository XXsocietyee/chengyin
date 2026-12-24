package com.chengyinhub.business.dicerun.regress;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

import com.chengyinhub.web.controller.api.ApiAdvancedPlayController;
import com.chengyinhub.web.controller.api.ApiPlayCheckController;
import com.chengyinhub.web.controller.api.ApiPlayEncounterController;
import com.chengyinhub.web.controller.api.ApiPlayHelpController;
import com.chengyinhub.web.controller.api.ApiPlayJourneyController;
import com.chengyinhub.web.controller.api.ApiPlayJourneyReadController;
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
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * 网页有的每一栏都填满的一份主题(contract/dice-run/regress/full.json):存草稿 → 再读 → 再存 → 发布 → 开局 → 玩到结局,全走真接口。
 * 作者写的每一段字、每一个数,存下来、冻进这一局都要一样;每一段字还要在玩家收到的内容里找得到。
 */
@ExtendWith(OwnClasses.class)
class FullThemeTest {

    private static final long AUTHOR = 7001, PLAYER = 7002;
    private static final String PET = "阿蓬";

    /** 栏 → 差在哪。 */
    private final Map<String, String> lost = new TreeMap<>();
    /** 栏 → 作者写的字。 */
    private final Map<String, String> written = new LinkedHashMap<>();
    /** 栏 → 只该服务器知道的字:支线的答案和错答单。 */
    private final Map<String, String> secret = new LinkedHashMap<>();
    private final StringBuilder shown = new StringBuilder();
    private final List<String> refused = new ArrayList<>();
    private Stage stage;
    private JsonNode full;
    private JsonNode turn;
    private final Map<String, Long> nodes = new LinkedHashMap<>(), chapters = new LinkedHashMap<>();
    private long topicId;
    private int request;
    private int round;
    private boolean playing;
    private String where = "";

    @Test void everyColumnIsKeptAndReachesThePlayer() throws Exception {
        full = OldTheme.JSON.readTree(Golden.home().resolve("full.json").toFile());
        try (Stage opened = new Stage()) {
            stage = opened;
            for (JsonNode one : full.path("runs")) {
                turn = one;
                round++;
                playing = false;
                stage.inside(() -> {
                    try { run(); } catch (Exception | AssertionError stop) {
                        if (!playing) throw stop;   // 主题没存成、没发成,后面都是空的,对下去没有意义
                        refused.add("第 " + round + " 局断在 " + where + ":" + stop);   // 玩到一半断了,前面对出来的照列
                    }
                    return null;
                });
            }
        }
        String seen = flat(shown.toString());
        written.forEach((path, text) -> { if (!seen.contains(flat(text))) lost.putIfAbsent(path, "玩家收不到:" + text); });
        secret.forEach((path, text) -> { if (seen.contains(flat(text))) lost.putIfAbsent(path, "不该给玩家看:" + text); });
        full.path("not").fieldNames().forEachRemaining(known -> {
            if (lost.remove(known) == null) lost.put(known, "已经收得下了,请从 full.json 的 not 里拿掉");
        });
        assertEquals(Map.of(), lost, () -> "共 " + lost.size() + " 栏:\n" + String.join("\n", lost.entrySet().stream().map(e -> e.getKey() + " | " + e.getValue()).toList())
                + "\n被拒绝的请求 " + refused.size() + " 个:\n" + String.join("\n", refused));
        assertEquals(List.of(), refused);
    }

    // ---------- 一局 ----------
    private void run() throws Exception {
        nodes.clear();
        chapters.clear();
        FixedWorld.on(OldTheme.START);
        stage.db.clear();
        Stage.FakeRedis.DATA.clear();
        OldTheme.people(stage);
        write();
        stage.admin();
        for (Map<String, Object> task : stage.db.rows("SELECT id FROM audit_task WHERE status=0 ORDER BY CASE biz_type WHEN 'TOPIC' THEN 0 ELSE 1 END, id")) {
            post("审核通过", AuditWorkbenchController.class, "/business/audit/review", OldTheme.JSON.createObjectNode().put("taskId", Long.parseLong((String) task.get("id"))).put("status", 1).put("requestId", "r1"));
        }
        play();
    }

    private ObjectNode dice() {
        ObjectNode dice = full.path("dice").deepCopy();
        ((ObjectNode) dice.path("side")).set("question", full.path("sides").path(turn.path("side").asInt()).path("question"));
        if (!turn.path("bad").asBoolean()) dice.remove("bad");
        return dice;
    }

    // ---------- 作者 ----------
    private void write() throws Exception {
        stage.login(AUTHOR);
        int before = refused.size();
        ObjectNode topic = OldTheme.JSON.createObjectNode().put("saveDraft", 1).put("publishMode", "simple").put("productType", 1)
                .put("startDate", "2026-12-19 00:00:00").put("endDate", "2026-12-31 00:00:00").put("selfPlay", 1).put("selfPlayPrice", 0).put("routeMode", "LINEAR");
        topic.setAll((ObjectNode) full.path("topic").deepCopy());
        topic.put("look", full.path("topic").path("look").toString());
        ArrayNode list = topic.putArray("chapters");
        for (JsonNode chapter : full.path("chapters")) {
            ObjectNode c = chapter.deepCopy();
            c.remove("key");
            c.put("schemaVersion", 1);
            ArrayNode stops = c.putArray("nodes");
            for (JsonNode node : chapter.path("nodes")) {
                ObjectNode n = stops.addObject().put("clientNodeKey", node.path("key").asText()).put("templateId", template(node));
                if (here(chapter, stops.size() - 1)) n.put("latitude", "31.2304").put("longitude", "121.4737");
                for (String k : new String[]{"name", "address", "description", "imgUrl", "nodeTime"}) n.set(k, node.path(k));
            }
            list.add(c);
        }
        topicId = data(post("保存草稿", ApiTopicController.class, "/api/topic/v2/create", topic)).path("topicId").asLong();
        went(before);
        for (JsonNode key : full.path("keys")) {
            stage.db.insert("theme_state_key", OldTheme.row("topic_id", topicId, "state_key", key.path("key").asText(), "key_type", key.path("type").asText(),
                    "scope", "run", "label", key.path("label").asText()));
        }
        JsonNode saved = data(form("编辑页读回", ApiTopicController.class, "POST", "/api/topic/edit-detail", "id", topicId));
        bind(topic, saved);
        post("再存一次", ApiTopicController.class, "/api/topic/v2/update", topic);
        went(before);
        JsonNode again = data(form("编辑页再读回", ApiTopicController.class, "POST", "/api/topic/edit-detail", "id", topicId));
        bind(topic, again);
        kept("编辑页", again, topic);
        post("原样再存一次", ApiTopicController.class, "/api/topic/v2/update", topic);
        form("发布", ApiTopicController.class, "POST", "/api/topic/publish-draft", "id", topicId);
        went(before);
        // 主题已经开始,编辑页那个接口按规矩不给进;发布以后回读走这一个
        JsonNode published = data(form("发布以后读回", ApiTopicController.class, "POST", "/api/topic/author-saved-detail", "id", topicId));
        went(before);
        bind(topic, published);
        kept("发布以后", published, topic);
    }

    /** 每存一次,章和站都换新号:照刚读回来的号,把要存的这一份、骰子放的那一章、两个结局章都换过来。 */
    private void bind(ObjectNode topic, JsonNode saved) {
        nodes.clear();
        chapters.clear();
        int c = 0;
        for (JsonNode chapter : saved.path("chapters")) {
            ObjectNode mine = (ObjectNode) topic.path("chapters").get(c);
            JsonNode wrote = full.path("chapters").path(c++);
            mine.put("id", chapter.path("id").asLong());
            chapters.put(wrote.path("key").asText(), chapter.path("id").asLong());
            int n = 0;
            for (JsonNode node : chapter.path("cmsTopicNodeList")) {
                nodes.put(wrote.path("nodes").path(n).path("key").asText(), node.path("id").asLong());
                ((ObjectNode) mine.path("nodes").get(n++)).put("id", node.path("id").asLong());
            }
        }
        ObjectNode rules = full.path("rules").deepCopy(), dice = dice(), story = full.path("story").deepCopy();
        dice.put("afterChapter", String.valueOf(chapters.get(dice.path("afterChapter").asText().substring(1))));
        rules.set("diceRun", dice);
        for (JsonNode end : story.path("ending").path("endings")) ((ObjectNode) end).put("chapterId", chapters.get(end.path("chapterId").asText().substring(1)));
        topic.put("id", topicId).put("configVersion", saved.path("topic").path("configVersion").asLong()).put("journeyRules", rules.toString()).put("journeyStory", story.toString());
    }

    /** 存或者发被拒了就停在这里,只报后端那一句;已经对出来的栏附在后面。 */
    private void went(int before) {
        if (refused.size() > before) fail(refused.get(before) + (lost.isEmpty() ? "" : "\n之前对出来 " + lost.size() + " 栏:" + lost));
    }

    /** 这一站要不要到场;不用到场的不许带坐标。 */
    private static boolean here(JsonNode chapter, int index) {
        for (JsonNode block : chapter.path("blocks")) if (block.path("nodeIndex").asInt(-1) == index) return block.path("locationRequired").asBoolean(true);
        return true;
    }

    private long template(JsonNode node) throws Exception {
        ObjectNode t = node.path("template").deepCopy();
        t.put("isSync", 0).put("validationMethod", 0).put("advancedConfigJson", t.remove("config").toString());
        return data(post("存玩法 " + node.path("key").asText(), ApiTemplateController.class, "/api/template/draft", t)).asLong();
    }

    /** 作者写的和存下来的一栏一栏比。 */
    private void kept(String when, JsonNode saved, JsonNode wrote) throws Exception {
        JsonNode topic = saved.path("topic");
        for (Map.Entry<String, JsonNode> one : full.path("topic").properties()) {
            boolean look = "look".equals(one.getKey());
            same(when, "主题." + one.getKey(), one.getValue(), look ? parsed(saved.path("look")) : topic.path(one.getKey()));
        }
        same(when, "骰子", parsed(wrote.path("journeyRules")).path("diceRun"), parsed(saved.path("journeyRules")).path("diceRun"));
        same(when, "结局", parsed(wrote.path("journeyStory")), parsed(saved.path("journeyStory")));
        int c = 0;
        for (JsonNode chapter : full.path("chapters")) {
            JsonNode mine = saved.path("chapters").path(c++);
            String at = "章" + c + ".";
            for (String k : new String[]{"name", "imgArr"}) if (chapter.has(k)) same(when, at + k, chapter.path(k), mine.path(k));
            // 章的简介没有地方填,是后端拿第一站以前的正文连起来的
            List<String> before = new ArrayList<>();
            for (JsonNode block : chapter.path("blocks")) {
                if ("node".equals(block.path("type").asText())) break;
                if ("text".equals(block.path("type").asText())) before.add(block.path("content").asText());
            }
            if (!String.join("\n", before).equals(mine.path("description").asText())) lost.putIfAbsent(at + "简介", when + ":该是 " + before + ",存下的是 " + mine.path("description"));
            JsonNode blocks = parsed(mine.has("blocksJson") ? mine.path("blocksJson") : mine.path("blocks"));
            for (int b = 0; b < chapter.path("blocks").size(); b++) {
                ObjectNode want = chapter.path("blocks").path(b).deepCopy();
                want.remove("nodeIndex");
                same(when, at + "正文" + (b + 1), want, blocks.path(b));
            }
            int n = 0;
            for (JsonNode node : chapter.path("nodes")) {
                JsonNode it = mine.path("cmsTopicNodeList").path(n++);
                String stop = "站." + node.path("key").asText() + ".";
                for (String k : new String[]{"name", "address", "description", "imgUrl", "nodeTime"}) same(when, stop + k, node.path(k), it.path(k));
                List<Map<String, Object>> rows = stage.db.rows("SELECT * FROM cms_member_template WHERE id=?", it.path("templateId").asLong());
                if (rows.isEmpty()) { lost.put(stop + "玩法", when + ":没有存下"); continue; }
                Map<String, Object> row = rows.get(0);
                JsonNode t = node.path("template");
                same(when, stop + "玩法名", t.path("title"), OldTheme.JSON.valueToTree(row.get("title")));
                same(when, stop + "玩法简介", t.path("description"), OldTheme.JSON.valueToTree(row.get("description")));
                same(when, stop + "题前正文", t.path("storyText"), OldTheme.JSON.valueToTree(row.get("story_text")));
                same(when, stop + "做完以后", t.path("feedbackText"), OldTheme.JSON.valueToTree(row.get("feedback_text")));
                same(when, stop + "题", t.path("config"), OldTheme.JSON.readTree((String) row.get("advanced_config_json")));
            }
        }
    }

    /** 作者写了的都要在,而且一样;后端多补的默认值不管。字的那几栏顺便记下来,回头去玩家那边找。 */
    private void same(String when, String path, JsonNode want, JsonNode got) {
        if (want.isObject()) { want.properties().forEach(one -> same(when, path + "." + one.getKey(), one.getValue(), got.path(one.getKey()))); return; }
        if (want.isArray()) {
            for (int i = 0; i < want.size(); i++) same(when, path + "[" + i + "]", want.get(i), got.path(i));
            if (got.size() != want.size()) lost.put(path, when + ":写了 " + want.size() + " 条,存下 " + got.size() + " 条");
            return;
        }
        if (want.isNull() || want.isBoolean() && !want.asBoolean() && got.isMissingNode()) return;
        if (!want.asText().equals(got.asText())) lost.putIfAbsent(path, when + ":写的是 " + want + ",存下的是 " + (got.isMissingNode() ? "没有" : got.toString()));
        if (path.matches(".*\\.(answer|match\\[\\d+])")) {
            if (path.startsWith("骰子.side.question")) secret.put(path + "(" + turn.path("side").asInt() + ")", want.asText());
            return;
        }
        if (want.isTextual() && (want.asText().startsWith("/") || want.asText().startsWith("https:") || want.asText().codePoints().anyMatch(ch -> ch > 0x2E80))) {
            written.put(path + (path.startsWith("骰子.side.question") ? "(" + turn.path("side").asInt() + ")" : ""), want.asText());
        }
    }

    // ---------- 玩家 ----------
    private void play() throws Exception {
        stage.login(PLAYER);
        playing = true;
        see("主题详情", stage.form(ApiTopicController.class, "POST", "/api/topic/info-to-user", "id", topicId));
        stage.db.insert("cms_registration", OldTheme.row("registration_no", "R" + PLAYER, "member_id", PLAYER, "owner_type", 1, "owner_id", topicId,
                "topic_id", topicId, "ticket_id", 0, "ticket_price", 0, "registration_status", 2, "payment_status", 2, "purchase_kind", 2, "original_amount", 0,
                "total_amount", 0, "payable_amount", 0, "order_num", 1, "pay_expire_time", "2026-12-21 00:00:00", "create_time", "2026-12-20 09:00:00", "expires_at", "2027-03-01 00:00:00"));
        see("报名以后的主题详情", stage.form(ApiTopicController.class, "POST", "/api/topic/info-to-user", "id", topicId));
        for (JsonNode n : turn.path("dice")) FixedWorld.dice(n.asInt());
        state();
        JsonNode at = dr("start", "pet", "peng");
        numbers(at);
        dr("points", "hp", at.path("suggest").path("hp").asText(), "sta", at.path("suggest").path("sta").asText(), "luck", at.path("suggest").path("luck").asText());
        progress();
        int stop = 0;
        for (JsonNode chapter : full.path("chapters")) for (JsonNode node : chapter.path("nodes")) stop(node, ++stop);
        roll("end");
        progress();
        see("结局", stage.form(ApiPlayProgressController.class, "GET", "/api/play/ending", "topicId", topicId, "activityId", 0));
        see("故事结局", stage.form(ApiPlayJourneyController.class, "GET", "/api/play/journey/ending", "topicId", topicId, "activityId", 0));
        see("背包", stage.form(ApiPlayJourneyReadController.class, "GET", "/api/play/journey/backpack", "topicId", topicId, "activityId", 0));
        state();
    }

    private void progress() throws Exception {
        see("路线", stage.form(ApiPlayProgressController.class, "GET", "/api/play/route-state", "topicId", topicId, "activityId", 0));
        see("站点列表", stage.form(ApiPlayProgressController.class, "GET", "/api/play/nodes", "topicId", topicId, "activityId", 0));
    }

    /** 数字不是字,单独对:三个门槛、恢复多少、骰子放在哪、安静和不弹撞球的站。 */
    private void numbers(JsonNode at) {
        JsonNode dice = full.path("dice");
        number("骰子.startNeed", dice.path("startNeed"), at.path("need").path("start"));
        number("骰子.midNeed", dice.path("midNeed"), at.path("need").path("mid"));
        number("骰子.endNeed", dice.path("endNeed"), at.path("need").path("end"));
        for (String k : new String[]{"hp", "sta", "hits"}) number("骰子.heal." + k, dice.path("heal").path(k), at.path("healTo").path(k));
        for (String k : new String[]{"afterStop", "afterLine", "afterKey", "afterPara"}) number("骰子." + k, dice.path(k), at.path("place").path(k));
        number("骰子.quietStops", dice.path("quietStops"), at.path("place").path("quiet"));
        number("骰子.noBallStops", dice.path("noBallStops"), at.path("place").path("noBall"));
    }

    private void number(String path, JsonNode want, JsonNode got) {
        if (!want.toString().equals(got.toString())) lost.put(path, "下发的是 " + got + ",写的是 " + want);
    }

    private void stop(JsonNode node, int stop) throws Exception {
        String key = node.path("key").asText();
        Long id = nodes.get(key);
        FixedWorld.pass(120);
        JsonNode now = state(), pet = full.path("dice").path("petStops").path(String.valueOf(stop));
        for (Map.Entry<String, JsonNode> one : pet.properties()) if (!"ask".equals(one.getKey())) number("骰子.petStops." + stop + "." + one.getKey(), one.getValue(), now.path("leg").path(one.getKey()));
        if (!pet.isMissingNode()) number("骰子.petPaper", full.path("dice").path("petPaper"), now.path("leg").path("paper"));
        see(key + " 这一站", stage.form(ApiPlayEncounterController.class, "GET", "/api/play/encounter", "topicId", topicId, "activityId", 0, "nodeId", id));
        if (pet.has("play")) dr("deed", "stop", stop);
        for (int i = 0; i < pet.path("ask").path("items").size(); i++) dr("ask", "stop", stop, "i", i);
        if (pet.has("ask")) dr("item", "do", "use", "stop", stop, "from", "ask");
        long session = open(key, id);
        for (int level = 1; level <= 2; level++) {
            post(key + " 看提示" + level, ApiPlayHelpController.class, "/api/play/help/advanced/use", OldTheme.JSON.createObjectNode()
                    .put("sessionId", session).put("nodeId", id).put("level", level).put("action", "HELP").put("requestId", "h" + ++request));
        }
        int seq = 0;
        for (JsonNode one : node.path("check")) { dr("check", "stop", stop, "seq", seq++, "payload", one.toString()); heal(); }
        for (JsonNode one : node.path("miss")) { act(key + " 答错", session, one); heal(); session = open(key, id); }
        for (JsonNode one : node.path("hit")) act(key + " 答对", session, one);
        see(key + " 重新打开", stage.form(ApiAdvancedPlayController.class, "GET", "/api/play/advanced/state", "sessionId", session));
        arrive(key, id);
        see(key + " 到站以后", stage.form(ApiPlayEncounterController.class, "GET", "/api/play/encounter", "topicId", topicId, "activityId", 0, "nodeId", id));
        heal();
        if (stop == full.path("dice").path("afterStop").asInt()) { roll("mid"); side(); }
        progress();
    }

    private long open(String key, Long id) throws Exception {
        return data(post(key + " 打开", ApiAdvancedPlayController.class, "/api/play/advanced/start",
                OldTheme.JSON.createObjectNode().put("topicId", topicId).put("nodeId", id).put("activityId", 0))).path("sessionId").asLong();
    }

    private void act(String name, long session, JsonNode one) throws Exception {
        FixedWorld.pass(60);
        ObjectNode body = OldTheme.JSON.createObjectNode().put("sessionId", session).put("idempotencyKey", "k" + ++request).put("action", one.get(0).asText());
        body.put("version", Integer.parseInt((String) stage.db.rows("SELECT version FROM game_runtime_session WHERE id=?", session).get(0).get("version")));
        body.set("payload", OldTheme.JSON.readTree(one.get(1).toString().replace("{pick}", turn.path("pick").asText())));
        post(name, ApiAdvancedPlayController.class, "/api/play/advanced/action", body);
    }

    private void arrive(String key, Long id) throws Exception {
        JsonNode at = data(form(key + " 到站之前", ApiPlayProgressController.class, "GET", "/api/play/action-context", "nodeId", id, "topicId", topicId, "activityId", 0));
        List<Object> q = new ArrayList<>(List.of("nodeId", id, "topicId", topicId, "activityId", 0, "routeActionId", "go" + ++request,
                "latitude", "31.2304", "longitude", "121.4737", "accuracy", "10", "locationTimestamp", String.valueOf(FixedWorld.at())));
        for (String k : new String[]{"expectedRouteVersion", "routeSessionId", "runtimeInstance", "authorityEpoch"}) if (at.hasNonNull(k)) { q.add(k); q.add(at.path(k).asText()); }
        form(key + " 到站", ApiPlayProgressController.class, "POST", "/api/play/arrive", q.toArray());
    }

    private void roll(String at) throws Exception {
        heal();
        if (dr("roll", "at", at).path(at).path("canReroll").asBoolean()) dr("accept", "at", at);
    }

    private void side() throws Exception {
        if (state().path("side").isNull()) return;
        JsonNode side = full.path("sides").path(turn.path("side").asInt());
        for (int i = 0; i < 2; i++) dr("hint", "stop", 0, "seq", i);
        int seq = 0;
        for (String kind : new String[]{"wrong", "right"}) for (JsonNode one : side.path(kind)) {
            dr("side", "seq", seq++, "payload", one.toString().replace("{side}", turn.path("pickSide").asText()));
            heal();
        }
    }

    private void heal() throws Exception {
        JsonNode now = state();
        if (!now.path("zero").isEmpty()) dr("heal", "what", "all", "seq", now.path("heals").path("hp").asInt() + now.path("heals").path("sta").asInt());
    }

    private JsonNode state() throws Exception { return data(form("骰子状态", ApiPlayCheckController.class, "GET", "/api/play/check/run/state", "topicId", topicId, "activityId", 0)); }

    private JsonNode dr(String op, Object... more) throws Exception {
        List<Object> q = new ArrayList<>(List.of("topicId", topicId, "activityId", 0));
        q.addAll(List.of(more));
        return data(form("骰子 " + op + " " + List.of(more), ApiPlayCheckController.class, "POST", "/api/play/check/run/" + op, q.toArray()));
    }

    // ---------- 记 ----------
    private String form(String name, Class<?> to, String method, String path, Object... pairs) throws Exception { return see(name, stage.form(to, method, path, pairs)); }

    private String post(String name, Class<?> to, String path, ObjectNode body) throws Exception { return see(name, stage.body(to, path, body.toString())); }

    private String see(String name, String text) throws Exception {
        where = name;
        JsonNode back = OldTheme.JSON.readTree(text.substring(4));
        if (!text.startsWith("200 ") || back.path("code").asInt() != 200) refused.add("第 " + round + " 局 " + name + " → " + text.substring(0, Math.min(400, text.length())));
        if (playing) said(back);
        return text;
    }

    /** 收集玩家收到的每一段字;藏在字里的 JSON 也拆开。 */
    private void said(JsonNode value) {
        if (value.isContainerNode()) { value.forEach(this::said); return; }
        if (!value.isTextual()) return;
        String text = value.asText();
        if (text.startsWith("{") || text.startsWith("[")) {
            try { said(OldTheme.JSON.readTree(text)); return; } catch (com.fasterxml.jackson.core.JsonProcessingException plain) { /* 就是一段字 */ }
        }
        shown.append(text).append('\u0001');
    }

    private static String flat(String text) { return text.replace("{pet}", PET).replaceAll("\\s+", ""); }

    private static JsonNode parsed(JsonNode value) throws Exception { return value.isTextual() ? OldTheme.JSON.readTree(value.asText()) : value; }

    private static JsonNode data(String text) throws Exception { return OldTheme.JSON.readTree(text.substring(4)).path("data"); }
}
