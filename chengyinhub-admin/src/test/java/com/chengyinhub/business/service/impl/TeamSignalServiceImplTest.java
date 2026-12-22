package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** r17 L34 普通队伍的定向互动与本队短句。Redis 用内存表替身,compareAndSet 按真实语义比对旧值。 */
class TeamSignalServiceImplTest {

    private static final Long ACT = 11L, TEAM = 660L, A = 71L, B = 72L, C = 73L, D = 74L, OUTSIDER = 99L;
    private static final long NOW = 1_000_000_000L;

    private final Map<String, Object> store = new HashMap<>();
    private final AtomicLong now = new AtomicLong(NOW);
    private final AtomicInteger lostRaces = new AtomicInteger();
    private TeamSignalServiceImpl service;
    private PlayTeamMapper teams;
    private IImService im;
    private IAuditTaskService audits;
    private PlayTeam team;
    private List<PlayTeamMember> members;

    @BeforeEach
    void setUp() {
        RedisCache redis = mock(RedisCache.class);
        when(redis.getCacheObject(anyString())).thenAnswer(inv -> store.get(inv.<String>getArgument(0)));
        when(redis.setIfAbsent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenAnswer(inv ->
                store.putIfAbsent(inv.getArgument(0), inv.getArgument(1)) == null);
        when(redis.compareAndSet(anyString(), any(), any(), anyInt(), any(TimeUnit.class))).thenAnswer(inv -> {
            if (lostRaces.getAndUpdate(n -> Math.max(0, n - 1)) > 0) return false;
            String key = inv.getArgument(0);
            if (!inv.getArgument(1).equals(store.get(key))) return false;
            store.put(key, inv.getArgument(2));
            return true;
        });
        team = new PlayTeam();
        team.setId(TEAM);
        team.setOwnerType(2);
        team.setOwnerId(ACT);
        team.setStatus(PlayTeam.STATUS_LOCKED);
        team.setUpdateTime(new Date(NOW));
        members = new ArrayList<>(Arrays.asList(member(A, "甲"), member(B, "乙"), member(C, "丙")));
        teams = mock(PlayTeamMapper.class);
        when(teams.selectMyTeams(anyLong())).thenAnswer(inv -> members.stream()
                .anyMatch(m -> m.getMemberId().equals(inv.<Long>getArgument(0)))
                ? Collections.singletonList(team) : Collections.emptyList());
        when(teams.selectActiveMembers(TEAM)).thenAnswer(inv -> new ArrayList<>(members));
        im = mock(IImService.class);
        audits = mock(IAuditTaskService.class);
        service = new TeamSignalServiceImpl();
        ReflectionTestUtils.setField(service, "redisCache", redis);
        ReflectionTestUtils.setField(service, "playTeamMapper", teams);
        ReflectionTestUtils.setField(service, "imService", im);
        ReflectionTestUtils.setField(service, "auditTaskService", audits);
        service.clock = now::get;
    }

    @Test
    void onlySenderAndRecipientSeeIt() {
        service.send(A, ACT, 2, "help", UUID.randomUUID());
        assertEquals(1, signals(A).size());
        assertEquals("help", signals(B).get(0).get("kind"));
        assertEquals(1, signals(B).get(0).get("fromSlot"));
        assertTrue(signals(C).isEmpty());
        assertEquals(List.of(Map.of("slot", 2, "name", "乙"), Map.of("slot", 3, "name", "丙")),
                service.state(A, ACT).get("peers"), "只有席位和名字,成员编号不下发");
    }

    @Test
    void outsiderSoloAndStaleSeatAreRefused() {
        assertEquals(false, service.state(OUTSIDER, ACT).get("available"));
        assertEquals(false, service.state(A, 12L).get("available"), "别的场次");
        code(403, () -> service.send(OUTSIDER, ACT, 2, "help", UUID.randomUUID()));
        code(403, () -> service.send(A, 12L, 2, "help", UUID.randomUUID()));
        service.state(A, ACT);
        code(404, () -> service.send(A, ACT, 1, "help", UUID.randomUUID()));
        code(404, () -> service.send(A, ACT, 9, "help", UUID.randomUUID()));
        // 乙退队、丁加入:乙的席位号不会指到丁身上
        members.removeIf(m -> m.getMemberId().equals(B));
        members.add(member(D, "丁"));
        code(404, () -> service.send(A, ACT, 2, "help", UUID.randomUUID()));
        service.send(A, ACT, 4, "help", UUID.randomUUID());
        assertEquals(1, signals(D).size());
        members.removeIf(m -> !m.getMemberId().equals(A));
        assertEquals(false, service.state(A, ACT).get("available"), "只剩自己");
    }

    @Test
    void replayReturnsSameEntryAndChangedPayloadConflicts() {
        UUID id = UUID.randomUUID();
        service.send(A, ACT, 2, "hint", id);
        service.send(A, ACT, 2, "hint", id);
        assertEquals(1, signals(B).size());
        assertEquals(47, service.state(A, ACT).get("remaining"));
        code(409, () -> service.send(A, ACT, 3, "hint", id));
        code(409, () -> service.send(A, ACT, 2, "help", id));
        // 请求号按席位隔离
        service.send(B, ACT, 1, "hint", id);
        assertEquals(2, signals(A).size());
    }

    @Test
    void sameTargetSameKindCoolsDownFourSeconds() {
        service.send(A, ACT, 2, "help", UUID.randomUUID());
        now.addAndGet(3999);
        code(429, () -> service.send(A, ACT, 2, "help", UUID.randomUUID()));
        service.send(A, ACT, 2, "ready", UUID.randomUUID());
        service.send(A, ACT, 3, "help", UUID.randomUUID());
        now.addAndGet(1);
        service.send(A, ACT, 2, "help", UUID.randomUUID());
    }

    @Test
    void fortyEightPerSeatAndLatestTwentyFourShown() {
        for (int i = 0; i < 48; i++) {
            now.addAndGet(4000);
            service.send(A, ACT, 2, "help", UUID.randomUUID());
        }
        now.addAndGet(4000);
        code(429, () -> service.send(A, ACT, 3, "thanks", UUID.randomUUID()));
        assertEquals(24, signals(B).size());
        assertEquals(now.get() - 4000, signals(B).get(23).get("at"));
        assertEquals(0, service.state(A, ACT).get("remaining"));
        assertEquals(48, service.state(B, ACT).get("remaining"));
    }

    @Test
    void mutedSenderIsNotToldAndSuppressedEntryNeverComesBack() {
        UUID request = UUID.randomUUID();
        Map<String, Object> muted = service.mute(B, ACT, 1, true, 0, request);
        assertEquals(List.of(1), muted.get("mutedSlots"));
        assertEquals(1, muted.get("muteRevision"));
        service.mute(B, ACT, 1, true, 0, request);
        code(409, () -> service.mute(B, ACT, 3, true, 0, UUID.randomUUID()));
        service.send(A, ACT, 2, "help", UUID.randomUUID());
        assertEquals(1, signals(A).size());
        assertTrue(signals(B).isEmpty());
        String id = (String) signals(A).get(0).get("id");
        service.mute(B, ACT, 1, false, 1, UUID.randomUUID());
        assertTrue(signals(B).isEmpty());
        code(404, () -> service.report(B, ACT, id, "SPAM", UUID.randomUUID()));
        service.send(C, ACT, 2, "help", UUID.randomUUID());
        assertEquals(1, signals(B).size());
    }

    @Test
    void afterTheRunOnlyThanksForOneDay() {
        service.state(A, ACT);
        team.setStatus(PlayTeam.STATUS_ENDED);
        assertEquals(true, service.state(A, ACT).get("ended"));
        assertEquals(List.of(), service.state(A, ACT).get("phrases"));
        code(409, () -> service.send(A, ACT, 2, "help", UUID.randomUUID()));
        service.send(A, ACT, 2, "thanks", UUID.randomUUID());
        assertEquals("thanks", signals(B).get(0).get("kind"));
        code(409, () -> service.phrase(A, ACT, "need-hint", UUID.randomUUID()));
        now.addAndGet(TimeUnit.HOURS.toMillis(24) + 1);
        code(403, () -> service.send(A, ACT, 2, "thanks", UUID.randomUUID()));
        now.set(NOW);
        team.setStatus(PlayTeam.STATUS_DISBANDED);
        code(403, () -> service.send(A, ACT, 2, "thanks", UUID.randomUUID()));
    }

    @Test
    void onlyTheRecipientReportsOnceWithServerSideEvidence() {
        service.send(A, ACT, 2, "help", UUID.randomUUID());
        String id = (String) signals(B).get(0).get("id");
        code(404, () -> service.report(A, ACT, id, "SPAM", UUID.randomUUID()));
        code(404, () -> service.report(C, ACT, id, "SPAM", UUID.randomUUID()));
        code(400, () -> service.report(B, ACT, id, "OTHER", UUID.randomUUID()));
        verify(audits, never()).reportTeamSignal(any(), any(), any(), any());
        // 发送人已退队,送达过的仍可举报
        members.removeIf(m -> m.getMemberId().equals(A));
        UUID request = UUID.randomUUID();
        service.report(B, ACT, id, "HARASSMENT", request);
        service.report(B, ACT, id, "HARASSMENT", request);
        code(409, () -> service.report(B, ACT, id, "SPAM", UUID.randomUUID()));
        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> evidence = ArgumentCaptor.forClass(Map.class);
        verify(audits, times(1)).reportTeamSignal(eq(Long.valueOf(id)), eq(B), eq("HARASSMENT"), evidence.capture());
        assertEquals(A, evidence.getValue().get("senderMemberId"));
        assertEquals("help", evidence.getValue().get("kind"));
        assertEquals(TEAM, evidence.getValue().get("teamId"));
    }

    @Test
    void phraseGoesToImByIdOnly() {
        UUID request = UUID.randomUUID();
        when(im.sendTeamPhrase(A, TEAM, "need-hint", request)).thenReturn(9L);
        assertEquals(9L, service.phrase(A, ACT, "need-hint", request).get("messageId"));
        code(400, () -> service.phrase(A, ACT, "自己写的话", request));
        code(403, () -> service.phrase(OUTSIDER, ACT, "need-hint", request));
        verify(im, times(1)).sendTeamPhrase(anyLong(), anyLong(), anyString(), any());
        assertEquals(6, ((List<?>) service.state(A, ACT).get("phrases")).size());
    }

    @Test
    void lostRaceRetriesAndBrokenRoomIsNotOverwritten() {
        service.state(A, ACT);
        lostRaces.set(2);
        service.send(A, ACT, 2, "help", UUID.randomUUID());
        assertEquals(1, signals(B).size());
        lostRaces.set(5);
        code(409, () -> service.send(A, ACT, 3, "help", UUID.randomUUID()));
        store.put("team_signal:" + TEAM, "not json");
        code(503, () -> service.send(A, ACT, 3, "help", UUID.randomUUID()));
        assertEquals("not json", store.get("team_signal:" + TEAM));
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> signals(Long me) {
        return (List<Map<String, Object>>) service.state(me, ACT).get("signals");
    }

    private static void code(int expected, Executable call) {
        assertEquals(Integer.valueOf(expected), assertThrows(ServiceException.class, call).getCode());
    }

    private static PlayTeamMember member(Long id, String name) {
        PlayTeamMember m = new PlayTeamMember();
        m.setTeamId(TEAM);
        m.setMemberId(id);
        m.setMemberName(name);
        m.setStatus(PlayTeamMember.STATUS_JOINED);
        return m;
    }
}
