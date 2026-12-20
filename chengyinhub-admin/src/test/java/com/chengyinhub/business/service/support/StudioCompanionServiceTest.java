package com.chengyinhub.business.service.support;

import static com.chengyinhub.business.service.support.StudioCompanionService.*;
import static com.chengyinhub.business.service.support.StudioCompanionService.Action.*;
import static com.chengyinhub.business.service.support.StudioCompanionService.Feature.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.Clock;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

class StudioCompanionServiceTest {
    private static final long TEAM = 700, A = 101, B = 202, C = 303;
    private static final UUID ROOM = UUID.randomUUID();
    private static final String ROOT = "studio:trial:v1:" + TEAM;
    private static final ObjectMapper JSON = new ObjectMapper();
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final IImService im = mock(IImService.class);
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    private final Clock clock = mock(Clock.class);
    private final Map<String, String> store = new HashMap<>();
    private final ObjectNode room = JSON.createObjectNode().put("team", TEAM).put("leader", A).put("roomId", ROOM.toString());
    private final Cell area = new Cell(6137, 51342);
    private final StudioChannelService games = new StudioChannelService(new StudioPreviewService(), teams, im, redis,
            mock(StudioReleaseRunMapper.class), mock(StudioSiteBindingService.class));
    private final StudioCompanionService service = new StudioCompanionService(games, redis, clock);
    private boolean lostRace;
    private long now = 1_810_000_000_000L;

    private PlayTeamMember joined(long member, long stamp) {
        var row = new PlayTeamMember();
        row.setTeamId(TEAM); row.setId(member + 12); row.setMemberId(member);
        row.setStatus(PlayTeamMember.STATUS_JOINED); row.setUpdateTime(new Date(stamp));
        return row;
    }

    @SuppressWarnings("unchecked")
    private static RedisScript<Long> script() { return any(RedisScript.class); }

    @BeforeEach @SuppressWarnings("unchecked")
    void setup() {
        var team = new PlayTeam();
        team.setId(TEAM); team.setStatus(PlayTeam.STATUS_STARTED); team.setLeaderMemberId(A);
        when(teams.selectPlayTeamByIdForUpdate(TEAM)).thenReturn(team);
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(joined(A, 1), joined(B, 1), joined(C, 1)));
        when(im.readTeamChannel(anyLong(), eq(TEAM))).thenReturn(Map.of("exists", true));
        room.putArray("players").add(A).add(B).add(C);
        when(clock.millis()).thenAnswer(call -> now);
        ValueOperations<String,String> values = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> {
            String key = call.getArgument(0);
            return key.equals(ROOT) ? room.toString() : store.get(key);
        });
        when(redis.execute(script(), anyList(), anyString(), anyString(), anyString(), anyString(), anyString(),
                anyString(), anyString(), anyString(), anyString(), anyString())).thenAnswer(call -> {
            List<String> keys = call.getArgument(1);
            assertEquals(ROOT, keys.getFirst());
            String pair = keys.get(1), marks = keys.get(2);
            if (lostRace || !store.getOrDefault(pair, "").equals(call.getArgument(7, String.class))
                    || !store.getOrDefault(marks, "").equals(call.getArgument(8, String.class))) return 0L;
            String next = call.getArgument(9), edit = call.getArgument(10);
            if (!next.isEmpty()) store.put(pair, next);
            if ("clear".equals(edit)) store.remove(marks);
            else if (!edit.isEmpty()) store.put(marks, edit);
            return 180_000L;
        });
    }

    private View state(long member) { return service.state(member, TEAM, ROOM, member == A ? 2 : 1); }
    private View act(long actor, View view, Feature feature, Action action, Cell cell) {
        return service.act(actor, new Command(TEAM, ROOM, view.slot(), view.scope(), view.revision(), feature, action, cell));
    }
    private View act(long actor, Feature feature, Action action) { return act(actor, state(actor), feature, action, null); }

    @Test void noImplicitRoleFriendshipOrThirdPartyVisibility() throws Exception {
        var initial = state(A);
        assertNull(initial.peerRole());
        assertEquals(Status.SENT, act(A, AGAIN, OFFER).again());
        assertEquals(Status.RECEIVED, state(B).again());
        assertThrows(ServiceException.class, () -> act(A, AGAIN, ACCEPT));
        assertThrows(ServiceException.class, () -> act(A, initial, AGAIN, OFFER, null));
        assertEquals(Status.MUTUAL, act(B, AGAIN, ACCEPT).again());
        assertNull(state(A).peerRole());
        assertNull(act(A, ROLE, OFFER).peerRole());
        assertEquals("A", act(B, ROLE, ACCEPT).peerRole());
        assertEquals("B", state(A).peerRole());
        assertEquals(Status.NONE, state(C).role());
        assertEquals(Status.NONE, state(C).again());
        assertEquals(Status.NONE, state(A).area());
        assertEquals(Status.CLOSED, act(B, ROLE, WITHDRAW).role());
        assertNull(state(A).peerRole());
        assertEquals(Status.MUTUAL, state(A).again());
        assertFalse(JSON.writeValueAsString(state(A)).contains("memberId"));
        assertEquals(Status.SENT, act(B, AREA, OFFER).area());
        assertEquals(Status.CLOSED, act(A, AREA, DECLINE).area());
        assertThrows(ServiceException.class, () -> act(B, AREA, OFFER));
    }

    @Test void sharingNeedsTwoConsentsAndEachSeatMakesOneManualSelection() {
        var offer = act(A, AREA, OFFER);
        assertThrows(ServiceException.class, () -> act(A, offer, AREA, MARK, area));
        var mutual = act(B, AREA, ACCEPT);
        assertNull(mutual.myArea());
        assertNull(mutual.peerArea());
        assertEquals(120, mutual.secondsLeft());
        assertThrows(ServiceException.class, () -> act(B, mutual, ROLE, MARK, area));
        assertThrows(ServiceException.class, () -> act(B, mutual, AREA, MARK, new Cell(16000, 1)));
        assertThrows(ServiceException.class, () -> act(B, mutual, AREA, MARK, new Cell(12000, 71999)));
        now += 31_000;
        assertEquals(89, act(B, mutual, AREA, MARK, area).secondsLeft());
        assertEquals(area, state(A).peerArea());
        assertNull(state(C).peerArea());
        assertThrows(ServiceException.class, () -> act(B, state(B), AREA, MARK, area));
        assertNull(act(A, AREA, WITHDRAW).peerArea());
        assertNull(state(B).myArea());
        assertTrue(store.keySet().stream().noneMatch(k -> k.endsWith(":area")));
    }

    @Test void expiredConsentHidesEvenAStaleRedisMarkerAndACasLossNeverClaimsConsent() {
        act(A, AREA, OFFER);
        var mutual = act(B, AREA, ACCEPT);
        act(B, mutual, AREA, MARK, area);
        now += 121_000;
        assertEquals(Status.NONE, state(A).area());
        assertNull(state(A).peerArea());
        assertThrows(ServiceException.class, () -> act(A, state(A), AREA, MARK, area));
        View old = state(A);
        lostRace = true;
        assertEquals(409, assertThrows(ServiceException.class, () -> act(A, old, ROLE, OFFER, null)).getCode());
        lostRace = false;
        assertEquals(old, state(A));
    }

    @Test void membershipChangeMuteBlockCrossRoomAndOtherTeamsAlwaysRecheck() {
        View prior = act(A, AGAIN, OFFER);
        assertThrows(ServiceException.class, () -> service.state(A, TEAM, ROOM, 1));
        assertThrows(ServiceException.class, () -> service.state(A, TEAM, ROOM, 4));
        assertThrows(ServiceException.class, () -> service.state(999L, TEAM, ROOM, 2));
        assertThrows(ServiceException.class, () -> service.state(A, TEAM + 1, ROOM, 2));
        assertThrows(ServiceException.class, () -> service.state(A, TEAM, UUID.randomUUID(), 2));
        when(im.isBlockedBetween(A, B)).thenReturn(true);
        assertThrows(ServiceException.class, () -> state(A));
        when(im.isBlockedBetween(A, B)).thenReturn(false);
        var preference = room.putObject("mutes").putObject("2").put("revision", 1);
        var slots = preference.putObject("slots").put("1", true);
        assertThrows(ServiceException.class, () -> state(A));
        assertThrows(ServiceException.class, () -> state(B));
        slots.put("1", false);
        preference.put("revision", 2);
        assertEquals(Status.NONE, state(A).again());
        assertThrows(ServiceException.class, () -> act(A, prior, ROLE, OFFER, null));
        var before = act(A, AGAIN, OFFER);
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(joined(A, 1)));
        assertThrows(ServiceException.class, () -> state(A));
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(joined(A, 1), joined(B, 2)));
        assertNotEquals(before.scope(), state(A).scope());
        assertEquals(Status.NONE, state(B).again());
        when(im.readTeamChannel(B, TEAM)).thenReturn(Map.of("exists", false));
        assertThrows(ServiceException.class, () -> state(A));
    }
}
