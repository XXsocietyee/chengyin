package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.TopicRouteSession;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * r17 R3A:本局按哪一版计分规则玩到底。
 *
 * <p>D1=C 的代价(答错 −15、服务端冷却、PICK 限次、看答案门槛、指认限次、到站免费提示)只对**开局时**
 * 由服务端盖上版本号的局生效。版本号写在冻结快照根层,与本局冻结内容同一次 insert 落库:
 * <ul>
 *   <li>上线前已经开局的局没有这个键 —— 免费重答、原提示价格,一直到结束;</li>
 *   <li>站内玩法局({@code game_runtime_session})从所属路线局 / 共享局抄同一个版本号,不自己判断;</li>
 *   <li>盖章一律覆盖快照里原有的同名键:主题内容带不进来,客户端也没有任何途径写它。</li>
 * </ul>
 */
public final class RunScoringVersion {
    /** 冻结快照根层字段名。 */
    public static final String FIELD = "answerScoringVersion";
    /** 1 = D1=C 代价规则(2026-12-21)。 */
    public static final int CURRENT = 1;
    /**
     * sys_config 总开关:{@code false / 0 / off / no} = 关掉代价(不用发版);没有这一行或其他值 = 开(只对带版本号的局)。
     * 开关关着时开的新局不盖章,之后再打开也不补收。
     */
    public static final String CONFIG_KEY = "play.answer_cost.enabled";

    private static final ObjectMapper JSON = new ObjectMapper();

    private RunScoringVersion() {
    }

    /** 开关取值;缺省 = 开。 */
    public static boolean switchOn(String configValue) {
        String v = configValue == null ? "" : configValue.trim().toLowerCase(java.util.Locale.ROOT);
        return !("false".equals(v) || "0".equals(v) || "off".equals(v) || "no".equals(v));
    }

    /** 开局盖章(只在建局时调用一次);{@code on=false} 时确保快照里没有版本号。 */
    public static void stamp(ObjectNode frozenRoot, boolean on) {
        if (frozenRoot == null) return;
        if (on) frozenRoot.put(FIELD, CURRENT);
        else frozenRoot.remove(FIELD);
    }

    /** 这份冻结快照(路线局 / 共享局 / 站内玩法局)带不带版本号。形状不对按没有处理。 */
    public static boolean versioned(JsonNode frozenRoot) {
        JsonNode value = frozenRoot == null ? null : frozenRoot.get(FIELD);
        return value != null && value.isIntegralNumber() && value.asInt() >= 1;
    }

    public static boolean versioned(TopicRouteSession session) {
        return versioned(root(session));
    }

    /**
     * 本局的基础作答(文字 / 选项)会不会结算解谜分。通用个人任务局({@code gameplayRuntime.quests})只把答对记成到达事实,
     * 由任务结算,没有解谜分、也不能「看答案」过站 —— 在那里限次会把玩家永久卡住,所以不收代价。
     */
    public static boolean chargesBasicAnswers(TopicRouteSession session) {
        JsonNode root = root(session);
        return versioned(root) && !playerTaskRun(root.get("themeConfig"));
    }

    /** 主题配置是否按「个人任务」结算(与路线运行时 genericPlayer 同一判据,只此一处)。 */
    public static boolean playerTaskRun(JsonNode themeConfig) {
        if (themeConfig == null) return false;
        JsonNode game = themeConfig.path("gameplayRuntime");
        return "PLAYER".equals(game.path("runtimeScope").asText("PLAYER")) && game.path("quests").size() > 0;
    }

    private static JsonNode root(TopicRouteSession session) {
        String raw = session == null ? null : session.getConfigSnapshotJson();
        if (raw == null || raw.isBlank()) return null;
        try {
            return JSON.readTree(raw);
        } catch (Exception unusableSnapshot) {
            return null;
        }
    }
}
