package com.chengyinhub.business.service.support.reactive;

import com.chengyinhub.business.service.support.StoryVocabulary;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * ReactiveLineEngine:纯函数选句(不查库、不写库)。事实 → 规则 → 台词。
 *
 * <p>选择顺序(确定、可测):
 * <ol>
 *   <li>候选:concept 与 channel 都对上;规则绑了 nodeId 的只在该节点生效;</li>
 *   <li>过滤:criteria 用 {@code TopicRouteEngine.conditionsPass} 在 FactQuery 视图上求值;once / cooldown 读 memory.*;</li>
 *   <li>排序:priority 高者先(Hades 的主线 &gt; 回应 &gt; 闲聊分层),同层条件多者先(Valve「最具体者胜」),
 *       再同则绑节点的先于全主题的;</li>
 *   <li>并列组里先挑说得最少的(Yarn saliency 的「新鲜度」),再按 weight 用种子随机;</li>
 *   <li>规则内的台词按 weight 随机,但不连续重复上一句。</li>
 * </ol>
 * 没有任何规则命中时返回 null,调用方退回自己原来的文案(发布门 lint 要求每个用到的 concept×channel 有兜底规则)。
 *
 * <p>写回由 {@link #commit} 完成,调用方必须把它与自己的回执放进同一次 {@code updateStateCas}。
 */
public final class ReactiveLineEngine {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final TopicRouteEngine conditions = new TopicRouteEngine();

    /** 一次查询。nodeId 可空(非站点触发)。memoryWritable=false 时 once≠NONE 的规则一律跳过(宁可不说,不重复说)。 */
    public static final class Query {
        public final String concept;
        public final String channel;
        public final boolean memoryWritable;
        public final long seed;

        public Query(String concept, String channel, boolean memoryWritable, long seed) {
            this.concept = concept;
            this.channel = channel;
            this.memoryWritable = memoryWritable;
            this.seed = seed;
        }
    }

    /** 选中的一句。lineKey = ruleId/lineId,稳定,可作 TTS 缓存键与审计键。 */
    public static final class Selection {
        private final String ruleId;
        private final String lineId;
        private final int lineIndex;
        private final String text;
        private final String speaker;
        private final String voice;
        private final String concept;
        private final String channel;
        private final int priority;
        private final int specificity;
        private final JsonNode effects;

        Selection(JsonNode rule, int lineIndex, int specificity) {
            JsonNode line = rule.path("lines").get(lineIndex);
            this.ruleId = rule.path("id").asText();
            this.lineId = line.path("id").asText();
            this.lineIndex = lineIndex;
            this.text = line.path("text").asText();
            this.speaker = rule.path("speaker").asText("");
            this.voice = line.path("voice").asText("");
            this.concept = rule.path("concept").asText();
            this.channel = rule.path("channel").asText();
            this.priority = rule.path("priority").asInt(0);
            this.specificity = specificity;
            this.effects = rule.path("effects").isArray() ? rule.path("effects").deepCopy() : JSON.createArrayNode();
        }

        public String getRuleId() { return ruleId; }
        public String getLineId() { return lineId; }
        public String getLineKey() { return ruleId + "/" + lineId; }
        public int getLineIndex() { return lineIndex; }
        public String getText() { return text; }
        public String getSpeaker() { return speaker; }
        public String getVoice() { return voice; }
        public String getConcept() { return concept; }
        public String getChannel() { return channel; }
        public int getPriority() { return priority; }
        public int getSpecificity() { return specificity; }
        public JsonNode getEffects() { return effects; }

        /** 下发给客户端的形状(两端渲染器读这几个键;新增键只能追加)。 */
        public Map<String, Object> toPayload() {
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("text", text);
            if (!speaker.isEmpty()) out.put("speaker", speaker);
            out.put("channel", channel);
            out.put("concept", concept);
            out.put("ruleId", ruleId);
            out.put("lineId", getLineKey());
            if (!voice.isEmpty()) out.put("voice", voice);
            return out;
        }
    }

    /** reactive 段里的规则数组(缺段 / 形状不对 = 空)。接受整个 journeyStory 根或 reactive 段本身。 */
    public static JsonNode rules(JsonNode storyOrReactive) {
        if (storyOrReactive == null || !storyOrReactive.isObject()) return JSON.createArrayNode();
        JsonNode reactive = storyOrReactive.has("rules") ? storyOrReactive : storyOrReactive.path("reactive");
        JsonNode rules = reactive.path("rules");
        return rules.isArray() ? rules : JSON.createArrayNode();
    }

    public static JsonNode parseStory(String journeyStoryJson) {
        if (journeyStoryJson == null || journeyStoryJson.trim().isEmpty()) return JSON.createObjectNode();
        try {
            JsonNode root = JSON.readTree(journeyStoryJson);
            return root != null && root.isObject() ? root : JSON.createObjectNode();
        } catch (Exception unusable) {
            return JSON.createObjectNode();
        }
    }

    /** 这份配置里有没有该出口的规则(没有就别查了,调用方直接走旧逻辑)。 */
    public static boolean hasSlot(JsonNode storyOrReactive, String concept, String channel) {
        for (JsonNode rule : rules(storyOrReactive)) {
            if (concept.equals(rule.path("concept").asText()) && channel.equals(rule.path("channel").asText())) return true;
        }
        return false;
    }

    public Selection select(JsonNode storyOrReactive, Query query, FactQuery facts) {
        if (query == null || facts == null) return null;
        TopicRouteEngine.State view = facts.build();
        TopicRouteEngine.State run = facts.runState();
        Long nodeId = facts.nodeId();
        List<JsonNode> eligible = new ArrayList<JsonNode>();
        for (JsonNode rule : rules(storyOrReactive)) {
            if (!query.concept.equals(rule.path("concept").asText())) continue;
            if (!query.channel.equals(rule.path("channel").asText())) continue;
            if (rule.has("nodeId") && (nodeId == null || rule.path("nodeId").asLong() != nodeId)) continue;
            if (!rule.path("lines").isArray() || rule.path("lines").size() == 0) continue;
            if (suppressed(rule, run, facts, query)) continue;
            if (!criteriaPass(rule, view, nodeId)) continue;
            eligible.add(rule);
        }
        if (eligible.isEmpty()) return null;
        JsonNode best = null;
        int[] bestKey = null;
        List<JsonNode> ties = new ArrayList<JsonNode>();
        for (JsonNode rule : eligible) {
            int[] key = rank(rule);
            int cmp = bestKey == null ? 1 : compare(key, bestKey);
            if (cmp > 0) { best = rule; bestKey = key; ties.clear(); ties.add(rule); }
            else if (cmp == 0) ties.add(rule);
        }
        Random random = new Random(query.seed ^ ((long) query.concept.hashCode() << 16) ^ query.channel.hashCode());
        // 新鲜度:并列组里只留说得最少的
        int least = Integer.MAX_VALUE;
        for (JsonNode rule : ties) least = Math.min(least, said(run, rule.path("id").asText()));
        List<JsonNode> fresh = new ArrayList<JsonNode>();
        for (JsonNode rule : ties) if (said(run, rule.path("id").asText()) == least) fresh.add(rule);
        JsonNode chosen = weighted(fresh, random, "weight");
        if (chosen == null) chosen = best;
        int lineIndex = pickLine(chosen, run, random);
        return new Selection(chosen, lineIndex, specificity(chosen.path("criteria")));
    }

    /**
     * 写回:规则效果(只允许 counter./relation. 的 SET/INC 与 tag.* 的 ADD_TAG,保存闸已限定)+ memory.*。
     * r17 R3A:效果只对服务端判定的触发点生效;客户端能反复问的触发点只记 memory.*,不改分支 / 结局会读的数值
     * (老主题快照里已经写了的也不执行)。
     * 改的是调用方传入的真实本局 state;调用方负责与回执同一次 CAS 提交。
     */
    public void commit(TopicRouteEngine.State state, Selection selection, long nowEpochSec) {
        if (state == null || selection == null) return;
        if (ReactiveVocabulary.EFFECT_CONCEPTS.contains(selection.getConcept())) {
            conditions.applyEffects(selection.getEffects(), state);
        }
        Map<String, Number> vars = state.getVariables();
        String id = selection.getRuleId();
        Number said = vars.get(ReactiveVocabulary.MEMORY_SAID + id);
        vars.put(ReactiveVocabulary.MEMORY_SAID + id, (said == null ? 0 : said.intValue()) + 1);
        if (nowEpochSec > 0) vars.put(ReactiveVocabulary.MEMORY_AT + id, nowEpochSec);
        vars.put(ReactiveVocabulary.MEMORY_LAST + id, selection.getLineIndex() + 1);
    }

    /** 条件个数(Valve 的「具体程度」):AND/顶层数组求和,OR 取最小,NOT 看里面。 */
    public static int specificity(JsonNode criteria) {
        if (criteria == null || criteria.isNull() || criteria.isMissingNode()) return 0;
        if (criteria.isArray()) {
            int sum = 0;
            for (JsonNode item : criteria) sum += specificity(item);
            return sum;
        }
        String op = criteria.path("op").asText("");
        if (StoryVocabulary.AND.equals(op)) return specificity(criteria.path("conditions"));
        if (StoryVocabulary.OR.equals(op)) {
            int min = Integer.MAX_VALUE;
            for (JsonNode child : criteria.path("conditions")) min = Math.min(min, specificity(child));
            return min == Integer.MAX_VALUE ? 0 : min;
        }
        if (StoryVocabulary.NOT.equals(op)) return specificity(criteria.path("condition"));
        return 1;
    }

    static int[] rank(JsonNode rule) {
        return new int[] { rule.path("priority").asInt(0), specificity(rule.path("criteria")), rule.has("nodeId") ? 1 : 0 };
    }

    static int compare(int[] a, int[] b) {
        for (int i = 0; i < a.length; i++) if (a[i] != b[i]) return Integer.compare(a[i], b[i]);
        return 0;
    }

    private boolean suppressed(JsonNode rule, TopicRouteEngine.State run, FactQuery facts, Query query) {
        String id = rule.path("id").asText();
        String once = rule.path("once").asText(ReactiveVocabulary.ONCE_NONE);
        if (!ReactiveVocabulary.ONCE_NONE.equals(once)) {
            if (!query.memoryWritable) return true;
            if (said(run, id) > 0) return true;
            if (ReactiveVocabulary.ONCE_MEMBER.equals(once) && facts.memberSaid().contains(id)) return true;
        }
        int cooldown = rule.path("cooldownSec").asInt(0);
        if (cooldown > 0) {
            Number at = run.getVariables().get(ReactiveVocabulary.MEMORY_AT + id);
            if (at != null && facts.nowEpochSec() > 0 && facts.nowEpochSec() - at.longValue() < cooldown) return true;
        }
        return false;
    }

    private boolean criteriaPass(JsonNode rule, TopicRouteEngine.State view, Long nodeId) {
        JsonNode criteria = rule.path("criteria");
        if (!criteria.isArray() || criteria.size() == 0) return true;
        try {
            return conditions.conditionsPass(withNode(criteria, nodeId), view);
        } catch (RuntimeException brokenRule) {
            return false;       // 坏规则不说话,不打断游戏(保存闸 + 发布门已拦形状)
        }
    }

    /** {node} 占位换成当前节点;没有节点时含占位的条件一律不成立。 */
    static JsonNode withNode(JsonNode criteria, Long nodeId) {
        String raw = criteria.toString();
        if (!raw.contains(ReactiveVocabulary.NODE_PLACEHOLDER)) return criteria;
        String replaced = raw.replace(ReactiveVocabulary.NODE_PLACEHOLDER, nodeId == null ? "none" : String.valueOf(nodeId));
        try { return JSON.readTree(replaced); } catch (Exception e) { return JSON.createArrayNode(); }
    }

    private static int said(TopicRouteEngine.State run, String ruleId) {
        Number n = run.getVariables().get(ReactiveVocabulary.MEMORY_SAID + ruleId);
        return n == null ? 0 : n.intValue();
    }

    private static int pickLine(JsonNode rule, TopicRouteEngine.State run, Random random) {
        ArrayNode lines = (ArrayNode) rule.path("lines");
        if (lines.size() == 1) return 0;
        Number last = run.getVariables().get(ReactiveVocabulary.MEMORY_LAST + rule.path("id").asText());
        int skip = last == null ? -1 : last.intValue() - 1;
        List<JsonNode> pool = new ArrayList<JsonNode>();
        List<Integer> index = new ArrayList<Integer>();
        for (int i = 0; i < lines.size(); i++) {
            if (i == skip) continue;
            pool.add(lines.get(i));
            index.add(i);
        }
        JsonNode picked = weighted(pool, random, "weight");
        return picked == null ? 0 : index.get(pool.indexOf(picked));
    }

    private static JsonNode weighted(List<JsonNode> items, Random random, String field) {
        if (items.isEmpty()) return null;
        int total = 0;
        for (JsonNode item : items) total += Math.max(1, item.path(field).asInt(1));
        int roll = random.nextInt(total);
        for (JsonNode item : items) {
            roll -= Math.max(1, item.path(field).asInt(1));
            if (roll < 0) return item;
        }
        return items.get(items.size() - 1);
    }
}
