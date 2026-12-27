package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayJourneyReadMapper;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.web.service.play.PlayCompletionFacts;
import com.chengyinhub.web.service.play.PlayHistoryQueryApplication;
import com.chengyinhub.web.service.play.PlayNodeQueryApplication;
import com.chengyinhub.business.domain.route.TopicRouteState;
import org.springframework.test.util.ReflectionTestUtils;
import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteAction;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.impl.TopicRouteRuntimeServiceImpl;
import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DiceQuestionCardTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String ITEMS = "[{'id':'u','label':'甲','effects':[1]},{'id':'v','label':'乙','correct':true}]";
    private static final String QA = "{'enabled':true,'title':'合成','mode':'PICK','options':" + ITEMS + "}";
    private final TopicRouteSession route = new TopicRouteSession();
    private final PlayerNodeProgress proof = new PlayerNodeProgress();
    private final ObjectNode run = JSON.createObjectNode();

    DiceQuestionCardTest() {
        route.setId(33L);
        route.setMemberId(11L);
        route.setTopicId(22L);
        route.setActivityId(0L);
        route.setPlayInstanceId("round-a");
        route.setVersion(7);
        route.setStatus(TopicRouteSession.STATUS_RUNNING);
        proof.setMemberId(11L);
        proof.setTopicId(22L);
        proof.setActivityId(0L);
        proof.setPlayInstanceId("round-a");
        proof.setNodeId(44L);
        proof.setStatus(1);
        run.putArray("order").add("44");
        run.putObject("points").put("hp", 4);
    }

    private static ObjectNode obj(String text) throws Exception {
        return (ObjectNode) JSON.readTree(text.replace('\'', '"'));
    }

    private JsonNode submit(String action, String kit, String cfg, String state, String payload) throws Exception {
        ObjectNode config = JSON.createObjectNode();
        config.set(kit, obj(cfg));
        ObjectNode snapshot = obj("{'journeyRules':{'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}]}");
        snapshot.putObject("nodeConfigs").set("44", config);
        route.setConfigSnapshotJson(snapshot.toString());
        GameRuntimeSession game = new GameRuntimeSession();
        game.setOwnerId(11L);
        game.setOwnerType(GameRuntimeSession.OWNER_PLAYER);
        game.setPlayInstanceId("round-a");
        game.setStatus(GameRuntimeSession.STATUS_COMPLETED);
        ObjectNode play = JSON.createObjectNode();
        play.set(kit, obj(state));
        JsonNode prior = "hangman".equals(kit) ? HangmanGameplay.initialState(config.get(kit)) : null;
        ObjectNode input = obj(payload);
        ObjectNode view = DiceQuestionCard.submission(game, 11L, play, config, prior, input.remove("diceTileIds"));
        if (input.has("diceEntryId")) view.set("_entry", input.remove("diceEntryId"));
        assertFalse(play.has("_config"));
        Map<String, Object> data = JSON.convertValue(input, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
        DiceRunStory.Answer result = DiceRunStory.answer(route, 44L, action, view, data);
        assertNotNull(result);
        if (!Boolean.FALSE.equals(result.right)) DiceRunStory.keep(run, 1, result);
        DiceQuestionCard.keep(route, run, 44L, action, view, result, () -> true, ref -> ref.startsWith("/images/"));
        return DiceQuestionCard.review(route, run, 44L, proof);
    }

    private void check(String kind, String selection, JsonNode card) throws Exception {
        assertNotNull(card, kind);
        assertEquals(4, card.size());
        assertEquals(kind, card.path("kind").asText());
        assertFalse(card.at("/question/text").asText().isBlank());
        assertNull(card.findValue("label"));
        assertEquals(obj(selection), card.path("selection"));
        assertFalse(card.path("resultText").asText().isBlank());
        for (String forbidden : List.of("effects", "correct", "answer", "answerText", "nextStepId", "lastCorrect", "hidden", "rule", "rules", "lastRule", "diceTileIds")) {
            assertNull(card.findValue(forbidden), forbidden);
        }
        run.remove("reviews");
    }

    @Test
    void sevenFormatsUseThePlayersSubmissionAndFrozenDisplayOrder() throws Exception {
        String passed = "{'lastCorrect':true,'passed':true}";
        JsonNode choice = submit("SUBMIT_QA", "qa", QA, passed, "{'optionId':'u','hidden':1}");
        assertEquals(AdvancedGamePublicProjection.qaDisplayOrder(obj(QA)).get(0).path("id"),
                choice.at("/question/options/0/id"));
        assertEquals("choice-dot", choice.at("/question/variant").asText());
        check("choice", "{'ids':['u']}", choice);
        check("choice", "{'ids':['v','u']}", submit("SUBMIT_QA", "qa", QA.replace("'mode'", "'multi':true,'mode'"),
                passed, "{'optionIds':['v','u']}"));
        String img = QA.replace("'label'", "'img':'/images/sample.png','label'");
        JsonNode picture = submit("SUBMIT_QA", "qa", img, passed, "{'optionId':'v'}");
        assertEquals("/images/sample.png", picture.at("/question/options/0/image").asText());
        assertFalse(picture.path("question").has("image"));
        check("image", "{'ids':['v']}", picture);
        assertNull(submit("SUBMIT_QA", "qa", img.replace("/images/", "/invalid/"), passed, "{'optionId':'v'}"));
        assertNull(submit("SUBMIT_QA", "qa", img.replace("'mode'", "'imageUrl':'/images/sample.png','mode'"), passed, "{'optionId':'v'}"));
        String word = "{'enabled':true,'prompt':'合成','answer':'AB','inputMode':'pool','poolShuffle':false,'pool':['A','B','C']}";
        check("spell", "{'picks':['c0','c1']}", submit("SUBMIT_HANGMAN", "hangman", word,
                "{'solved':true}", "{'slots':{'0':'a','1':'b'}}"));
        String typed = "{'enabled':true,'title':'合成','mode':'TYPE','answerText':'AB','letterPool':"
                + "{'enabled':true,'shuffle':false,'chars':['A','B','C'],'answerLength':2}}";
        check("spell", "{'picks':['c0','c1']}", submit("SUBMIT_QA", "qa", typed, passed, "{'input':'ab'}"));
        String base = "{'enabled':true,'prompt':'合成',";
        String order = "{'order':['v','u']}";
        check("order", order, submit("SUBMIT_SORT", "sort", base + "'items':" + ITEMS + "}", passed, order));
        String pairs = "{'pairs':[['v','u'],['u','v']]}";
        check("match", "{'pairs':[['v','_u'],['u','_v']]}", submit("SUBMIT_MATCH", "match", base + "'left':" + ITEMS + ",'right':" + ITEMS + "}", passed, pairs));
        String placed = "{'placement':{'u':'v','v':'u'}}";
        check("sorting", "{'placement':[{'binId':'_u','ids':['v']},{'binId':'_v','ids':['u']}]}", submit("SUBMIT_CLASSIFY", "classify", base + "'bins':" + ITEMS + ",'items':" + ITEMS + "}", passed, placed));
        String branch = "{'enabled':true,'steps':[{'id':'a','title':'合成','options':[{'id':'x','label':'甲','nextStepId':'b'}]},"
                + "{'id':'b','terminal':true}]}";
        JsonNode story = submit("CHOOSE", "branch", branch, "{'currentStepId':'b','visitedStepIds':['a','b']}", "{'optionId':'x'}");
        assertEquals("甲", story.path("resultText").asText());
        assertEquals("a", story.at("/question/step").asText());
        check("story", "{'ids':['x']}", story);
        check("story", "{'ids':['v']}", submit("SUBMIT_QA", "qa", QA.replace("'mode'", "'judge':false,'mode'"),
                "{'passed':true}", "{'optionId':'v'}"));
    }

    @Test
    void tableKeepsOnlyExactRowsAndVisibleCells() throws Exception {
        String table = QA.replace("'mode'", "'table':{'columns':['A','B'],'rows':["
                + "{'id':'u','cells':['1','2'],'rule':1},{'id':'v','cells':['3','4']}]},'rules':[{}],'mode'");
        String ok = "{'passed':true,'lastCorrect':true}", pick = "{'optionId':'v'}";
        assertNull(submit("SUBMIT_QA", "qa", table.replace("'3','4'", "'3'"), ok, pick));
        assertNull(submit("SUBMIT_QA", "qa", table.replace("'v','cells'", "'u','cells'"), ok, pick));
        JsonNode card = submit("SUBMIT_QA", "qa", table, ok, pick);
        assertEquals("table", card.at("/question/variant").asText());
        assertEquals(obj("{'c':['A','B']}").get("c"), card.at("/question/columns"));
        assertEquals(obj("{'id':'v','cells':['3','4']}"), card.at("/question/rows/1"));
        assertEquals(card.at("/question/options/1/id"), card.at("/selection/ids/0"));
        check("choice", "{'ids':['v']}", card);
    }

    @Test
    void repeatedTilesRequireDistinctConsistentPersonalEvidence() throws Exception {
        String qa = "{'enabled':true,'title':'合成','mode':'TYPE','answerText':'AA','letterPool':"
                + "{'enabled':true,'shuffle':false,'chars':['A','A','B'],'answerLength':2}}";
        String ok = "{'passed':true,'lastCorrect':true}";
        assertNull(submit("SUBMIT_QA", "qa", qa, ok, "{'input':'AA'}"));
        for (String ids : List.of("['c1']", "['c1','c1']", "['c1','c2']", "['c1','c0','c2']", "['c1','c9']"))
            assertNull(submit("SUBMIT_QA", "qa", qa, ok, "{'input':'AA','diceTileIds':" + ids + "}"));
        JsonNode card = submit("SUBMIT_QA", "qa", qa, ok, "{'input':'AA','diceTileIds':['c1','c0']}");
        assertEquals(obj("{'id':'s0','text':''}"), card.at("/question/slots/0"));
        assertEquals(obj("{'id':'c1','text':'A'}"), card.at("/question/candidates/1"));
        assertEquals("AA", card.path("resultText").asText());
        check("spell", "{'picks':['c1','c0']}", card);
    }

    @Test
    void multiStepStoryRequiresTheWholePersonalTrail() throws Exception {
        String cfg = "{'enabled':true,'steps':[{'id':'a','title':'A','options':[{'id':'x','label':'甲','nextStepId':'b'}]},"
                + "{'id':'b','title':'B','options':[{'id':'x','label':'乙','nextStepId':'z'}]},{'id':'z','terminal':true}]}";
        String pick = "{'optionId':'x'}", last = "{'currentStepId':'z','visitedStepIds':['a','b','z']}";
        assertNull(submit("CHOOSE", "branch", cfg, last, pick));
        run.remove("picks");
        assertNull(submit("CHOOSE", "branch", cfg, "{'currentStepId':'b','visitedStepIds':['a','b']}", pick));
        JsonNode card = submit("CHOOSE", "branch", cfg, last, pick);
        assertEquals("乙", card.path("resultText").asText());
        assertEquals("a", card.at("/question/steps/0/step").asText());
        assertEquals("b", card.at("/question/steps/1/step").asText());
        assertEquals(card.at("/question/steps/1/options"), card.at("/question/options"));
        check("story", "{'ids':['x','_x']}", card);
    }

    @Test
    void firstSuccessIsImmutableAndRequiresTheExactCompletion() throws Exception {
        assertNull(DiceQuestionCard.review(route, run, 44L, proof));
        assertNull(submit("SUBMIT_QA", "qa", QA, "{'lastCorrect':false,'finished':true}", "{'optionId':'u'}"));
        String ok = "{'lastCorrect':true,'passed':true}";
        assertNull(submit("SUBMIT_QA", "qa", QA, ok, "{}"));
        JsonNode first = submit("SUBMIT_QA", "qa", QA, ok, "{'optionId':'u'}");
        assertNotNull(first);
        assertEquals(first, submit("SUBMIT_QA", "qa", QA.replace("甲", "丙"), ok, "{'optionId':'v'}"));
        for (String mode : List.of("SKIPPED", "REVEALED")) {
            proof.setCompletionMode(mode);
            assertNull(DiceQuestionCard.review(route, run, 44L, proof));
        }
        proof.setCompletionMode("SOLVED");
        proof.setStatus(0);
        assertNull(DiceQuestionCard.review(route, run, 44L, proof));
        proof.setStatus(1);
        proof.setMemberId(12L);
        assertNull(DiceQuestionCard.review(route, run, 44L, proof));
        proof.setMemberId(11L);
        proof.setTopicId(23L);
        assertNull(DiceQuestionCard.review(route, run, 44L, proof));
        proof.setTopicId(22L);
        proof.setActivityId(1L);
        assertNull(DiceQuestionCard.review(route, run, 44L, proof));
        proof.setActivityId(0L);
        proof.setPlayInstanceId("round-b");
        assertNull(DiceQuestionCard.review(route, run, 44L, proof));
        proof.setPlayInstanceId("round-a");
        assertNull(DiceQuestionCard.review(route, run, 45L, proof));
        assertEquals(first, DiceQuestionCard.review(route, obj(run.toString()), 44L, proof));
        ((ObjectNode) run.at("/reviews/44/question/options/0")).put("correct", true);
        assertNull(DiceQuestionCard.review(route, run, 44L, proof));
    }

    @Test
    void entryReceiptsSurviveLostResponsesAndDuplicateInsertWithoutVersionChanges() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        CmsActivityMapper activities = mock(CmsActivityMapper.class);
        CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class), activities, registrations);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        CmsRegistration pass = new CmsRegistration();
        pass.setId(77L);
        when(registrations.selectCmsRegistrationList(any())).thenReturn(List.of(pass));
        CurrentPlayTestFixtures.delegateLocks(activities, registrations);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.ownsDiceGame(33L, 11L, 44L, 55L, 1L)).thenReturn(true);
        Map<String, TopicRouteAction> saved = new HashMap<>();
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> saved.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction a = c.getArgument(0);
            assertEquals("DR_ENTER", a.getOutcomeCode());
            saved.put(a.getActionId(), a);
            if (saved.size() == 2) throw new DuplicateKeyException("race");
            return 1;
        });
        when(routes.diceEntryCounts(eq(33L), eq(11L), nullable(Long.class))).thenAnswer(c ->
                saved.isEmpty() ? List.of() : List.of(Map.of("nodeId", 44L, "attempts", saved.size())));
        route.setConfigSnapshotJson(obj("{'journeyRules':{'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        String before = JSON.writeValueAsString(state);
        route.setStateJson(before);
        assertTrue(service.diceCards(11L, 22L, 0L, 33L, Map.of()).isEmpty());
        ObjectNode args = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'qa','entryId':'open'}");
        for (String key : List.of("open", "open", "r123", "open", "r123")) {
            JsonNode receipt = service.diceRunAct(11L, 22L, 0L, 33L, "enter", args.put("entryId", key));
            assertEquals(saved.size(), receipt.path("diceAttempts").asInt());
        }
        assertEquals(2, saved.size());
        assertEquals(2, service.diceCards(11L, 22L, 0L, 33L, Map.of()).get(44L).path("diceAttempts").asInt());
        assertTrue(service.diceCards(11L, 22L, 0L, 34L, Map.of()).isEmpty());
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", args.put("gameId", 56)));
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter",
                args.put("gameId", 55).put("kit", "branch").put("entryId", "r999")));
        assertEquals(before, route.getStateJson());
        assertEquals(7, route.getVersion().intValue());
        verify(routes, never()).updateDiceRunCas(any());
        verify(routes, never()).updateStateCas(any());
        state.getCompletedNodeIds().add(44L);
        route.setStateJson(JSON.writeValueAsString(state));
        args.put("kit", "qa").put("entryId", "open");
        assertEquals(2, service.diceRunAct(11L, 22L, 0L, 33L, "enter", args).path("diceAttempts").asInt());
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", args.put("entryId", "r321")));
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", args.put("entryId", "r322")));
        assertEquals(2, saved.size());
    }

    @Test
    void reopenedWrongStepNeedsItsOwnVerifiedReceipt() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        CurrentPlayTestFixtures.installOn(service);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        when(routes.ownsDiceGame(33L, 11L, 44L, 55L, 1L)).thenReturn(true);
        when(routes.updateStateCas(any())).thenReturn(1);
        when(routes.updateActionResponse(anyLong(), anyString())).thenReturn(1);
        Map<String, TopicRouteAction> saved = new HashMap<>(), receipts = new HashMap<>();
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> saved.get(c.getArgument(2)));
        when(routes.selectActionByReceipt(eq(33L), anyString())).thenAnswer(c -> receipts.get(c.getArgument(1)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction a = c.getArgument(0);
            a.setId(100L + saved.size());
            assertNull(saved.put(a.getActionId(), a));
            assertNull(receipts.put(a.getReceiptId(), a));
            return 1;
        });
        when(routes.diceEntryCounts(33L, 11L, 44L)).thenAnswer(c -> List.of(Map.of("nodeId", 44L,
                "attempts", saved.values().stream().filter(a -> "DR_ENTER".equals(a.getOutcomeCode())).count())));
        route.setConfigVersion(1L);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'schemaVersion':1,'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'match':{'enabled':true}}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        ObjectNode args = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'match'}");
        java.util.function.ToIntFunction<String> enter = id -> {
            String realId = "r1".equals(id) ? "r1-a" : "r2".equals(id) ? "r2-a" : id;
            if ("open".equals(id)) args.remove("openId");
            else if (realId.startsWith("r")) args.put("openId", realId);
            else if (id.startsWith("s")) args.put("openId", "r1-a");
            return service.diceRunAct(11L, 22L, 0L, 33L, "enter", args.put("entryId", realId)).path("diceAttempts").asInt();
        };
        for (String mode : List.of("late", "missing", "member", "session", "node", "kit", "step", "stale", "valid", "submit")) {
            saved.clear();
            receipts.clear();
            args.remove("entrySeq");
            run.remove("judges");
            route.setStateJson(JSON.writeValueAsString(state));
            assertEquals(1, enter.applyAsInt("open"));
            if ("late".equals(mode)) assertEquals(2, enter.applyAsInt("r1"));
            TopicRouteAction check = new TopicRouteAction();
            check.setSessionId("session".equals(mode) ? 34L : 33L);
            check.setMemberId("member".equals(mode) ? 12L : 11L);
            check.setNodeId("node".equals(mode) ? 45L : 44L);
            check.setActionId("dr:check:1:0");
            check.setOutcomeCode("CHECK_DICE_RUN");
            if (!"missing".equals(mode)) saved.put(check.getActionId(), check);
            run.putObject("judges").putObject("1").put("stop", 1).put("seq", "stale".equals(mode) ? 2 : 1)
                    .put("kind", "kit".equals(mode) ? "order" : "match").put("result", "step".equals(mode) ? "step" : "wrong");
            route.setStateJson(JSON.writeValueAsString(state));
            args.put("entrySeq", 1);
            if ("submit".equals(mode)) {
                ObjectNode play = obj("{'_game':55,'_instance':'round-a','_entry':'r1-a','_openId':'r1-a','_entryVersion':1,"
                        + "'_entrySeq':1,'match':{'lastCorrect':true,'passed':true}}");
                service.diceAnswer(11L, 22L, 0L, 44L, "synthetic", "SUBMIT_MATCH", play, Map.of());
            }
            assertEquals(2, enter.applyAsInt("r1"));
            boolean covered = "valid".equals(mode) || "submit".equals(mode);
            assertEquals(covered, JSON.readTree(saved.get("check:enter:44:r1-a").getResponseJson()).has("seq"), mode);
            args.remove("entrySeq");
            assertEquals(covered ? 2 : 3, enter.applyAsInt("s1"), mode);
            assertEquals(covered ? 2 : 3, enter.applyAsInt("s1"), mode);
            assertEquals(!covered, saved.containsKey("check:enter:44:s1:r1-a"));
            if ("valid".equals(mode)) {
                for (String field : List.of("gameVersion", "gameId", "nodeId")) {
                    ObjectNode other = args.deepCopy().put(field, 99);
                    assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", other));
                }
                args.put("entrySeq", 1);
                assertEquals(3, enter.applyAsInt("r2"));
                assertEquals(3, enter.applyAsInt("r2"));
                assertEquals(3, enter.applyAsInt("s1"));
                args.remove("entrySeq");
                ((ObjectNode) run.at("/judges/1")).put("seq", 2);
                route.setStateJson(JSON.writeValueAsString(state));
                assertEquals(4, enter.applyAsInt("s2"));
            }
        }
        verify(routes, never()).updateDiceRunCas(any());
    }

    @Test
    void sameWrongSequenceBelongsOnlyToTheOpeningThatSawIt() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, mock(CmsTopicMapper.class),
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        route.setConfigVersion(5L);
        route.setConfigSnapshotJson(obj("{'nodeConfigs':{'44':{'match':{'enabled':true}}}}").toString());
        Map<String, TopicRouteAction> rows = new HashMap<>();
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> rows.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction row = c.getArgument(0);
            assertNull(rows.put(row.getActionId(), row));
            return 1;
        });
        TopicRouteAction wrong = new TopicRouteAction();
        wrong.setSessionId(33L);
        wrong.setMemberId(11L);
        wrong.setNodeId(44L);
        wrong.setActionId("dr:check:1:0");
        wrong.setOutcomeCode("CHECK_DICE_RUN");
        run.putObject("judges").putObject("1").put("stop", 1).put("kind", "match").put("seq", 1).put("result", "wrong");
        JsonNode one = JSON.valueToTree(1);
        for (boolean reverse : List.of(false, true)) {
            rows.clear();
            rows.put(wrong.getActionId(), wrong);
            for (String open : reverse ? List.of("r1-b", "r1-a") : List.of("r1-a", "r1-b")) {
                assertEquals(Boolean.TRUE, ReflectionTestUtils.invokeMethod(service, "recordEntry", route, 44L,
                        open, 55L, "match", 1L, open.equals("r1-b") ? one : JSON.nullNode(), run, open, null));
            }
            if (reverse) {
                for (String open : List.of("r1-b", "r1-a")) {
                    ObjectNode submit = obj("{'_game':55,'_entryVersion':1,'_entry':'s1'}").put("_openId", open);
                    ReflectionTestUtils.invokeMethod(service, "submittedEntry", route, 44L, "s1", "match", submit, run);
                }
                assertEquals(4, rows.size());
                assertTrue(rows.containsKey("check:enter:44:s1:r1-a"));
            }
            for (String open : List.of("r1-b", "r1-a", "r1-a", "r1-b")) {
                assertEquals(Boolean.TRUE, ReflectionTestUtils.invokeMethod(service, "recordEntry", route, 44L,
                        "s1", 55L, "match", 1L, one, run, open, null));
            }
            assertEquals(4, rows.size());
            assertTrue(rows.containsKey("check:enter:44:s1:r1-a"));
            assertFalse(rows.containsKey("check:enter:44:s1:r1-b"));
            for (String missing : List.of("", "r1-c")) {
                assertEquals(Boolean.FALSE, ReflectionTestUtils.invokeMethod(service, "recordEntry", route, 44L,
                        "s1", 55L, "match", 1L, one, run, missing, null));
            }
            assertEquals(Boolean.FALSE, ReflectionTestUtils.invokeMethod(service, "recordEntry", route, 44L,
                    "s1", 55L, "match", 2L, one, run, "r1-a", null));
            assertEquals(Boolean.FALSE, ReflectionTestUtils.invokeMethod(service, "recordEntry", route, 44L,
                    "s1", 56L, "match", 1L, one, run, "r1-a", null));
            route.setPlayInstanceId("round-b");
            assertEquals(Boolean.FALSE, ReflectionTestUtils.invokeMethod(service, "recordEntry", route, 44L,
                    "s1", 55L, "match", 1L, one, run, "r1-a", null));
            route.setPlayInstanceId("round-a");
            assertEquals(4, rows.size());
        }
    }

    @Test
    void personalPlainCardRequiresCompletionAndNeverStartsDice() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, mock(CmsTopicMapper.class),
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        route.setConfigVersion(5L);
        route.setConfigSnapshotJson(obj("{'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        route.setStateJson(JSON.writeValueAsString(state));
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        Map<String, TopicRouteAction> rows = new HashMap<>();
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> rows.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction row = c.getArgument(0);
            assertNull(rows.put(row.getActionId(), row));
            return 1;
        });
        ObjectNode play = obj("{'_game':55,'_instance':'round-a','_entry':'r1-a','_openId':'r1-a','_entryVersion':1,"
                + "'qa':{'lastCorrect':true,'passed':true},'_config':{'qa':" + QA + "}}");
        service.diceAnswer(11L, 22L, 0L, 44L, "synthetic", "SUBMIT_QA", play, Map.of("optionId", "u"));
        assertEquals(2, rows.size());
        assertTrue(rows.containsKey("check:enter:44:r1-a"));
        assertTrue(service.diceCards(11L, 22L, 0L, 33L, Map.of(44L, proof)).isEmpty());
        state.getCompletedNodeIds().add(44L);
        route.setStateJson(JSON.writeValueAsString(state));
        check("choice", "{'ids':['u']}", service.diceCards(11L, 22L, 0L, 33L, Map.of(44L, proof)).get(44L).path("diceReview"));
        proof.setMemberId(12L);
        assertTrue(service.diceCards(11L, 22L, 0L, 33L, Map.of(44L, proof)).isEmpty());
        verify(routes, never()).updateDiceRunCas(any());
        verify(routes, never()).updateStateCas(any());
    }

    @Test
    void stemAndEveryOptionNeedApprovedMediaAtCaptureAndRead() throws Exception {
        String stem = QA.replace("'mode'", "'imageUrl':'/images/stem.png','mode'");
        String pictures = stem.replace("'label'", "'img':'/images/tile.png','label'");
        String ok = "{'lastCorrect':true,'passed':true}", pick = "{'optionId':'u','diceEntryId':'open'}";
        assertNull(submit("SUBMIT_QA", "qa", stem.replace("/images/", "/invalid/"), ok, pick));
        assertNull(submit("SUBMIT_QA", "qa", pictures.replaceFirst("'img':'/images/tile.png',", ""), ok, pick));
        assertNull(submit("SUBMIT_QA", "qa", pictures.replace("/images/tile", "/invalid/tile"), ok, pick));
        JsonNode plain = submit("SUBMIT_QA", "qa", stem, ok, pick);
        assertEquals("/images/stem.png", plain.at("/question/image").asText());
        assertFalse(plain.path("question").has("variant"));
        check("choice", "{'ids':['u']}", plain);
        JsonNode picture = submit("SUBMIT_QA", "qa", pictures, ok, pick);
        assertNotNull(picture);
        for (String denied : List.of("/images/stem.png", "/images/tile.png")) {
            assertNull(DiceQuestionCard.present(picture, ref -> denied.equals(ref) ? "" : ref));
        }
        assertNull(DiceQuestionCard.present(picture, ref -> { throw new IllegalArgumentException(); }));
        JsonNode safe = DiceQuestionCard.present(picture, ref -> "/safe" + ref);
        assertEquals("/safe/images/stem.png", safe.at("/question/image").asText());
        for (JsonNode option : safe.at("/question/options")) assertEquals("/safe/images/tile.png", option.path("image").asText());
        assertEquals("/images/stem.png", picture.at("/question/image").asText());
        check("image", "{'ids':['u']}", picture);
    }

    @Test
    void precedingStoryDoesNotHideFirstGradedSuccessOrBlockEntry() throws Exception {
        String branch = "{'enabled':true,'steps':[{'id':'a','title':'合成','options':[{'id':'x','label':'甲','nextStepId':'b'}]},"
                + "{'id':'b','terminal':true}]}";
        JsonNode story = submit("CHOOSE", "branch", branch, "{'currentStepId':'b','visitedStepIds':['a','b']}", "{'optionId':'x'}");
        assertEquals("story", story.path("kind").asText());
        ObjectNode snapshot = obj(route.getConfigSnapshotJson());
        ((ObjectNode) snapshot.at("/nodeConfigs/44")).set("qa", obj(QA));
        assertFalse(DiceQuestionCard.countable(snapshot, run, 44L, "branch"));
        assertTrue(DiceQuestionCard.countable(snapshot, run, 44L, "qa"));
        run.putObject("judges").putObject("1").put("result", "solved");
        assertFalse(DiceQuestionCard.countable(snapshot, run, new DiceRunEngine.Road(1, 1, false), 44L, "qa"));
        run.remove("judges");
        String ok = "{'lastCorrect':true,'passed':true}";
        JsonNode graded = submit("SUBMIT_QA", "qa", QA, ok, "{'optionId':'v'}");
        assertEquals("choice", graded.path("kind").asText());
        assertEquals("v", graded.at("/selection/ids/0").asText());
        assertFalse(DiceQuestionCard.countable(snapshot, run, 44L, "qa"));
        assertEquals(graded, submit("SUBMIT_QA", "qa", QA, ok, "{'optionId':'u'}"));
        run.remove("reviews");
        assertFalse(DiceQuestionCard.countable(snapshot, run, 44L, "qa"));
    }

    @Test
    void confirmedSubmissionCanPrecedeEnterWithoutAnyReview() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        CurrentPlayTestFixtures.installOn(service);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        Map<String, TopicRouteAction> saved = new HashMap<>();
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> saved.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction a = c.getArgument(0);
            a.setId(100L + saved.size());
            assertNull(saved.put(a.getActionId(), a));
            return 1;
        });
        when(routes.updateStateCas(any())).thenReturn(1);
        when(routes.updateActionResponse(anyLong(), anyString())).thenReturn(1);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'schemaVersion':1,'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        route.setStateJson(JSON.writeValueAsString(state));
        ObjectNode play = obj("{'_game':55,'_instance':'round-a','_entry':'r12','_entryVersion':1,'qa':{'lastCorrect':true,'passed':true}}");
        service.diceAnswer(11L, 22L, 0L, 44L, "synthetic", "SUBMIT_QA", play, Map.of("optionId", "u"));
        assertEquals("DR_ENTER", saved.get("dr:enter:44:r12").getOutcomeCode());
        assertFalse(JSON.readTree(route.getStateJson()).path("diceRun").has("reviews"));
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        when(routes.diceEntryCounts(33L, 11L, 44L)).thenReturn(List.of(Map.of("nodeId", 44L, "attempts", 1)));
        ObjectNode late = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'qa','entryId':'r12'}");
        assertEquals(1, service.diceRunAct(11L, 22L, 0L, 33L, "enter", late).path("diceAttempts").asInt());
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", late.put("entryId", "r13")));
        assertEquals(2, saved.size());
        verify(routes, times(1)).updateStateCas(any());
    }

    @Test
    void earlierVisitsRequireTheirOwnMatchingRequestEvenAfterTheAnswerCommits() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        CmsActivityMapper activities = mock(CmsActivityMapper.class);
        CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        CmsRegistration pass = new CmsRegistration();
        pass.setId(77L);
        when(registrations.selectCmsRegistrationList(any())).thenReturn(List.of(pass));
        CurrentPlayTestFixtures.delegateLocks(activities, registrations);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                activities, registrations);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        Map<String, TopicRouteAction> saved = new HashMap<>();
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> saved.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction a = c.getArgument(0);
            a.setId(100L + saved.size());
            assertNull(saved.put(a.getActionId(), a));
            return 1;
        });
        when(routes.updateStateCas(any())).thenReturn(1);
        when(routes.updateActionResponse(anyLong(), anyString())).thenReturn(1);
        when(routes.diceEntryCounts(33L, 11L, 44L)).thenAnswer(c -> List.of(Map.of("nodeId", 44L,
                "attempts", saved.values().stream().filter(a -> "DR_ENTER".equals(a.getOutcomeCode())).count())));
        route.setConfigVersion(1L);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'schemaVersion':1,'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        route.setStateJson(JSON.writeValueAsString(state));
        ObjectNode play = obj("{'_game':55,'_instance':'round-a','_entry':'r3','_entryVersion':1,"
                + "'_pendingEntries':['open','r2','open','r3'],'qa':{'lastCorrect':true,'passed':true}}");
        service.diceAnswer(11L, 22L, 0L, 44L, "synthetic", "SUBMIT_QA", play, Map.of("optionId", "u"));
        assertEquals("CHECK_DICE_WAIT", saved.get("dr:wait:55:1").getOutcomeCode());
        assertEquals(2, JSON.readTree(saved.get("dr:wait:55:1").getResponseJson()).path("ids").size());
        assertFalse(saved.containsKey("dr:enter:44:open"));
        assertFalse(saved.containsKey("dr:enter:44:r2"));
        play.putArray("_pendingEntries").add("r4");
        service.diceAnswer(11L, 22L, 0L, 44L, "synthetic", "SUBMIT_QA", play, Map.of("optionId", "u"));
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        ObjectNode late = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'qa','entryId':'open'}");
        for (ObjectNode wrong : List.of(late.deepCopy().put("entryId", "r4"), late.deepCopy().put("gameVersion", 2),
                late.deepCopy().put("nodeId", 45), late.deepCopy().put("gameId", 56), late.deepCopy().put("kit", "sort"))) {
            assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", wrong));
        }
        assertThrows(ServiceException.class, () -> service.diceRunAct(12L, 22L, 0L, 33L, "enter", late));
        route.setPlayInstanceId("round-b");
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", late));
        route.setPlayInstanceId("round-a");
        route.setConfigVersion(2L);
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", late));
        route.setConfigVersion(1L);
        route.setStatus(TopicRouteSession.STATUS_ENDED);
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", late));
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        java.util.function.ToIntFunction<String> confirm = id -> service.diceRunAct(11L, 22L, 0L, 33L, "enter",
                late.put("entryId", id)).path("diceAttempts").asInt();
        pass.setRegistrationStatus(0);
        assertThrows(ServiceException.class, () -> confirm.applyAsInt("r2"));
        assertThrows(ServiceException.class, () -> confirm.applyAsInt("r3"));
        assertFalse(saved.containsKey("dr:enter:44:r2"));
        verify(routes, never()).diceEntryCounts(33L, 11L, 44L);
        pass.setRegistrationStatus(2);
        assertEquals(1, confirm.applyAsInt("r3"));
        assertEquals(2, confirm.applyAsInt("r2"));
        assertEquals(2, confirm.applyAsInt("r2"));
        assertEquals(3, confirm.applyAsInt("open"));
        assertEquals(3, confirm.applyAsInt("open"));
        verify(routes, times(1)).updateStateCas(any());
        verify(routes, never()).updateDiceRunCas(any());
    }

    @Test
    void nodesExposeOnlyTheMatchingPersonalDiceConfigurationVersion() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.diceEntryCounts(33L, 11L, null)).thenReturn(List.of());
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, mock(CmsTopicMapper.class),
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        route.setConfigVersion(5L);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}]}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        route.setStateJson(JSON.writeValueAsString(state));
        TopicRouteState view = new TopicRouteState();
        view.setSessionId(33L);
        view.setVersion(7);
        ObjectNode snapshot = obj("{'contentRouteSessionId':33}");
        java.util.function.Supplier<Object> response = () -> ReflectionTestUtils.invokeMethod(
                PlayNodeQueryApplication.class, "nodesRouteState", view, snapshot,
                service.diceNodeCards(11L, 22L, 0L, view.getSessionId(), Map.of()));
        ObjectNode projected = JSON.valueToTree(response.get());
        assertTrue(projected.path("configVersion").isTextual());
        assertEquals("5", projected.remove("configVersion").textValue());
        assertEquals(7, projected.path("version").asInt());
        assertEquals(JSON.<JsonNode>valueToTree(view), projected);
        verify(routes, times(1)).selectCurrentByOwner(0L, 22L, 11L);
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        assertEquals("5", JSON.<JsonNode>valueToTree(response.get()).path("configVersion").textValue());
        snapshot.put("gameSessionId", 33L);
        assertSame(view, response.get());
        snapshot.remove("gameSessionId");
        snapshot.remove("contentRouteSessionId");
        assertSame(view, response.get());
        snapshot.put("contentRouteSessionId", 34L);
        assertSame(view, response.get());
        view.setSessionId(34L);
        assertSame(view, response.get());
        view.setSessionId(33L);
        snapshot.put("contentRouteSessionId", 33L);
        view.setVersion(8);
        assertSame(view, response.get());
        view.setVersion(7);
        route.setConfigVersion(null);
        assertSame(view, response.get());
        route.setConfigVersion(0L);
        assertSame(view, response.get());
        route.setConfigVersion(5L);
        route.setMemberId(12L);
        assertSame(view, response.get());
        route.setMemberId(11L);
        route.setStatus(TopicRouteSession.STATUS_ENDED);
        assertSame(view, response.get());
        route.setStatus(TopicRouteSession.STATUS_RUNNING);
        route.setConfigSnapshotJson("{}");
        assertSame(view, response.get());
    }

    @Test
    void nodesGateTheEntireRowBeforeExposingAnyReview() throws Exception {
        JsonNode review = submit("SUBMIT_QA", "qa", QA, "{'passed':true,'lastCorrect':true}", "{'optionId':'u'}");
        assertNotNull(review);
        route.setConfigVersion(5L);
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setDiceRun(run);
        state.getCompletedNodeIds().add(44L);
        route.setStateJson(JSON.writeValueAsString(state));
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        TopicRouteSession current = spy(route);
        when(routes.selectCurrentIdentityByOwner(0L, 22L, 11L)).thenReturn(current);
        when(routes.diceEntryCounts(33L, 11L, null)).thenReturn(List.of(Map.of("nodeId", 44L, "attempts", 2)));
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, mock(CmsTopicMapper.class),
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        PlayNodeQueryApplication app = new PlayNodeQueryApplication();
        ReflectionTestUtils.setField(app, "topicRouteRuntimeService", service);
        ReflectionTestUtils.setField(app, "answerCostSessionMapper", routes);
        TopicRouteState view = new TopicRouteState();
        view.setSessionId(33L);
        view.setVersion(7);
        ObjectNode snapshot = obj("{'contentRouteSessionId':33}");
        var ctor = Class.forName(PlayNodeQueryApplication.class.getName() + "$NodeProjection").getDeclaredConstructors()[0];
        ctor.setAccessible(true);
        class Response {
            JsonNode read(boolean registered, boolean spectator, String timeErr) throws Exception {
                Map<String, Object> row = new HashMap<>(Map.of("nodeId", 44L, "done", true));
                Object input = ctor.newInstance(11L, true, 22L, 0L, timeErr, registered, spectator, null,
                        List.of(), List.of(44L), Map.of(), Map.of(44L, proof), java.util.Set.of(44L), 0,
                        java.util.Set.of(), List.of(row), null, 0, null, false, view);
                ReflectionTestUtils.setField(input, "contentSnapshot", snapshot);
                Object projected = ReflectionTestUtils.invokeMethod(app, "projectDiceCards", input);
                return JSON.valueToTree(Map.of("routeState", projected, "nodes", List.of(row)));
            }
            void denied() throws Exception {
                assertEquals(bare, read(true, false, null));
            }
            final JsonNode bare = JSON.valueToTree(Map.of("routeState", view,
                    "nodes", List.of(Map.of("nodeId", 44L, "done", true))));
        }
        Response response = new Response();
        assertEquals(response.bare, response.read(false, false, null));
        assertEquals(response.bare, response.read(true, true, null));
        assertEquals(response.bare, response.read(true, false, "expired"));
        verifyNoInteractions(routes);
        JsonNode allowed = response.read(true, false, null);
        assertEquals("5", allowed.at("/routeState/configVersion").textValue());
        assertEquals(2, allowed.at("/nodes/0/diceAttempts").asInt());
        assertEquals(review, allowed.at("/nodes/0/diceReview"));
        assertNull(allowed.findValue("correct"));
        assertNull(allowed.findValue("rules"));
        route.setConfigVersion(null);
        response.denied();
        route.setConfigVersion(5L);
        route.setVersion(8);
        response.denied();
        route.setVersion(7);
        current.setConfigVersion(6L);
        response.denied();
        current.setConfigVersion(5L);
        current.setVersion(8);
        response.denied();
        current.setVersion(7);
        snapshot.put("contentRouteSessionId", 34L);
        response.denied();
        snapshot.put("contentRouteSessionId", 33L);
        snapshot.put("gameSessionId", 33L);
        response.denied();
        snapshot.remove("gameSessionId");
        current.setMemberId(12L);
        response.denied();
        current.setMemberId(11L);
        current.setStatus(TopicRouteSession.STATUS_ENDED);
        response.denied();
        current.setStatus(TopicRouteSession.STATUS_COMPLETED);
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        assertEquals(allowed, response.read(true, false, null));
    }

    @Test
    void historyRequiresCurrentOwnedReadableVersionAndPersonalSuccess() throws Exception {
        submit("SUBMIT_QA", "qa", QA, "{'passed':true,'lastCorrect':true}", "{'optionId':'u'}");
        ObjectNode snapshot = obj(route.getConfigSnapshotJson());
        snapshot.put("journeyStory", "");
        snapshot.putObject("nodeAnswers").putObject("44").put("contentSnapshotVersion", 1)
                .putObject("nodePresentation").put("id", 44).put("topicId", 22);
        route.setConfigSnapshotJson(snapshot.toString());
        route.setConfigVersion(5L);
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setDiceRun(run);
        state.getCompletedNodeIds().add(44L);
        route.setStateJson(JSON.writeValueAsString(state));
        PlayHistoryQueryApplication app = new PlayHistoryQueryApplication();
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        ICmsTopicService topics = mock(ICmsTopicService.class);
        IPlayerNodeProgressService progress = mock(IPlayerNodeProgressService.class);
        PlayCompletionFacts facts = mock(PlayCompletionFacts.class);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(facts.historyReadableNode(44L, topic)).thenReturn(new CmsTopicNode());
        when(facts.hasSelfPlayRegistration(11L, 22L)).thenReturn(true);
        when(progress.selectPlayerNodeProgressList(any())).thenReturn(List.of(proof));
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectCurrentIdentityByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.diceEntryCounts(33L, 11L, null)).thenReturn(List.of(Map.of("nodeId", 44L, "attempts", 2)));
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, mock(CmsTopicMapper.class),
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(app, "cmsTopicService", topics);
        ReflectionTestUtils.setField(app, "playCompletionFacts", facts);
        ReflectionTestUtils.setField(app, "historySessionMapper", routes);
        ReflectionTestUtils.setField(app, "historyReadMapper", mock(PlayJourneyReadMapper.class));
        ReflectionTestUtils.setField(app, "historyGameMapper", mock(GameRuntimeSessionMapper.class));
        ReflectionTestUtils.setField(app, "playerNodeProgressService", progress);
        ReflectionTestUtils.setField(app, "topicRouteRuntimeService", service);
        java.util.function.Supplier<JsonNode> row = () -> JSON.<JsonNode>valueToTree(
                app.history(11L, 0L, 22L, 33L).get("data")).at("/nodes/0");
        assertEquals(2, row.get().path("diceAttempts").asInt());
        assertEquals("u", row.get().at("/diceReview/selection/ids/0").asText());
        assertFalse(app.history(12L, 0L, 22L, 33L).isSuccess());
        assertFalse(app.history(11L, 1L, 22L, 33L).isSuccess());
        proof.setCompletionMode("SKIPPED");
        assertFalse(row.get().has("diceReview"));
        assertFalse(row.get().has("diceAttempts"));
        proof.setCompletionMode("SOLVED");
        route.setStatus(TopicRouteSession.STATUS_ENDED);
        assertFalse(row.get().has("diceReview"));
        route.setStatus(TopicRouteSession.STATUS_RUNNING);
        assertEquals(2, row.get().path("diceAttempts").asInt());
        TopicRouteSession changed = spy(route);
        changed.setConfigVersion(6L);
        when(routes.selectCurrentIdentityByOwner(0L, 22L, 11L)).thenReturn(changed);
        assertFalse(row.get().has("diceReview"));
        when(routes.selectCurrentIdentityByOwner(0L, 22L, 11L)).thenReturn(route);
        when(facts.hasSelfPlayRegistration(11L, 22L)).thenReturn(false);
        assertFalse(row.get().has("diceAttempts"));
        assertFalse(row.get().has("diceReview"));
        when(facts.historyReadableNode(44L, topic)).thenReturn(null);
        assertTrue(row.get().isMissingNode());
        verify(routes, never()).insertAction(any());
    }

    @Test
    void diceNodeCards_toleratesNullProgressMapWithoutNpe() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        TopicRouteSession route = new TopicRouteSession();
        route.setId(33L);
        route.setMemberId(11L);
        route.setTopicId(22L);
        route.setActivityId(0L);
        route.setVersion(1);
        route.setConfigVersion(5L);
        route.setPlayInstanceId("round-a");
        route.setStatus(TopicRouteSession.STATUS_COMPLETED);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}]}").toString());
        route.setStateJson(obj("{'completedNodeIds':[44],'diceRun':{'order':[44],'reviews':{}}}").toString());
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.diceEntryCounts(33L, 11L, null)).thenReturn(List.of());
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, mock(CmsTopicMapper.class),
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        assertTrue(service.diceNodeCards(11L, 22L, 0L, 33L, null).cards().isEmpty());
    }

    @Test
    void switchedSessionIsolatesOldEntryAndReview() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        CurrentPlayTestFixtures.installOn(service);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        route.setConfigVersion(1L);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'schemaVersion':1,'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        route.setStateJson(JSON.writeValueAsString(state));

        TopicRouteSession next = new TopicRouteSession();
        next.setId(99L);
        next.setMemberId(11L);
        next.setTopicId(22L);
        next.setActivityId(0L);
        next.setVersion(1);
        next.setConfigVersion(1L);
        next.setPlayInstanceId("round-b");
        next.setStatus(TopicRouteSession.STATUS_RUNNING);

        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(next);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);

        // Old session cannot read cards once a new session is current.
        assertTrue(service.diceNodeCards(11L, 22L, 0L, 33L, Map.of()).cards().isEmpty());
        // Old session cannot replay a saved entry receipt after switching sessions.
        TopicRouteAction oldReceipt = new TopicRouteAction();
        oldReceipt.setSessionId(33L);
        oldReceipt.setMemberId(11L);
        oldReceipt.setNodeId(44L);
        oldReceipt.setActionId("dr:enter:44:r1");
        oldReceipt.setOutcomeCode("DR_ENTER");
        oldReceipt.setResponseJson(obj("{'game':55,'kit':'qa','version':1,'instance':'round-a','config':1,'openId':''}").toString());
        when(routes.selectActionByAction(33L, 11L, "dr:enter:44:r1")).thenReturn(oldReceipt);
        ObjectNode replay = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'qa','entryId':'r1'}");
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter", replay));
    }

    @Test
    void crossDeviceReadbackPreservesAttemptsWithoutDoubleCounting() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        CurrentPlayTestFixtures.installOn(service);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        route.setConfigVersion(1L);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'schemaVersion':1,'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        route.setStateJson(JSON.writeValueAsString(state));
        Map<String, TopicRouteAction> saved = new HashMap<>();
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        when(routes.ownsDiceGame(33L, 11L, 44L, 55L, 1L)).thenReturn(true);
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> saved.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction a = c.getArgument(0);
            saved.put(a.getActionId(), a);
            return 1;
        });
        when(routes.diceEntryCounts(eq(33L), eq(11L), any())).thenAnswer(c -> List.of(Map.of("nodeId", 44L,
                "attempts", saved.values().stream().filter(a -> "DR_ENTER".equals(a.getOutcomeCode())).count())));

        ObjectNode enter = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'qa','entryId':'r1'}");
        assertEquals(1, service.diceRunAct(11L, 22L, 0L, 33L, "enter", enter).path("diceAttempts").asInt());

        // Second service instance (simulating another device) reads back the same count without inserting.
        TopicRouteRuntimeServiceImpl otherDevice = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        assertEquals(1, otherDevice.diceNodeCards(11L, 22L, 0L, 33L, Map.of())
                .cards().get(44L).path("diceAttempts").asInt());
        assertEquals(1, saved.size());
    }

    @Test
    void replayedSameEntryIdIsIdempotentAndRejectsMismatchedFields() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                mock(CmsActivityMapper.class), mock(CmsRegistrationMapper.class));
        CurrentPlayTestFixtures.installOn(service);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        route.setConfigVersion(1L);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'schemaVersion':1,'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        route.setStateJson(JSON.writeValueAsString(state));
        Map<String, TopicRouteAction> saved = new HashMap<>();
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        when(routes.ownsDiceGame(33L, 11L, 44L, 55L, 1L)).thenReturn(true);
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> saved.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction a = c.getArgument(0);
            assertNull(saved.put(a.getActionId(), a));
            return 1;
        });
        when(routes.diceEntryCounts(33L, 11L, 44L)).thenAnswer(c -> List.of(Map.of("nodeId", 44L,
                "attempts", saved.values().stream().filter(a -> "DR_ENTER".equals(a.getOutcomeCode())).count())));

        ObjectNode enter = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'qa','entryId':'r7'}");
        assertEquals(1, service.diceRunAct(11L, 22L, 0L, 33L, "enter", enter).path("diceAttempts").asInt());
        assertEquals(1, service.diceRunAct(11L, 22L, 0L, 33L, "enter", enter).path("diceAttempts").asInt());
        verify(routes, times(1)).insertAction(any());

        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter",
                enter.deepCopy().put("gameId", 56)));
        assertThrows(ServiceException.class, () -> service.diceRunAct(11L, 22L, 0L, 33L, "enter",
                enter.deepCopy().put("kit", "sort")));
    }

    @Test
    void legacyClientWithoutOpenIdCanStillEnterAndSubmit() throws Exception {
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        CmsActivityMapper activities = mock(CmsActivityMapper.class);
        CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        CmsRegistration pass = new CmsRegistration();
        pass.setId(77L);
        when(registrations.selectCmsRegistrationList(any())).thenReturn(List.of(pass));
        CurrentPlayTestFixtures.delegateLocks(activities, registrations);
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(routes, topics,
                mock(CmsTopicNodeMapper.class), mock(PlayerNodeProgressMapper.class),
                activities, registrations);
        CmsTopic topic = new CmsTopic();
        topic.setId(22L);
        topic.setRouteMode("LINEAR");
        topic.setPublishedConfigVersion(1L);
        route.setConfigVersion(1L);
        route.setConfigSnapshotJson(obj("{'journeyRules':{'schemaVersion':1,'diceRun':{'enabled':true}},'routeStations':[{'nodeId':44}],"
                + "'nodeConfigs':{'44':{'qa':" + QA + "}}}").toString());
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setCurrentNodeId(44L);
        state.setDiceRun(run);
        route.setStateJson(JSON.writeValueAsString(state));
        Map<String, TopicRouteAction> saved = new HashMap<>();
        when(topics.selectCmsTopicById(22L)).thenReturn(topic);
        when(routes.selectCurrentByOwner(0L, 22L, 11L)).thenReturn(route);
        when(routes.selectAccessibleById(33L, 11L)).thenReturn(route);
        when(routes.selectAccessibleByIdForUpdate(33L, 11L)).thenReturn(route);
        when(routes.ownsDiceGame(33L, 11L, 44L, 55L, 1L)).thenReturn(true);
        when(routes.selectActionByAction(eq(33L), eq(11L), anyString())).thenAnswer(c -> saved.get(c.getArgument(2)));
        when(routes.insertAction(any())).thenAnswer(c -> {
            TopicRouteAction a = c.getArgument(0);
            a.setId(100L + saved.size());
            saved.put(a.getActionId(), a);
            return 1;
        });
        when(routes.updateStateCas(any())).thenReturn(1);
        when(routes.updateActionResponse(anyLong(), anyString())).thenReturn(1);
        when(routes.diceEntryCounts(33L, 11L, 44L)).thenAnswer(c -> List.of(Map.of("nodeId", 44L,
                "attempts", saved.values().stream().filter(a -> "DR_ENTER".equals(a.getOutcomeCode())).count())));

        // Legacy client sends no openId on enter and submit.
        ObjectNode enter = obj("{'nodeId':44,'gameId':55,'gameVersion':1,'kit':'qa','entryId':'r1'}");
        assertEquals(1, service.diceRunAct(11L, 22L, 0L, 33L, "enter", enter).path("diceAttempts").asInt());
        ObjectNode play = obj("{'_game':55,'_instance':'round-a','_entry':'r1','_entryVersion':1,'qa':{'lastCorrect':true,'passed':true}}");
        service.diceAnswer(11L, 22L, 0L, 44L, "synthetic", "SUBMIT_QA", play, Map.of("optionId", "u"));
        assertTrue(saved.containsKey("dr:enter:44:r1"));
    }
}
