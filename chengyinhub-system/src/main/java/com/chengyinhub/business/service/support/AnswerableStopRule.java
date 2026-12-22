package com.chengyinhub.business.service.support;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import com.chengyinhub.business.domain.vo.PublicationProblem;
import com.chengyinhub.business.exception.TopicPublicationContentException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * QA-407:发布时拒绝「没人答得出来」的问答站。
 *
 * <p>判据只读正式发布冻结出的那份快照({@code nodeAnswers} + {@code routeStations}),与
 * {@code PlayBasicCommandApplication.answer} 判对错读的是同一份冻结字段:
 * <ul>
 *   <li>validationMethod=3(选择题):题目非空;A–D 至少两个非空选项;非空选项去首尾空白后互不相同;
 *       正确答案去空白、忽略大小写后是 A–D 之一(与答题口 {@code trim().equalsIgnoreCase} 同口径),
 *       且指向一个非空选项。</li>
 *   <li>validationMethod=1(填空题):标准答案去空白后非空。</li>
 * </ul>
 *
 * <p>通用任务路线({@code themeConfig.gameplayRuntime.quests} 非空)不在此列:那类路线的普通答题口
 * 直接拒绝({@code genericPlayer} ⇒「通用个人任务请使用任务结算」),站点由任务结算按特殊玩法题组判定,
 * 其题组已由 {@code TopicRoutePublicationCompiler.validateGameplayRuntime} 校验。普通路线上特殊玩法
 * 只是答题前的闸({@code AdvancedGameRuntimeServiceImpl.completeGate}),不能替代基础题,所以照样要查。
 *
 * <p>只在「让路线公开」的写口({@code TopicPublicationService.persistRouteSnapshot})与发布预检调用;
 * 草稿保存、已发布头、开局冻结({@code freezePublishedJourney})与只读后台都不经过这里。
 */
public final class AnswerableStopRule {

    public static final String CODE = "QUESTION_UNANSWERABLE";
    private static final String[] OPTION_KEYS = {"A", "B", "C", "D"};
    private static final int MAX_NAME = 16;
    private static final ObjectMapper JSON = new ObjectMapper();

    private AnswerableStopRule() {
    }

    /** 正式发布写口:有一站答不出来就整笔拒绝(调用方事务回滚),消息指名第一站。 */
    public static void assertAnswerable(String frozenSnapshot) {
        if (frozenSnapshot == null || frozenSnapshot.trim().isEmpty()) return;
        JsonNode frozen;
        try {
            frozen = JSON.readTree(frozenSnapshot);
        } catch (Exception unreadable) {
            // 坏快照由写口自己的校验拒绝(修订写入要求合法 JSON 对象),这里不另造一种错误。
            return;
        }
        assertAnswerable(frozen);
    }

    public static void assertAnswerable(JsonNode frozen) {
        List<PublicationProblem> problems = problems(frozen);
        if (problems.isEmpty()) return;
        String first = problems.get(0).getMessage();
        throw new TopicPublicationContentException.InvalidArgument(first,
                new IllegalArgumentException(first), problems);
    }

    /** 逐站列出答不出来的问答站;没有问题返回空表。 */
    public static List<PublicationProblem> problems(JsonNode frozen) {
        if (frozen == null || !frozen.isObject()) return Collections.emptyList();
        if (frozen.path("themeConfig").path("gameplayRuntime").path("quests").size() > 0) return Collections.emptyList();
        JsonNode answers = frozen.path(NodeJourneySnapshot.NODE_ANSWERS_KEY);
        List<PublicationProblem> problems = new ArrayList<PublicationProblem>();
        for (JsonNode station : frozen.path("routeStations")) {
            long nodeId = station.path("nodeId").asLong();
            String message = refusal(station.path("nodeName").asText(null), nodeId,
                    answers.path(String.valueOf(nodeId)), frozen.path("nodeConfigs").path(String.valueOf(nodeId)));
            if (message != null) problems.add(PublicationProblem.at(CODE, nodeId,
                    "nodes[nodeId=" + nodeId + "].template", message));
        }
        return problems;
    }

    static String refusal(String stationName, long nodeId, JsonNode answer) {
        return refusal(stationName, nodeId, answer, null);
    }

    /**
     * 一站的判定;能答返回 null,否则返回给作者看的短句(小程序 60 字闸内)。
     *
     * <p>基础题全空、题目只写在高级玩法 qa 段(PICK/TYPE)的站:小程序编辑器重存时按既有约定把它存成
     * validationMethod=0,交给高级玩法判题({@code pages/publish/temp/index.js resolveValidationMethod} ③)。
     * 判题口径不改,这里拒绝并提示作者重存。
     */
    static String refusal(String stationName, long nodeId, JsonNode answer, JsonNode nodeConfig) {
        if (answer == null || !answer.isObject()) return null;
        int method = answer.path("validationMethod").asInt(0);
        String where = label(stationName, nodeId);
        if ((method == 1 || method == 3) && plainQuestionEmpty(answer) && advancedQuestion(nodeConfig))
            return where + "的题目只写在高级玩法里，请重新打开这一站保存一次再发布";
        if (method == 1) {
            return blank(answer.path("questionAnswer").asText(null)) ? where + "是填空题，请填写正确答案" : null;
        }
        if (method != 3) return null;
        String question = answer.path("templatePresentation").path("questionName").asText(null);
        if (blank(question)) return where + "是选择题，请填写题目";
        Set<String> seen = new HashSet<String>();
        int filled = 0;
        for (String key : OPTION_KEYS) {
            String option = answer.path("question" + key).asText(null);
            if (blank(option)) continue;
            filled++;
            if (!seen.add(option.trim())) return where + "是选择题，选项不能重复";
        }
        String correct = answer.path("correctAnswer").asText(null);
        String normalized = correct == null ? "" : correct.trim().toUpperCase(java.util.Locale.ROOT);
        boolean pointsToOption = normalized.length() == 1 && "ABCD".contains(normalized)
                && !blank(answer.path("question" + normalized).asText(null));
        if (filled < 2 || !pointsToOption) return where + "是选择题，请至少填两个选项并选出正确答案";
        return null;
    }

    private static boolean plainQuestionEmpty(JsonNode answer) {
        if (!blank(answer.path("templatePresentation").path("questionName").asText(null))) return false;
        for (String field : new String[]{"questionAnswer", "questionA", "questionB", "questionC", "questionD"})
            if (!blank(answer.path(field).asText(null))) return false;
        return true;
    }

    private static boolean advancedQuestion(JsonNode config) {
        JsonNode qa = config == null ? null : config.path("qa");
        return qa != null && qa.path("enabled").asBoolean()
                && ("PICK".equals(qa.path("mode").asText()) || "TYPE".equals(qa.path("mode").asText()));
    }

    private static String label(String name, long nodeId) {
        String trimmed = blank(name) ? null : name.trim();
        if (trimmed != null && trimmed.length() > MAX_NAME) trimmed = trimmed.substring(0, MAX_NAME) + "…";
        return GameplaySupportMatrix.stationLabel(nodeId, trimmed);
    }

    private static boolean blank(String value) {
        return value == null || value.trim().isEmpty();
    }
}
