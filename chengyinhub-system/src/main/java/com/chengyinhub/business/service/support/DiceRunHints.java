package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.List;

/**
 * 掷骰的局看提示:小游戏送的、幸运换的免单(run.passes)怎么用掉,什么叫「还有没看过的提示」。
 * 纯函数:不碰库。读局、锁局、写回都由现有看提示的入口做。
 *
 * <p>哪几条看过、哪几条是免单看的,记在本局状态 {@code run.looked = {"站号":{"第几级":是不是免单}}},
 * 和用掉的免单同一次写回。只有数字,没有提示正文。
 * 答案层和跳过不算提示:免单不能白看答案。
 */
public final class DiceRunHints {
    public static final String BYPASS_KEY = "play.diceRun.bypass";
    public static final String FREE_REASON = "DICE";
    private static final String RUN = "diceRun";
    private static final String LOOKED = "looked";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final TopicRouteSession session;
    private final DiceRunRules rules;
    private final ObjectNode root;
    private final ObjectNode run;
    private final int stop;

    private DiceRunHints(TopicRouteSession session, DiceRunRules rules, ObjectNode root, int stop) {
        this.session = session;
        this.rules = rules;
        this.root = root;
        this.run = root.path(RUN).isObject() ? (ObjectNode) root.get(RUN) : root.putObject(RUN);
        this.stop = stop;
    }

    // ---- 给 M2-b ----

    /** 这一站的题有没有还没看过的提示。frozenStop 来自 {@link #frozenStop},seen 来自 {@link #seen}。 */
    public static boolean available(JsonNode frozenStop, int seen) {
        return levels(frozenStop).size() > Math.max(0, seen);
    }

    /**
     * 这一站已经看过几条。loggedLevel 是文字/选项题现有流水里的提示等级
     * (PlayAttemptLogMapper.selectMaxPuzzleHintLevel):重玩时上一局看过的也算看过。别的题传 0。
     */
    public static int seen(JsonNode frozenStop, JsonNode run, int stop, int loggedLevel) {
        JsonNode looked = looked(run, stop);
        boolean ladder = ladder(frozenStop) != null;
        int count = 0;
        for (int level : levels(frozenStop)) if (looked.has(String.valueOf(level)) || !ladder && level <= loggedLevel) count++;
        return count;
    }

    /** 冻结快照里这一站和提示有关的配置;快照里没有就是空的,不读实时模板。 */
    public static JsonNode frozenStop(JsonNode snapshot, long nodeId) {
        String id = String.valueOf(nodeId);
        JsonNode answer = snapshot == null ? null : snapshot.path(NodeJourneySnapshot.NODE_ANSWERS_KEY).path(id);
        ObjectNode out = JsonNodeFactory.instance.objectNode();
        if (answer == null) return out;
        for (String key : new String[] {"hint1", "hint2", "hintLadder", "advancedConfigJson"}) {
            if (answer.hasNonNull(key)) out.set(key, answer.get(key));
        }
        // 和 PlayHelpApplication.frozenLadder 同一个先后:节点答案、整份进阶配置串、nodeConfigs。
        JsonNode ladder = snapshot.path("nodeConfigs").path(id).path("hintLadder");
        if (ladder.isArray() && !out.has("hintLadder") && out.path("advancedConfigJson").asText("").trim().isEmpty()) {
            out.set("hintLadder", ladder);
        }
        return out;
    }

    /** 这一站在全部站里的固定序号,从 1 数;认不出来是 0。 */
    public static int stopOf(JsonNode snapshot, JsonNode state, long nodeId) {
        List<Long> ids = new ArrayList<Long>();
        for (JsonNode id : state.path("nodeOrder")) ids.add(id.asLong());
        if (ids.isEmpty()) for (JsonNode one : snapshot.path("routeStations")) ids.add(one.path("nodeId").asLong());
        if (ids.isEmpty()) {
            Iterator<String> keys = state.path("nodeStates").fieldNames();
            while (keys.hasNext()) ids.add(Long.valueOf(keys.next()));
        }
        return ids.indexOf(nodeId) + 1;
    }

    // ---- 给看提示的三个入口 ----

    /** 有掷骰的个人局才有局号;组队局、没开局、没有掷骰都是 null。只看冻结快照。 */
    public static Long runId(JsonNode snapshot) {
        if (snapshot == null) return null;
        JsonNode rules = snapshot.path(NodeJourneySnapshot.JOURNEY_RULES_KEY);
        boolean dice = rules.isTextual() ? rules.asText().contains("\"" + RUN + "\"") : rules.has(RUN);
        long id = snapshot.path("contentRouteSessionId").asLong();
        return dice && id > 0 ? Long.valueOf(id) : null;
    }

    /** 打开这一局的掷骰状态;不掷、已结束、急停都是 null,调用方照旧走。 */
    public static DiceRunHints open(TopicRouteSession session, long nodeId,
            com.chengyinhub.system.service.ISysConfigService configs) {
        if (session == null || !Integer.valueOf(TopicRouteSession.STATUS_RUNNING).equals(session.getStatus())) return null;
        String snapshot = session.getConfigSnapshotJson();
        // 没有掷骰的局到这里就回去了:不解析、不查参数。
        if (snapshot == null || !snapshot.contains(RUN) || session.getStateJson() == null) return null;
        DiceRunRules rules = DiceRunRules.frozen(snapshot);
        if (rules == null || bypassed(configs)) return null;
        try {
            JsonNode state = JSON.readTree(session.getStateJson());
            int stop = state.isObject() ? stopOf(JSON.readTree(snapshot), state, nodeId) : 0;
            return stop == 0 ? null : new DiceRunHints(session, rules, (ObjectNode) state, stop);
        } catch (com.fasterxml.jackson.core.JsonProcessingException broken) {
            throw new IllegalStateException("本局状态读不出来", broken);
        }
    }

    /** 这一级这一次免单:有免单、没看过、不是答案。 */
    public boolean waives(int level, String type) {
        return run.path("passes").path(String.valueOf(stop)).asInt() > 0 && clue(type)
                && !looked(run, stop).has(String.valueOf(level));
    }

    /** 文字/选项题看到第几级了。loggedLevel 只含花了分的。 */
    public int seenLevel(int loggedLevel) {
        int max = loggedLevel;
        Iterator<String> levels = looked(run, stop).fieldNames();
        while (levels.hasNext()) max = Math.max(max, Integer.parseInt(levels.next()));
        return max;
    }

    /** 文字/选项题这一级按第几级扣分:免单看过的不算进去。 */
    public int costLevel(int level) {
        int free = 0;
        for (JsonNode one : looked(run, stop)) if (one.asBoolean()) free++;
        return Math.max(1, level - free);
    }

    /** 第一次看到一条或一起给的几条。重看不要调:免单只在这里用掉。 */
    public DiceRunHints look(boolean waived, int... levels) {
        ObjectNode all = run.path(LOOKED).isObject() ? (ObjectNode) run.get(LOOKED) : run.putObject(LOOKED);
        String key = String.valueOf(stop);
        ObjectNode mine = all.path(key).isObject() ? (ObjectNode) all.get(key) : all.putObject(key);
        for (int level : levels) mine.put(String.valueOf(level), waived);
        DiceRunExtras.apply(rules, run, "look", JsonNodeFactory.instance.objectNode().put("stop", stop), null);
        return this;
    }

    /** 要写回的这一局;版本号不动,由 updateStateCas 比对并加一。 */
    public TopicRouteSession saved() {
        session.setStateJson(root.toString());
        session.setUpdateTime(new Date());
        return session;
    }

    /** 提示列表:下一条没看过的标成免费,别的一字不动。 */
    public List<PlayHelpUsagePolicy.LevelView> mark(List<PlayHelpUsagePolicy.LevelView> views) {
        List<PlayHelpUsagePolicy.LevelView> out = new ArrayList<PlayHelpUsagePolicy.LevelView>(views);
        for (int i = 0; i < out.size(); i++) {
            PlayHelpUsagePolicy.LevelView v = out.get(i);
            if (!v.usable() || v.unlocked() || !waives(v.level(), v.type())) continue;
            out.set(i, new PlayHelpUsagePolicy.LevelView(v.level(), v.type(), true, false, true, 0, v.freeQuota(),
                    v.reason(), null, v.kind(), v.topic(), FREE_REASON, v.locked(), v.unlockInSec(), v.tag(), v.lockText()));
            break;
        }
        return out;
    }

    // ---- 里面用的 ----

    /** 能看的提示有哪几级。配了阶梯只认阶梯,和旧入口的闸一致。 */
    private static List<Integer> levels(JsonNode frozenStop) {
        List<Integer> out = new ArrayList<Integer>();
        if (frozenStop == null) return out;
        JsonNode ladder = ladder(frozenStop);
        if (ladder != null) {
            for (PlayHelpUsagePolicy.LevelSpec spec : PlayHelpUsagePolicy.levels(ladder)) {
                if (spec.usable() && clue(spec.type())) out.add(spec.level());
            }
            return out;
        }
        if (!frozenStop.path("hint1").asText("").trim().isEmpty()) out.add(1);
        if (!frozenStop.path("hint2").asText("").trim().isEmpty()) out.add(2);
        return out;
    }

    /** 空阶梯当没配。 */
    private static JsonNode ladder(JsonNode frozenStop) {
        JsonNode ladder = frozenStop == null ? null : frozenStop.get("hintLadder");
        if (ladder == null && frozenStop != null && !frozenStop.path("advancedConfigJson").asText("").trim().isEmpty()) {
            try {
                ladder = JSON.readTree(frozenStop.get("advancedConfigJson").asText()).get("hintLadder");
            } catch (com.fasterxml.jackson.core.JsonProcessingException broken) {
                ladder = null;
            }
        }
        return ladder != null && ladder.isArray() && ladder.size() > 0 ? ladder : null;
    }

    private static boolean clue(String type) {
        return !PlayHelpUsagePolicy.TYPE_ANSWER.equals(type) && !PlayHelpUsagePolicy.TYPE_SKIP.equals(type);
    }

    private static JsonNode looked(JsonNode run, int stop) {
        return run == null ? JsonNodeFactory.instance.objectNode() : run.path(LOOKED).path(String.valueOf(stop));
    }

    /** 读不到当没停。 */
    private static boolean bypassed(com.chengyinhub.system.service.ISysConfigService configs) {
        if (configs == null) return false;
        try {
            return "true".equalsIgnoreCase(configs.selectConfigByKey(BYPASS_KEY));
        } catch (RuntimeException unreadable) {
            return false;
        }
    }
}
