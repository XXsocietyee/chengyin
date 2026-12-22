package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * r17 #13「选择算数」发布闸(g1 R1/R6、c2-P1-6:37 个 ADD_TAG、0 个 HAS_TAG)。纯函数,无 IO。
 *
 * <p>只看真正让玩家选的分支(至少一个步骤有 ≥2 个选项;只有终点 / 单选项的反馈段不算选择)。
 * 「写下的状态」= 选项 effects 里 ADD_TAG 的 tag 与 SET / INC 的 var;「回收」= 任意条件里的
 * {@code HAS_TAG} value 或比较条件的 {@code var}(结局读 counter.disposition 与读 tag 同样算数)。
 * 选项改了角色信任({@code trust})也算有回响:信任由角色结局 / 「X会记住这件事」读取。
 *
 * <p>对本主题每个启用了 {@code branch} 的站点:
 * <ol>
 *   <li><b>没有效果的分支禁止发布</b>:所有选项都没写 {@code effects} / {@code trust},且只有一个终点结果码
 *       (不改路线走向)= 选什么都一样。</li>
 *   <li><b>终局分支</b>(路线最后一站上的分支)至少有一个选项 {@code ADD_TAG} 一个<b>结局会读</b>的 tag
 *       (journeyStory {@code ending} 段里的 {@code HAS_TAG})。</li>
 *   <li><b>中途分支</b>写下的 tag 至少有一个被 {@code HAS_TAG} 回收(结局、章节条件块、路线边、玩法条件…任意处)。</li>
 * </ol>
 *
 * <p>只在发布时跑;已发布快照、运行期与保存期都不受影响。默认关({@link #CONFIG_KEY})。
 */
public final class BranchChoiceLint {
    private static final ObjectMapper JSON = new ObjectMapper();

    /** 一站的分支:站点 id + 该站高级玩法配置(按路线顺序给)。 */
    public record Station(Long nodeId, JsonNode config) {}

    /**
     * r17 L11 自检 #2:阻断式 lint 默认关。业主跑 {@code sql/draft_20261222_r17_branch_choice_lint_on.sql}
     * (sys_config 写 {@code true})后才在发布时拦;没有这行 / 不是 true = 不拦,已有内容照旧能重新发布。
     */
    public static final String CONFIG_KEY = "topic.publish.branchChoiceLint";

    /** sys_config 原值 → 是否开启;只认 true(大小写 / 首尾空白不论),其余一律关。 */
    public static boolean enabled(String raw) {
        return raw != null && "true".equalsIgnoreCase(raw.trim());
    }

    private BranchChoiceLint() {
    }

    /**
     * @param stations  路线顺序的站点(最后一个 = 终局站)
     * @param readRoots 可能含 {@code HAS_TAG} 的所有冻结内容(章节块、路线图、主题配置…)
     * @param storyJson 生效的 journeyStory 原文(可空)
     * @return 问题清单;空 = 通过
     */
    public static List<String> problems(List<Station> stations, List<JsonNode> readRoots, String storyJson) {
        List<String> problems = new ArrayList<>();
        if (stations == null || stations.isEmpty()) return problems;
        JsonNode story = parse(storyJson);
        Set<String> endingReads = new LinkedHashSet<>();
        collectReads(story.path("ending"), endingReads);
        Set<String> anyReads = new LinkedHashSet<>(endingReads);
        collectReads(story, anyReads);
        if (readRoots != null) for (JsonNode root : readRoots) collectReads(root, anyReads);
        for (Station station : stations) {
            if (station != null && station.config() != null) collectReads(station.config(), anyReads);
        }

        int last = stations.size() - 1;
        for (int index = 0; index <= last; index++) {
            Station station = stations.get(index);
            JsonNode branch = station == null || station.config() == null ? null : station.config().get("branch");
            if (branch == null || !branch.isObject() || !branch.path("enabled").asBoolean(false)) continue;
            String where = "站点 " + station.nodeId() + " 的分支";
            Set<String> written = new LinkedHashSet<>();
            boolean anyEffect = false;
            boolean trust = false;
            boolean choice = false;
            Set<String> outcomes = new LinkedHashSet<>();
            for (JsonNode step : branch.path("steps")) {
                if (step.path("options").size() >= 2) choice = true;
                if (step.path("terminal").asBoolean(false)) outcomes.add(step.path("outcomeCode").asText(""));
                for (JsonNode option : step.path("options")) {
                    JsonNode effects = option.path("effects");
                    if (effects.isArray() && effects.size() > 0) anyEffect = true;
                    if (option.path("trust").isArray() && option.path("trust").size() > 0) { anyEffect = true; trust = true; }
                    for (JsonNode effect : effects) {
                        String op = effect.path("op").asText("");
                        String key = "ADD_TAG".equals(op) ? effect.path("value").asText(effect.path("tag").asText(""))
                                : "SET".equals(op) || "INC".equals(op) ? effect.path("var").asText("") : "";
                        if (!key.trim().isEmpty()) written.add(key.trim());
                    }
                }
            }
            if (!choice) continue;
            if (!anyEffect && outcomes.size() <= 1) {
                problems.add(where + "没有任何效果(不写状态、不改信任、不改走向),选什么都一样,不能发布");
                continue;
            }
            if (trust) continue;
            if (index == last) {
                if (written.stream().noneMatch(endingReads::contains)) {
                    problems.add(where + "是终局分支,至少要有一个选项写下结局会读的状态(结局条件里的 HAS_TAG 或比较的 var)");
                }
            } else if (written.stream().noneMatch(anyReads::contains)) {
                problems.add(where + "写下的状态没有任何 HAS_TAG / 条件回收,至少要在后面的章节、结局或站点里回应一次");
            }
        }
        return problems;
    }

    /** 有问题就整笔拒发布,一次列全。 */
    public static void assertPublishable(List<Station> stations, List<JsonNode> readRoots, String storyJson) {
        List<String> problems = problems(stations, readRoots, storyJson);
        if (!problems.isEmpty()) throw new IllegalArgumentException("选择没有回响:" + String.join(";", problems));
    }

    private static final Set<String> COMPARE_OPS = Set.of("EQ", "NE", "GT", "GTE", "LT", "LTE");

    /** 递归收集条件读口:{@code HAS_TAG.value} 与比较条件的 {@code var};字符串里嵌的 JSON(冻结的 journeyStory)不展开。 */
    static void collectReads(JsonNode node, Set<String> out) {
        if (node == null || node.isMissingNode() || node.isNull()) return;
        if (node.isObject()) {
            String op = node.path("op").asText("");
            if ("HAS_TAG".equals(op) && node.path("value").isTextual()) out.add(node.path("value").asText().trim());
            if (COMPARE_OPS.contains(op) && node.path("var").isTextual()) out.add(node.path("var").asText().trim());
            Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext()) collectReads(fields.next().getValue(), out);
        } else if (node.isArray()) {
            for (JsonNode child : node) collectReads(child, out);
        }
    }

    private static JsonNode parse(String raw) {
        if (raw == null || raw.trim().isEmpty()) return JSON.createObjectNode();
        try {
            JsonNode node = JSON.readTree(raw);
            return node == null ? JSON.createObjectNode() : node;
        } catch (Exception unusable) {
            return JSON.createObjectNode();
        }
    }
}
