package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayAttemptLog;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.vo.NodeMerchantOverride;
import com.chengyinhub.business.domain.vo.PlayHelpViewVO;
import com.chengyinhub.business.domain.vo.PuzzleHintResult;
import com.chengyinhub.business.domain.route.TopicRouteState;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.INodeMerchantOverrideService;
import com.chengyinhub.business.service.IPuzzlePlayService;
import com.chengyinhub.business.service.support.AnswerCostReader;
import com.chengyinhub.business.service.support.PlayHelpCostApplication;
import com.chengyinhub.business.service.support.PlayHelpRunQuotaApplication;
import com.chengyinhub.common.constant.PlayMode;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * r17 R3A #1 / #4:两端读到的面(节点列表 answerCost / puzzleScoreCap、提示 scoreCap、看答案门槛、提示价格)
 * 与判题入口同一口径 —— 老局、没有个人局、带版本号的局、总开关关掉四种情况都一致。
 */
class R17R3AScoringViewTest {
    private static final long MEMBER = 7L, TOPIC = 21L, NODE = 11L, RUN = 91L;
    private static final String VERSIONED = "\"answerScoringVersion\":1";
    private static final Date STARTED = new Date(1_000L);

    private final ObjectMapper json = new ObjectMapper();
    private PlayAttemptLogMapper facts;
    private TopicRouteSessionMapper routes;
    private ISysConfigService config;
    private AnswerCostReader reader;
    private IPuzzlePlayService puzzles;

    @BeforeEach
    void setUp() {
        facts = mock(PlayAttemptLogMapper.class);
        routes = mock(TopicRouteSessionMapper.class);
        config = mock(ISysConfigService.class);
        puzzles = mock(IPuzzlePlayService.class);
        reader = new AnswerCostReader(facts);
        ReflectionTestUtils.setField(reader, "sysConfigService", config);
        Date longAgo = new Date(System.currentTimeMillis() - 60_000L);
        // 本局开局后错 1 次;历史上(没有起点)错 99 次
        when(facts.selectAnswerWrongStats(any(), any(), any(), any(), notNull())).thenReturn(Map.of("wrongCount", 1L, "lastWrongAt", longAgo));
        when(facts.selectAnswerWrongStats(any(), any(), any(), any(), isNull())).thenReturn(Map.of("wrongCount", 99L, "lastWrongAt", longAgo));
        when(facts.selectAnswerWrongStatsByTopic(any(), any(), any(), notNull()))
                .thenReturn(List.of(Map.of("nodeId", NODE, "wrongCount", 1L, "lastWrongAt", longAgo)));
        when(facts.selectAnswerWrongStatsByTopic(any(), any(), any(), isNull()))
                .thenReturn(List.of(Map.of("nodeId", NODE, "wrongCount", 99L, "lastWrongAt", longAgo)));
    }

    private TopicRouteSession run(String keys, Date createdAt) {
        TopicRouteSession run = new TopicRouteSession();
        run.setId(RUN); run.setMemberId(MEMBER); run.setTopicId(TOPIC); run.setActivityId(0L);
        run.setPlayInstanceId("replay:5"); run.setStatus(TopicRouteSession.STATUS_RUNNING); run.setVersion(0);
        run.setConfigSnapshotJson("{" + keys + "}");
        run.setCreateTime(createdAt);
        when(routes.selectAccessibleById(RUN, MEMBER)).thenReturn(run);
        when(routes.selectCurrentByOwner(0L, TOPIC, MEMBER)).thenReturn(run);
        return run;
    }

    private CmsTopicNode node() {
        CmsTopicNode node = new CmsTopicNode();
        node.setId(NODE); node.setTopicId(TOPIC); node.setTemplateId(31L); node.setStatus(1L);
        return node;
    }

    // ------------------------------------------------------------ 节点列表

    private Map<String, Object> listed(Long routeSessionId) {
        PlayNodeQueryApplication query = new PlayNodeQueryApplication();
        INodeMerchantOverrideService overrides = mock(INodeMerchantOverrideService.class);
        when(overrides.forNode(NODE)).thenReturn(NodeMerchantOverride.empty());
        when(puzzles.selectHintLevels(MEMBER, TOPIC, 0L)).thenReturn(new HashMap<>());
        ReflectionTestUtils.setField(query, "playNodeContext", new PlayNodeContext());
        ReflectionTestUtils.setField(query, "cmsMemberTemplateService", mock(ICmsMemberTemplateService.class));
        ReflectionTestUtils.setField(query, "nodeMerchantOverrideService", overrides);
        ReflectionTestUtils.setField(query, "puzzlePlayService", puzzles);
        ReflectionTestUtils.setField(query, "answerCostReader", reader);
        ReflectionTestUtils.setField(query, "answerCostSessionMapper", routes);
        TopicRouteState state = routeSessionId == null ? null : new TopicRouteState();
        if (state != null) state.setSessionId(routeSessionId);
        CmsTopicNode node = node();
        PlayNodeQueryApplication.NodeProjection read = new PlayNodeQueryApplication.NodeProjection(
                MEMBER, true, TOPIC, 0L, null, true, false, null, new ArrayList<>(List.of(node)), List.of(),
                Map.of(), Map.of(), Set.of(), 10, Set.of(), new ArrayList<>(), null, PlayMode.LINEAR_ORIENTEERING, null, false, state);
        read.playableNodeIds = new HashSet<>();
        assertNull(query.prepareNodes(read));
        ObjectNode content = json.createObjectNode().put("contentSnapshotVersion", 1).put("templateId", 31L);
        content.put("validationMethod", 3).put("correctAnswer", "B");
        content.put("questionA", "甲").put("questionB", "乙").put("questionC", "丙");
        content.putObject("nodePresentation").put("id", NODE).put("topicId", TOPIC).put("templateId", 31L).put("name", "站");
        content.putObject("templatePresentation").put("title", "题");
        return query.projectNodeBeforeRuntime(read, node, content).view();
    }

    @Test
    void versionedRunShowsTheSameCostOnBothTheNewAndTheOldClientFields() {
        run(VERSIONED, STARTED);
        Map<String, Object> view = listed(RUN);
        Map<?, ?> cost = (Map<?, ?>) view.get("answerCost");
        assertEquals(85, cost.get("scoreIfCorrect"));
        assertEquals(1, cost.get("triesLeft"));
        assertEquals(85, view.get("puzzleScoreCap"), "线上老小程序只读这个字段,也要是真能拿到的分");
    }

    @Test
    void uncostedRunsSendNoCostFieldsAndFullMarks() {
        run("\"nodeConfigs\":{}", STARTED);
        assertFree(listed(RUN), "上线前开的局");
        assertFree(listed(null), "没有个人局");
        run(VERSIONED + ",\"themeConfig\":{\"gameplayRuntime\":{\"quests\":[{}]}}", STARTED);
        assertFree(listed(RUN), "个人任务局");
        run(VERSIONED, STARTED);
        when(config.selectConfigByKey("play.answer_cost.enabled")).thenReturn("false");
        assertFree(listed(RUN), "总开关关");
    }

    @Test
    void sharedSessionIdThatHappensToMatchAnotherTopicsRunIsIgnored() {
        run(VERSIONED, STARTED).setTopicId(999L);
        assertFree(listed(RUN), "别的主题的局");
    }

    @Test
    void versionedRunWithUnknownStartShowsNoPastWrongs() {
        run(VERSIONED, null);
        assertEquals(100, listed(RUN).get("puzzleScoreCap"));
    }

    private static void assertFree(Map<String, Object> view, String why) {
        assertFalse(view.containsKey("answerCost"), why);
        assertEquals(100, view.get("puzzleScoreCap"), why);
    }

    // ------------------------------------------------------------ 旧链:看答案门槛与提示最高分

    private PlayPuzzleCommandApplication puzzleCommands() {
        PlayPuzzleCommandApplication app = new PlayPuzzleCommandApplication();
        PlayNodeContext context = mock(PlayNodeContext.class);
        ICmsTopicNodeService nodes = mock(ICmsTopicNodeService.class);
        CmsTopicNode node = node();
        when(nodes.selectCmsTopicNodeById(NODE)).thenReturn(node);
        PlayNodeContext.PlayCtx ctx = new PlayNodeContext.PlayCtx();
        ctx.actId = 0L; ctx.topicId = TOPIC;
        when(context.resolveCtx(any(), any(), any(), any())).thenReturn(ctx);
        when(context.resolveMode(0L, TOPIC)).thenReturn(PlayMode.LINEAR_ORIENTEERING);
        CmsMemberTemplate tpl = new CmsMemberTemplate(); tpl.setValidationMethod(1);
        when(puzzles.selectPuzzleTemplate(node)).thenReturn(tpl);
        when(puzzles.revealText(tpl)).thenReturn("钟楼");
        PlayNodeCompletionApplication completion = mock(PlayNodeCompletionApplication.class);
        when(completion.advanceProgress(any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(new HashMap<>());
        ReflectionTestUtils.setField(app, "cmsTopicNodeService", nodes);
        ReflectionTestUtils.setField(app, "puzzlePlayService", puzzles);
        ReflectionTestUtils.setField(app, "playNodeCompletionApplication", completion);
        ReflectionTestUtils.setField(app, "playNodeContext", context);
        ReflectionTestUtils.setField(app, "answerCostReader", reader);
        ReflectionTestUtils.setField(app, "topicRouteSessionMapper", routes);
        return app;
    }

    private AjaxResult reveal(TopicRouteSession run) {
        return ReflectionTestUtils.invokeMethod(puzzleCommands(), "revealPuzzleOnce", MEMBER, null,
                String.valueOf(NODE), String.valueOf(TOPIC), "a1", 0, new PlayOriginalRun(run, run == null ? 0L : RUN, null, null));
    }

    @Test
    void revealGateAppliesOnlyToChargedRuns() {
        when(facts.selectAnswerWrongStats(any(), any(), any(), any(), any())).thenReturn(Map.of("wrongCount", 0L));
        assertEquals("ANSWER_LOCKED", reveal(run(VERSIONED, STARTED)).get("errorCode"));
        assertEquals(200, reveal(run("\"nodeConfigs\":{}", STARTED)).get("code"), "老局照旧随时可看");
        assertEquals(200, reveal(null).get("code"), "没有个人局照旧随时可看");
        when(config.selectConfigByKey("play.answer_cost.enabled")).thenReturn("off");
        assertEquals(200, reveal(run(VERSIONED, STARTED)).get("code"), "总开关关");
    }

    @Test
    void hintResponseScoreCapMatchesTheJudge() {
        when(puzzles.requestHint(any(), any(), any(), any(), anyInt())).thenReturn(new PuzzleHintResult(1, List.of("看门牌"), 2, 70));
        run(VERSIONED, STARTED);
        assertEquals(55, hintCap());
        run("\"nodeConfigs\":{}", STARTED);
        assertEquals(70, hintCap());
    }

    private Object hintCap() {
        return ((Map<?, ?>) puzzleCommands().puzzleHint(MEMBER, null, String.valueOf(NODE), String.valueOf(TOPIC), 1)
                .get("data")).get("scoreCap");
    }

    // ------------------------------------------------------------ 提示阶梯:门槛与价格

    private PlayHelpRunQuotaApplication quota;

    private PlayHelpApplication help(String keys, String ladder) {
        run(keys + (keys.isEmpty() ? "" : ",") + "\"nodeAnswers\":{\"11\":{\"questionAnswer\":\"Bridge 42\",\"hintLadder\":" + ladder + "}}", STARTED);
        PlayHelpApplication app = new PlayHelpApplication();
        CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
        when(nodes.selectCmsTopicNodeById(NODE)).thenReturn(node());
        PlayNodeContext context = mock(PlayNodeContext.class);
        PlayNodeContext.PlayCtx ctx = new PlayNodeContext.PlayCtx();
        ctx.actId = 0L; ctx.topicId = TOPIC;
        when(context.resolveCtx(any(), any(), any(), any())).thenReturn(ctx);
        quota = mock(PlayHelpRunQuotaApplication.class);
        when(quota.use(anyLong(), any(), anyInt(), any(), anyInt(), anyInt(), any())).thenReturn(
                new PlayHelpRunQuotaApplication.QuotaOutcome(new PlayHelpCostApplication.Charge(true, false, 1, 0, 0L, "b"), true, false, 0));
        ReflectionTestUtils.setField(app, "topicRouteSessionMapper", routes);
        ReflectionTestUtils.setField(app, "cmsTopicNodeMapper", nodes);
        ReflectionTestUtils.setField(app, "playAttemptLogMapper", facts);
        ReflectionTestUtils.setField(app, "playNodeContext", context);
        ReflectionTestUtils.setField(app, "playHelpRunQuotaApplication", quota);
        ReflectionTestUtils.setField(app, "objectMapper", json);
        ReflectionTestUtils.setField(app, "answerCostReader", reader);
        return app;
    }

    private static PlayHelpViewVO view(PlayHelpApplication app) {
        return app.view(MEMBER, String.valueOf(RUN), String.valueOf(NODE));
    }

    /** 实际交给扣费入口的标价。 */
    private int charged(PlayHelpApplication app, int level) {
        app.use(MEMBER, String.valueOf(RUN), String.valueOf(NODE), level, "HELP", "req-1", true);
        ArgumentCaptor<Integer> price = ArgumentCaptor.forClass(Integer.class);
        verify(quota).use(anyLong(), any(), eq(level), any(), anyInt(), price.capture(), any());
        return price.getValue();
    }

    private static String level(int level, String type, String extra) {
        return "{\"level\":" + level + ",\"type\":\"" + type + "\",\"payload\":\"看门牌\",\"cost\":{\"points\":30}" + extra + "}";
    }

    @Test
    void answerLevelGateAppliesOnlyToVersionedRuns() {
        when(facts.selectAnswerWrongStats(any(), any(), any(), any(), any())).thenReturn(Map.of("wrongCount", 0L));
        String ladder = "[" + level(1, "ANSWER", "") + "]";
        PlayHelpApplication locked = help(VERSIONED, ladder);
        assertEquals(Boolean.TRUE, view(locked).layers().get(0).locked());
        assertEquals("HELP_ANSWER_LOCKED", assertThrows(PlayHelpApplication.HelpRefusal.class, () -> charged(locked, 1)).code());
        PlayHelpApplication old = help("", ladder);
        assertNotEquals(Boolean.TRUE, view(old).layers().get(0).locked(), "老局照旧可看");
        assertDoesNotThrow(() -> charged(old, 1));
        when(config.selectConfigByKey("play.answer_cost.enabled")).thenReturn("0");
        PlayHelpApplication off = help(VERSIONED, ladder);
        assertDoesNotThrow(() -> charged(off, 1), "总开关关");
    }

    @Test
    void arrivalOfferNeverChangesThePriceOfARunInProgress() {
        String ladder = "[" + level(1, "TEXT", "") + "," + level(2, "TEXT", "") + "]";
        PlayHelpApplication old = help("", ladder);
        assertEquals(30, view(old).layers().get(0).costPoints());
        assertNull(view(old).layers().get(0).freeReason());
        assertEquals(30, charged(old, 1), "显示价与扣费价一致");
        // 新局:第一层线索免费;局中关掉总开关也不涨价
        PlayHelpApplication fresh = help(VERSIONED, ladder);
        assertEquals(0, view(fresh).layers().get(0).costPoints());
        assertEquals("ARRIVAL", view(fresh).layers().get(0).freeReason());
        assertEquals(30, view(fresh).layers().get(1).costPoints());
        when(config.selectConfigByKey("play.answer_cost.enabled")).thenReturn("false");
        assertEquals(0, charged(fresh, 1));
    }

    @Test
    void answerOrLetterFirstLadderIsChargedAtTheAuthorsPrice() {
        when(facts.selectAnswerWrongStats(any(), any(), any(), any(), any())).thenReturn(Map.of("wrongCount", 1L));
        for (String type : List.of("ANSWER", "LETTER")) {
            PlayHelpApplication app = help(VERSIONED, "[" + level(1, type, "") + "," + level(2, "TEXT", "") + "]");
            assertEquals(30, view(app).layers().get(0).costPoints(), type);
            assertFalse(view(app).layers().get(0).free(), type);
            assertEquals(30, charged(app, 1), type);
        }
    }
}
