package com.chengyinhub.business.dicerun;

import com.chengyinhub.business.domain.*;
import com.chengyinhub.business.domain.dto.NodeHintUnlockCommand;
import com.chengyinhub.business.domain.vo.*;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.impl.PuzzlePlayServiceImpl;
import com.chengyinhub.business.service.support.*;
import com.chengyinhub.system.service.ISysConfigService;
import com.chengyinhub.web.service.play.PlayHelpApplication;
import com.chengyinhub.web.service.play.PlayNodeContext;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 免单怎么用掉、没有掷骰的局一样不变。流水、余额、本局状态都放在内存里,不连库。 */
class DiceRunHintsTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long MEMBER = 7L, TOPIC = 90L, NODE = 31L, RUN = 5001L;
    private static final String ORDER = "\"order\":[32,31,30]";
    private static final String PUZZLE = "\"nodeAnswers\":{\"31\":{\"hint1\":\"看伞架\",\"hint2\":\"数伞骨\"}}";
    private static final String LADDER = "\"nodeConfigs\":{\"31\":{\"hintLadder\":["
            + "{\"level\":1,\"type\":\"TEXT\",\"payload\":\"看伞架\",\"cost\":{\"points\":10}},"
            + "{\"level\":2,\"type\":\"TEXT\",\"payload\":\"数伞骨\",\"cost\":{\"points\":20}},"
            + "{\"level\":3,\"type\":\"ANSWER\",\"payload\":\"七\",\"cost\":{\"points\":30}}]}}";
    private static final String DICE = "\"journeyRules\":{\"diceRun\":{\"enabled\":true}}";

    private final Map<String, PlayAttemptLog> keyed = new HashMap<>();
    private final List<PlayAttemptLog> logs = new ArrayList<>();
    private final Map<Long, UmsMemberPointsDetail> ledger = new HashMap<>();
    private long balance;
    private TopicRouteSession session;
    private TopicRouteSessionMapper sessions;
    private ISysConfigService configs;
    private PlayAttemptLogMapper attempts;
    private UmsMemberMapper members;
    private IUmsMemberService memberService;
    private IUmsMemberPointsDetailService details;
    private PuzzlePlayServiceImpl puzzles;
    private PlayHelpApplication help;
    private ITopicRouteRuntimeService routes;

    @BeforeEach
    void setUp() {
        balance = 100;
        sessions = mock(TopicRouteSessionMapper.class);
        configs = mock(ISysConfigService.class);
        attempts = mock(PlayAttemptLogMapper.class);
        when(attempts.insertPlayAttemptLog(any())).thenAnswer(call -> {
            PlayAttemptLog row = call.getArgument(0);
            if (row.getIdempotencyKey() != null && keyed.putIfAbsent(row.getIdempotencyKey(), row) != null) {
                throw new DuplicateKeyException("key");
            }
            logs.add(row);
            return 1;
        });
        when(attempts.selectByIdempotencyKey(any())).thenAnswer(call -> keyed.get(call.<String>getArgument(0)));
        when(attempts.selectMaxPuzzleHintLevel(any(), any(), any(), any())).thenAnswer(call -> scoredLevel());
        members = mock(UmsMemberMapper.class);
        when(members.lockMemberById(MEMBER)).thenReturn(MEMBER);
        when(members.selectPointsForUpdate(MEMBER)).thenAnswer(call -> balance);
        memberService = mock(IUmsMemberService.class);
        when(memberService.selectUmsMemberById(MEMBER)).thenAnswer(call -> {
            UmsMember member = new UmsMember();
            member.setPoint(balance);
            return member;
        });
        when(memberService.deductPoints(eq(MEMBER), anyInt())).thenAnswer(call -> {
            balance -= call.<Integer>getArgument(1);
            return true;
        });
        details = mock(IUmsMemberPointsDetailService.class);
        when(details.insertUmsMemberPointsDetail(any())).thenAnswer(call -> {
            UmsMemberPointsDetail row = call.getArgument(0);
            if (row.getEventId() != null) ledger.put(row.getEventId(), row);
            return 1;
        });
        when(details.selectUmsMemberPointsDetailCount(any())).thenAnswer(call ->
                ledger.containsKey(call.<UmsMemberPointsDetail>getArgument(0).getEventId()) ? 1 : 0);
        // 每次读都是新的一份,和真库一样;写回比版本号。
        when(sessions.selectAccessibleById(RUN, MEMBER)).thenAnswer(call -> copy(session));
        when(sessions.selectAccessibleByIdForUpdate(RUN, MEMBER)).thenAnswer(call -> copy(session));
        when(sessions.selectByOwner(any(), any(), any(), any())).thenAnswer(call -> copy(session));
        when(sessions.updateStateCas(any())).thenAnswer(call -> {
            TopicRouteSession next = call.getArgument(0);
            if (!next.getVersion().equals(session.getVersion()) || session.getStatus() != 0) return 0;
            session = copy(next);
            session.setVersion(next.getVersion() + 1);
            return 1;
        });
    }

    // ---------- 还有没看过的提示 ----------

    @Test
    void availableCountsOnlyRealHints() throws Exception {
        JsonNode puzzle = DiceRunHints.frozenStop(JSON.readTree("{" + PUZZLE + "}"), NODE);
        JsonNode none = JSON.createObjectNode();
        assertEquals(0, DiceRunHints.seen(puzzle, none, 2, 0));
        assertEquals(1, DiceRunHints.seen(puzzle, none, 2, 1), "重玩:上一局看过的也算看过");
        assertTrue(DiceRunHints.available(puzzle, 1));
        assertFalse(DiceRunHints.available(puzzle, 2));

        JsonNode ladder = DiceRunHints.frozenStop(JSON.readTree("{" + LADDER + "}"), NODE);
        JsonNode run = JSON.readTree("{\"looked\":{\"2\":{\"1\":true,\"3\":false}}}");
        assertEquals(1, DiceRunHints.seen(ladder, run, 2, 0), "答案层不算提示");
        assertTrue(DiceRunHints.available(ladder, 1));
        assertFalse(DiceRunHints.available(ladder, 2), "只剩答案,就是没有提示了");

        // 发布时自动补的阶梯:在旧入口看过的,这里也算看过。
        ObjectNode published = (ObjectNode) JSON.readTree("{\"nodeAnswers\":{\"31\":{\"validationMethod\":1,"
                + "\"questionAnswer\":\"七\",\"hint1\":\"看伞架\",\"hint2\":\"数伞骨\"}}}");
        PublishedHelpDefaults.apply(published, true);
        JsonNode filled = DiceRunHints.frozenStop(published, NODE);
        assertTrue(filled.has("hintLadder"));
        assertEquals(1, DiceRunHints.seen(filled, none, 2, 1));
        assertFalse(DiceRunHints.available(filled, DiceRunHints.seen(filled, none, 2, 2)));

        JsonNode old = DiceRunHints.frozenStop(JSON.readTree("{\"nodeAnswers\":{\"31\":{\"advancedConfigJson\":"
                + "\"{\\\"hintLadder\\\":[{\\\"level\\\":1,\\\"type\\\":\\\"TEXT\\\"}]}\"}}}"), NODE);
        assertTrue(DiceRunHints.available(old, 0));
        assertFalse(DiceRunHints.available(DiceRunHints.frozenStop(JSON.readTree("{}"), NODE), 0));
        assertFalse(DiceRunHints.available(null, 0));
    }

    @Test
    void stopComesOnlyFromTheFrozenOrder() throws Exception {
        // 作者的站序和站 id 大小相反。
        assertEquals(2, DiceRunHints.stopOf(JSON.readTree("{\"order\":[32,31,30]}"), NODE));
        assertEquals(2, DiceRunHints.stopOf(JSON.readTree("{\"order\":[\"32\",\"31\"]}"), NODE), "站 id 存成字符串也认");
        assertEquals(0, DiceRunHints.stopOf(JSON.readTree("{\"order\":[32]}"), NODE));
        assertEquals(0, DiceRunHints.stopOf(JSON.readTree("{}"), NODE), "没掷开局就没有站号");
    }

    @Test
    void beforeTheOpeningRollHintsWorkTheOldWay() {
        puzzleRun(DICE, "{}");
        session.setStateJson("{\"nodeOrder\":[30,31,32]}");
        assertEquals(70, puzzleHint(1).getScoreCap());
        assertEquals("{\"nodeOrder\":[30,31,32]}", session.getStateJson());
    }

    // ---------- 文字、选项题:看提示扣解谜分 ----------

    @Test
    void waivedPuzzleHintKeepsTheScoreAndIsUsedOnce() throws Exception {
        puzzleRun(DICE, "{\"passes\":{\"2\":1}}");
        PuzzleHintResult first = puzzleHint(1);
        assertEquals(List.of("看伞架"), first.getHints());
        assertEquals(100, first.getScoreCap());
        assertEquals("{}", run().path("passes").toString());
        assertEquals("[2]", run().path("hinted").toString());
        assertEquals(1, logs.size(), "免单也登记");

        // 同一个请求重放:内容照给,不多登记,不多写。
        int version = session.getVersion();
        assertEquals(100, puzzleHint(1).getScoreCap());
        assertEquals(1, logs.size());
        assertEquals(version, session.getVersion());

        // 第二条没有免单,只扣第一档。
        PuzzleHintResult second = puzzleHint(2);
        assertEquals(List.of("看伞架", "数伞骨"), second.getHints());
        assertEquals(70, second.getScoreCap());
        assertEquals(70, puzzles.solvedScore(MEMBER, TOPIC, NODE, 0L), "答对结算和显示一样");
        assertEquals(70, puzzleHint(2).getScoreCap());
    }

    @Test
    void passAfterAPaidHintFreesTheNextOne() throws Exception {
        puzzleRun(DICE, "{\"passes\":{}}");
        assertEquals(70, puzzleHint(1).getScoreCap());
        ObjectNode state = (ObjectNode) JSON.readTree(session.getStateJson());
        ((ObjectNode) state.path("diceRun").path("passes")).put("2", 1);
        session.setStateJson(state.toString());
        // 已经看过的那条重看,免单留着。
        puzzleHint(1);
        assertEquals(1, run().path("passes").path("2").asInt());
        assertEquals(70, puzzleHint(2).getScoreCap());
        assertFalse(run().path("passes").has("2"));
    }

    @Test
    void anotherStopsPassIsNotUsed() throws Exception {
        puzzleRun(DICE, "{\"passes\":{\"1\":1}}");
        assertEquals(70, puzzleHint(1).getScoreCap());
        assertEquals("{\"1\":1}", run().path("passes").toString());
    }

    @Test
    void oldRunIsUntouchedByThePuzzleHint() {
        // 状态里就算有同名的东西,快照没有掷骰就是不掷。
        puzzleRun("\"journeyRules\":{}", "{\"passes\":{\"2\":1}}");
        String before = session.getStateJson();
        assertEquals(70, puzzleHint(1).getScoreCap());
        assertEquals(40, puzzleHint(2).getScoreCap());
        assertEquals(List.of(1, 2), logs.stream().map(PlayAttemptLog::getResult).toList());
        assertEquals(before, session.getStateJson());
        verifyNoInteractions(sessions, configs);
        // 每看一次仍然只读一次快照,没有为掷骰多读。
        verify(routes, times(2)).queryNodeContentSnapshot(any(), any(), any(), any());
        verify(routes, never()).nodeAnswers(any(), any(), any(), any());
    }

    @Test
    void bypassAndFinishedRunsFallBackToTheOldWay() {
        puzzleRun(DICE, "{\"passes\":{\"2\":1}}");
        when(configs.selectConfigByKey("play.diceRun.bypass")).thenReturn("true");
        assertEquals(70, puzzleHint(1).getScoreCap());
        verify(sessions, never()).updateStateCas(any());

        when(configs.selectConfigByKey("play.diceRun.bypass")).thenReturn("");
        session.setStatus(TopicRouteSession.STATUS_COMPLETED);
        assertEquals(40, puzzleHint(2).getScoreCap());
        verify(sessions, never()).updateStateCas(any());
    }

    // ---------- 积分解锁:一次给两条 ----------

    @Test
    void waivedUnlockCostsNoPointsAndStaysUnlocked() throws Exception {
        puzzleRun(DICE, "{\"passes\":{\"2\":1}}");
        balance = 0;
        NodeHintUnlockResult got = puzzles.unlockNodeHint(new NodeHintUnlockCommand(MEMBER, NODE, null, "90"));
        assertNull(got.failure());
        assertEquals(0, got.hints().cost());
        assertEquals("数伞骨", got.hints().hint2());
        assertEquals(0L, ledger.get(NODE).getChangePoints());
        assertFalse(run().path("passes").has("2"));
        int version = session.getVersion();
        assertNull(puzzles.unlockNodeHint(new NodeHintUnlockCommand(MEMBER, NODE, null, "90")).failure());
        assertEquals(version, session.getVersion());
        verify(memberService, never()).deductPoints(any(), any());
    }

    @Test
    void unlockWithoutAPassStillCharges() throws Exception {
        puzzleRun(DICE, "{}");
        assertEquals(10, puzzles.unlockNodeHint(new NodeHintUnlockCommand(MEMBER, NODE, null, "90")).hints().cost());
        assertEquals(90, balance);
        assertEquals("[2]", run().path("hinted").toString());

        ledger.clear();
        puzzleRun("\"journeyRules\":{}", "{\"passes\":{\"2\":1}}");
        clearInvocations(sessions);
        assertEquals(10, puzzles.unlockNodeHint(new NodeHintUnlockCommand(MEMBER, NODE, null, "90")).hints().cost());
        assertEquals(80, balance);
        verifyNoInteractions(sessions);
    }

    // ---------- 提示阶梯:真的扣费和额度代码 ----------

    @Test
    void waivedLadderHintIsFreeOnceAndReplaysTheSame() throws Exception {
        ladderRun(DICE + ",\"hintFreeUsesPerRun\":0", "{\"passes\":{\"2\":1}}");
        PlayHelpViewVO view = help.view(MEMBER, "5001", "31");
        assertTrue(view.layers().get(0).free());
        assertEquals("DICE", view.layers().get(0).freeReason());
        assertEquals(20, view.layers().get(1).costPoints(), "只有下一条免费");
        assertFalse(JSON.writeValueAsString(view).contains("看伞架"), "没点开不下发正文");

        PlayHelpUseVO first = help.use(MEMBER, "5001", "31", 1, "HELP", "r1");
        assertEquals("看伞架", first.content());
        assertEquals(0, first.chargedPoints());
        assertEquals(100, balance);
        assertFalse(run().path("passes").has("2"));
        int version = session.getVersion();

        // 同一个请求重放、换一个请求号重看:都不扣、不多写。
        assertEquals("看伞架", help.use(MEMBER, "5001", "31", 1, "HELP", "r1").content());
        assertEquals("看伞架", help.use(MEMBER, "5001", "31", 1, "HELP", "r2").content());
        assertEquals(100, balance);
        assertEquals(version, session.getVersion());

        assertEquals(20, help.use(MEMBER, "5001", "31", 2, "HELP", "r3").chargedPoints());
        assertEquals(80, balance);
    }

    @Test
    void passNeverBuysTheAnswer() throws Exception {
        ladderRun(DICE, "{\"passes\":{},\"looked\":{\"2\":{\"1\":false,\"2\":false}}}");
        help.use(MEMBER, "5001", "31", 1, "HELP", "r1");
        help.use(MEMBER, "5001", "31", 2, "HELP", "r2");
        ObjectNode state = (ObjectNode) JSON.readTree(session.getStateJson());
        ((ObjectNode) state.path("diceRun").path("passes")).put("2", 1);
        session.setStateJson(state.toString());
        assertEquals(30, help.use(MEMBER, "5001", "31", 3, "HELP", "r3").chargedPoints());
    }

    @Test
    void aChangedRunRefusesInsteadOfGivingItAway() {
        ladderRun(DICE, "{\"passes\":{\"2\":1}}");
        doReturn(0).when(sessions).updateStateCas(any());
        assertThrows(PlayHelpApplication.HelpRefusal.class, () -> help.use(MEMBER, "5001", "31", 1, "HELP", "r1"));
    }

    @Test
    void oldRunIsUntouchedByTheLadder() {
        ladderRun("\"journeyRules\":{}", "{\"passes\":{\"2\":1}}");
        String before = session.getStateJson();
        assertEquals(10, help.view(MEMBER, "5001", "31").layers().get(0).costPoints());
        assertEquals(10, help.use(MEMBER, "5001", "31", 1, "HELP", "r1").chargedPoints());
        assertEquals(90, balance);
        assertEquals(before, session.getStateJson());
        verify(sessions, never()).updateStateCas(any());
        verifyNoInteractions(configs);
    }

    // ---------- 准备 ----------

    private PuzzleHintResult puzzleHint(int level) {
        return puzzles.requestHint(MEMBER, TOPIC, node(), 0L, level);
    }

    private JsonNode run() throws Exception { return JSON.readTree(session.getStateJson()).path("diceRun"); }

    private int scoredLevel() {
        int max = 0;
        for (PlayAttemptLog row : logs) if (row.getResult() != null) max = Math.max(max, row.getResult());
        return max;
    }

    private void session(String snapshot, String dice) {
        session = new TopicRouteSession();
        session.setId(RUN);
        session.setMemberId(MEMBER);
        session.setTopicId(TOPIC);
        session.setActivityId(0L);
        session.setPlayInstanceId("inst-1");
        session.setStatus(TopicRouteSession.STATUS_RUNNING);
        session.setVersion(3);
        session.setConfigSnapshotJson(snapshot);
        session.setStateJson("{\"nodeOrder\":[31,30,32],\"pull\":0,\"diceRun\":{" + ORDER
                + ("{}".equals(dice) ? "" : ",") + dice.substring(1) + "}");
    }

    private void puzzleRun(String rules, String dice) {
        session("{" + rules + "," + PUZZLE + "}", dice);
        ICmsMemberTemplateService templates = mock(ICmsMemberTemplateService.class);
        CmsMemberTemplate template = new CmsMemberTemplate();
        template.setId(501L);
        template.setValidationMethod(1);
        template.setHint1("看伞架");
        template.setHint2("数伞骨");
        when(templates.selectCmsMemberTemplateById(501L)).thenReturn(template);
        ICmsTopicNodeService nodes = mock(ICmsTopicNodeService.class);
        when(nodes.selectCmsTopicNodeById(NODE)).thenReturn(node());
        PlayNodeAccessService access = mock(PlayNodeAccessService.class);
        when(access.resolveContext(any(), any(), any(), any()))
                .thenReturn(new PlayNodeAccessService.Context(0L, TOPIC, true, false, false, null, null, null));
        ICmsPointsSettingService settings = mock(ICmsPointsSettingService.class);
        CmsPointsSetting price = new CmsPointsSetting();
        price.setPointsNum(10);
        when(settings.selectCmsPointsSettingList(any())).thenReturn(List.of(price));
        routes = mock(ITopicRouteRuntimeService.class);
        when(routes.queryNodeContentSnapshot(MEMBER, TOPIC, 0L, NODE)).thenAnswer(call ->
                ((ObjectNode) JSON.readTree(session.getConfigSnapshotJson())).put("contentRouteSessionId", RUN));
        puzzles = new PuzzlePlayServiceImpl(templates, attempts, mock(PlayerNodeProgressMapper.class), members,
                nodes, access, settings, memberService, details);
        ReflectionTestUtils.setField(puzzles, "topicRouteRuntimeService", routes);
        ReflectionTestUtils.setField(puzzles, "topicRouteSessionMapper", sessions);
        ReflectionTestUtils.setField(puzzles, "sysConfigService", configs);
    }

    private void ladderRun(String rules, String dice) {
        session("{" + rules + "," + LADDER + "}", dice);
        // PlayCtx 只在它自己的包里可见,按返回类型造一个。
        PlayNodeContext context = mock(PlayNodeContext.class, call -> {
            if (!"resolveCtx".equals(call.getMethod().getName())) return RETURNS_DEFAULTS.answer(call);
            Object ctx = org.springframework.beans.BeanUtils.instantiateClass(call.getMethod().getReturnType());
            ReflectionTestUtils.setField(ctx, "actId", 0L);
            ReflectionTestUtils.setField(ctx, "topicId", TOPIC);
            return ctx;
        });
        CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
        when(nodes.selectCmsTopicNodeById(NODE)).thenReturn(node());
        PlayHelpRunQuotaApplication quota = new PlayHelpRunQuotaApplication(
                new PlayHelpCostApplication(attempts, members, memberService, details, JSON), attempts,
                mock(PlayHelpRunQuotaMapper.class), sessions, mock(GameRuntimeSessionMapper.class), JSON);
        help = new PlayHelpApplication();
        ReflectionTestUtils.setField(help, "topicRouteSessionMapper", sessions);
        ReflectionTestUtils.setField(help, "cmsTopicNodeMapper", nodes);
        ReflectionTestUtils.setField(help, "playAttemptLogMapper", attempts);
        ReflectionTestUtils.setField(help, "playNodeContext", context);
        ReflectionTestUtils.setField(help, "playHelpRunQuotaApplication", quota);
        ReflectionTestUtils.setField(help, "objectMapper", JSON);
        ReflectionTestUtils.setField(help, "sysConfigService", configs);
    }

    private static CmsTopicNode node() {
        CmsTopicNode node = new CmsTopicNode();
        node.setId(NODE);
        node.setTopicId(TOPIC);
        node.setTemplateId(501L);
        return node;
    }

    private static TopicRouteSession copy(TopicRouteSession from) {
        TopicRouteSession to = new TopicRouteSession();
        org.springframework.beans.BeanUtils.copyProperties(from, to);
        return to;
    }
}
