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
 * <p>App 传感器挑战站(validationMethod=7,sensorType still/steps/audio_clip)同样拒绝,码 {@link #CODE_NOT_COMPLETABLE}:
 * 唯一的完成口 {@code SensorChallengeServiceImpl.validateAndAcquire} 有意拒绝每一次新上报(手机自报数值无法核验),
 * 扫码/到达/答题/拍照各口也都拒绝这类站({@code PlayBasicCommandApplication}、{@code PlayPhotoCommandApplication})。
 * 例外只有真能绕开传感器完成的两类,照常放行:
 * <ul>
 *   <li>自由探索(探店日)且不是纯内容探索:站点与通关由章节核销判定({@code PerkLedgerServiceImpl.isExploreCompleted}),
 *       与验证方式无关;调用方传 {@code stopsCompleteByRedemption=true}。纯内容探索要每个玩法站 status=1,照样拒绝。</li>
 *   <li>组队通用任务路线({@code gameplayRuntime.runtimeScope=TEAM})上被任务引用、且没有承接商家的站:开局成为主办站
 *       ({@code GameSessionRuntimeMapper.insertStationsFromTopic} 的 HOST_NODE),由工作人员确认到达
 *       ({@code GameSessionRuntimeServiceImpl.requireHostArrival})后按任务玩法结算。商家站要玩家到店签到,传感器站签不了,照样拒绝。</li>
 * </ul>
 * 个人通用任务路线上的这类站没有到达来源(扫码/GPS 都先被拒),任务开不了局,也照样拒绝,虽然问答判据跳过这类路线。
 * 拍照滤镜(method 2 + sensorType)与高级玩法里的小游戏(quietHold、reaction 等)不在此列。
 *
 * <p>只在「让路线公开」的写口({@code TopicPublicationService.persistRouteSnapshot})与发布预检调用;
 * 草稿保存、已发布头、开局冻结({@code freezePublishedJourney})与只读后台都不经过这里。
 */
public final class AnswerableStopRule {

    public static final String CODE = "QUESTION_UNANSWERABLE";
    /** App 传感器挑战站:现在没有任何完成口能让它完成。 */
    public static final String CODE_NOT_COMPLETABLE = "STOP_NOT_COMPLETABLE";
    private static final String[] OPTION_KEYS = {"A", "B", "C", "D"};
    private static final int MAX_NAME = 16;
    private static final ObjectMapper JSON = new ObjectMapper();

    private AnswerableStopRule() {
    }

    /** 正式发布写口:有一站答不出来就整笔拒绝(调用方事务回滚),消息指名第一站。 */
    public static void assertAnswerable(String frozenSnapshot) {
        assertAnswerable(frozenSnapshot, false);
    }

    /** @param stopsCompleteByRedemption 自由探索且非纯内容:站点由章节核销完成,传感器站不拒。 */
    public static void assertAnswerable(String frozenSnapshot, boolean stopsCompleteByRedemption) {
        JsonNode frozen = readOrNull(frozenSnapshot);
        if (frozen != null) assertAnswerable(frozen, stopsCompleteByRedemption);
    }

    public static void assertAnswerable(JsonNode frozen) {
        assertAnswerable(frozen, false);
    }

    public static void assertAnswerable(JsonNode frozen, boolean stopsCompleteByRedemption) {
        refuse(problems(frozen, stopsCompleteByRedemption));
    }

    private static JsonNode readOrNull(String frozenSnapshot) {
        if (frozenSnapshot == null || frozenSnapshot.trim().isEmpty()) return null;
        try {
            return JSON.readTree(frozenSnapshot);
        } catch (Exception unreadable) {
            // 坏快照由写口自己的校验拒绝(修订写入要求合法 JSON 对象),这里不另造一种错误。
            return null;
        }
    }

    private static void refuse(List<PublicationProblem> problems) {
        if (problems.isEmpty()) return;
        String first = problems.get(0).getMessage();
        throw new TopicPublicationContentException.InvalidArgument(first,
                new IllegalArgumentException(first), problems);
    }

    /**
     * 自由探索商家点位过审(他人的旧站不该卡住本次过审):只有 {@code approvedNodeIds} 里的站答不出来才拒绝;
     * 其余站照旧发布,返回给调用方记日志。路线归属者自己发布的各条路径仍用 {@link #assertAnswerable(String)}。
     */
    public static List<PublicationProblem> assertApprovedStopsAnswerable(String frozenSnapshot,
                                                                        java.util.Collection<Long> approvedNodeIds) {
        return assertApprovedStopsAnswerable(frozenSnapshot, approvedNodeIds, false);
    }

    public static List<PublicationProblem> assertApprovedStopsAnswerable(String frozenSnapshot,
                                                                        java.util.Collection<Long> approvedNodeIds,
                                                                        boolean stopsCompleteByRedemption) {
        JsonNode frozen = readOrNull(frozenSnapshot);
        if (frozen == null) return Collections.emptyList();
        List<PublicationProblem> refused = new ArrayList<PublicationProblem>();
        List<PublicationProblem> tolerated = new ArrayList<PublicationProblem>();
        for (PublicationProblem problem : problems(frozen, stopsCompleteByRedemption)) {
            if (approvedNodeIds != null && approvedNodeIds.contains(problem.getNodeId())) refused.add(problem);
            else tolerated.add(problem);
        }
        refuse(refused);
        return tolerated;
    }

    /** 逐站列出答不出来的问答站;没有问题返回空表。 */
    public static List<PublicationProblem> problems(JsonNode frozen) {
        return problems(frozen, false);
    }

    /** 逐站列出答不出来的问答站与完成不了的传感器站(按站序);没有问题返回空表。 */
    public static List<PublicationProblem> problems(JsonNode frozen, boolean stopsCompleteByRedemption) {
        if (frozen == null || !frozen.isObject()) return Collections.emptyList();
        JsonNode game = frozen.path("themeConfig").path("gameplayRuntime");
        boolean taskRoute = game.path("quests").size() > 0;
        Set<Long> teamQuestNodes = new HashSet<Long>();
        if (taskRoute && "TEAM".equals(game.path("runtimeScope").asText()))
            for (JsonNode quest : game.path("quests")) teamQuestNodes.add(quest.path("nodeId").asLong());
        JsonNode answers = frozen.path(NodeJourneySnapshot.NODE_ANSWERS_KEY);
        List<PublicationProblem> problems = new ArrayList<PublicationProblem>();
        for (JsonNode station : frozen.path("routeStations")) {
            long nodeId = station.path("nodeId").asLong();
            boolean hostQuestStop = teamQuestNodes.contains(nodeId) && station.path("merchantMemberId").asLong(0) <= 0;
            String field = "nodes[nodeId=" + nodeId + "].template";
            JsonNode answer = answers.path(String.valueOf(nodeId));
            String message = taskRoute ? null : refusal(station.path("nodeName").asText(null), nodeId,
                    answer, frozen.path("nodeConfigs").path(String.valueOf(nodeId)));
            if (message != null) {
                problems.add(PublicationProblem.at(CODE, nodeId, field, message));
            } else if (!stopsCompleteByRedemption && !hostQuestStop && appSensor(answer)) {
                problems.add(PublicationProblem.at(CODE_NOT_COMPLETABLE, nodeId, field,
                        label(station.path("nodeName").asText(null), nodeId) + "是 App 传感器挑战，现在无法完成，请换成别的玩法"));
            }
        }
        return problems;
    }

    private static boolean appSensor(JsonNode answer) {
        return answer != null && answer.isObject()
                && answer.path("validationMethod").asInt(0) == com.chengyinhub.common.constant.ValidationMethod.APP_SENSOR;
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
        JsonNode presentation = answer.path("templatePresentation");
        // 题面:文字、题图或题音任一即可(旧版/后台建的站可能只有图或音,玩家照样答得了)。
        if (blank(presentation.path("questionName").asText(null))
                && blank(presentation.path("questionImg").asText(null))
                && blank(presentation.path("questionAudio").asText(null)))
            return where + "是选择题，请填写题目";
        // 选项文字仍必填(两个编辑器同口径);文字相同但图/音不同是真题(「哪张图……」),文字与媒体都相同才算重复。
        java.util.Map<String, java.util.Map<String, String>> media = com.chengyinhub.business.util.QuestionOptionMedia
                .parse(presentation.path("questionOptionMediaJson").asText(null));
        Set<String> seen = new HashSet<String>();
        int filled = 0;
        for (String key : OPTION_KEYS) {
            String option = answer.path("question" + key).asText(null);
            if (blank(option)) continue;
            filled++;
            java.util.Map<String, String> optionMedia = media.get(key);
            String identity = option.trim() + "\u0000" + (optionMedia == null ? "" : new java.util.TreeMap<String, String>(optionMedia));
            if (!seen.add(identity)) return where + "是选择题，选项不能重复";
        }
        String correct = answer.path("correctAnswer").asText(null);
        String normalized = correct == null ? "" : correct.trim().toUpperCase(java.util.Locale.ROOT);
        boolean pointsToOption = normalized.length() == 1 && "ABCD".contains(normalized)
                && !blank(answer.path("question" + normalized).asText(null));
        if (filled < 2 || !pointsToOption) return where + "是选择题，请至少填两个选项并选出正确答案";
        return null;
    }

    private static boolean plainQuestionEmpty(JsonNode answer) {
        JsonNode presentation = answer.path("templatePresentation");
        for (String field : new String[]{"questionName", "questionImg", "questionAudio"})
            if (!blank(presentation.path(field).asText(null))) return false;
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
