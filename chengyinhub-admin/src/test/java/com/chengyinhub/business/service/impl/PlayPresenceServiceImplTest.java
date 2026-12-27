package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.vo.PlayPresenceView;
import com.chengyinhub.business.mapper.PlayPresenceMapper;
import com.chengyinhub.business.service.IPlayPresenceService.PlayPresenceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** 服务编排:开关(规则 12)、成本(规则 10)、限流与 404(规则 11)、上限与 count(规则 3、4)。 */
class PlayPresenceServiceImplTest
{
    private static final long VIEWER = 1000L;
    private static final PlayPresenceScope TOPIC = PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, "77", null);

    private PlayPresenceMapper mapper;
    private PlayPresenceRedisStore store;
    private PlayTogetherFeatureGate gate;
    private PlayPresenceServiceImpl service;

    @BeforeEach
    void setUp()
    {
        mapper = mock(PlayPresenceMapper.class);
        store = mock(PlayPresenceRedisStore.class);
        gate = mock(PlayTogetherFeatureGate.class);
        when(gate.isEnabled()).thenReturn(true);
        when(store.tryAcquireRate(anyLong())).thenReturn(true);
        when(mapper.countOpenTopic(77L)).thenReturn(1);
        service = new PlayPresenceServiceImpl(mapper, store, new PlayPresenceRefCodec("unit-test-secret"), gate, false,
                Clock.fixed(Instant.parse("2026-12-22T04:00:00Z"), ZoneOffset.UTC));
    }

    private void present(int people)
    {
        List<Long> ids = new ArrayList<>();
        for (long i = 1; i <= people; i++)
        {
            ids.add(VIEWER + i);
        }
        ids.add(VIEWER);
        when(store.heartbeat(anyString(), anyLong(), anyCollection(), anyInt()))
                .thenReturn(snapshot(ids, List.of()));
        when(mapper.selectCandidates(anyLong(), anyCollection(), anyString(), anyString(), any(), anyString()))
                .thenAnswer(inv -> {
                    List<PlayPresenceCandidate> rows = new ArrayList<>();
                    for (Object id : (Collection<?>) inv.getArgument(1))
                    {
                        PlayPresenceCandidate row = PlayPresenceRulesTest.row((Long) id);
                        row.setNickname("玩家昵称");
                        rows.add(row);
                    }
                    return rows;
                });
    }

    static PlayPresenceRedisStore.Snapshot snapshot(List<Long> newest, List<Long> mates)
    {
        try
        {
            var ctor = PlayPresenceRedisStore.Snapshot.class.getDeclaredConstructor(List.class, List.class);
            ctor.setAccessible(true);
            return ctor.newInstance(newest, mates);
        }
        catch (ReflectiveOperationException e)
        {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void rule12_offAnswers404AndTouchesNeitherRedisNorTable()
    {
        when(gate.isEnabled()).thenReturn(false);
        PlayPresenceException off = assertThrows(PlayPresenceException.class, () -> service.heartbeat(VIEWER, TOPIC, null));
        assertEquals(404, off.getCode());
        assertEquals("PLAY_TOGETHER_OFF", off.getErrorCode());
        assertFalse(off.isChoiceSaved());
        assertThrows(PlayPresenceException.class, () -> service.heartbeat(VIEWER, TOPIC, true));
        assertThrows(PlayPresenceException.class, () -> service.leave(VIEWER, TOPIC));
        verifyNoInteractions(mapper, store);
    }

    @Test
    void rule12_offStillStoresNoAndRemovesThePerson()
    {
        when(gate.isEnabled()).thenReturn(false);
        PlayPresenceException off = assertThrows(PlayPresenceException.class, () -> service.heartbeat(VIEWER, TOPIC, false));
        assertEquals("PLAY_TOGETHER_OFF", off.getErrorCode());
        assertTrue(off.isChoiceSaved());
        verify(mapper).upsertChoice(VIEWER, "TOPIC", "77", 0);
        verify(store).removeFromGame("TOPIC:77", VIEWER);
        verify(store, never()).heartbeat(anyString(), anyLong(), anyCollection(), anyInt());
    }

    @Test
    void rule10_fixedNumberOfQueriesWhateverTheNumberOfPeople()
    {
        present(3);
        service.heartbeat(VIEWER, TOPIC, null);
        int sqlFew = mockingDetails(mapper).getInvocations().size();
        int redisFew = mockingDetails(store).getInvocations().size();

        setUp();
        present(180);
        service.heartbeat(VIEWER, TOPIC, null);
        assertEquals(sqlFew, mockingDetails(mapper).getInvocations().size(), "SQL 条数不随人数变");
        assertEquals(redisFew, mockingDetails(store).getInvocations().size(), "Redis 调用不随人数变");
        assertEquals(4, sqlFew, "countOpenTopic + selectChoice + selectLiveTeammateIds + selectCandidates");
        assertEquals(2, redisFew, "限流 + 心跳");
    }

    @Test
    void rule3and4_atMostTwentyPeopleAndCountIsAllTheViewerMaySee() throws Exception
    {
        present(35);
        PlayPresenceView view = service.heartbeat(VIEWER, TOPIC, null);
        assertEquals(20, view.getPeople().size());
        assertEquals(35, view.getCount());
        assertEquals(60, view.getNextInSeconds());
        assertTrue(view.getInvites().isEmpty());
        assertTrue(view.getPeople().stream().allMatch(p -> "UNAVAILABLE".equals(p.getInvite())));
        String json = new ObjectMapper().writeValueAsString(view);
        for (long i = 0; i <= 35; i++)
        {
            assertFalse(json.contains(String.valueOf(VIEWER + i)), "回答里不能出现 member id");
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> person = new ObjectMapper().readValue(
                new ObjectMapper().writeValueAsString(view.getPeople().get(0)), Map.class);
        assertEquals(java.util.Set.of("personRef", "nickname", "avatar", "relation", "invite"), person.keySet());
    }

    @Test
    void rule10_redisDownAnswersEmptyListIn120SecondsWithoutError()
    {
        when(store.tryAcquireRate(anyLong())).thenReturn(null);
        when(mapper.selectChoice(VIEWER, "TOPIC", "77")).thenReturn(1);
        PlayPresenceView view = service.heartbeat(VIEWER, TOPIC, null);
        assertEquals(120, view.getNextInSeconds());
        assertEquals(0, view.getCount());
        assertTrue(view.getPeople().isEmpty());
        assertTrue(view.isAsked());
        verify(store, never()).heartbeat(anyString(), anyLong(), anyCollection(), anyInt());
        verify(mapper, never()).selectCandidates(anyLong(), anyCollection(), anyString(), anyString(), any(), anyString());

        setUp();
        when(store.heartbeat(anyString(), anyLong(), anyCollection(), anyInt())).thenReturn(null);
        assertEquals(120, service.heartbeat(VIEWER, TOPIC, null).getNextInSeconds());
    }

    @Test
    void rule11_rateLimitAndUnknownGames()
    {
        when(store.tryAcquireRate(anyLong())).thenReturn(false);
        assertEquals(429, assertThrows(PlayPresenceException.class, () -> service.heartbeat(VIEWER, TOPIC, null)).getCode());

        setUp();
        PlayPresenceScope missing = PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, "78", null);
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> service.heartbeat(VIEWER, missing, null)).getCode());
        assertEquals(400, assertThrows(PlayPresenceException.class, () -> service.heartbeat(VIEWER, null, null)).getCode());
        verify(store, never()).heartbeat(anyString(), anyLong(), anyCollection(), anyInt());
        verify(mapper, never()).upsertChoice(anyLong(), anyString(), anyString(), anyInt());
    }

    @Test
    void rule6_eventWithoutRegistrationIs404()
    {
        PlayPresenceScope event = PlayPresenceScope.of(PlayPresenceScope.Kind.EVENT, "5", null);
        when(mapper.countValidEventEntry(eq(5L), eq(VIEWER), anyString())).thenReturn(0);
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> service.heartbeat(VIEWER, event, null)).getCode());
        verify(store, never()).heartbeat(anyString(), anyLong(), anyCollection(), anyInt());
    }

    @Test
    void rule1_visibleIsStoredOnlyWhenSent()
    {
        present(0);
        when(mapper.selectChoice(VIEWER, "TOPIC", "77")).thenReturn(null);
        PlayPresenceView notAsked = service.heartbeat(VIEWER, TOPIC, null);
        assertFalse(notAsked.isAsked());
        verify(mapper, never()).upsertChoice(anyLong(), anyString(), anyString(), anyInt());
        PlayPresenceView yes = service.heartbeat(VIEWER, TOPIC, true);
        assertTrue(yes.isAsked());
        assertTrue(yes.isVisible());
        verify(mapper).upsertChoice(VIEWER, "TOPIC", "77", 1);
        // 无候选人:不查候选人
        verify(mapper, never()).selectCandidates(anyLong(), anyCollection(), anyString(), anyString(), isNull(), anyString());
    }

    @Test
    void personRefResolvesOnlyForThisViewerAndThePreviousWindow()
    {
        present(2);
        String ref = service.heartbeat(VIEWER, TOPIC, null).getPeople().get(0).getPersonRef();
        when(store.peek(anyString(), anyCollection(), anyInt()))
                .thenReturn(snapshot(List.of(VIEWER + 1, VIEWER + 2, VIEWER), List.of()));
        Long resolved = service.resolvePersonRef(VIEWER, TOPIC, ref);
        assertTrue(resolved == VIEWER + 1 || resolved == VIEWER + 2);
        assertEquals(null, service.resolvePersonRef(VIEWER + 1, TOPIC, ref), "别的观看者用不了");
        assertEquals(null, service.resolvePersonRef(VIEWER, TOPIC, "pr1.forged"));
    }
}
