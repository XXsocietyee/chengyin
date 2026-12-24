package com.chengyinhub.business.dicerun;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteAction;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.route.NodeOutcome;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicChapterMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.PlayerActivityRoleMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.mapper.ThemeStateKeyMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IShopDayProofService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.impl.AdvancedActionTestFixtures;
import com.chengyinhub.business.service.impl.AdvancedGameRuntimeServiceImpl;
import com.chengyinhub.business.service.impl.NpcProfileService;
import com.chengyinhub.business.service.impl.PlayJourneyStoryServiceImpl;
import com.chengyinhub.business.service.impl.TopicRouteRuntimeServiceImpl;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AdvancedGameRandom;
import com.chengyinhub.business.service.support.CurrentPlayTestFixtures;
import com.chengyinhub.business.service.support.DiceRunEngine;
import com.chengyinhub.business.service.support.DiceRunRules;
import com.chengyinhub.business.service.support.DiceRunStory;
import com.chengyinhub.business.service.support.RouteReachabilityProvider;
import com.chengyinhub.business.service.support.ThemeStateKeyService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 掷骰接到答题、到站、结局。例子是《最后一件失物》。没有掷骰的局什么都不变。 */
class DiceRunWiringTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long MEMBER = 7L;
    private static final long TOPIC = 10L;
    private static final String RULES = j("{'schemaVersion':1,'diceRun':{'enabled':true,'safeStops':[2],"
            + "'win':['{pet}把伞还给了你'],'lose':['伞还在架子上'],'bad':[{'endingId':'e2','lines':['灯灭了','没人来领']}]}}");
    /** 作者排的站序,号从大到小:站号只能认位置,不能认 id 的大小。 */
    private static final long[] ORDER = {30L, 20L, 10L, 5L};
    private static final String NODES = j("{"
            + "'30':{'qa':{'enabled':true,'mode':'PICK','options':[{'id':'a','label':'伞'},{'id':'b','label':'灯'}]}},"
            + "'20':{'hangman':{'enabled':true,'answer':'雨伞'}},"
            + "'10':{'sort':{'enabled':true,'word':'回家'}},"
            + "'5':{'branch':{'enabled':true,'startStepId':'s1','steps':[{'id':'s1','body':'谁的伞','options':["
            + "{'id':'mine','label':'是我的','nextStepId':'s2'},{'id':'no','label':'不是我的','nextStepId':'s3'}]},"
            + "{'id':'s2','body':'他把伞递过来','terminal':true},{'id':'s3','body':'他把伞收回去','terminal':true}]}}}");

    private final TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
    private final CmsTopicMapper topics = mock(CmsTopicMapper.class);
    private final CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
    private final PlayerNodeProgressMapper progress = mock(PlayerNodeProgressMapper.class);
    private final CmsActivityMapper activities = mock(CmsActivityMapper.class);
    private final CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
    private final IShopDayProofService arrivals = mock(IShopDayProofService.class);
    private final ISysConfigService configs = mock(ISysConfigService.class);
    private final CmsTopic topic = new CmsTopic();
    private final List<TopicRouteAction> actions = new ArrayList<>();
    private final List<CmsTopicNode> live = new ArrayList<>();
    private TopicRouteSession session;
    private TopicRouteRuntimeServiceImpl runtime;

    @BeforeEach
    void setUp() {
        runtime = new TopicRouteRuntimeServiceImpl(routes, topics, nodes, mock(CmsMemberTemplateMapper.class), progress,
                activities, registrations, mock(PlayerActivityRoleMapper.class), arrivals,
                () -> 12345L, () -> 10, Clock.systemUTC(), RouteReachabilityProvider.UNKNOWN);
        ReflectionTestUtils.setField(runtime, "cmsTopicChapterMapper", mock(CmsTopicChapterMapper.class));
        ReflectionTestUtils.setField(runtime, "sysConfigService", configs);
        topic.setId(TOPIC);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        topic.setJourneyRulesJson(RULES);
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        CmsRegistration pass = new CmsRegistration();
        pass.setId(9_000_001L);
        when(registrations.selectCmsRegistrationList(any(CmsRegistration.class))).thenReturn(Collections.singletonList(pass));
        CurrentPlayTestFixtures.delegateLocks(activities, registrations);
        for (int i = 0; i < ORDER.length; i++) {
            CmsTopicNode node = new CmsTopicNode();
            node.setId(ORDER[i]); node.setTopicId(TOPIC); node.setSortId((long) i + 1); node.setStatus(1L);
            live.add(node);
            when(nodes.selectCmsTopicNodeById(ORDER[i])).thenReturn(node);
        }
        when(nodes.selectCmsTopicNodeList(any(CmsTopicNode.class))).thenAnswer(call -> new ArrayList<>(live));
        when(arrivals.hasArrived(anyLong(), anyLong(), anyLong())).thenReturn(true);
        when(routes.selectByOwner(0L, TOPIC, MEMBER, "default")).thenAnswer(call -> session);
        when(routes.selectMemberTopicSessions(MEMBER, TOPIC)).thenAnswer(call -> Collections.singletonList(session));
        when(routes.insertSession(any(TopicRouteSession.class))).thenAnswer(call -> {
            session = call.getArgument(0);
            session.setId(1234567L);
            // 发布编译出来的快照都有站序,这里的主题没走编译,补上
            ObjectNode snapshot = (ObjectNode) JSON.readTree(session.getConfigSnapshotJson());
            ArrayNode stations = snapshot.putArray("routeStations");
            for (long id : ORDER) stations.addObject().put("nodeId", id);
            session.setConfigSnapshotJson(snapshot.toString());
            return 1;
        });
        when(routes.insertAction(any(TopicRouteAction.class))).thenAnswer(call -> {
            TopicRouteAction action = call.getArgument(0);
            action.setId(600L + actions.size());
            actions.add(action);
            return 1;
        });
        when(routes.selectActionByAction(anyLong(), anyLong(), anyString())).thenAnswer(call -> actions.stream()
                .filter(one -> call.getArgument(2).equals(one.getActionId())).findFirst().orElse(null));
        when(routes.updateActionResponse(anyLong(), anyString())).thenAnswer(call -> {
            for (TopicRouteAction one : actions) if (one.getId().equals(call.getArgument(0))) one.setResponseJson(call.getArgument(1));
            return 1;
        });
        when(routes.updateStateCas(any(TopicRouteSession.class))).thenReturn(1);
    }

    // ---- 建局 ----

    @Test
    void aLinearThemeWithOnlyDiceStillGetsASession() throws Exception {
        runtime.state(MEMBER, TOPIC, 0L);

        assertTrue(JSON.readTree(session.getConfigSnapshotJson()).path("journeyRules").path("diceRun").path("enabled").asBoolean());
        assertFalse(session.getStateJson().contains("diceRun"), "还没掷,状态里没有这个字段");
    }

    // ---- 答错 ----

    @Test
    void aWrongAnswerCostsOneLifeAndTheSameSubmissionNeverCostsTwice() throws Exception {
        play();

        wrong(30L, "try-1");
        wrong(30L, "try-1");
        assertEquals(4, run().path("stat").path("hp").asInt());
        assertEquals(1, run().path("tally").path("wrong").asInt());
        verify(routes, times(1)).updateStateCas(any());

        wrong(30L, "try-2");
        assertEquals(3, run().path("stat").path("hp").asInt());
        assertEquals(2, actions.size());
    }

    @Test
    void aSafeStopCostsNothingButIsNoLongerCleanAndTheStoryNeverCosts() throws Exception {
        play();

        runtime.diceAnswer(MEMBER, TOPIC, 0L, 20L, "h1", "SUBMIT_HANGMAN", tree("{'hangman':{'solved':false,'lastVerdict':'WRONG'}}"), Map.of());
        assertEquals(5, run().path("stat").path("hp").asInt());
        assertEquals("[2]", run().path("missed").toString());

        runtime.diceAnswer(MEMBER, TOPIC, 0L, 5L, "s1", "CHOOSE", tree("{'branch':{'visitedStepIds':['s1','s2']}}"), Map.of("optionId", "mine"));
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "x1", "SUBMIT_BARTER", tree("{'barter':{'lastCorrect':false}}"), Map.of());
        assertEquals(5, run().path("stat").path("hp").asInt());
        assertEquals(2, actions.size(), "以物易物不在题型里,什么都不记");
    }

    @Test
    void everyGradedKindIsChargedByItsOwnVerdict() throws Exception {
        play();
        run(run -> ((ObjectNode) run.get("stat")).put("hp", 5));

        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "k1", "SUBMIT_SORT", tree("{'sort':{'lastCorrect':false}}"), Map.of());
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "k2", "SUBMIT_PRICE_PAIR", tree("{'pricePair':{'lastCorrect':false}}"), Map.of());
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "k3", "SUBMIT_ESTIMATE", tree("{'estimate':{'tier':'CLOSE'}}"), Map.of());
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "k4", "BASIC_TEXT", null, null);
        assertEquals(1, run().path("stat").path("hp").asInt());

        runtime.diceAnswer(MEMBER, TOPIC, 0L, 30L, "k5", "SUBMIT_QA", tree("{'qa':{'lastCorrect':false,'lastKeepGoing':true}}"), Map.of());
        assertEquals(1, run().path("stat").path("hp").asInt(), "「接着走」的中间答案不是答错");
    }

    @Test
    void afterEveryStepIsSolvedTheWholeSubmissionIsNotJudgedAgain() throws Exception {
        play();
        run(run -> run.putObject("judges").putObject("3").put("stop", 3).put("kind", "order").put("seq", 4).put("result", "solved"));

        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "whole", "SUBMIT_SORT", tree("{'sort':{'lastCorrect':false}}"), Map.of());

        assertEquals(5, run().path("stat").path("hp").asInt());
        assertTrue(actions.isEmpty());
    }

    @Test
    void aWrongAnswerBeforeTheOpeningRollIsNeitherChargedNorRecorded() {
        runtime.state(MEMBER, TOPIC, 0L);
        String before = session.getStateJson();

        wrong(30L, "early");

        assertEquals(before, session.getStateJson());
        assertTrue(actions.isEmpty());
        verify(routes, never()).updateStateCas(any());
    }

    // ---- 到站 ----

    @Test
    void arrivingCostsStaminaRewardsACleanAnswerAndKeepsWhatThePlayerSubmitted() throws Exception {
        play();
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 30L, "ok", "SUBMIT_QA", tree("{'qa':{'lastCorrect':true}}"), Map.of("optionId", "a"));

        arrive(30L, "SOLVED", "go-1");

        assertEquals(6, run().path("stat").path("sta").asInt());
        assertEquals(4, run().path("stat").path("luck").asInt());
        assertEquals(1, run().path("items").size());
        assertEquals(tree("[{'stop':1,'nodeId':'30','kind':'choice','payload':{'optionId':'a'}}]"), run().path("answers"));
        assertFalse(run().has("given"));

        ObjectNode after = run();
        int version = session.getVersion();
        runtime.advance(MEMBER, TOPIC, 0L, version - 1, "go-1", "CHOICE", new NodeOutcome(30L, "COMPLETED", "r:30"));
        assertEquals(after, run(), "同一次到站重放不多扣");
        assertEquals(version, session.getVersion());
    }

    @Test
    void aMissedStopGivesNoLuckAndASkippedStopCostsNothingAndKeepsNoAnswer() throws Exception {
        play();
        wrong(30L, "no");
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 30L, "ok", "SUBMIT_QA", tree("{'qa':{'lastCorrect':true}}"), Map.of("optionId", "a"));
        arrive(30L, "SOLVED", "go-1");
        assertEquals(3, run().path("stat").path("luck").asInt());
        assertEquals(0, run().path("items").size());

        arrive(20L, "SKIPPED", "go-2");
        assertEquals(6, run().path("stat").path("sta").asInt());
        assertEquals(tree("{'stop':2,'nodeId':'20','kind':'spell','payload':null}"), run().path("answers").get(1));
        assertEquals("[1,2]", run().path("done").toString());
    }

    @Test
    void anAnswerThatIsTooLongIsNotKept() throws Exception {
        play();
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 30L, "ok", "SUBMIT_QA", tree("{'qa':{'lastCorrect':true}}"), Map.of("optionId", "长".repeat(2001)));
        arrive(30L, "SOLVED", "go-1");
        assertTrue(run().path("answers").get(0).get("payload").isNull());
    }

    @Test
    void deletingAnEarlierStopNeverMovesTheLaterNumbers() throws Exception {
        play();
        arrive(30L, "SOLVED", "go-1");
        live.removeIf(node -> node.getId() == 20L);

        arrive(10L, "SOLVED", "go-3");

        assertEquals("[1,3]", run().path("done").toString());
    }

    @Test
    void aBranchRouteCountsByTheAuthorsOrderAndTheLastStopCostsNoStamina() throws Exception {
        topic.setRouteMode("BRANCH_GRAPH");
        topic.setConfigVersion(1L);
        topic.setPublishedRouteGraphJson(j("{'schemaVersion':1,'startNodeId':30,'terminalNodeIds':[5],'edges':["
                + edge("e1", 30, 20, "COMPLETED") + "," + edge("e2", 30, 10, "LAMP") + ","
                + edge("e3", 20, 5, "COMPLETED") + "," + edge("e4", 10, 5, "COMPLETED") + "],"
                + "'fallbacks':[{'fromNodeId':30,'toNodeId':20}]}"));
        play();

        arrive(30L, "SOLVED", "go-1", "LAMP");
        assertEquals(Long.valueOf(10L), session.getCurrentNodeId());
        arrive(10L, "SOLVED", "go-2", "COMPLETED");
        assertEquals(5, run().path("stat").path("sta").asInt());
        arrive(5L, "SOLVED", "go-3", "COMPLETED");

        assertEquals("[1,3,4]", run().path("done").toString(), "没走过的第二站不算");
        assertEquals(5, run().path("stat").path("sta").asInt(), "走到终点站不扣体力");
        assertEquals(Integer.valueOf(TopicRouteSession.STATUS_COMPLETED), session.getStatus());
    }

    @Test
    void anOldClientThatNeverRolledWalksTheWholeRunWithoutDice() throws Exception {
        runtime.state(MEMBER, TOPIC, 0L);
        org.springframework.mock.web.MockHttpServletRequest call = new org.springframework.mock.web.MockHttpServletRequest();
        call.addHeader("Referer", "https://servicewechat.com/wx0000/107/page-frame.html");
        org.springframework.web.context.request.RequestContextHolder.setRequestAttributes(
                new org.springframework.web.context.request.ServletRequestAttributes(call));
        ch.qos.logback.classic.Logger log =
                (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(TopicRouteRuntimeServiceImpl.class);
        ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> lines =
                new ch.qos.logback.core.read.ListAppender<>();
        lines.start(); log.addAppender(lines);
        try {
            wrong(30L, "no");
            arrive(30L, "SOLVED", "go-1");
            assertFalse(runtime.diceRunState(MEMBER, TOPIC, 0L, null, null).path("enabled").asBoolean(), "走过站就不再请他掷");
            ServiceException late = assertThrows(ServiceException.class,
                    () -> runtime.diceRunAct(MEMBER, TOPIC, 0L, null, "start", JSON.createObjectNode()));
            assertEquals("DR_OFF", ((Map<?, ?>) late.getData()).get("errorCode"));
            arrive(20L, "SOLVED", "go-2");
        } finally {
            log.detachAppender(lines);
            org.springframework.web.context.request.RequestContextHolder.resetRequestAttributes();
        }

        assertTrue(JSON.readTree(session.getStateJson()).path("completedNodeIds").toString().contains("20"));
        assertFalse(session.getStateJson().contains("diceRun"));
        long told = lines.list.stream().filter(line -> line.getFormattedMessage().contains("没掷开局就到了第一站")
                && line.getFormattedMessage().contains("client=mini/107")).count();
        assertEquals(1, told, "只在第一站记一行,带得出版本号");
    }

    @Test
    void aRunThatWalkedWhileTheDiceWereOffFinishesTheOldWay() throws Exception {
        runtime.state(MEMBER, TOPIC, 0L);
        ObjectNode state = (ObjectNode) JSON.readTree(session.getStateJson());
        state.putArray("completedNodeIds").add(30L);
        session.setStateJson(state.toString());

        arrive(20L, "SOLVED", "go-2");
        assertFalse(session.getStateJson().contains("diceRun"));
    }

    // ---- 急停、没有掷骰 ----

    @Test
    void theKillSwitchTurnsAnswersAndArrivalsBackToTheOldWay() throws Exception {
        play();
        when(configs.selectConfigByKey("play.diceRun.bypass")).thenReturn("true");
        ObjectNode before = run();

        wrong(30L, "no");
        arrive(30L, "SOLVED", "go-1");

        assertEquals(before, run());
        assertEquals(1, actions.size(), "只有走站自己那一行");
    }

    @Test
    void aRunWithoutDiceIsByteForByteTheSame() throws Exception {
        topic.setJourneyRulesJson(j("{'schemaVersion':1,'stateEnabled':true}"));
        runtime.state(MEMBER, TOPIC, 0L);
        String before = session.getStateJson();
        assertFalse(session.getConfigSnapshotJson().contains("diceRun"));

        wrong(30L, "no");
        assertEquals(before, session.getStateJson());
        assertTrue(actions.isEmpty());
        verify(routes, never()).updateStateCas(any());

        arrive(30L, null, "go-1");
        assertFalse(session.getStateJson().contains("diceRun"));
        assertEquals(1, actions.size());
        assertFalse(actions.get(0).getResponseJson().contains("dice"));
        verify(progress, times(1)).selectPlayerNodeProgressList(org.mockito.ArgumentMatchers.argThat(probe -> probe != null && probe.getNodeId() != null));
        verify(configs, never()).selectConfigByKey("play.diceRun.bypass");
    }

    @Test
    void theAdvancedActionReportsOnceRightAfterItsOwnWrite() {
        long now = 1_775_000_000_000L;
        GameRuntimeSessionMapper games = mock(GameRuntimeSessionMapper.class);
        CmsActivityMapper activity = mock(CmsActivityMapper.class);
        CmsRegistrationMapper registration = mock(CmsRegistrationMapper.class);
        CurrentPlayTestFixtures.install(activity, registration);
        ITopicRouteRuntimeService route = mock(ITopicRouteRuntimeService.class);
        AdvancedGameRuntimeServiceImpl service = new AdvancedGameRuntimeServiceImpl();
        AdvancedActionTestFixtures.transactions(service);
        ReflectionTestUtils.setField(service, "sessionMapper", games);
        ReflectionTestUtils.setField(service, "nodeMapper", nodes);
        ReflectionTestUtils.setField(service, "templateMapper", mock(CmsMemberTemplateMapper.class));
        ReflectionTestUtils.setField(service, "activityMapper", activity);
        ReflectionTestUtils.setField(service, "registrationMapper", registration);
        ReflectionTestUtils.setField(service, "teamMapper", mock(PlayTeamMapper.class));
        ReflectionTestUtils.setField(service, "attemptMapper", mock(PlayAttemptLogMapper.class));
        ReflectionTestUtils.setField(service, "clock", (AdvancedGameClock) () -> new Date(now));
        ReflectionTestUtils.setField(service, "random", (AdvancedGameRandom) bound -> 0);
        ReflectionTestUtils.setField(service, "topicRouteRuntimeService", route);
        live.get(0).setTemplateId(39L);
        CmsActivity open = new CmsActivity();
        open.setId(9L); open.setTopicId(TOPIC); open.setProductType(1);
        open.setStartDate(new Date(now - 60_000)); open.setEndDate(new Date(now + 3_600_000));
        when(activity.selectCmsActivityById(9L)).thenReturn(open);
        when(route.canPlay(MEMBER, TOPIC, 9L, 30L)).thenReturn(true);
        when(route.playInstance(MEMBER, TOPIC, 9L)).thenReturn("default");
        GameRuntimeSession game = new GameRuntimeSession();
        game.setId(51L); game.setActivityId(9L); game.setTopicId(TOPIC); game.setNodeId(30L); game.setTemplateId(39L);
        game.setOwnerType(GameRuntimeSession.OWNER_PLAYER); game.setOwnerId(MEMBER);
        game.setConfigSnapshotJson(j("{'schemaVersion':1,'qa':{'enabled':true,'mode':'TYPE','title':'谁的','answerText':'雨伞','maxTries':0}}"));
        game.setStateJson("{}"); game.setStatus(GameRuntimeSession.STATUS_RUNNING); game.setVersion(0); game.setStartedAt(new Date(now));
        when(games.selectAccessibleById(51L, MEMBER)).thenReturn(game);
        when(games.updateStateCas(any())).thenReturn(1);

        service.act(MEMBER, 51L, 0, "dice-line", "SUBMIT_QA", Collections.singletonMap("input", "灯"));

        InOrder order = inOrder(games, route);
        order.verify(games).updateStateCas(any());
        order.verify(route).diceAnswer(eq(MEMBER), eq(TOPIC), eq(9L), eq(30L), eq("dice-line"), eq("SUBMIT_QA"), any(), any());
        order.verify(route).recordMistake(MEMBER, TOPIC, 9L, 30L);
    }

    // ---- 结局 ----

    @Test
    void theEndingWaitsForTheLastRoll() throws Exception {
        Map<String, Object> view = ending("e1", null, null);
        assertEquals(tree("{'dice':{'version':'pending'}}"), JSON.valueToTree(view));
    }

    @Test
    void aWholeEndingKeepsTheStoryAndAddsTheAuthorsLines() throws Exception {
        JsonNode view = JSON.valueToTree(ending("e1", true, null));
        assertEquals("找到了", view.path("title").asText());
        assertEquals(tree("{'version':'whole','endingId':'e1','replace':false,'lines':['豆芽把伞还给了你']}"), view.path("dice"));
        assertEquals(2, view.path("chapter").path("blocks").size());
    }

    @Test
    void aRegretUsesThisEndingsOwnVersionAndTakesTheOriginalWordsAway() throws Exception {
        JsonNode view = JSON.valueToTree(ending("e2", false, null));
        assertEquals(tree("{'version':'regret','endingId':'e2','replace':true,'lines':['灯灭了','没人来领']}"), view.path("dice"));
        assertTrue(view.path("title").isNull());
        assertTrue(view.path("summary").isNull());
        assertEquals(tree("[{'type':'image','url':'umbrella.jpg'}]"), view.path("chapter").path("blocks"));
        assertFalse(view.toString().contains("原来的正文"));
        assertEquals("e2", view.path("code").asText());

        JsonNode other = JSON.valueToTree(ending("e1", false, null));
        assertEquals(tree("{'version':'regret','endingId':'e1','replace':false,'lines':['伞还在架子上']}"), other.path("dice"));
        assertEquals("找到了", other.path("title").asText());
    }

    @Test
    void aThemeWithoutAnEndingChapterStillClosesBothWays() throws Exception {
        assertEquals("whole", JSON.valueToTree(ending(null, true, null)).path("dice").path("version").asText());
        JsonNode regret = JSON.valueToTree(ending(null, false, null));
        assertEquals(tree("{'dice':{'version':'regret','endingId':null,'replace':false,'lines':['伞还在架子上']}}"), regret);
    }

    @Test
    void theKillSwitchGivesTheOriginalEndingBackButAFinishedRollStays() throws Exception {
        JsonNode off = JSON.valueToTree(ending("e1", null, "true"));
        assertEquals("找到了", off.path("title").asText());
        assertFalse(off.has("dice"));
        assertEquals("whole", JSON.valueToTree(ending("e1", true, "true")).path("dice").path("version").asText());
    }

    // ---- 给 state 用的几样 ----

    @Test
    void echoTellsOnlyWhatThePlayerPickedAndAlreadyRead() throws Exception {
        play();
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 5L, "s1", "CHOOSE", tree("{'branch':{'visitedStepIds':['s1','s2']}}"), Map.of("optionId", "mine"));

        assertEquals(tree("[{'stop':4,'text':'是我的','after':['他把伞递过来']}]"), DiceRunStory.echo(session.getConfigSnapshotJson(), run()));
    }

    @Test
    void theBigWordComesOnlyAfterTheOrderIsRight() throws Exception {
        play();
        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "no", "SUBMIT_SORT", tree("{'sort':{'lastCorrect':false}}"), Map.of("order", List.of("a", "b")));
        assertEquals(0, DiceRunStory.words(session.getConfigSnapshotJson(), run()).size());

        runtime.diceAnswer(MEMBER, TOPIC, 0L, 10L, "ok", "SUBMIT_SORT", tree("{'sort':{'lastCorrect':true}}"), Map.of("order", List.of("b", "a")));
        assertEquals(tree("[{'stop':3,'text':'回家'}]"), DiceRunStory.words(session.getConfigSnapshotJson(), run()));
    }

    // ---- 里面用的 ----

    /** 开一局,掷过开局、分好点(5 心 7 体力 3 幸运),题都冻在快照里。 */
    private void play() throws Exception {
        runtime.state(MEMBER, TOPIC, 0L);
        ObjectNode snapshot = (ObjectNode) JSON.readTree(session.getConfigSnapshotJson());
        snapshot.set("nodeConfigs", JSON.readTree(NODES));
        session.setConfigSnapshotJson(snapshot.toString());
        ObjectNode state = (ObjectNode) JSON.readTree(session.getStateJson());
        state.set("diceRun", rolled("peng"));
        session.setStateJson(state.toString());
        actions.clear();
    }

    private static ObjectNode rolled(String pet) {
        DiceRunRules rules = DiceRunRules.published(RULES);
        ObjectNode run = DiceRunEngine.state(null);
        DiceRunEngine.start(rules, run, pet, () -> 15);
        DiceRunEngine.points(rules, run, 5, 7, 3);
        ArrayNode order = run.putArray("order");
        for (long id : ORDER) order.add(String.valueOf(id));
        return run;
    }

    private void wrong(long nodeId, String actionId) {
        try {
            runtime.diceAnswer(MEMBER, TOPIC, 0L, nodeId, actionId, "SUBMIT_QA", tree("{'qa':{'lastCorrect':false}}"), Map.of("optionId", "b"));
        } catch (java.io.IOException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private void arrive(long nodeId, String mode, String actionId) { arrive(nodeId, mode, actionId, "COMPLETED"); }

    private void arrive(long nodeId, String mode, String actionId, String outcome) {
        PlayerNodeProgress row = new PlayerNodeProgress();
        row.setNodeId(nodeId); row.setStatus(1); row.setCompletionMode(mode);
        when(progress.selectPlayerNodeProgressList(any(PlayerNodeProgress.class))).thenReturn(Collections.singletonList(row));
        runtime.advance(MEMBER, TOPIC, 0L, session.getVersion(), actionId, "CHOICE", new NodeOutcome(nodeId, outcome, "r:" + nodeId));
    }

    private Map<String, Object> ending(String code, Boolean good, String bypass) throws Exception {
        ObjectNode run = rolled("douya");
        if (good != null) run.putObject("end").put("ok", good).put("final", true);
        ObjectNode state = JSON.createObjectNode().put("status", "COMPLETED");
        state.set("diceRun", run);
        ObjectNode snapshot = JSON.createObjectNode();
        snapshot.set("journeyRules", JSON.readTree(RULES));
        snapshot.put("journeyStory", code == null ? "" : j("{'schemaVersion':1,'ending':{'endings':[{'code':'" + code
                + "','title':'找到了','summary':'原来的正文','chapterId':88,'fallback':true}]}}"));
        snapshot.set("endingChapters", tree("{'88':{'name':'尾声','blocks':[{'type':'text','content':'原来的正文'},"
                + "{'type':'image','url':'umbrella.jpg','altText':'原来的正文'}]}}"));
        TopicRouteSession done = new TopicRouteSession();
        done.setId(99L); done.setMemberId(MEMBER); done.setTopicId(TOPIC); done.setActivityId(0L); done.setVersion(3);
        done.setStatus(TopicRouteSession.STATUS_COMPLETED);
        done.setConfigSnapshotJson(snapshot.toString()); done.setStateJson(state.toString());
        when(routes.selectCurrentByOwner(0L, TOPIC, MEMBER)).thenReturn(done);
        PlayJourneyStoryServiceImpl story = new PlayJourneyStoryServiceImpl(topics, mock(CmsTopicChapterMapper.class), nodes, routes,
                new ThemeStateKeyService(mock(ThemeStateKeyMapper.class)), mock(NpcProfileService.class));
        ReflectionTestUtils.setField(story, "sysConfigService", configs);
        when(configs.selectConfigByKey("play.diceRun.bypass")).thenReturn(bypass);
        return story.ending(MEMBER, TOPIC, 0L);
    }

    private ObjectNode run() throws Exception {
        JsonNode run = JSON.readTree(session.getStateJson()).path("diceRun");
        return run.isObject() ? (ObjectNode) run : JSON.createObjectNode();
    }

    private void run(java.util.function.Consumer<ObjectNode> change) throws Exception {
        ObjectNode state = (ObjectNode) JSON.readTree(session.getStateJson());
        change.accept((ObjectNode) state.get("diceRun"));
        session.setStateJson(state.toString());
    }

    private static String edge(String id, int from, int to, String outcome) {
        return "{'id':'" + id + "','fromNodeId':" + from + ",'toNodeId':" + to
                + ",'trigger':{'type':'CHOICE','outcomeCode':'" + outcome + "'}}";
    }

    private static JsonNode tree(String quoted) throws java.io.IOException { return JSON.readTree(j(quoted)); }

    private static String j(String quoted) { return quoted.replace('\'', '"'); }
}
