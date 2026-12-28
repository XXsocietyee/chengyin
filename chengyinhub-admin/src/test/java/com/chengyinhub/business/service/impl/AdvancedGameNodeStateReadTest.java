package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.GameRuntimeSession;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.IGameSessionRuntimeService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

/**
 * QA-097b:/api/play/nodes 的高级玩法只读状态。选局与 start / completeGate 同一规则,
 * 到期按 expireIfNeeded 同一判定在内存里算;任何情况下都不写、不锁。
 */
class AdvancedGameNodeStateReadTest {

    private static final long NOW = 1_775_000_000_000L;
    private static final long MEMBER = 7L;
    private static final long ACTIVITY = 9L;
    private static final long TOPIC = 19L;
    private static final long NODE = 29L;
    private static final String TIMER_FAILED = "{\"schemaVersion\":1,\"timer\":{\"enabled\":true,\"durationSeconds\":60,\"timeoutResult\":\"FAILED\"}}";
    private static final String TIMER_EXPIRED = "{\"schemaVersion\":1,\"timer\":{\"enabled\":true,\"durationSeconds\":60}}";
    private static final String R5_TIMER_COMPLETED = "{\"schemaVersion\":1,\"timer\":{\"enabled\":true,\"durationSeconds\":30,\"timeoutResult\":\"COMPLETED\"},"
            + "\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"title\":\"Answer\",\"answerText\":\"correct\"},\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{}}}";
    private static final String COMPASS_CHECK = "{\"schemaVersion\":1,\"compass\":{\"enabled\":true},\"check\":{\"enabled\":true}}";

    private GameRuntimeSessionMapper mapper;
    private AdvancedGameRuntimeServiceImpl service;

    @BeforeEach
    void setUp() {
        mapper = mock(GameRuntimeSessionMapper.class);
        service = new AdvancedGameRuntimeServiceImpl();
        ReflectionTestUtils.setField(service, "sessionMapper", mapper);
        ReflectionTestUtils.setField(service, "clock", (AdvancedGameClock) () -> new Date(NOW));
        when(mapper.selectCurrentPlayInstance(ACTIVITY, TOPIC, MEMBER)).thenReturn("default");
    }

    @Test
    void noSessionIsNotStartedWithoutSessionId() {
        Map<String, Object> view = one(Collections.emptyList());
        assertEquals("NOT_STARTED", view.get("advancedGameState"));
        assertFalse(view.containsKey("advancedGameSessionId"));
    }

    @Test
    void runningSessionBeforeDeadlineIsStarted() {
        GameRuntimeSession s = session(51L, NODE, "default", GameRuntimeSession.STATUS_RUNNING, TIMER_FAILED);
        s.setDeadlineAt(new Date(NOW + 30_000));
        Map<String, Object> view = one(List.of(s));
        assertEquals("STARTED", view.get("advancedGameState"));
        assertEquals(51L, view.get("advancedGameSessionId"));
    }

    @Test
    void completedFailedAndExpiredSessionsKeepTheirState() {
        assertEquals("COMPLETED", one(List.of(session(51L, NODE, "default", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED))).get("advancedGameState"));
        assertEquals("FAILED", one(List.of(session(51L, NODE, "default", GameRuntimeSession.STATUS_FAILED, TIMER_FAILED))).get("advancedGameState"));
        assertEquals("TIMED_OUT", one(List.of(session(51L, NODE, "default", GameRuntimeSession.STATUS_EXPIRED, TIMER_EXPIRED))).get("advancedGameState"));
    }

    @Test
    void persistedTimeoutFailureReadsAsTimedOut() {
        GameRuntimeSession s = session(51L, NODE, "default", GameRuntimeSession.STATUS_FAILED, TIMER_FAILED);
        s.setDeadlineAt(new Date(NOW - 10_000));
        s.setCompletedAt(new Date(NOW - 5_000));
        assertEquals("TIMED_OUT", one(List.of(s)).get("advancedGameState"));
        GameRuntimeSession r5 = session(52L, NODE, "default", GameRuntimeSession.STATUS_FAILED, R5_TIMER_COMPLETED.replace("COMPLETED", "EXPIRED"));
        r5.setStateJson("{\"gameplayDecision\":{\"outcome\":\"FAIL\",\"reason\":\"TIMEOUT\"}}");
        assertEquals("TIMED_OUT", one(List.of(r5)).get("advancedGameState"));
    }

    @Test
    void passedDeadlineIsComputedWithoutAnyWrite() {
        long pastGrace = NOW - AdvancedGameRuntimeServiceImpl.DEADLINE_GRACE_MS - 1;
        GameRuntimeSession failed = session(51L, NODE, "default", GameRuntimeSession.STATUS_RUNNING, TIMER_FAILED);
        failed.setDeadlineAt(new Date(pastGrace));
        GameRuntimeSession expired = session(52L, 30L, "default", GameRuntimeSession.STATUS_RUNNING, TIMER_EXPIRED);
        expired.setDeadlineAt(new Date(pastGrace));
        GameRuntimeSession completes = session(53L, 31L, "default", GameRuntimeSession.STATUS_RUNNING, R5_TIMER_COMPLETED);
        completes.setDeadlineAt(new Date(pastGrace));
        Map<Long, Map<String, Object>> states = service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC,
                List.of(NODE, 30L, 31L), List.of(failed, expired, completes));

        assertEquals("TIMED_OUT", states.get(NODE).get("advancedGameState"));
        assertEquals("TIMED_OUT", states.get(30L).get("advancedGameState"));
        assertEquals("COMPLETED", states.get(31L).get("advancedGameState"), "expireIfNeeded 会把它记成完成");
        // 内存对象也没被改:status / version / completedAt / state_json 原样
        for (GameRuntimeSession s : List.of(failed, expired, completes)) {
            assertEquals(GameRuntimeSession.STATUS_RUNNING, s.getStatus());
            assertEquals(4, s.getVersion());
            assertEquals(null, s.getCompletedAt());
            assertEquals("{}", s.getStateJson());
        }
        assertReadOnly();
    }

    @Test
    void restartWithNewPlayInstanceDoesNotShowTheOldGame() {
        when(mapper.selectCurrentPlayInstance(ACTIVITY, TOPIC, MEMBER)).thenReturn("run-2");
        GameRuntimeSession old = session(51L, NODE, "run-1", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED);
        Map<String, Object> view = one(List.of(old));
        assertEquals("NOT_STARTED", view.get("advancedGameState"));
        assertFalse(view.containsKey("advancedGameSessionId"));

        GameRuntimeSession current = session(52L, NODE, "run-2", GameRuntimeSession.STATUS_RUNNING, TIMER_FAILED);
        Map<String, Object> resumed = one(List.of(old, current));
        assertEquals("STARTED", resumed.get("advancedGameState"));
        assertEquals(52L, resumed.get("advancedGameSessionId"));
    }

    @Test
    void teamSessionIsUsedWhenThereIsNoOwnSessionAndLatestTeamSessionWins() {
        GameRuntimeSession newer = session(62L, NODE, "default", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED);
        newer.setOwnerType(GameRuntimeSession.OWNER_TEAM);
        newer.setOwnerId(88L);
        GameRuntimeSession older = session(61L, NODE, "default", GameRuntimeSession.STATUS_FAILED, TIMER_FAILED);
        older.setOwnerType(GameRuntimeSession.OWNER_TEAM);
        older.setOwnerId(88L);
        when(mapper.selectTeamSessionsByMemberTopic(ACTIVITY, TOPIC, MEMBER)).thenReturn(List.of(newer, older));
        Map<String, Object> view = one(Collections.emptyList());
        assertEquals("COMPLETED", view.get("advancedGameState"));
        assertEquals(62L, view.get("advancedGameSessionId"));
    }

    @Test
    void ownSessionWinsOverTeamSessionAsInExistingSession() {
        GameRuntimeSession team = session(62L, NODE, "default", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED);
        team.setOwnerType(GameRuntimeSession.OWNER_TEAM);
        when(mapper.selectTeamSessionsByMemberTopic(ACTIVITY, TOPIC, MEMBER)).thenReturn(List.of(team));
        Map<String, Object> view = one(List.of(session(51L, NODE, "default", GameRuntimeSession.STATUS_RUNNING, TIMER_FAILED)));
        assertEquals(51L, view.get("advancedGameSessionId"));
    }

    @Test
    void sixStopsCostTwoQueriesAndReuseTheGivenPlayerSessions() {
        List<Long> nodes = List.of(29L, 30L, 31L, 32L, 33L, 34L);
        List<GameRuntimeSession> own = new ArrayList<>();
        own.add(session(51L, 29L, "default", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED));
        Map<Long, Map<String, Object>> states = service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, nodes, own);
        assertEquals(6, states.size());
        verify(mapper, never()).selectPlayerSessionsByTopic(anyLong(), anyLong(), anyLong());
        verify(mapper, times(1)).selectCurrentPlayInstance(ACTIVITY, TOPIC, MEMBER);
        verify(mapper, times(1)).selectTeamSessionsByMemberTopic(ACTIVITY, TOPIC, MEMBER);
        verifyNoMoreInteractions(mapper);
    }

    @Test
    void selfPlayHasNoTeamLookupAndLoadsPlayerSessionsOnceWhenNotGiven() {
        when(mapper.selectCurrentPlayInstance(0L, TOPIC, MEMBER)).thenReturn("default");
        when(mapper.selectPlayerSessionsByTopic(0L, TOPIC, MEMBER)).thenReturn(Collections.emptyList());
        Map<Long, Map<String, Object>> states = service.queryAdvancedGameStates(MEMBER, 0L, TOPIC, List.of(29L, 30L), null);
        assertEquals("NOT_STARTED", states.get(30L).get("advancedGameState"));
        verify(mapper, times(1)).selectPlayerSessionsByTopic(0L, TOPIC, MEMBER);
        verify(mapper, never()).selectTeamSessionsByMemberTopic(anyLong(), anyLong(), anyLong());
    }

    @Test
    void unreadableStopIsLeftOutAndOtherStopsStillAnswer() {
        GameRuntimeSession broken = session(51L, NODE, "default", GameRuntimeSession.STATUS_COMPLETED, "not json");
        GameRuntimeSession fine = session(52L, 30L, "default", GameRuntimeSession.STATUS_RUNNING, TIMER_FAILED);
        Map<Long, Map<String, Object>> states = service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, List.of(NODE, 30L), List.of(broken, fine));
        assertFalse(states.containsKey(NODE));
        assertEquals("STARTED", states.get(30L).get("advancedGameState"));
    }

    @Test
    void mapperFailureLeavesEveryStopOut() {
        when(mapper.selectCurrentPlayInstance(ACTIVITY, TOPIC, MEMBER)).thenThrow(new RuntimeException("db down"));
        assertTrue(service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, List.of(NODE), List.of()).isEmpty());
    }

    @Test
    void noMemberOrNoStopsReadsNothing() {
        assertTrue(service.queryAdvancedGameStates(null, ACTIVITY, TOPIC, List.of(NODE), null).isEmpty());
        assertTrue(service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, List.of(), null).isEmpty());
        verifyNoMoreInteractions(mapper);
    }

    @Test
    void pendingCompassCheckDoesNotPromiseCompleted() {
        ITopicRouteRuntimeService route = mock(ITopicRouteRuntimeService.class);
        ReflectionTestUtils.setField(service, "topicRouteRuntimeService", route);
        when(route.pendingCompassCheck(MEMBER, TOPIC, ACTIVITY, NODE)).thenReturn(true);
        GameRuntimeSession s = session(51L, NODE, "default", GameRuntimeSession.STATUS_COMPLETED, COMPASS_CHECK);
        assertEquals("STARTED", one(List.of(s)).get("advancedGameState"));
        when(route.pendingCompassCheck(MEMBER, TOPIC, ACTIVITY, NODE)).thenReturn(false);
        assertEquals("COMPLETED", one(List.of(s)).get("advancedGameState"));
        // 没配罗盘检定的局不去问(省查库)
        one(List.of(session(52L, NODE, "default", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED)));
        verify(route, times(2)).pendingCompassCheck(MEMBER, TOPIC, ACTIVITY, NODE);
    }

    @Test
    void zeroChallengeThatEndedWithoutSuccessIsFailed() {
        GameRuntimeSession s = session(51L, NODE, "default", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED);
        s.setStateJson("{\"zeroChallengeInstance\":\"z1\",\"challenge\":{\"gameCompleted\":true,\"success\":false}}");
        assertEquals("FAILED", one(List.of(s)).get("advancedGameState"));
    }

    @Test
    void genericPlayerWithoutCurrentTaskInstanceIsNotStarted() {
        ITopicRouteRuntimeService route = mock(ITopicRouteRuntimeService.class);
        ReflectionTestUtils.setField(service, "topicRouteRuntimeService", route);
        when(route.genericPlayer(MEMBER, TOPIC, ACTIVITY)).thenReturn(true);
        when(route.gameplaySessionId(MEMBER, TOPIC, ACTIVITY)).thenReturn(900L);
        when(route.gameplayInstance(MEMBER, TOPIC, ACTIVITY, NODE)).thenThrow(new ServiceException("请先开始当前任务", 409));
        when(route.gameplayInstance(MEMBER, TOPIC, ACTIVITY, 30L)).thenReturn("quest:abc");
        GameRuntimeSession quest = session(51L, 30L, "quest:abc", GameRuntimeSession.STATUS_RUNNING, TIMER_FAILED);
        Map<Long, Map<String, Object>> states = service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, List.of(NODE, 30L), List.of(quest));
        assertEquals("NOT_STARTED", states.get(NODE).get("advancedGameState"));
        assertEquals(51L, states.get(30L).get("advancedGameSessionId"));
        verify(route, times(1)).genericPlayer(MEMBER, TOPIC, ACTIVITY);
        verify(route, times(1)).gameplaySessionId(MEMBER, TOPIC, ACTIVITY);
        assertReadOnly();
    }

    @Test
    void sharedTeamGameReadsStopInstancesOncePerRouteAndNeverTheLockingSnapshots() {
        IGameSessionRuntimeService shared = mock(IGameSessionRuntimeService.class);
        ReflectionTestUtils.setField(service, "gameSessionRuntimeService", shared);
        com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
        List<Long> stops = List.of(29L, 30L, 31L, 32L, 33L, 34L);
        Map<Long, com.fasterxml.jackson.databind.JsonNode> instances = new java.util.LinkedHashMap<>();
        for (Long stop : stops) instances.put(stop, json.createObjectNode().put("gameSessionId", 300L).put("teamId", 88L)
                .put("authorityEpoch", 2).put("runtimeInstance", stop == 30L ? "game:300:quest:5" : "game:300"));
        when(shared.querySharedRouteInstances(eq(MEMBER), eq(TOPIC), eq(ACTIVITY), any())).thenReturn(instances);
        GameRuntimeSession team = session(71L, NODE, "game:300", GameRuntimeSession.STATUS_RUNNING, TIMER_FAILED);
        team.setOwnerType(GameRuntimeSession.OWNER_TEAM);
        team.setOwnerId(88L);
        when(mapper.selectOwnerByInstance(ACTIVITY, TOPIC, NODE, GameRuntimeSession.OWNER_TEAM, 88L, "game:300")).thenReturn(team);
        GameRuntimeSession quest = session(72L, 30L, "game:300:quest:5", GameRuntimeSession.STATUS_COMPLETED, TIMER_FAILED);
        quest.setOwnerType(GameRuntimeSession.OWNER_TEAM);
        quest.setOwnerId(88L);
        when(mapper.selectOwnerByInstance(ACTIVITY, TOPIC, 30L, GameRuntimeSession.OWNER_TEAM, 88L, "game:300:quest:5")).thenReturn(quest);

        Map<Long, Map<String, Object>> states = service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, stops, List.of());

        assertEquals("STARTED", states.get(NODE).get("advancedGameState"));
        assertEquals(71L, states.get(NODE).get("advancedGameSessionId"));
        assertEquals("COMPLETED", states.get(30L).get("advancedGameState"));
        assertEquals("NOT_STARTED", states.get(31L).get("advancedGameState"));
        verify(shared, times(1)).querySharedRouteInstances(MEMBER, TOPIC, ACTIVITY, stops);
        verify(shared, never()).sharedRouteSnapshot(any(), any(), any(), any());
        verify(shared, never()).querySharedRouteSnapshot(any(), any(), any(), any());
        assertReadOnly();
    }

    @Test
    void sharedReadFailureLeavesEveryStopOutWithOneAttempt() {
        IGameSessionRuntimeService shared = mock(IGameSessionRuntimeService.class);
        ReflectionTestUtils.setField(service, "gameSessionRuntimeService", shared);
        when(shared.querySharedRouteInstances(eq(MEMBER), eq(TOPIC), eq(ACTIVITY), any()))
                .thenThrow(new IllegalStateException("story unavailable"));
        assertTrue(service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, List.of(29L, 30L, 31L), List.of()).isEmpty());
        verify(shared, times(1)).querySharedRouteInstances(eq(MEMBER), eq(TOPIC), eq(ACTIVITY), any());
        verifyNoMoreInteractions(mapper);
    }

    private Map<String, Object> one(List<GameRuntimeSession> own) {
        Map<Long, Map<String, Object>> states = service.queryAdvancedGameStates(MEMBER, ACTIVITY, TOPIC, List.of(NODE), own);
        assertTrue(states.containsKey(NODE), "本站应有状态");
        return states.get(NODE);
    }

    private void assertReadOnly() {
        verify(mapper, never()).insert(any());
        verify(mapper, never()).updateStateCas(any());
        verify(mapper, never()).updateFeedbackStateCas(any());
        verify(mapper, never()).restartTerminalCas(any());
        verify(mapper, never()).selectAccessibleByIdForUpdate(anyLong(), anyLong());
    }

    private static GameRuntimeSession session(long id, long nodeId, String instance, int status, String config) {
        GameRuntimeSession s = new GameRuntimeSession();
        s.setId(id);
        s.setActivityId(ACTIVITY);
        s.setTopicId(TOPIC);
        s.setNodeId(nodeId);
        s.setOwnerType(GameRuntimeSession.OWNER_PLAYER);
        s.setOwnerId(MEMBER);
        s.setPlayInstanceId(instance);
        s.setConfigSnapshotJson(config);
        s.setStateJson("{}");
        s.setStatus(status);
        s.setVersion(4);
        s.setStartedAt(new Date(NOW - 60_000));
        return s;
    }
}
