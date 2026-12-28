package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.PlayCrewMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.business.service.impl.PlayTeamServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 由 studio 试玩队用例移植;改为产品名、owner_type=91、12 小时、开关与 CREW_* 错误码。 */
class PlayCrewServiceTest {
    private static final long LEADER = 45, PLAYER = 56, TEAM = 300, CHAT = 404;
    private static final String CODE = "23ABCDEFGH";
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final PlayCrewMapper crews = mock(PlayCrewMapper.class);
    private final IImService channels = mock(IImService.class);
    private final ISysConfigService config = mock(ISysConfigService.class);
    private final PlayCrewService service = new PlayCrewService(crews, teams, channels, config);
    private final PlayTeam crew = new PlayTeam();

    @BeforeEach void ready() {
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn("true");
        crew.setId(TEAM);
        crew.setOwnerType(91);
        crew.setOwnerId(-LEADER);
        crew.setLeaderMemberId(LEADER);
        crew.setJoinMode(1);
        crew.setStatus(PlayTeam.STATUS_RECRUITING);
        crew.setMaxMembers(4);
        crew.setJoinedCount(1);
        crew.setExpireTime(new Date(System.currentTimeMillis() + 12 * 3600_000L));
        when(teams.selectPlayTeamByIdForUpdate(TEAM)).thenReturn(crew);
        when(teams.selectPlayTeamById(TEAM)).thenReturn(crew);
        when(teams.countActiveMembers(TEAM)).thenAnswer(call -> crew.getJoinedCount());
        when(teams.insertPlayTeamMember(any())).thenReturn(1);
        // MyBatis 查不到标量时是 null,不是 Mockito 的 0。
        when(crews.created(anyString())).thenReturn(null);
        when(crews.currentTeam(anyLong(), any())).thenReturn(null);
        when(crews.lookup(anyString())).thenReturn(null);
        when(crews.lookup(CODE)).thenReturn(TEAM);
        when(crews.leaderCode(TEAM, LEADER)).thenReturn(CODE);
        for (long member : List.of(LEADER, PLAYER)) {
            when(crews.lockActiveAccount(member)).thenReturn(member);
            when(crews.allowed(eq(TEAM), eq(member), any())).thenReturn(true);
            when(crews.conversation(TEAM, member)).thenReturn(CHAT);
            when(channels.getOrCreateTeamGroup(TEAM, member)).thenReturn(CHAT);
        }
    }

    @Test void ownerTypeIsTheOneNamedConstantAndNotTheStudioOne() {
        assertEquals(91, PlayTeam.OWNER_TYPE_CREW);
        crew.setOwnerType(90);
        assertFalse(PlayTeam.isCrew(crew));
        assertFalse(PlayCrewService.live(crew));
    }

    @Test void privateTeamIsCreatedOnceWithoutTicketAndCodeCollisionRetriesOnlyTheBinding() {
        UUID request = UUID.randomUUID();
        when(teams.insertPlayTeam(any())).thenAnswer(call -> {
            PlayTeam created = call.getArgument(0);
            created.setId(TEAM);
            crew.setExpireTime(created.getExpireTime());
            return 1;
        });
        String key = PlayCrewService.createKey(LEADER, request);
        assertTrue(key.matches("[0-9a-f]{64}"));
        assertNotEquals(key, PlayCrewService.createKey(PLAYER, request), "键里带成员 id");
        when(crews.bind(eq(TEAM), eq(LEADER), eq(key), anyString()))
                .thenThrow(new DuplicateKeyException("collision")).thenReturn(1);
        var view = service.create(LEADER, request);
        assertTrue(view.leader());
        assertEquals(CODE, view.code());
        assertEquals(CHAT, view.conversationId());
        assertEquals(1, view.count());
        assertTrue(view.expiresAt() > System.currentTimeMillis() + 12 * 3600_000L - 120_000);
        assertTrue(view.expiresAt() <= System.currentTimeMillis() + 12 * 3600_000L);
        when(crews.created(key)).thenReturn(TEAM);
        assertEquals(view, service.create(LEADER, request));
        var created = ArgumentCaptor.forClass(PlayTeam.class);
        verify(teams).insertPlayTeam(created.capture());
        assertEquals(-LEADER, created.getValue().getOwnerId());
        assertEquals("一起玩的队伍", created.getValue().getTitle());
        assertTrue(PlayCrewService.live(created.getValue()));
        assertNotEquals(CODE, created.getValue().getInviteCode());
        verify(crews, times(2)).bind(eq(TEAM), eq(LEADER), eq(key), matches("[2-9A-HJ-NP-Z]{10}"));
        verify(teams).insertPlayTeamMember(argThat(row -> row.getRole() == 1
                && row.getStatus() == 1 && row.getTeamId() == TEAM && row.getMemberId() == LEADER));
        verify(channels).getOrCreateTeamGroup(TEAM, LEADER);
        verify(teams, never()).hasPaidRegistration(anyLong(), anyInt(), anyLong());
    }

    @Test void playerCanRecoverTheSameConversationButNeverTheLeadersCode() {
        when(teams.reserveSlot(TEAM)).thenAnswer(call -> { crew.setJoinedCount(2); return 1; });
        var joined = service.join(PLAYER, " 23abcdefgh ");
        assertFalse(joined.leader());
        assertEquals(2, joined.count());
        assertNull(joined.code());
        when(crews.currentTeam(eq(PLAYER), any())).thenReturn(TEAM);
        assertEquals(joined, service.join(PLAYER, CODE));
        assertEquals(joined, service.status(PLAYER, 0L));
        assertEquals(joined, service.status(PLAYER, TEAM));
        rejected(404, PlayCrewService.GONE, () -> service.status(PLAYER, TEAM + 1));
        rejected(409, PlayCrewService.ALREADY_IN, () -> service.create(PLAYER, UUID.randomUUID()));
        verify(teams).reserveSlot(TEAM);
        verify(channels).getOrCreateTeamGroup(TEAM, PLAYER);
        verify(crews, never()).leaderCode(anyLong(), anyLong());
        verify(teams, never()).hasPaidRegistration(anyLong(), anyInt(), anyLong());
    }

    @Test void noGuestNoCodeGuessingNoOtherCrewNoBlockedInviteAndNoOverbooking() {
        rejected(401, null, () -> service.create(null, UUID.randomUUID()));
        rejected(401, null, () -> service.status(999L, 0L));
        rejected(400, PlayCrewService.BAD_REQUEST, () -> service.create(LEADER, null));
        rejected(400, PlayCrewService.BAD_REQUEST, () -> service.join(PLAYER, "123456"));
        rejected(400, PlayCrewService.BAD_REQUEST, () -> service.status(PLAYER, -1L));
        rejected(400, PlayCrewService.BAD_REQUEST, () -> service.leave(PLAYER, null));
        ServiceException unknown = rejected(404, PlayCrewService.GONE, () -> service.join(PLAYER, "2222222222"));
        rejected(404, PlayCrewService.GONE, () -> service.status(PLAYER, TEAM));
        rejected(404, PlayCrewService.GONE, () -> service.leave(PLAYER, TEAM));
        when(crews.currentTeam(eq(PLAYER), any())).thenReturn(TEAM + 1, (Long) null);
        rejected(409, PlayCrewService.ALREADY_IN, () -> service.join(PLAYER, CODE));
        var leader = new PlayTeamMember();
        leader.setMemberId(LEADER);
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(leader));
        when(channels.isBlockedBetween(PLAYER, LEADER)).thenReturn(true, false);
        ServiceException blocked = rejected(404, PlayCrewService.GONE, () -> service.join(PLAYER, CODE));
        assertEquals(unknown.getMessage(), blocked.getMessage(), "拉黑与不存在同一句话");
        verify(teams, never()).reserveSlot(anyLong());
        rejected(409, PlayCrewService.FULL, () -> service.join(PLAYER, CODE));
        verify(teams).reserveSlot(TEAM);
        verify(teams, never()).insertPlayTeamMember(any());
        verify(channels, never()).getOrCreateTeamGroup(anyLong(), anyLong());
    }

    @Test void switchOffRefusesCreateAndJoinOnlyAndPlayerTextsAvoidStudioWords() {
        for (String off : new String[]{null, "", "false", "0", "yes"}) {
            when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn(off);
            assertFalse(service.enabled());
            rejected(404, PlayCrewService.OFF, () -> service.create(LEADER, UUID.randomUUID()));
            rejected(404, PlayCrewService.OFF, () -> service.join(PLAYER, CODE));
        }
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenThrow(new IllegalStateException("redis down"));
        assertFalse(service.enabled());
        when(crews.currentTeam(eq(LEADER), any())).thenReturn(TEAM);
        assertEquals(TEAM, service.status(LEADER, 0L).teamId());
        verify(teams, never()).insertPlayTeam(any());
        for (ServiceException text : List.of(
                assertThrows(ServiceException.class, () -> service.join(PLAYER, CODE)),
                assertThrows(ServiceException.class, () -> service.status(PLAYER, TEAM + 1)))) {
            assertFalse(text.getMessage().matches(".*(试玩|工作室|studio).*"), text.getMessage());
        }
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
        rejected(404, PlayCrewService.GONE, () -> service.join(PLAYER, CODE));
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
        when(crews.created(PlayCrewService.createKey(LEADER, request))).thenReturn(TEAM);
        rejected(404, PlayCrewService.GONE, () -> service.create(LEADER, request));
        rejected(404, PlayCrewService.GONE, () -> service.join(PLAYER, CODE));
        verify(teams, never()).insertPlayTeam(any());
    }

    @Test void ordinaryTeamCommandsCannotResolveOrMutateACrewEvenWithTheLegacyColumn() {
        var ordinary = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(ordinary, "teamMapper", teams);
        var activityTeam = new com.chengyinhub.business.domain.vo.PlayTeamMyVO();
        activityTeam.setOwnerType(2);
        var crewCard = new com.chengyinhub.business.domain.vo.PlayTeamMyVO();
        crewCard.setId(crew.getId());
        crewCard.setOwnerType(crew.getOwnerType());
        when(teams.selectMyTeamCards(LEADER)).thenReturn(List.of(crewCard, activityTeam));
        when(teams.selectPlayTeamByInviteCode("ABCDEF")).thenReturn(crew);
        assertEquals(List.of(activityTeam), ordinary.my(LEADER));
        when(teams.selectMyTeamCards(PLAYER)).thenReturn(List.of(activityTeam));
        assertEquals(List.of(activityTeam), ordinary.my(PLAYER), "没有一起玩的队伍时照常返回活动队伍");
        assertThrows(IllegalArgumentException.class, () -> ordinary.info(TEAM, null, LEADER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.info(null, "ABCDEF", PLAYER));
        assertThrows(IPlayTeamService.TeamRejection.class, () -> ordinary.join("ABCDEF", PLAYER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.updateJoinMode(TEAM, LEADER, 2));
        assertThrows(IllegalArgumentException.class, () -> ordinary.quit(TEAM, LEADER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.inviteQrcode(TEAM, LEADER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.rotateInviteCode(TEAM, LEADER));
        assertThrows(IllegalArgumentException.class, () -> ordinary.applications(TEAM, LEADER));
        verify(teams, never()).reserveSlot(anyLong());
        verify(teams, never()).updateJoinMode(anyLong(), anyLong(), anyInt());
        verify(teams, never()).rotateInviteCode(anyLong(), anyLong(), anyString());
        crew.setOwnerType(2);
        rejected(404, PlayCrewService.GONE, () -> service.join(PLAYER, CODE));
        rejected(404, PlayCrewService.GONE, () -> service.leave(PLAYER, TEAM));
    }

    @Test void expiredOrDepartedCrewChatIsClosedAndJoiningNeverUnhidesOtherMembers() {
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
        when(members.selectByConvAndMember(eq(CHAT), anyLong())).thenReturn(mine);
        when(conversations.selectByTypeAndBizKey(4, "team_" + TEAM)).thenReturn(conversation);
        when(conversations.selectImConversationById(CHAT)).thenReturn(conversation);
        when(teams.selectActiveMember(eq(TEAM), anyLong())).thenReturn(new PlayTeamMember());
        // 没装配 PlayCrewService 时一起玩的队伍群一律关(fail-closed)
        assertThrows(RuntimeException.class, () -> im.getOrCreateTeamGroup(TEAM, PLAYER));
        ReflectionTestUtils.setField(im, "playCrews", service);
        var leader = new PlayTeamMember();
        leader.setMemberId(LEADER);
        leader.setRole(1);
        var player = new PlayTeamMember();
        player.setMemberId(PLAYER);
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(leader, player));
        var hidden = new ImConversationMember();
        hidden.setDeleted(1);
        when(members.selectByConvAndMember(CHAT, LEADER)).thenReturn(hidden);
        assertEquals(CHAT, im.getOrCreateTeamGroup(TEAM, PLAYER));
        verify(members, never()).addUnread(CHAT, LEADER, 0);
        // 不支持投票
        when(members.selectByConvAndMember(CHAT, PLAYER)).thenReturn(mine);
        rejected(403, null, () -> im.requireActiveGroupMembership(PLAYER, CHAT));
        // 本人不再是有效成员 / 到期:读写都关
        when(crews.allowed(eq(TEAM), eq(PLAYER), any())).thenReturn(false);
        assertThrows(RuntimeException.class, () -> im.listMessages(PLAYER, CHAT, null, 10));
        assertThrows(RuntimeException.class, () -> im.getOrCreateTeamGroup(TEAM, PLAYER));
        when(crews.allowed(eq(TEAM), eq(PLAYER), any())).thenReturn(true);
        crew.setExpireTime(new Date(0));
        assertThrows(RuntimeException.class, () -> im.listMessages(PLAYER, CHAT, null, 10));
        rejected(404, PlayCrewService.GONE, () -> service.join(PLAYER, CODE));
    }

    @Test void eventTeamChatIsUnchangedByTheCrewGate() {
        var im = new ImServiceImpl();
        var conversations = mock(ImConversationMapper.class);
        var members = mock(ImConversationMemberMapper.class);
        ReflectionTestUtils.setField(im, "conversationMapper", conversations);
        ReflectionTestUtils.setField(im, "memberMapper", members);
        ReflectionTestUtils.setField(im, "playTeamMapper", teams);
        crew.setOwnerType(2);
        crew.setOwnerId(9L);
        var conversation = new ImConversation();
        conversation.setId(CHAT);
        conversation.setStatus(0);
        conversation.setType(ImConversation.TYPE_GROUP);
        conversation.setBizKey("team_" + TEAM);
        when(conversations.selectByTypeAndBizKey(4, "team_" + TEAM)).thenReturn(conversation);
        when(teams.selectActiveMember(TEAM, PLAYER)).thenReturn(new PlayTeamMember());
        var leader = new PlayTeamMember();
        leader.setMemberId(LEADER);
        leader.setRole(1);
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(leader));
        var hidden = new ImConversationMember();
        hidden.setDeleted(1);
        when(members.selectByConvAndMember(CHAT, LEADER)).thenReturn(hidden);
        assertEquals(CHAT, im.getOrCreateTeamGroup(TEAM, PLAYER));
        verify(members).addUnread(CHAT, LEADER, 0);
        verifyNoInteractions(crews);
    }

    private static ServiceException rejected(int code, String errorCode, Executable action) {
        ServiceException failure = assertThrows(ServiceException.class, action);
        assertEquals(code, failure.getCode());
        if (errorCode != null) assertEquals(errorCode, failure.getDetailMessage());
        return failure;
    }
}
