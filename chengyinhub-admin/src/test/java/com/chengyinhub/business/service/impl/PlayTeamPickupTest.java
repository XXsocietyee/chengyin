package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IMemberIdentityVerificationService;
import com.chengyinhub.business.service.INotifyService;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 找队友(join_mode=3):人数上限、一人一场一队、持票、陌生人需验证、满员、开场截止,以及 1/2 两种组队方式不受影响。 */
class PlayTeamPickupTest {

    private static final Long ACTIVITY_ID = 10L;
    private static final Long TOPIC_ID = 20L;
    private static final Long TEAM_ID = 31L;
    private static final Long LEADER_ID = 7L;
    private static final Long MEMBER_ID = 8L;

    private PlayTeamMapper teamMapper;
    private ImBlockMapper blockMapper;
    private CmsActivityMapper cmsActivityMapper;
    private CmsTopicMapper cmsTopicMapper;
    private IImService imService;
    private IMemberIdentityVerificationService verification;
    private PlayTeamServiceImpl service;
    private CmsActivity activity;
    private CmsTopic topic;

    @BeforeEach
    void setUp() {
        teamMapper = mock(PlayTeamMapper.class);
        blockMapper = mock(ImBlockMapper.class);
        imService = mock(IImService.class);
        cmsActivityMapper = mock(CmsActivityMapper.class);
        cmsTopicMapper = mock(CmsTopicMapper.class);
        verification = mock(IMemberIdentityVerificationService.class);
        service = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(service, "teamMapper", teamMapper);
        ReflectionTestUtils.setField(service, "blockMapper", blockMapper);
        ReflectionTestUtils.setField(service, "imService", imService);
        ReflectionTestUtils.setField(service, "notifyService", mock(INotifyService.class));
        ReflectionTestUtils.setField(service, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(service, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(service, "cmsActivityMapper", cmsActivityMapper);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", cmsTopicMapper);
        ReflectionTestUtils.setField(service, "identityVerificationService", verification);

        activity = new CmsActivity();
        activity.setId(ACTIVITY_ID);
        activity.setTopicId(TOPIC_ID);
        activity.setDelFlag(0);
        activity.setStartDate(new Date(System.currentTimeMillis() + 3_600_000L));
        activity.setEndDate(new Date(System.currentTimeMillis() + 3 * 3_600_000L));
        when(cmsActivityMapper.selectCmsActivityById(ACTIVITY_ID)).thenReturn(activity);
        topic = new CmsTopic();
        topic.setTeamMode(1);
        topic.setTeamMaxMembers(4);
        when(cmsTopicMapper.selectCmsTopicById(TOPIC_ID)).thenReturn(topic);
        when(teamMapper.selectActiveTeamIdsInActivity(anyLong(), anyLong())).thenReturn(Collections.emptyList());
    }

    // ---------- create ----------

    @Test
    void create_defaultsToFourSeatsPickupModeAndRecruitsUntilStart() {
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(1);

        PlayTeam team = service.createPickup(LEADER_ID, ACTIVITY_ID, null, null);

        ArgumentCaptor<PlayTeam> saved = ArgumentCaptor.forClass(PlayTeam.class);
        verify(teamMapper).insertPlayTeam(saved.capture());
        assertEquals(PlayTeam.JOIN_MODE_PICKUP, saved.getValue().getJoinMode());
        assertEquals(4, saved.getValue().getMaxMembers());
        assertEquals(activity.getStartDate(), saved.getValue().getExpireTime());
        assertEquals(1, team.getJoinedCount());
        verify(teamMapper).lockMemberRow(LEADER_ID);
        verify(imService).getOrCreateTeamGroup(any(), eq(LEADER_ID));
    }

    @Test
    void create_rejectsSizesOutsideTwoToFourBeforeAnyWrite() {
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        for (int size : new int[]{0, 1, 5, 6, 99}) {
            assertThrows(IllegalArgumentException.class, () -> service.createPickup(LEADER_ID, ACTIVITY_ID, null, size));
        }
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void create_neverExceedsFiveEvenIfTopicIsMisconfigured() {
        topic.setTeamMaxMembers(9);
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(1);

        service.createPickup(LEADER_ID, ACTIVITY_ID, null, null);

        ArgumentCaptor<PlayTeam> saved = ArgumentCaptor.forClass(PlayTeam.class);
        verify(teamMapper).insertPlayTeam(saved.capture());
        assertTrue(saved.getValue().getMaxMembers() <= 4);
    }

    @Test
    void create_rejectsSecondTeamForTheSameGame() {
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(teamMapper.selectActiveTeamIdsInActivity(LEADER_ID, ACTIVITY_ID)).thenReturn(Arrays.asList(99L));

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.createPickup(LEADER_ID, ACTIVITY_ID, null, 3));

        assertEquals("ALREADY_IN_GAME_TEAM", error.getErrorCode());
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void create_requiresATicketForThisGame() {
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(0);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.createPickup(LEADER_ID, ACTIVITY_ID, null, 4));

        assertEquals("TICKET_REQUIRED", error.getErrorCode());
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void create_closesOnceTheGameHasStarted() {
        activity.setStartDate(new Date(System.currentTimeMillis() - 60_000L));
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(1);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.createPickup(LEADER_ID, ACTIVITY_ID, null, 4));

        assertEquals("RECRUIT_CLOSED", error.getErrorCode());
    }

    @Test
    void create_respectsTopicTeamsClosed() {
        topic.setTeamMode(0);
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(1);

        assertThrows(IllegalStateException.class, () -> service.createPickup(LEADER_ID, ACTIVITY_ID, null, 4));
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    // ---------- instant join ----------

    @Test
    void join_verifiedTicketHolderTakesASeatAtomically() {
        PlayTeam team = pickupTeam();
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(verification.isVerified(MEMBER_ID)).thenReturn(true);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(1);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);

        Map<String, Object> result = service.joinPickup(TEAM_ID, MEMBER_ID);

        assertEquals(TEAM_ID, result.get("teamId"));
        assertEquals(false, result.get("alreadyJoined"));
        verify(teamMapper).lockMemberRow(MEMBER_ID);
        verify(teamMapper).reserveSlot(TEAM_ID);
        verify(teamMapper).insertPlayTeamMember(any(PlayTeamMember.class));
        verify(imService).getOrCreateTeamGroup(TEAM_ID, MEMBER_ID);
    }

    @Test
    void join_unverifiedStrangerIsRejectedWithoutTakingASeat() {
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(pickupTeam());
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(verification.isVerified(MEMBER_ID)).thenReturn(false);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.joinPickup(TEAM_ID, MEMBER_ID));

        assertEquals("VERIFICATION_REQUIRED", error.getErrorCode());
        verify(teamMapper, never()).reserveSlot(anyLong());
        verify(teamMapper, never()).insertPlayTeamMember(any());
    }

    @Test
    void join_failsClosedWhenNoVerificationStoreIsWired() {
        ReflectionTestUtils.setField(service, "identityVerificationService", null);
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(pickupTeam());
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.joinPickup(TEAM_ID, MEMBER_ID));

        assertEquals("VERIFICATION_REQUIRED", error.getErrorCode());
    }

    @Test
    void join_withoutTicketIsRejected() {
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(pickupTeam());
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(0);
        when(verification.isVerified(MEMBER_ID)).thenReturn(true);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.joinPickup(TEAM_ID, MEMBER_ID));

        assertEquals("TICKET_REQUIRED", error.getErrorCode());
        verify(teamMapper, never()).reserveSlot(anyLong());
    }

    @Test
    void join_fullTeamIsDecidedByTheAtomicReservation() {
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(pickupTeam());
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(verification.isVerified(MEMBER_ID)).thenReturn(true);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(0);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.joinPickup(TEAM_ID, MEMBER_ID));

        assertEquals("TEAM_FULL", error.getErrorCode());
        verify(teamMapper, never()).insertPlayTeamMember(any());
    }

    @Test
    void join_secondTeamInTheSameGameIsRejected() {
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(pickupTeam());
        when(teamMapper.selectActiveTeamIdsInActivity(MEMBER_ID, ACTIVITY_ID)).thenReturn(Arrays.asList(77L));
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(verification.isVerified(MEMBER_ID)).thenReturn(true);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.joinPickup(TEAM_ID, MEMBER_ID));

        assertEquals("ALREADY_IN_GAME_TEAM", error.getErrorCode());
        verify(teamMapper, never()).reserveSlot(anyLong());
    }

    @Test
    void join_retryWhileAlreadyInThisTeamIsIdempotent() {
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(pickupTeam());
        when(teamMapper.selectActiveTeamIdsInActivity(MEMBER_ID, ACTIVITY_ID)).thenReturn(Arrays.asList(TEAM_ID));

        Map<String, Object> result = service.joinPickup(TEAM_ID, MEMBER_ID);

        assertEquals(true, result.get("alreadyJoined"));
        verify(teamMapper, never()).reserveSlot(anyLong());
        verify(teamMapper, never()).insertPlayTeamMember(any());
    }

    @Test
    void join_closesAtGameStart() {
        PlayTeam team = pickupTeam();
        team.setExpireTime(new Date(System.currentTimeMillis() - 1_000L));
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(verification.isVerified(MEMBER_ID)).thenReturn(true);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.joinPickup(TEAM_ID, MEMBER_ID));

        assertEquals("RECRUIT_CLOSED", error.getErrorCode());
    }

    @Test
    void join_byIdCannotReachInviteOnlyOrPublicApplyTeams() {
        for (int mode : new int[]{PlayTeam.JOIN_MODE_INVITE, PlayTeam.JOIN_MODE_PUBLIC}) {
            PlayTeam other = pickupTeam();
            other.setJoinMode(mode);
            when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(other);
            when(verification.isVerified(MEMBER_ID)).thenReturn(true);
            when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);

            IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                    () -> service.joinPickup(TEAM_ID, MEMBER_ID));
            assertEquals("队伍不存在", error.getMessage());
        }
        verify(teamMapper, never()).reserveSlot(anyLong());
    }

    // ---------- friends with the invite code ----------

    @Test
    void inviteCode_friendJoinsPickupTeamWithoutVerification() {
        PlayTeam team = pickupTeam();
        when(teamMapper.selectPlayTeamByInviteCode("ABCDEF")).thenReturn(team);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(1);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);

        service.join("ABCDEF", MEMBER_ID);

        verify(verification, never()).isVerified(anyLong());
        verify(teamMapper).insertPlayTeamMember(any(PlayTeamMember.class));
    }

    @Test
    void inviteCode_intoPickupTeamStillOneTeamPerGame() {
        when(teamMapper.selectPlayTeamByInviteCode("ABCDEF")).thenReturn(pickupTeam());
        when(teamMapper.selectActiveTeamIdsInActivity(MEMBER_ID, ACTIVITY_ID)).thenReturn(Arrays.asList(77L));

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.join("ABCDEF", MEMBER_ID));

        assertEquals("ALREADY_IN_GAME_TEAM", error.getErrorCode());
        verify(teamMapper, never()).reserveSlot(anyLong());
    }

    @Test
    void inviteCode_intoPickupTeamClosesAtGameStart() {
        PlayTeam team = pickupTeam();
        team.setExpireTime(new Date(System.currentTimeMillis() - 1_000L));
        when(teamMapper.selectPlayTeamByInviteCode("ABCDEF")).thenReturn(team);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.join("ABCDEF", MEMBER_ID));

        assertEquals("INVITE_EXPIRED", error.getErrorCode());
    }

    // ---------- existing join modes unaffected ----------

    @Test
    void inviteCode_intoInviteOnlyTeamKeepsOldPathWithoutPickupChecks() {
        PlayTeam team = pickupTeam();
        team.setJoinMode(PlayTeam.JOIN_MODE_INVITE);
        team.setExpireTime(new Date(System.currentTimeMillis() - 1_000L));
        when(teamMapper.selectPlayTeamByInviteCode("ABCDEF")).thenReturn(team);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(1);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);

        service.join("ABCDEF", MEMBER_ID);

        verify(teamMapper, never()).lockMemberRow(anyLong());
        verify(teamMapper, never()).selectActiveTeamIdsInActivity(anyLong(), anyLong());
        verify(verification, never()).isVerified(anyLong());
        verify(teamMapper).insertPlayTeamMember(any(PlayTeamMember.class));
    }

    @Test
    void genericCreateStillRejectsPickupModeAndKeepsPublicDefault() {
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, ACTIVITY_ID)).thenReturn(1);

        assertThrows(IllegalArgumentException.class, () -> service.create(LEADER_ID, 2, ACTIVITY_ID, null, 4, 3));
        service.create(LEADER_ID, 2, ACTIVITY_ID, null, 4, null);

        ArgumentCaptor<PlayTeam> saved = ArgumentCaptor.forClass(PlayTeam.class);
        verify(teamMapper).insertPlayTeam(saved.capture());
        assertEquals(PlayTeam.JOIN_MODE_PUBLIC, saved.getValue().getJoinMode());
        verify(teamMapper, never()).lockMemberRow(anyLong());
    }

    @Test
    void leaderCannotSwitchPickupTeamToAnotherMode() {
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(pickupTeam());

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.updateJoinMode(TEAM_ID, LEADER_ID, 1));

        assertEquals("PICKUP_MODE_FIXED", error.getErrorCode());
        verify(teamMapper, never()).updateJoinMode(anyLong(), anyLong(), any());
    }

    // ---------- list ----------

    @Test
    void list_withoutTicketHidesStrangersAndExplainsState() {
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(0);

        Map<String, Object> result = service.pickupList(ACTIVITY_ID, MEMBER_ID);

        assertTrue(((List<?>) result.get("teams")).isEmpty());
        @SuppressWarnings("unchecked") Map<String, Object> viewer = (Map<String, Object>) result.get("viewer");
        assertEquals(false, viewer.get("hasTicket"));
        assertEquals(false, viewer.get("canCreate"));
        verify(teamMapper, never()).selectPickupTeams(anyLong(), anyLong(), anyInt());
    }

    @Test
    @SuppressWarnings("unchecked")
    void list_showsSeatsAndVerifiedBadgesButNoMemberIdsOrInviteCodes() {
        PlayTeam team = pickupTeam();
        team.setInviteCode("SECRET");
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, ACTIVITY_ID)).thenReturn(1);
        when(verification.isVerified(MEMBER_ID)).thenReturn(false);
        when(teamMapper.selectPickupTeams(ACTIVITY_ID, MEMBER_ID, PlayTeamServiceImpl.PICKUP_LIST_LIMIT))
                .thenReturn(Arrays.asList(team));
        PlayTeamMember leader = new PlayTeamMember();
        leader.setTeamId(TEAM_ID); leader.setMemberId(LEADER_ID); leader.setRole(1);
        leader.setMemberName("小鹿"); leader.setMemberAvatar("https://img/a.png");
        when(teamMapper.selectActiveMembersOfTeams(any())).thenReturn(Arrays.asList(leader));
        when(verification.verifiedAmong(any())).thenReturn(new HashSet<>(Arrays.asList(LEADER_ID)));

        Map<String, Object> result = service.pickupList(ACTIVITY_ID, MEMBER_ID);

        List<Map<String, Object>> teams = (List<Map<String, Object>>) result.get("teams");
        assertEquals(1, teams.size());
        Map<String, Object> row = teams.get(0);
        assertEquals(3, row.get("seatsLeft"));
        assertFalse(row.containsKey("inviteCode"));
        Map<String, Object> lead = (Map<String, Object>) row.get("leader");
        assertEquals(true, lead.get("verified"));
        assertEquals(new HashSet<>(Arrays.asList("nickname", "avatar", "verified", "leader")), lead.keySet());
        assertEquals(false, row.get("canJoin"));
        assertTrue(((List<String>) row.get("joinBlockers")).contains("VERIFICATION_REQUIRED"));
        Map<String, Object> viewer = (Map<String, Object>) result.get("viewer");
        assertEquals(true, viewer.get("hasTicket"));
        assertEquals(false, viewer.get("verified"));
        assertNull(viewer.get("myTeamId"));
        assertEquals(true, viewer.get("canCreate"));
    }

    private PlayTeam pickupTeam() {
        PlayTeam team = new PlayTeam();
        team.setId(TEAM_ID);
        team.setOwnerType(2);
        team.setOwnerId(ACTIVITY_ID);
        team.setLeaderMemberId(LEADER_ID);
        team.setJoinMode(PlayTeam.JOIN_MODE_PICKUP);
        team.setStatus(PlayTeam.STATUS_RECRUITING);
        team.setJoinedCount(1);
        team.setMaxMembers(4);
        team.setExpireTime(activity.getStartDate());
        return team;
    }
}
