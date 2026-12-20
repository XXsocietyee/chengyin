package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioCrewMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.business.service.impl.PlayTeamServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudioCrewServiceTest {
    private static final long LEADER = 45, PLAYER = 56, TEAM = 300, CHAT = 404;
    private static final String CODE = "23ABCDEFGH";
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final StudioCrewMapper crews = mock(StudioCrewMapper.class);
    private final IImService channels = mock(IImService.class);
    private final StudioCrewService service = new StudioCrewService(crews, teams, channels);
    private final PlayTeam crew = new PlayTeam();

    @BeforeEach void ready() {
        crew.setId(TEAM);
        crew.setOwnerType(90);
        crew.setOwnerId(-LEADER);
        crew.setLeaderMemberId(LEADER);
        crew.setJoinMode(1);
        crew.setStatus(PlayTeam.STATUS_RECRUITING);
        crew.setMaxMembers(4);
        crew.setJoinedCount(1);
        crew.setExpireTime(new Date(System.currentTimeMillis() + 7200000));
        when(teams.selectPlayTeamByIdForUpdate(TEAM)).thenReturn(crew);
        when(teams.selectPlayTeamById(TEAM)).thenReturn(crew);
        when(teams.countActiveMembers(TEAM)).thenAnswer(call -> crew.getJoinedCount());
        when(teams.insertPlayTeamMember(any())).thenReturn(1);
        // A missing MyBatis scalar is null, not Mockito's boxed Long default of zero.
        when(crews.created(anyLong(), anyString())).thenReturn(null);
        when(crews.currentTeam(anyLong(), any())).thenReturn(null);
        when(crews.lookup(anyString())).thenReturn(null);
        when(crews.lookup(CODE)).thenReturn(TEAM);
        when(crews.leaderCode(TEAM, LEADER)).thenReturn(CODE);
        for (long member : List.of(LEADER, PLAYER)) {
            when(crews.lockActiveAccount(member)).thenReturn(member);
            when(crews.allowed(eq(TEAM), eq(member), any())).thenReturn(true);
            when(channels.getOrCreateTeamGroup(TEAM, member)).thenReturn(CHAT);
            when(channels.readTeamChannel(member, TEAM)).thenReturn(Map.of("exists", true, "conversationId", CHAT));
        }
    }

    @Test void privateRealTeamIsCreatedOnceWithoutPaymentAndCodeCollisionRetriesOnlyTheBinding() {
        UUID request = UUID.randomUUID();
        when(teams.insertPlayTeam(any())).thenAnswer(call -> {
            PlayTeam created = call.getArgument(0);
            created.setId(TEAM);
            crew.setExpireTime(created.getExpireTime());
            return 1;
        });
        when(crews.bind(eq(TEAM), eq(LEADER), eq(request.toString()), anyString()))
                .thenThrow(new DuplicateKeyException("collision")).thenReturn(1);
        var view = service.create(LEADER, request);
        assertTrue(view.leader());
        assertEquals(CODE, view.code());
        assertEquals(CHAT, view.conversationId());
        assertEquals(1, view.count());
        assertTrue(view.expiresAt() > System.currentTimeMillis() + 7100000);
        assertTrue(view.expiresAt() <= System.currentTimeMillis() + 7200000);
        when(crews.created(LEADER, request.toString())).thenReturn(TEAM);
        assertEquals(view, service.create(LEADER, request));
        var created = ArgumentCaptor.forClass(PlayTeam.class);
        verify(teams).insertPlayTeam(created.capture());
        assertEquals(-LEADER, created.getValue().getOwnerId());
        assertTrue(StudioCrewService.live(created.getValue()));
        assertNotEquals(CODE, created.getValue().getInviteCode());
        verify(crews, times(2)).bind(eq(TEAM), eq(LEADER), eq(request.toString()), matches("[2-9A-HJ-NP-Z]{10}"));
        verify(teams).insertPlayTeamMember(argThat(row -> row.getRole() == 1
                && row.getStatus() == 1 && row.getTeamId() == TEAM && row.getMemberId() == LEADER));
        verify(channels).getOrCreateTeamGroup(TEAM, LEADER);
        verify(teams, never()).hasPaidRegistration(anyLong(), anyInt(), anyLong());
    }

    @Test void playerCanRecoverTheSameConversationButNeverTheCaptainsCode() {
        when(teams.reserveSlot(TEAM)).thenAnswer(call -> { crew.setJoinedCount(2); return 1; });
        var joined = service.join(PLAYER, " 23abcdefgh ");
        assertFalse(joined.leader());
        assertEquals(2, joined.count());
        assertNull(joined.code());
        when(crews.currentTeam(eq(PLAYER), any())).thenReturn(TEAM);
        assertEquals(joined, service.join(PLAYER, CODE));
        assertEquals(joined, service.status(PLAYER, 0L));
        assertEquals(joined, service.status(PLAYER, TEAM));
        rejected(404, () -> service.status(PLAYER, TEAM + 1));
        rejected(409, () -> service.create(PLAYER, UUID.randomUUID()));
        verify(teams).reserveSlot(TEAM);
        verify(channels).getOrCreateTeamGroup(TEAM, PLAYER);
        verify(crews, never()).leaderCode(anyLong(), anyLong());
        verify(teams, never()).hasPaidRegistration(anyLong(), anyInt(), anyLong());
        when(channels.readTeamChannel(PLAYER, TEAM)).thenReturn(Map.of("exists", false));
        when(crews.hiddenConversation(TEAM, PLAYER)).thenReturn(CHAT);
        assertEquals(joined, service.status(PLAYER, 0L));
        verify(channels, times(1)).getOrCreateTeamGroup(TEAM, PLAYER);
    }

    @Test void noGuestNoCodeGuessingNoOtherCrewNoBlockedInviteAndNoOverbooking() {
        rejected(401, () -> service.create(null, UUID.randomUUID()));
        rejected(401, () -> service.status(999L, 0L));
        rejected(400, () -> service.create(LEADER, null));
        rejected(400, () -> service.join(PLAYER, "123456"));
        rejected(404, () -> service.join(PLAYER, "2222222222"));
        rejected(404, () -> service.status(PLAYER, TEAM));
        rejected(404, () -> service.leave(PLAYER, TEAM));
        when(crews.currentTeam(eq(PLAYER), any())).thenReturn(TEAM + 1, (Long) null);
        rejected(409, () -> service.join(PLAYER, CODE));
        var leader = new PlayTeamMember();
        leader.setMemberId(LEADER);
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(leader));
        when(channels.isBlockedBetween(PLAYER, LEADER)).thenReturn(true, false);
        rejected(404, () -> service.join(PLAYER, CODE));
        verify(teams, never()).reserveSlot(anyLong());
        rejected(409, () -> service.join(PLAYER, CODE));
        verify(teams).reserveSlot(TEAM);
        verify(teams, never()).insertPlayTeamMember(any());
        verify(channels, never()).getOrCreateTeamGroup(anyLong(), anyLong());
    }

    @Test void departureRevokesMembershipAndDelayedJoinCannotRestoreIt() {
        var row = new PlayTeamMember();
        row.setStatus(PlayTeamMember.STATUS_JOINED);
        when(teams.selectMemberRow(TEAM, PLAYER)).thenReturn(row);
        when(teams.markMemberStatus(TEAM, PLAYER, 1, 2)).thenReturn(1);
        when(teams.releaseSlot(TEAM)).thenReturn(1);
        assertEquals(Map.of("left", true), service.leave(PLAYER, TEAM));
        row.setStatus(PlayTeamMember.STATUS_QUIT);
        assertTrue(service.leave(PLAYER, TEAM).get("left"));
        rejected(404, () -> service.join(PLAYER, CODE));
        verify(channels).leaveTeamGroup(TEAM, PLAYER);
        verify(teams).releaseSlot(TEAM);
        verify(teams, never()).reserveSlot(TEAM);
        verify(channels, never()).closeTeamGroup(TEAM);
    }

    @Test void leaderDepartureClosesTheEntireConversationAndOldRequestNeverSpawnsANewTeam() {
        var row = new PlayTeamMember();
        row.setStatus(PlayTeamMember.STATUS_JOINED);
        when(teams.selectMemberRow(TEAM, LEADER)).thenReturn(row);
        when(teams.disbandTeam(TEAM, LEADER)).thenReturn(1);
        when(teams.markActiveMembersExited(TEAM)).thenReturn(2);
        assertTrue(service.leave(LEADER, TEAM).get("left"));
        verify(channels).closeTeamGroup(TEAM);
        crew.setStatus(PlayTeam.STATUS_DISBANDED);
        UUID request = UUID.randomUUID();
        when(crews.created(LEADER, request.toString())).thenReturn(TEAM);
        rejected(404, () -> service.create(LEADER, request));
        rejected(404, () -> service.join(PLAYER, CODE));
        verify(teams, never()).insertPlayTeam(any());
    }

    @Test void ordinaryTeamCommandsCannotResolveOrMutateACrewEvenWithTheLegacyColumn() {
        var ordinary = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(ordinary, "teamMapper", teams);
        var activityTeam = new PlayTeam();
        activityTeam.setOwnerType(2);
        when(teams.selectMyTeams(LEADER)).thenReturn(List.of(crew, activityTeam));
        when(teams.selectPlayTeamByInviteCode("ABCDEF")).thenReturn(crew);
        assertEquals(List.of(activityTeam), ordinary.my(LEADER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.info(TEAM, null, LEADER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.info(null, "ABCDEF", PLAYER));
        assertThrows(IPlayTeamService.TeamRejection.class, () -> ordinary.join("ABCDEF", PLAYER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.updateJoinMode(TEAM, LEADER, 2));
        assertThrows(IllegalArgumentException.class, () -> ordinary.quit(TEAM, LEADER));
        verify(teams, never()).reserveSlot(anyLong());
        crew.setOwnerType(2);
        rejected(404, () -> service.join(PLAYER, CODE));
        rejected(404, () -> service.leave(PLAYER, TEAM));
    }

    @Test void expiredCrewIsInaccessibleEvenBeforeScheduledCleanupOrWhenTheFeatureIsOff() {
        var im = new ImServiceImpl();
        var conversations = mock(ImConversationMapper.class);
        var members = mock(ImConversationMemberMapper.class);
        ReflectionTestUtils.setField(im, "conversationMapper", conversations);
        ReflectionTestUtils.setField(im, "memberMapper", members);
        ReflectionTestUtils.setField(im, "playTeamMapper", teams);
        var conversation = new ImConversation();
        conversation.setId(CHAT);
        conversation.setStatus(0);
        conversation.setType(ImConversation.TYPE_GROUP);
        conversation.setBizKey("team_" + TEAM);
        var mine = new ImConversationMember();
        mine.setDeleted(0);
        when(members.selectByConvAndMember(CHAT, PLAYER)).thenReturn(mine);
        when(conversations.selectByTypeAndBizKey(4, "team_" + TEAM)).thenReturn(conversation);
        when(conversations.selectImConversationById(CHAT)).thenReturn(conversation);
        when(teams.selectActiveMember(TEAM, PLAYER)).thenReturn(new PlayTeamMember());
        assertEquals(false, im.readTeamChannel(PLAYER, TEAM).get("exists"));
        ReflectionTestUtils.setField(im, "studioCrews", service);
        assertEquals(true, im.readTeamChannel(PLAYER, TEAM).get("exists"));
        rejected(403, () -> im.requireActiveGroupMembership(PLAYER, CHAT));
        when(crews.allowed(eq(TEAM), eq(PLAYER), any())).thenReturn(false);
        assertEquals(false, im.readTeamChannel(PLAYER, TEAM).get("exists"));
        when(crews.allowed(eq(TEAM), eq(PLAYER), any())).thenReturn(true);
        crew.setExpireTime(new Date(0));
        assertEquals(false, im.readTeamChannel(PLAYER, TEAM).get("exists"));
        assertThrows(RuntimeException.class, () -> im.getOrCreateTeamGroup(TEAM, PLAYER));
        assertThrows(RuntimeException.class, () -> im.listMessages(PLAYER, CHAT, null, 10));
        rejected(404, () -> service.join(PLAYER, CODE));
        var redis = mock(StringRedisTemplate.class);
        var room = new StudioChannelService(null, teams, channels, redis, mock(StudioReleaseRunMapper.class), null);
        rejected(404, () -> room.state(PLAYER, TEAM));
        verifyNoInteractions(redis, channels);
    }

    private static void rejected(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }
}
