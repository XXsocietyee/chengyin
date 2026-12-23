package com.chengyinhub.business.dicerun;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.domain.PlayAttemptLog;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IGameSessionRuntimeService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.impl.AdvancedActionTestFixtures;
import com.chengyinhub.business.service.impl.AdvancedGameRuntimeServiceImpl;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AdvancedGameRandom;
import com.chengyinhub.business.service.support.CurrentPlayTestFixtures;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeanUtils;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 没有掷骰的局逐项判题:一遍里头一次错等于整份交错一次,别的只存进度,答案哪里都不漏。 */
class StepCheckTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long NOW = 1_775_000_000_000L, MEMBER = 7L, ACTIVITY = 9L, TOPIC = 19L, NODE = 29L, GAME = 51L;
    private static final String OFF = "{\"v\":1,\"enabled\":false}";

    private static final String MATCH = "{'match':{'enabled':true,'xp':25,'left':[{'id':'l1','label':'伞'},{'id':'l2','label':'灯'},{'id':'l3','label':'信'}],"
            + "'right':[{'id':'r1','label':'门口'},{'id':'r2','label':'窗台'},{'id':'r3','label':'抽屉'}],'pairs':[['l1','r2'],['l2','r1'],['l3','r3']]}}";
    private static final String CLASSIFY = "{'classify':{'enabled':true,'xp':25,'bins':[{'id':'keep','label':'留下'},{'id':'send','label':'寄走'},{'id':'back','label':'还给人'}],"
            + "'items':[{'id':'a','label':'伞'},{'id':'b','label':'信'},{'id':'c','label':'灯'}],'answer':{'a':'back','b':'send','c':'keep'}}}";
    private static final String SORT = "{'sort':{'enabled':true,'xp':25,'maxAttempts':2,'items':[{'id':'a','label':'醒来'},{'id':'b','label':'出门'},{'id':'c','label':'下雨'}],"
            + "'answerOrder':['c','a','b']}}";
    private static final String HANGMAN = "{'hangman':{'enabled':true,'answer':'等她回来','inputMode':'pool','pool':['等','她','他','回','来','去']}}";
    private static final String QA = "{'qa':{'enabled':true,'xp':25,'mode':'TYPE','maxTries':3,'answerText':'听得见','letterPool':{'enabled':true,'chars':['听','得','见','不','到']}}}";

    private final GameRuntimeSessionMapper sessions = mock(GameRuntimeSessionMapper.class);
    private final PlayAttemptLogMapper attempts = mock(PlayAttemptLogMapper.class);
    private final ITopicRouteRuntimeService route = mock(ITopicRouteRuntimeService.class);
    private final Map<String, PlayAttemptLog> receipts = new HashMap<>();
    private AdvancedGameRuntimeServiceImpl service;
    /** 库里那一行;每次读都给一份拷贝。 */
    private GameRuntimeSession row;
    private Runnable otherPhone;
    private long now;

    @BeforeEach
    void setUp() {
        now = NOW;
        CmsActivityMapper activities = mock(CmsActivityMapper.class);
        CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        CurrentPlayTestFixtures.install(activities, registrations);
        PlayTeamMapper teams = mock(PlayTeamMapper.class);
        when(teams.hasPaidRegistration(MEMBER, 2, ACTIVITY)).thenReturn(1);
        CmsActivity activity = new CmsActivity();
        activity.setId(ACTIVITY);
        activity.setTopicId(TOPIC);
        activity.setProductType(1);
        activity.setStartDate(new Date(NOW - 60_000));
        activity.setEndDate(new Date(NOW + 3_600_000));
        when(activities.selectCmsActivityById(ACTIVITY)).thenReturn(activity);
        when(route.canPlay(any(), any(), any(), any())).thenReturn(true);

        service = new AdvancedGameRuntimeServiceImpl();
        AdvancedActionTestFixtures.transactions(service);
        ReflectionTestUtils.setField(service, "sessionMapper", sessions);
        ReflectionTestUtils.setField(service, "nodeMapper", mock(CmsTopicNodeMapper.class));
        ReflectionTestUtils.setField(service, "templateMapper", mock(CmsMemberTemplateMapper.class));
        ReflectionTestUtils.setField(service, "activityMapper", activities);
        ReflectionTestUtils.setField(service, "registrationMapper", registrations);
        ReflectionTestUtils.setField(service, "teamMapper", teams);
        ReflectionTestUtils.setField(service, "attemptMapper", attempts);
        ReflectionTestUtils.setField(service, "topicRouteRuntimeService", route);
        ReflectionTestUtils.setField(service, "clock", (AdvancedGameClock) () -> new Date(now));
        ReflectionTestUtils.setField(service, "random", (AdvancedGameRandom) bound -> 0);

        when(sessions.selectPlayerByOwner(ACTIVITY, TOPIC, NODE, MEMBER)).thenAnswer(call -> read());
        when(sessions.selectAccessibleById(GAME, MEMBER)).thenAnswer(call -> read());
        when(sessions.selectByIdForUpdate(GAME)).thenAnswer(call -> read());
        when(sessions.updateStateCas(any())).thenAnswer(call -> {
            Runnable first = otherPhone;
            otherPhone = null;
            if (first != null) first.run();
            GameRuntimeSession next = call.getArgument(0);
            if (!next.getVersion().equals(row.getVersion()) || row.getStatus() != GameRuntimeSession.STATUS_RUNNING) return 0;
            row = copy(next);
            row.setVersion(next.getVersion() + 1);
            return 1;
        });
        when(attempts.selectByIdempotencyKey(any())).thenAnswer(call -> receipts.get(call.<String>getArgument(0)));
        when(attempts.insertPlayAttemptLog(any())).thenAnswer(call -> {
            PlayAttemptLog log = call.getArgument(0);
            if (receipts.putIfAbsent(log.getIdempotencyKey(), log) != null) throw new DuplicateKeyException("key");
            return 1;
        });
    }

    // ---- 四种题各走完一遍 ----

    @Test
    void matchGoesOnePairAtATime() throws Exception {
        open(MATCH);
        assertEquals(judged("{'kind':'match','seq':1,'result':'wrong','bad':['l1','r1'],'done':{'pairs':[]},'left':null}"), check(0, "{'pair':['l1','r1']}"));
        assertEquals(judged("{'kind':'match','seq':2,'result':'step','bad':[],'done':{'pairs':[['l1','r2']]},'left':null}"), check(1, "{'pair':['l1','r2']}"));
        check(2, "{'pair':['l2','r1']}");
        assertEquals("solved", result(check(3, "{'pair':['l3','r3']}")));
        assertEquals(1, state().path("match").path("attempts").asInt());
        verify(route, times(1)).recordMistake(MEMBER, TOPIC, ACTIVITY, NODE);

        submit("SUBMIT_MATCH", "{'pairs':[['l1','r2'],['l2','r1'],['l3','r3']]}");
        assertTrue(state().path("match").path("passed").asBoolean());
        assertEquals(25, row.getScore());
    }

    @Test
    void anExtraOnTheRightIsAWrongPairLikeAnyOther() throws Exception {
        open(MATCH.replace("'pairs'", "'extra':[{'id':'r9','label':'屋顶'}],'pairs'"));
        assertEquals("[\"l1\",\"r9\"]", one(check(0, "{'pair':['l1','r9']}")).get("bad").toString());
        assertEquals(1, state().path("match").path("attempts").asInt());
        assertEquals("step", result(check(1, "{'pair':['l1','r2']}")));
    }

    @Test
    void sortingGoesOneBinAtATime() throws Exception {
        open(CLASSIFY);
        assertEquals("[\"a\"]", one(check(0, "{'cat':'keep','rows':['a','b','c'],'in':['a']}")).get("bad").toString());
        assertEquals("[\"c\"]", one(check(1, "{'cat':'keep','rows':['a','b','c'],'in':[]}")).get("bad").toString(), "少划一条也是错");
        assertEquals(1, state().path("classify").path("attempts").asInt(), "错两步只算一次");
        assertFalse(state().path("classify").path("lastCorrect").asBoolean(true));
        assertEquals(judged("{'kind':'sorting','seq':3,'result':'step','bad':[],'done':{'placement':{'c':'keep'},'rounds':1},'left':null}"),
                check(2, "{'cat':'keep','rows':['a','b','c'],'in':['c']}"));
        assertEquals("solved", result(check(3, "{'cat':'send','rows':['a','b'],'in':['b']}")));
        verify(route, times(1)).recordMistake(MEMBER, TOPIC, ACTIVITY, NODE);

        submit("SUBMIT_CLASSIFY", "{'placement':{'a':'back','b':'send','c':'keep'}}");
        assertTrue(state().path("classify").path("passed").asBoolean());
    }

    @Test
    void orderCrossesOffOneTry() throws Exception {
        open(SORT);
        assertEquals(judged("{'kind':'order','seq':1,'result':'wrong','bad':['c'],'done':{'order':[]},'left':1}"), check(0, "{'order':['a','b','c']}"));
        assertEquals(judged("{'kind':'order','seq':2,'result':'solved','bad':[],'done':{'order':['c','a','b']},'left':1}"), check(1, "{'order':['c','a','b']}"));
        submit("SUBMIT_SORT", "{'order':['c','a','b']}");
        assertTrue(state().path("sort").path("passed").asBoolean());
    }

    @Test
    void spellingSaysWhichLetterIsWrong() throws Exception {
        open(HANGMAN);
        assertEquals(judged("{'kind':'spell','seq':1,'result':'wrong','bad':[1],'done':{'text':''},'left':null}"), check(0, "{'text':'等他回来'}"));
        assertEquals("WRONG", state().path("hangman").path("lastVerdict").asText());
        assertEquals("solved", result(check(1, "{'text':'等她回来'}")));
        submit("SUBMIT_HANGMAN", "{'input':'等她回来'}");
        assertTrue(state().path("hangman").path("solved").asBoolean());

        open(QA);
        assertEquals(judged("{'kind':'spell','seq':1,'result':'wrong','bad':[0],'done':{'text':''},'left':2}"), check(0, "{'text':'不得见'}"));
        assertEquals("solved", result(check(1, "{'text':'听得见'}")));
        submit("SUBMIT_QA", "{'input':'听得见'}");
        assertTrue(state().path("qa").path("passed").asBoolean());
    }

    // ---- 头一次错 = 整份交错一次 ----

    @Test
    void aWrongStepLeavesExactlyWhatAWrongWholeAnswerLeaves() throws Exception {
        open(SORT);
        submit("SUBMIT_SORT", "{'order':['a','c','b']}");
        JsonNode whole = state().get("sort");
        open(SORT);
        check(0, "{'order':['a','c','b']}");
        assertEquals(whole, state().get("sort"));

        open(HANGMAN);
        submit("SUBMIT_HANGMAN", "{'input':'等他回来'}");
        whole = state().get("hangman");
        open(HANGMAN);
        check(0, "{'text':'等他回来'}");
        assertEquals(whole, state().get("hangman"));
        verify(route, times(2)).recordMistake(MEMBER, TOPIC, ACTIVITY, NODE);
    }

    @Test
    void oneQuestionCostsOneTryUntilItIsDoneOver() throws Exception {
        open(SORT.replace("'maxAttempts':2", "'maxAttempts':3"));
        for (int seq = 0; seq < 3; seq++) assertEquals(2, one(check(seq, "{'order':['a','b','c']}")).get("left").asInt());
        assertEquals(judged("{'kind':'order','seq':4,'result':'','bad':[],'done':{'order':[]},'left':2}"), check(3, "{'again':true}"));
        assertEquals(1, one(check(4, "{'order':['a','b','c']}")).get("left").asInt());
        assertEquals("solved", result(check(5, "{'order':['c','a','b']}")));
        assertEquals("solved", result(check(6, "{'again':true}")), "做完了就不再重来");
        submit("SUBMIT_SORT", "{'order':['c','a','b']}");
        verify(route, times(2)).recordMistake(MEMBER, TOPIC, ACTIVITY, NODE);
    }

    @Test
    void whatWasRightIsGoneAfterStartingOver() throws Exception {
        open(MATCH);
        refused("DR_BAD_REQUEST", 400, () -> check(0, "{'again':true}"));
        check(0, "{'pair':['l1','r2']}");
        check(1, "{'pair':['l2','r3']}");
        assertEquals("[]", one(check(2, "{'again':true}")).path("done").path("pairs").toString());
        assertEquals("step", result(check(3, "{'pair':['l1','r2']}")));
        assertEquals(1, state().path("match").path("attempts").asInt(), "错过没有还看得出来");
    }

    @Test
    void whenTheTriesAreUsedUpNothingMoreCanBeHandedIn() throws Exception {
        open(SORT);
        check(0, "{'order':['a','b','c']}");
        check(1, "{'again':true}");
        JsonNode last = check(2, "{'order':['b','a','c']}");
        assertEquals(0, one(last).get("left").asInt());
        refused("DR_ENDED", 409, () -> check(3, "{'order':['c','a','b']}"));
        refused("DR_ENDED", 409, () -> check(3, "{'again':true}"));
        assertThrows(IllegalStateException.class, () -> submit("SUBMIT_SORT", "{'order':['c','a','b']}"));
        assertEquals(last, check(2, "{'order':['b','a','c']}"), "重发最后那一次还是同一份");
        assertEquals(2, state().path("sort").path("attempts").asInt());
    }

    @Test
    void theAuthorsConsequenceOfFailingStillHappens() throws Exception {
        open(SORT.replace("'maxAttempts':2", "'maxAttempts':1").replace("}}", "},'outcomeRules':{'version':1,'pass':{},'fail':{}}}"));
        check(0, "{'order':['a','b','c']}");
        assertEquals(GameRuntimeSession.STATUS_FAILED, row.getStatus());
        assertEquals("FAIL", state().path("gameplayDecision").path("outcome").asText());
        refused("DR_ENDED", 409, () -> check(1, "{'order':['c','a','b']}"));
    }

    @Test
    void theCooldownOnlyHoldsBackStartingOver() throws Exception {
        open(SORT.replace("'maxAttempts':2", "'mistakeCooldownSec':5"));
        check(0, "{'order':['a','b','c']}");
        now = NOW + 2_100;
        check(1, "{'order':['b','a','c']}");
        String before = row.getStateJson();
        ServiceException wait = refused("DR_WAIT", 409, () -> check(2, "{'again':true}"));
        assertEquals(Map.of("wait", 3), wait.getData());
        assertEquals(before, row.getStateJson());
        now = NOW + 5_000;
        assertEquals("", result(check(2, "{'again':true}")));

        open(SORT.replace("'maxAttempts':2", "'mistakeCooldownSec':5"));
        check(0, "{'order':['a','b','c']}");
        assertEquals("solved", result(check(1, "{'order':['c','a','b']}")), "手里这道接着做,不用等");
        submit("SUBMIT_SORT", "{'order':['c','a','b']}");
        assertTrue(state().path("sort").path("passed").asBoolean());
    }

    /** 第一类是空的:过了这一类就退出,再进照 rounds 接着做,能做完。 */
    @Test
    void anEmptyFirstBinCanBeFinishedAfterComingBack() throws Exception {
        open(CLASSIFY.replace("'c':'keep'", "'c':'send'"));
        assertEquals("step", result(check(0, "{'cat':'keep','rows':['a','b','c'],'in':[]}")));
        assertEquals(json("{'placement':{},'rounds':1}"), one(service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE)).get("done"));
        refused("DR_BAD_REQUEST", 400, () -> check(1, "{'cat':'keep','rows':['a','b','c'],'in':[]}"));
        JsonNode last = check(1, "{'cat':'send','rows':['a','b','c'],'in':['b','c']}");
        assertEquals("solved", result(last));
        assertEquals(json("{'placement':{'a':'back','b':'send','c':'send'},'rounds':3}"), one(last).get("done"));
        submit("SUBMIT_CLASSIFY", "{'placement':{'a':'back','b':'send','c':'send'}}");
        assertTrue(state().path("classify").path("passed").asBoolean());
    }

    // ---- 作者写的那句 ----

    @Test
    void aWrongStepSaysWhatTheWholeAnswerWouldSay() throws Exception {
        String fail = "'outcomeRules':{'version':1,'pass':{},'fail':{'reply':'{pet}摇摇头。'}}";
        String[][] games = {
                {MATCH, "SUBMIT_MATCH", "{'pairs':[['l1','r1'],['l2','r2'],['l3','r3']]}", "match", "{'pair':['l1','r1']}", "{'pair':['l1','r3']}"},
                {CLASSIFY, "SUBMIT_CLASSIFY", "{'placement':{'a':'keep','b':'send','c':'back'}}", "classify",
                        "{'cat':'keep','rows':['a','b','c'],'in':['a']}", "{'cat':'keep','rows':['a','b','c'],'in':['b']}"},
                {SORT, "SUBMIT_SORT", "{'order':['a','b','c']}", "sort", "{'order':['a','b','c']}", "{'order':['b','a','c']}"},
                {QA, "SUBMIT_QA", "{'input':'不得见'}", "qa", "{'text':'不得见'}", "{'text':'听不见'}"},
        };
        for (String[] game : games) {
            open(game[0]);
            assertFalse(one(check(0, game[4])).has("text"), game[3] + " 作者没写就没有");

            String config = game[0].substring(0, game[0].length() - 1) + "," + fail + "}";
            open(config);
            submit(game[1], game[2]);
            String whole = state().path(game[3]).path("lastFeedback").asText();
            assertEquals("{pet}摇摇头。", whole, game[3]);
            open(config);
            assertEquals("阿蓬摇摇头。", one(check(0, game[4])).path("text").asText(), game[3]);
            assertEquals("阿蓬摇摇头。", one(service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE)).path("text").asText(), game[3] + " 重进还在");
            assertEquals("阿蓬摇摇头。", one(check(1, game[5])).path("text").asText(), game[3] + " 不再算次数的那一步也有");
        }
    }

    @Test
    void theWordsForOneWrongSpellingAndTheOnesThatNameTheAnswer() throws Exception {
        open(HANGMAN.replace("'answer'", "'wrongReplies':[{'match':['等他回来'],'reply':'不是他。'}],'answer'"));
        assertEquals("不是他。", one(check(0, "{'text':'等他回来'}")).path("text").asText());
        assertFalse(one(check(1, "{'text':'等他回去'}")).has("text"), "这样错没有写");
        assertEquals("不是他。", one(check(2, "{'text':'等他回来'}")).path("text").asText());
        assertFalse(one(check(3, "{'text':'等她回来'}")).has("text"), "做对就收掉");

        // 点出答案的那句,还能再试的时候不给
        open(SORT.substring(0, SORT.length() - 1) + ",'outcomeRules':{'version':1,'pass':{},'fail':{'reply':'先下雨,再醒来。'}}}");
        assertEquals("还不对，再试一次", one(check(0, "{'order':['a','b','c']}")).path("text").asText());
        assertEquals("还不对，再试一次", one(check(1, "{'order':['b','a','c']}")).path("text").asText());
        assertFalse(row.getStateJson().contains("先下雨"));
    }

    // ---- 大词 ----

    @Test
    void onlyAWrongOrderOfAQuestionWithAWordGetsAGlimpse() throws Exception {
        open(SORT);
        assertFalse(check(0, "{'order':['a','b','c']}").toString().contains("peek"));
        assertFalse(check(1, "{'order':['b','a','c']}").toString().contains("peek"));
        assertFalse(service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE).toString().contains("peek"), "没填大词,重进也没有");

        open(SORT.replace("'items'", "'word':'末班船','items'"));
        JsonNode told = check(0, "{'order':['a','b','c']}");
        assertEquals(json("{'text':'末班船','at':{'a':1,'c':0}}"), one(told).get("peek"), "只说每一截头一条该在第几");
        assertFalse(told.has("words"));
        assertEquals(told, service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE), "重进还在");
        assertFalse(check(1, "{'again':true}").toString().contains("peek"));
        assertFalse(service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE).toString().contains("末班船"));
        told = check(2, "{'order':['c','a','b']}");
        assertFalse(one(told).has("peek"));
        assertEquals(json("[{'nodeId':'29','text':'末班船'}]"), told.get("words"));
    }

    @Test
    void aWholeAnswerThatIsRightAlsoGetsTheWord() throws Exception {
        open(SORT.replace("'items'", "'word':'末班船','items'"));
        submit("SUBMIT_SORT", "{'order':['c','a','b']}");
        assertEquals(json("{'v':1,'enabled':false,'words':[{'nodeId':'29','text':'末班船'}]}"), service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE));
    }

    @Test
    void timeUpMeansOver() throws Exception {
        open(MATCH);
        row.setDeadlineAt(new Date(NOW - 60_000));
        refused("DR_ENDED", 409, () -> check(0, "{'pair':['l1','r2']}"));
        assertFalse(state().has("stepCheck"));
    }

    // ---- 重发、两台手机 ----

    @Test
    void theSameSeqIsOnlyJudgedOnce() throws Exception {
        open(MATCH);
        JsonNode first = check(0, "{'pair':['l1','r1']}");
        int version = row.getVersion();
        assertEquals(first, check(0, "{'pair':['l1','r1']}"));
        assertEquals(first, check(0, "{'pair':['l1','r2']}"), "同一个 seq 换了内容,回的还是先判的那份");
        assertEquals(version, row.getVersion());
        assertEquals(1, state().path("match").path("attempts").asInt());
        refused("DR_BAD_REQUEST", 400, () -> check(5, "{'pair':['l1','r2']}"));
    }

    @Test
    void theLaterPhoneGetsWhatTheFirstOneSettled() throws Exception {
        open(MATCH);
        otherPhone = () -> check(0, "{'pair':['l1','r1']}");
        assertEquals("wrong", result(check(0, "{'pair':['l1','r2']}")));
        assertEquals(1, state().path("stepCheck").path("seq").asInt());
        assertEquals(1, state().path("match").path("attempts").asInt());
    }

    // ---- 谁能判 ----

    @Test
    void someoneElsesGameAndAGameNotYetOpenedLookTheSame() throws Exception {
        open(MATCH);
        refused("DR_ORDER", 409, () -> service.checkStep(8L, ACTIVITY, TOPIC, NODE, 0, "{\"pair\":[\"l1\",\"r2\"]}"));
        refused("DR_ORDER", 409, () -> service.checkStep(MEMBER, ACTIVITY, TOPIC, 30L, 0, "{\"pair\":[\"l1\",\"r2\"]}"));
        assertEquals(OFF, service.stepChecks(8L, ACTIVITY, TOPIC, NODE).toString());
        verify(sessions, never()).updateStateCas(any());
    }

    @Test
    void aStopWhoseTurnHasNotComeIsRefused() throws Exception {
        open(MATCH);
        doThrow(new IllegalStateException("请先完成上一站")).when(route).requireOpeningAccess(MEMBER, TOPIC, ACTIVITY, NODE);
        refused("DR_ORDER", 409, () -> check(0, "{'pair':['l1','r1']}"));
        verify(sessions, never()).updateStateCas(any());
    }

    @Test
    void whatCannotBeReadIsRefusedWithoutACharge() throws Exception {
        open(MATCH);
        for (String bad : new String[]{"[]", "{", "{}", "{'pair':['l1']}", "{'pair':['l1','r7']}", "{'order':['a']}", "{'text':'等'}"}) {
            refused("DR_BAD_REQUEST", 400, () -> check(0, bad));
        }
        refused("DR_BAD_REQUEST", 400, () -> service.checkStep(MEMBER, ACTIVITY, TOPIC, NODE, null, "{}"));
        assertEquals("{}", row.getStateJson());
    }

    @Test
    void aTeamSharesOneGame() throws Exception {
        IGameSessionRuntimeService shared = mock(IGameSessionRuntimeService.class);
        when(shared.sharedRouteSnapshot(any(), any(), any(), any()))
                .thenReturn(JSON.createObjectNode().put("teamId", 88).put("gameSessionId", 50));
        ReflectionTestUtils.setField(service, "gameSessionRuntimeService", shared);
        open(MATCH);
        row.setStateJson("{\"runtimeAuthorityEpoch\":3}");
        row.setPlayInstanceId("game:50");
        row.setOwnerType(GameRuntimeSession.OWNER_TEAM);
        row.setOwnerId(88L);
        when(sessions.selectOwnerByInstance(ACTIVITY, TOPIC, NODE, GameRuntimeSession.OWNER_TEAM, 88L, "game:50")).thenAnswer(call -> read());

        assertEquals("step", result(check(0, "{'pair':['l1','r2']}")));
        verify(shared, never()).recordSharedRouteResult(any(), any(), any(), any(), any(), any(), anyBoolean(), any(), any());
        assertEquals("wrong", result(check(1, "{'pair':['l2','r3']}")));
        verify(shared, times(1)).recordSharedRouteResult(eq(MEMBER), eq(TOPIC), eq(ACTIVITY), eq(NODE), eq("game:50"), any(), eq(false), any(), eq(3));
    }

    // ---- 没调过的不变、答案不漏 ----

    @Test
    void aGameThatNeverAsksIsStoredAsBefore() throws Exception {
        open(MATCH);
        submit("SUBMIT_MATCH", "{'pairs':[['l1','r1'],['l2','r2'],['l3','r3']]}");
        assertEquals("{\"match\":{\"attempts\":1,\"lastCorrect\":false}}", row.getStateJson());
        assertEquals(OFF, service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE).toString());
    }

    @Test
    void readingBackGivesTheSameAndChangesNothing() throws Exception {
        open(CLASSIFY);
        check(0, "{'cat':'keep','rows':['a','b','c'],'in':['a']}");
        JsonNode judged = check(1, "{'cat':'keep','rows':['a','b','c'],'in':['c']}");
        int version = row.getVersion();
        assertEquals(judged, service.stepChecks(MEMBER, ACTIVITY, TOPIC, NODE));
        assertEquals(version, row.getVersion());
    }

    @Test
    void theAnswerNeverComesBack() throws Exception {
        open(HANGMAN);
        hidden(check(0, "{'text':'等他回来'}"), "她");
        open(MATCH);
        hidden(check(0, "{'pair':['l1','r1']}"), "r2");
        open(CLASSIFY);
        hidden(check(0, "{'cat':'keep','rows':['a','b','c'],'in':['b']}"), "send", "back");
    }

    /** 回应、存下来的状态、动作回执里都没有。回执里有公开的题面,只查答案那几个键。 */
    private void hidden(JsonNode told, String... words) {
        for (String word : words) assertFalse((told + row.getStateJson()).contains(word), word);
        assertEquals(1, receipts.size());
        for (PlayAttemptLog receipt : receipts.values()) {
            for (String key : new String[]{"\"pairs\"", "\"answer\"", "\"placement\"", "\"answerOrder\""}) assertFalse(receipt.getResultJson().contains(key), key);
        }
    }

    // ---- 小工具 ----

    private void open(String config) throws Exception {
        row = new GameRuntimeSession();
        row.setId(GAME);
        row.setActivityId(ACTIVITY);
        row.setTopicId(TOPIC);
        row.setNodeId(NODE);
        row.setTemplateId(39L);
        row.setOwnerType(GameRuntimeSession.OWNER_PLAYER);
        row.setOwnerId(MEMBER);
        row.setConfigSnapshotJson(json(config).toString());
        row.setStateJson("{}");
        row.setStatus(GameRuntimeSession.STATUS_RUNNING);
        row.setScore(0);
        row.setCompletedUnits(0);
        row.setVersion(0);
        row.setStartedAt(new Date(NOW));
        receipts.clear();
    }

    private JsonNode check(int seq, String payload) {
        return service.checkStep(MEMBER, ACTIVITY, TOPIC, NODE, seq, payload.replace('\'', '"'));
    }

    private void submit(String action, String payload) throws Exception {
        service.act(MEMBER, GAME, row.getVersion(), "whole-" + row.getVersion(), action,
                JSON.convertValue(json(payload), new TypeReference<Map<String, Object>>() { }));
    }

    private static ServiceException refused(String errorCode, int code, org.junit.jupiter.api.function.Executable step) {
        ServiceException refusal = assertThrows(ServiceException.class, step);
        assertEquals(errorCode, refusal.getDetailMessage());
        assertEquals(code, refusal.getCode());
        return refusal;
    }

    private JsonNode state() throws Exception { return JSON.readTree(row.getStateJson()); }

    private static JsonNode one(JsonNode view) { return view.path("judges").path(String.valueOf(NODE)); }

    private static String result(JsonNode view) { return one(view).path("result").asText(); }

    private static JsonNode judged(String judge) throws Exception {
        return json("{'v':1,'enabled':false,'judges':{'29':" + judge.replaceFirst("\\{", "{'nodeId':'29',") + "}}");
    }

    private static JsonNode json(String text) throws Exception { return JSON.readTree(text.replace('\'', '"')); }

    private GameRuntimeSession read() { return copy(row); }

    private static GameRuntimeSession copy(GameRuntimeSession from) {
        GameRuntimeSession to = new GameRuntimeSession();
        BeanUtils.copyProperties(from, to);
        return to;
    }
}
