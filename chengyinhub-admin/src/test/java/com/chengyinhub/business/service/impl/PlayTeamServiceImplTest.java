package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.PlayTeamMyVO;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.INotifyService;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.support.ActivityPlayEntitlement;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PlayTeamServiceImplTest {

    private static final Long TEAM_ID = 31L;
    private static final Long LEADER_ID = 7L;
    private static final Long MEMBER_ID = 8L;
    private static final java.util.Set<String> PREVIEW_TOP_KEYS = new HashSet<>(Arrays.asList(
            "team", "members", "joined", "leader", "seats", "invite", "viewer"));
    private static final java.util.Set<String> MEMBER_TOP_KEYS = new HashSet<>(Arrays.asList(
            "team", "members", "joined", "leader", "seats", "invite", "viewer", "session", "topic"));
    private static final java.util.Set<String> SESSION_KEYS = new HashSet<>(Arrays.asList(
            "activityId", "name", "startDate", "placeName"));

    private PlayTeamMapper teamMapper;
    private ImBlockMapper blockMapper;
    private CmsActivityMapper cmsActivityMapper;
    private CmsTopicMapper cmsTopicMapper;
    private IImService imService;
    private INotifyService notifyService;
    private IUmsMemberService umsMemberService;
    private IWxContentSecurityService wxContentSecurityService;
    private PlayTeamServiceImpl service;

    @BeforeEach
    void setUp() {
        teamMapper = mock(PlayTeamMapper.class);
        blockMapper = mock(ImBlockMapper.class);
        imService = mock(IImService.class);
        notifyService = mock(INotifyService.class);
        service = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(service, "teamMapper", teamMapper);
        ReflectionTestUtils.setField(service, "blockMapper", blockMapper);
        ReflectionTestUtils.setField(service, "imService", imService);
        ReflectionTestUtils.setField(service, "notifyService", notifyService);
        umsMemberService = mock(IUmsMemberService.class);
        wxContentSecurityService = mock(IWxContentSecurityService.class);
        ReflectionTestUtils.setField(service, "umsMemberService", umsMemberService);
        ReflectionTestUtils.setField(service, "wxContentSecurityService", wxContentSecurityService);
        cmsActivityMapper = mock(CmsActivityMapper.class);
        cmsTopicMapper = mock(CmsTopicMapper.class);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", cmsActivityMapper);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", cmsTopicMapper);
    }

    @Test
    void create_rejectsOverlongTitleBeforeWritingTeam() {
        String title = new String(new char[61]).replace('\0', '队');

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.create(LEADER_ID, 1, 9L, title, 4));

        assertEquals("队伍名称最多 60 个字", error.getMessage());
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void create_rejectsUnsafeRecruitCopyBeforeWritingTeam() {
        UmsMember member = new UmsMember();
        member.setWxOpenId("openid-7");
        when(umsMemberService.selectUmsMemberById(LEADER_ID)).thenReturn(member);
        when(wxContentSecurityService.checkText("周末夜行，等你加入", "openid-7"))
                .thenReturn("内容安全校验未通过");

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.create(LEADER_ID, 2, 9L, "周末夜行，等你加入", 4));

        assertEquals("内容安全校验未通过", error.getMessage());
        verify(wxContentSecurityService).checkText("周末夜行，等你加入", "openid-7");
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void infoExposesOnlyMemberIdRoleNicknameAndAvatar() {
        PlayTeam team = recruitingTeam();
        PlayTeamMember member = member(MEMBER_ID, 0);
        member.setMemberName("夜行者");
        member.setMemberAvatar("https://img/avatar.png");
        member.setApplyMessage("不应下发的内部字段");
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member));

        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        Map<String, Object> result = service.info(TEAM_ID, null, LEADER_ID);
        List<Map<String, Object>> visible = (List<Map<String, Object>>) result.get("members");

        assertEquals(1, visible.size());
        assertEquals(new HashSet<>(Arrays.asList("memberId", "role", "memberName", "memberAvatar")),
                visible.get(0).keySet());
        assertEquals("夜行者", visible.get(0).get("memberName"));
        assertEquals("https://img/avatar.png", visible.get(0).get("memberAvatar"));
    }

    @Test
    void infoByEnumerableIdRejectsViewerOutsideTheTeam() {
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(recruitingTeam());
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(null);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.info(TEAM_ID, null, MEMBER_ID));

        assertEquals("无权查看该队伍", error.getMessage());
        verify(teamMapper, never()).selectActiveMembers(TEAM_ID);
    }

    @Test
    void infoByInviteCodeAllowsAnonymousPreview() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);

        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));

        Map<String, Object> result = service.info(null, "secure-invite", 0L);

        assertInvitePreviewOnly(result);
        assertEquals(false, result.get("joined"));
        verify(teamMapper).selectActiveMembers(TEAM_ID);
    }

    // 第十一轮 g2,j4 F10:另一场次的玩家拿到转发的邀请码,和游客看到的一样少。
    @Test
    void infoByInviteCodeForOtherSessionPlayerReturnsPreviewOnly() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(null);
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));

        Map<String, Object> result = service.info(null, "secure-invite", MEMBER_ID);

        assertInvitePreviewOnly(result);
        assertEquals(false, result.get("joined"));
        assertEquals(false, result.get("leader"));
    }

    @Test
    void infoByInviteCodeForMemberKeepsFullTeam() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));

        Map<String, Object> result = service.info(null, "secure-invite", LEADER_ID);

        assertEquals(team, result.get("team"));
        assertEquals(true, result.get("joined"));
        List<Map<String, Object>> visible = (List<Map<String, Object>>) result.get("members");
        assertEquals(LEADER_ID, visible.get(0).get("memberId"));
    }

    @SuppressWarnings("unchecked")
    private static void assertInvitePreviewOnly(Map<String, Object> result) {
        Map<String, Object> team = (Map<String, Object>) result.get("team");
        // 1224:邀请预览只多场次 id(没票的人靠它去买票),其余仍不回。
        assertEquals(new HashSet<>(Arrays.asList("id", "title", "status", "joinMode", "joinedCount", "maxMembers",
                "activityId")), team.keySet());
        assertEquals(PREVIEW_TOP_KEYS, result.keySet());
        List<Map<String, Object>> visible = (List<Map<String, Object>>) result.get("members");
        for (Map<String, Object> row : visible) {
            assertEquals(new HashSet<>(Arrays.asList("role", "memberName", "memberAvatar")), row.keySet());
        }
    }

    // ---- 1224:场次摘要 session 与邀请预览 activityId ----

    private PlayTeam sessionTeam() {
        PlayTeam team = recruitingTeam();
        team.setOwnerType(2);
        team.setOwnerId(9L);
        team.setInviteCode("session-invite");
        return team;
    }

    private static CmsActivity sessionActivity() {
        CmsActivity activity = new CmsActivity();
        activity.setId(9L);
        activity.setName("夜游老城");
        activity.setStartDate(new Date(1767225600000L));
        activity.setAddressName("钟楼广场");
        activity.setAddress("不应下发的完整地址");
        activity.setLongitude("108.94");
        activity.setLatitude("34.26");
        activity.setDelFlag(0);
        return activity;
    }

    @SuppressWarnings("unchecked")
    private static void assertSessionOfActivity9(Map<String, Object> result) {
        assertEquals(MEMBER_TOP_KEYS, result.keySet());
        com.chengyinhub.business.domain.vo.PlayTeamSessionVO session =
                (com.chengyinhub.business.domain.vo.PlayTeamSessionVO) result.get("session");
        assertNotNull(session);
        assertEquals(9L, session.getActivityId());
        assertEquals("夜游老城", session.getName());
        assertEquals(new Date(1767225600000L), session.getStartDate());
        assertEquals("钟楼广场", session.getPlaceName());
        Map<String, Object> json = new com.fasterxml.jackson.databind.ObjectMapper().convertValue(session, Map.class);
        assertEquals(SESSION_KEYS, json.keySet());
        // 完整地址、坐标、价格不进 session 的序列化结果
        String wire;
        try {
            wire = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(session);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new AssertionError(e);
        }
        for (String leaked : Arrays.asList("不应下发的完整地址", "108.94", "34.26", "address\"", "longitude", "latitude", "minAmout", "price")) {
            assertTrue(!wire.contains(leaked), "session 不得带出 " + leaked);
        }
    }

    @Test
    void infoForLeaderAddsSessionSummary() {
        PlayTeam team = sessionTeam();
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(sessionActivity());

        Map<String, Object> result = service.info(TEAM_ID, null, LEADER_ID);

        assertSessionOfActivity9(result);
        assertEquals(team, result.get("team"));
        assertEquals(true, result.get("leader"));
    }

    @Test
    void infoForOrdinaryMemberAddsSessionSummary() {
        PlayTeam team = sessionTeam();
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(member(MEMBER_ID, 0));
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1), member(MEMBER_ID, 0)));
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(sessionActivity());

        Map<String, Object> result = service.info(TEAM_ID, null, MEMBER_ID);

        assertSessionOfActivity9(result);
        assertEquals(team, result.get("team"));
        assertEquals(false, result.get("leader"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void inviteePreviewCarriesActivityIdButNoSession() {
        when(teamMapper.selectPlayTeamByInviteCode("session-invite")).thenReturn(sessionTeam());
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(null);
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(sessionActivity());

        Map<String, Object> result = service.info(null, "session-invite", MEMBER_ID);

        assertInvitePreviewOnly(result);
        assertEquals(false, result.containsKey("session"));
        assertEquals(9L, ((Map<String, Object>) result.get("team")).get("activityId"));
        verify(cmsActivityMapper, never()).selectCmsActivityById(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void nonSessionOwnerTypeGivesNullActivityIdAndNullSession() {
        PlayTeam team = sessionTeam();
        team.setOwnerType(1);
        when(teamMapper.selectPlayTeamByInviteCode("session-invite")).thenReturn(team);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));

        Map<String, Object> preview = service.info(null, "session-invite", 0L);
        assertInvitePreviewOnly(preview);
        Map<String, Object> previewTeam = (Map<String, Object>) preview.get("team");
        assertTrue(previewTeam.containsKey("activityId"));
        assertEquals(null, previewTeam.get("activityId"));

        Map<String, Object> mine = service.info(TEAM_ID, null, LEADER_ID);
        assertEquals(MEMBER_TOP_KEYS, mine.keySet());
        assertEquals(null, mine.get("session"));
        verify(cmsActivityMapper, never()).selectCmsActivityById(any());
    }

    @Test
    void crewTeamStaysRefusedBeforeAnySessionRead() {
        PlayTeam crew = sessionTeam();
        crew.setOwnerType(PlayTeam.OWNER_TYPE_CREW);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(crew);
        when(teamMapper.selectPlayTeamByInviteCode("session-invite")).thenReturn(crew);

        assertEquals("队伍不存在", assertThrows(IllegalArgumentException.class,
                () -> service.info(TEAM_ID, null, LEADER_ID)).getMessage());
        assertEquals("邀请已失效", assertThrows(IllegalArgumentException.class,
                () -> service.info(null, "session-invite", 0L)).getMessage());
        verify(cmsActivityMapper, never()).selectCmsActivityById(any());
    }

    @Test
    void missingOrDeletedSessionGivesNullSessionAndKeepsTheRest() {
        PlayTeam team = sessionTeam();
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));

        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(null);
        Map<String, Object> missing = service.info(TEAM_ID, null, LEADER_ID);
        assertEquals(MEMBER_TOP_KEYS, missing.keySet());
        assertEquals(null, missing.get("session"));
        assertEquals(team, missing.get("team"));

        CmsActivity deleted = sessionActivity();
        deleted.setDelFlag(2);
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(deleted);
        Map<String, Object> gone = service.info(TEAM_ID, null, LEADER_ID);
        assertEquals(MEMBER_TOP_KEYS, gone.keySet());
        assertEquals(null, gone.get("session"));
    }

    @Test
    void failingSessionReadGivesNullSessionAndKeepsTheRest() {
        PlayTeam team = sessionTeam();
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(Arrays.asList(member(LEADER_ID, 1)));
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenThrow(new IllegalStateException("db down"));

        Map<String, Object> result = service.info(TEAM_ID, null, LEADER_ID);

        assertEquals(MEMBER_TOP_KEYS, result.keySet());
        assertEquals(null, result.get("session"));
        assertEquals(team, result.get("team"));
        assertEquals(true, result.get("joined"));
        assertNotNull(result.get("seats"));
    }

    @Test
    void sessionStartDateSerialisesLikeNearbyStartDate() throws Exception {
        // 用生产的 Jackson 时区定制(ApplicationConfig)造 ObjectMapper,两边同一时刻必须是同一串。
        org.springframework.http.converter.json.Jackson2ObjectMapperBuilder builder =
                new org.springframework.http.converter.json.Jackson2ObjectMapperBuilder();
        new com.chengyinhub.framework.config.ApplicationConfig().jacksonObjectMapperCustomization().customize(builder);
        com.fasterxml.jackson.databind.ObjectMapper json = builder.build();
        Date start = new Date(1767225600000L); // 2026-01-01T00:00:00Z
        com.chengyinhub.business.domain.vo.PlayTeamSessionVO session = new com.chengyinhub.business.domain.vo.PlayTeamSessionVO();
        session.setActivityId(9L);
        session.setStartDate(start);
        com.chengyinhub.business.domain.vo.PlayTeamNearbyVO nearby = new com.chengyinhub.business.domain.vo.PlayTeamNearbyVO();
        nearby.setStartDate(start);

        String sessionStart = json.readTree(json.writeValueAsString(session)).get("startDate").asText();
        String nearbyStart = json.readTree(json.writeValueAsString(nearby)).get("startDate").asText();

        assertEquals("2026-01-01 08:00:00", sessionStart);
        assertEquals(nearbyStart, sessionStart);
        assertEquals("{\"activityId\":9,\"name\":null,\"startDate\":\"2026-01-01 08:00:00\",\"placeName\":null}",
                json.writeValueAsString(session));
    }

    @Test
    void endedTeamInviteCodeCannotExposeFormerMemberRoster() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("ended-invite");
        team.setStatus(PlayTeam.STATUS_ENDED);
        when(teamMapper.selectPlayTeamByInviteCode("ended-invite")).thenReturn(team);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.info(null, "ended-invite", 0L));

        assertEquals("邀请已失效", error.getMessage());
        verify(teamMapper, never()).selectActiveMembers(TEAM_ID);
    }

    @Test
    void infoByInviteCodeKeepsWorkingAfterActivityStarted() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("started-invite");
        team.setExpireTime(new Date(System.currentTimeMillis() - 1_000));
        when(teamMapper.selectPlayTeamByInviteCode("started-invite")).thenReturn(team);
        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(java.util.Collections.emptyList());

        Map<String, Object> result = service.info(null, "started-invite", 0L);

        assertInvitePreviewOnly(result);
        verify(teamMapper).selectActiveMembers(TEAM_ID);
    }

    @Test
    void create_afterActivityStartedStillLetsPlayersRebuildTheTeam() {
        CmsActivity activity = activity(19L);
        activity.setStartDate(new Date(System.currentTimeMillis() - 60_000));
        activity.setEndDate(new Date(System.currentTimeMillis() + 3_600_000));
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity);
        when(cmsTopicMapper.selectCmsTopicById(19L)).thenReturn(topic(1, 4));
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, 9L)).thenReturn(1);
        org.mockito.Mockito.doAnswer(invocation -> {
            PlayTeam team = invocation.getArgument(0);
            team.setId(TEAM_ID);
            return 1;
        }).when(teamMapper).insertPlayTeam(any());

        PlayTeam created = service.create(LEADER_ID, 2, 9L, null, 4);

        assertNotNull(created.getInviteCode());
        verify(teamMapper).insertPlayTeam(created);
        verify(teamMapper).insertPlayTeamMember(any());
    }

    /** r17 L23 / c7-P2-10:建队超时后重试,复用本人在本场次招募中的队伍,不再多建一支公开队和群。 */
    @Test
    void create_retryReturnsLeadersRecruitingTeamWithoutSecondInsert() {
        CmsActivity activity = activity(19L);
        activity.setStartDate(new Date(System.currentTimeMillis() + 3_600_000));
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity);
        when(cmsTopicMapper.selectCmsTopicById(19L)).thenReturn(topic(1, 4));
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, 9L)).thenReturn(1);
        PlayTeam existing = new PlayTeam();
        existing.setId(TEAM_ID);
        existing.setStatus(PlayTeam.STATUS_RECRUITING);
        when(teamMapper.selectRecruitingByLeader(LEADER_ID, 2, 9L)).thenReturn(existing);

        assertEquals(existing, service.create(LEADER_ID, 2, 9L, null, 4));

        verify(teamMapper, org.mockito.Mockito.never()).insertPlayTeam(any());
        verify(teamMapper, org.mockito.Mockito.never()).insertPlayTeamMember(any());
        org.mockito.Mockito.verifyNoInteractions(imService);
    }

    @Test
    void join_afterActivityStartedStillAcceptsTheInviteCode() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        team.setOwnerType(2);
        team.setOwnerId(9L);
        team.setExpireTime(new Date(System.currentTimeMillis() - 60_000));
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(blockMapper.existsBetween(LEADER_ID, MEMBER_ID)).thenReturn(0);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, 9L)).thenReturn(1);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(1);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);

        service.join("secure-invite", MEMBER_ID);

        verify(teamMapper).insertPlayTeamMember(any());
    }

    @Test
    void apply_afterActivityStartedKeepsAPendingDeadlineTheLeaderCanStillApprove() {
        PlayTeam team = recruitingTeam();
        team.setJoinMode(2);
        team.setOwnerType(2);
        team.setOwnerId(9L);
        Date endDate = new Date(System.currentTimeMillis() + 3_600_000);
        CmsActivity activity = activity(19L);
        activity.setStartDate(new Date(System.currentTimeMillis() - 60_000));
        activity.setEndDate(endDate);
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(null);
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, 9L)).thenReturn(1);

        Date expireAt = service.apply(TEAM_ID, MEMBER_ID, null);

        assertTrue(expireAt.after(new Date()), "开场后的申请不能被立即作废: " + expireAt);
        assertEquals(endDate, expireAt);
        verify(teamMapper).insertPlayTeamMember(any());
    }

    @Test
    void create_rejectsNonActivityOwner() {
        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.create(LEADER_ID, 1, 9L, null, 4));

        assertEquals("组队仅支持活动场次", error.getMessage());
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void create_rejectsTopicWithoutTeamMode() {
        CmsActivity activity = activity(19L);
        CmsTopic topic = topic(0, 4);
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity);
        when(cmsTopicMapper.selectCmsTopicById(19L)).thenReturn(topic);

        IllegalStateException error = assertThrows(IllegalStateException.class,
                () -> service.create(LEADER_ID, 2, 9L, null, 4));

        assertEquals("该主题未开放组队", error.getMessage());
        verify(teamMapper, never()).hasPaidRegistration(any(), any(), any());
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void create_rejectsRequestedMembersAboveTopicLimit() {
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity(19L));
        when(cmsTopicMapper.selectCmsTopicById(19L)).thenReturn(topic(1, 3));
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, 9L)).thenReturn(1);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.create(LEADER_ID, 2, 9L, null, 4));

        assertEquals("队伍人数须为 2–3 人", error.getMessage());
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void create_rejectsMemberWithoutPaidActivityRegistration() {
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity(19L));
        when(cmsTopicMapper.selectCmsTopicById(19L)).thenReturn(topic(2, 4));
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, 9L)).thenReturn(0);

        IllegalStateException error = assertThrows(IllegalStateException.class,
                () -> service.create(LEADER_ID, 2, 9L, null, 3));

        assertEquals("报名成功后才能建队", error.getMessage());
        verify(teamMapper, never()).insertPlayTeam(any());
    }

    @Test
    void createGeneratesUnguessableInviteCodeBeforePersistence() {
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity(19L));
        when(cmsTopicMapper.selectCmsTopicById(19L)).thenReturn(topic(1, 4));
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, 9L)).thenReturn(1);
        org.mockito.Mockito.doAnswer(invocation -> {
            PlayTeam team = invocation.getArgument(0);
            team.setId(TEAM_ID);
            return 1;
        }).when(teamMapper).insertPlayTeam(any());

        PlayTeam created = service.create(LEADER_ID, 2, 9L, null, 4);

        assertNotNull(created.getInviteCode());
        assertTrue(created.getInviteCode().matches("[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}"), created.getInviteCode());
        verify(teamMapper).insertPlayTeam(created);
    }

    @Test
    void create_defaultsToPublicTeamSoNewTeamsCanAppearOnTheMap() {
        when(cmsActivityMapper.selectCmsActivityById(9L)).thenReturn(activity(19L));
        when(cmsTopicMapper.selectCmsTopicById(19L)).thenReturn(topic(1, 4));
        when(teamMapper.hasPaidRegistration(LEADER_ID, 2, 9L)).thenReturn(1);
        org.mockito.Mockito.doAnswer(invocation -> {
            PlayTeam team = invocation.getArgument(0);
            team.setId(TEAM_ID);
            return 1;
        }).when(teamMapper).insertPlayTeam(any());

        PlayTeam created = service.create(LEADER_ID, 2, 9L, null, 4);

        assertEquals(2, created.getJoinMode(), "P 方案:不传 joinMode 的新队伍默认公开(地图可见)");
    }

    @Test
    void updateJoinMode_onlyTheLeaderCanSwitchAndOnlyToAKnownMode() {
        PlayTeam team = recruitingTeam();
        team.setJoinMode(2);
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.updateJoinMode(TEAM_ID, LEADER_ID, 1)).thenReturn(1);

        assertEquals(1, service.updateJoinMode(TEAM_ID, LEADER_ID, 1));
        verify(teamMapper).updateJoinMode(TEAM_ID, LEADER_ID, 1);

        // 幂等:已是该模式时不重复写。
        org.mockito.Mockito.clearInvocations(teamMapper);
        team.setJoinMode(1);
        assertEquals(1, service.updateJoinMode(TEAM_ID, LEADER_ID, 1));
        verify(teamMapper, never()).updateJoinMode(TEAM_ID, LEADER_ID, 1);

        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(recruitingTeam());
        IllegalStateException notLeader = assertThrows(IllegalStateException.class,
                () -> service.updateJoinMode(TEAM_ID, MEMBER_ID, 1));
        assertEquals("只有队长可以操作", notLeader.getMessage());

        IllegalArgumentException badMode = assertThrows(IllegalArgumentException.class,
                () -> service.updateJoinMode(TEAM_ID, LEADER_ID, 3));
        assertEquals("组队方式有误", badMode.getMessage());
        verify(teamMapper, never()).updateJoinMode(TEAM_ID, LEADER_ID, 3);
    }

    private CmsActivity activity(Long topicId) {
        CmsActivity activity = new CmsActivity();
        activity.setTopicId(topicId);
        activity.setStartDate(new Date(System.currentTimeMillis() + 60_000));
        return activity;
    }

    private CmsTopic topic(int teamMode, int teamMaxMembers) {
        CmsTopic topic = new CmsTopic();
        topic.setTeamMode(teamMode);
        topic.setTeamMaxMembers(teamMaxMembers);
        return topic;
    }

    private PlayTeam recruitingTeam() {
        PlayTeam team = new PlayTeam();
        team.setId(TEAM_ID);
        team.setLeaderMemberId(LEADER_ID);
        team.setStatus(PlayTeam.STATUS_RECRUITING);
        team.setJoinedCount(1);
        team.setMaxMembers(4);
        return team;
    }

    @Test
    void applyToAnInviteOnlyTeamIsIndistinguishableFromAMissingTeam() {
        PlayTeam inviteOnly = recruitingTeam();
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(inviteOnly);
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(null);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> service.apply(TEAM_ID, MEMBER_ID, null));

        assertEquals("队伍不存在", error.getMessage(), "错误口径不得用来探测私密队伍是否存在");
        verify(teamMapper, never()).insertPlayTeamMember(any());
    }

    @Test
    void join_claimedSeatEntitlementAdmitsWithoutOwnPaidRegistration() {
        ActivityPlayEntitlement entitlement = mock(ActivityPlayEntitlement.class);
        ReflectionTestUtils.setField(service, "activityPlayEntitlement", entitlement);
        when(entitlement.holds(MEMBER_ID, 9L)).thenReturn(true);
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        team.setOwnerType(2);
        team.setOwnerId(9L);
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(blockMapper.existsBetween(LEADER_ID, MEMBER_ID)).thenReturn(0);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, 9L)).thenReturn(0);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(1);
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(team);

        service.join("secure-invite", MEMBER_ID);

        verify(teamMapper).insertPlayTeamMember(any());
        verify(entitlement).holds(MEMBER_ID, 9L);
        verify(teamMapper, never()).hasPaidRegistration(MEMBER_ID, 2, 9L);
    }

    @Test
    void join_entitlementRefusalStillRequiresATicket() {
        ActivityPlayEntitlement entitlement = mock(ActivityPlayEntitlement.class);
        ReflectionTestUtils.setField(service, "activityPlayEntitlement", entitlement);
        when(entitlement.holds(MEMBER_ID, 9L)).thenReturn(false);
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        team.setOwnerType(2);
        team.setOwnerId(9L);
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(blockMapper.existsBetween(LEADER_ID, MEMBER_ID)).thenReturn(0);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.join("secure-invite", MEMBER_ID));

        assertEquals("TICKET_REQUIRED", error.getErrorCode());
        verify(teamMapper, never()).reserveSlot(TEAM_ID);
        verify(teamMapper, never()).hasPaidRegistration(any(), any(), any());
    }

    @Test
    void join_requiresAPaidTicketForThisSessionLikeApply() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(blockMapper.existsBetween(LEADER_ID, MEMBER_ID)).thenReturn(0);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, team.getOwnerId())).thenReturn(0);

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.join("secure-invite", MEMBER_ID));

        assertEquals("TICKET_REQUIRED", error.getErrorCode());
        verify(teamMapper, never()).reserveSlot(TEAM_ID);
        verify(teamMapper, never()).insertPlayTeamMember(any());
    }

    @Test
    void join_fullTeamFailsFromAtomicReservationAndDoesNotWriteMember() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(blockMapper.existsBetween(LEADER_ID, MEMBER_ID)).thenReturn(0);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, team.getOwnerId())).thenReturn(1);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(0);

        IllegalStateException error = assertThrows(IllegalStateException.class,
                () -> service.join("secure-invite", MEMBER_ID));

        assertEquals("队伍已满或已停止招募", error.getMessage());
        verify(teamMapper, never()).insertPlayTeamMember(any());
        verify(teamMapper, never()).reactivateMember(any(), any());
        verify(imService, never()).getOrCreateTeamGroup(any(), any());
    }

    // 第十一轮 g2(j4 F1):被移出的人凭旧链接再来,拒绝理由是「暂时无法加入该队伍」,不是「你已在队伍中」。
    @Test
    void join_removedMemberWithOldLinkGetsNeutralRefusalNotAlreadyInTeam() {
        PlayTeam team = recruitingTeam();
        team.setInviteCode("secure-invite");
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(blockMapper.existsBetween(LEADER_ID, MEMBER_ID)).thenReturn(0);
        when(teamMapper.hasPaidRegistration(MEMBER_ID, 2, team.getOwnerId())).thenReturn(1);
        when(teamMapper.reserveSlot(TEAM_ID)).thenReturn(1);
        when(teamMapper.insertPlayTeamMember(any())).thenThrow(new org.springframework.dao.DuplicateKeyException("dup"));
        when(teamMapper.reactivateMember(TEAM_ID, MEMBER_ID)).thenReturn(0);
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(null);

        IllegalStateException removed = assertThrows(IllegalStateException.class, () -> service.join("secure-invite", MEMBER_ID));
        assertEquals("暂时无法加入该队伍", removed.getMessage());

        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(member(MEMBER_ID, 0));
        IllegalStateException active = assertThrows(IllegalStateException.class, () -> service.join("secure-invite", MEMBER_ID));
        assertEquals("你已在队伍中", active.getMessage());
    }

    @Test
    void quit_startedTeamSaysSoInsteadOfRetryForever() {
        PlayTeam team = recruitingTeam();
        team.setStatus(PlayTeam.STATUS_STARTED);
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(member(MEMBER_ID, 0));

        IPlayTeamService.TeamRejection error = assertThrows(IPlayTeamService.TeamRejection.class,
                () -> service.quit(TEAM_ID, MEMBER_ID));

        assertEquals("TEAM_IN_PROGRESS", error.getErrorCode());
        assertEquals("队伍已经开始游戏，进行中不能退队", error.getMessage());
        verify(teamMapper, never()).markMemberStatus(any(), any(), anyInt(), anyInt());
    }

    @Test
    void quit_lastLeaderDisbandsInsteadOfInventingAutoRefund() {
        PlayTeam team = recruitingTeam();
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        when(teamMapper.countActiveMembers(TEAM_ID)).thenReturn(1);
        when(teamMapper.markMemberStatus(TEAM_ID, LEADER_ID, 1, 2)).thenReturn(1);
        when(teamMapper.disbandTeam(TEAM_ID, LEADER_ID)).thenReturn(1);

        service.quit(TEAM_ID, LEADER_ID);

        verify(teamMapper).disbandTeam(TEAM_ID, LEADER_ID);
        verify(imService).closeTeamGroup(TEAM_ID);
        verify(notifyService, never()).notifyRefund(any(), any(), any(), any());
    }

    @Test
    void quit_leaderTransfersToEarliestJoinedMemberBeforeLeaving() {
        PlayTeam team = recruitingTeam();
        PlayTeamMember next = member(MEMBER_ID, 0);
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        when(teamMapper.countActiveMembers(TEAM_ID)).thenReturn(2);
        when(teamMapper.selectEarliestOtherActiveMember(TEAM_ID, LEADER_ID)).thenReturn(next);
        when(teamMapper.transferLeadership(TEAM_ID, LEADER_ID, MEMBER_ID)).thenReturn(1);
        when(teamMapper.updateMemberRole(TEAM_ID, LEADER_ID, 1, 0)).thenReturn(1);
        when(teamMapper.updateMemberRole(TEAM_ID, MEMBER_ID, 0, 1)).thenReturn(1);
        when(teamMapper.markMemberStatus(TEAM_ID, LEADER_ID, 1, 2)).thenReturn(1);
        when(teamMapper.releaseSlot(TEAM_ID)).thenReturn(1);

        service.quit(TEAM_ID, LEADER_ID);

        org.mockito.InOrder order = inOrder(teamMapper);
        order.verify(teamMapper).transferLeadership(TEAM_ID, LEADER_ID, MEMBER_ID);
        order.verify(teamMapper).markMemberStatus(TEAM_ID, LEADER_ID, 1, 2);
        order.verify(teamMapper).releaseSlot(TEAM_ID);
        verify(imService).leaveTeamGroup(TEAM_ID, LEADER_ID);
        verify(notifyService).notifyTeamStatus(eq(MEMBER_ID), eq(TEAM_ID), any(), eq("你已成为队长"));
    }

    // 1226 #3:还能打开队伍页的通知带 teamId；被移出、队伍已解散只给文字。
    @Test
    void teamNoticeCarriesTeamIdOnlyWhileThePageCanStillBeOpened() {
        PlayTeam team = recruitingTeam();
        team.setTitle("周末夜跑队");
        when(teamMapper.selectPlayTeamByIdForUpdate(TEAM_ID)).thenReturn(team);
        when(teamMapper.rejectPending(eq(TEAM_ID), eq(MEMBER_ID), any())).thenReturn(1);
        service.handle(TEAM_ID, LEADER_ID, MEMBER_ID, false);
        verify(notifyService).notifyTeamStatus(MEMBER_ID, TEAM_ID, "周末夜跑队", "入队申请未通过");

        when(teamMapper.markMemberStatus(TEAM_ID, MEMBER_ID, PlayTeamMember.STATUS_JOINED,
                PlayTeamMember.STATUS_KICKED)).thenReturn(1);
        when(teamMapper.releaseSlot(TEAM_ID)).thenReturn(1);
        service.kick(TEAM_ID, LEADER_ID, MEMBER_ID);
        verify(notifyService).notifyTeamStatus(MEMBER_ID, null, "周末夜跑队", "你已被移出队伍");

        when(teamMapper.selectActiveMembers(TEAM_ID)).thenReturn(List.of(member(LEADER_ID, 1), member(9L, 0)));
        when(teamMapper.disbandTeam(TEAM_ID, LEADER_ID)).thenReturn(1);
        service.disband(TEAM_ID, LEADER_ID);
        verify(notifyService).notifyTeamStatus(9L, null, "周末夜跑队", "队伍已解散");
        verify(notifyService, never()).notifyTeamStatus(eq(LEADER_ID), any(), any(), any());
    }

    @Test
    void expireOneTeamIsIdempotentAndOnlyClosesItsImGroup() {
        Date now = new Date();
        when(teamMapper.endExpiredTeam(TEAM_ID, now)).thenReturn(1);

        assertEquals(1, service.endExpiredTeam(TEAM_ID, now));
        verify(imService).closeTeamGroup(TEAM_ID);
        verify(notifyService, never()).notifyRefund(any(), any(), any(), any());

        when(teamMapper.endExpiredTeam(TEAM_ID, now)).thenReturn(0);
        assertEquals(0, service.endExpiredTeam(TEAM_ID, now));
    }

    private PlayTeamMember member(Long memberId, int role) {
        PlayTeamMember member = new PlayTeamMember();
        member.setTeamId(TEAM_ID);
        member.setMemberId(memberId);
        member.setRole(role);
        member.setStatus(PlayTeamMember.STATUS_JOINED);
        return member;
    }

    // ---- 队伍页一期(2026-12-22):/api/team/info 的 topic 与 /api/team/my 的路线字段 ----

    private PlayTeam activityTeam(Long activityId) {
        PlayTeam team = recruitingTeam();
        team.setOwnerType(2);
        team.setOwnerId(activityId);
        team.setInviteCode("secure-invite");
        return team;
    }

    private void topicFor(Long activityId, Long topicId, String imgUrl, String imgArr) {
        CmsActivity activity = new CmsActivity();
        activity.setId(activityId);
        activity.setTopicId(topicId);
        when(cmsActivityMapper.selectCmsActivityById(activityId)).thenReturn(activity);
        CmsTopic topic = new CmsTopic();
        topic.setId(topicId);
        topic.setName("末日寒冬");
        topic.setImgUrl(imgUrl);
        topic.setImgArr(imgArr);
        when(cmsTopicMapper.selectCmsTopicById(topicId)).thenReturn(topic);
    }

    @Test
    @SuppressWarnings("unchecked")
    void infoGivesMembersTheRouteIdNameAndCover() {
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(activityTeam(901L));
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));
        topicFor(901L, 51L, " https://img/cover.jpg ", "https://img/a.jpg;https://img/b.jpg");

        Map<String, Object> topic = (Map<String, Object>) service.info(TEAM_ID, null, LEADER_ID).get("topic");

        assertEquals(51L, topic.get("id"));
        assertEquals("末日寒冬", topic.get("name"));
        assertEquals("https://img/cover.jpg", topic.get("cover"));
    }

    @Test
    void inviteCodePreviewForNonMemberHasNoTopicField() {
        PlayTeam team = activityTeam(901L);
        when(teamMapper.selectPlayTeamByInviteCode("secure-invite")).thenReturn(team);
        when(teamMapper.selectActiveMember(TEAM_ID, MEMBER_ID)).thenReturn(null);
        topicFor(901L, 51L, "https://img/cover.jpg", null);

        Map<String, Object> result = service.info(null, "secure-invite", MEMBER_ID);

        assertFalse(result.containsKey("topic"));
        verify(cmsActivityMapper, never()).selectCmsActivityById(any());
    }

    @Test
    void missingActivityTopicOrCoverNeverFailsTheTeamPage() {
        when(teamMapper.selectPlayTeamById(TEAM_ID)).thenReturn(activityTeam(901L));
        when(teamMapper.selectActiveMember(TEAM_ID, LEADER_ID)).thenReturn(member(LEADER_ID, 1));

        when(cmsActivityMapper.selectCmsActivityById(901L)).thenReturn(null);
        Map<String, Object> noActivity = service.info(TEAM_ID, null, LEADER_ID);
        assertTrue(noActivity.containsKey("topic"));
        assertNull(noActivity.get("topic"));
        assertEquals(true, noActivity.get("joined"));

        CmsActivity activity = new CmsActivity();
        activity.setTopicId(52L);
        when(cmsActivityMapper.selectCmsActivityById(901L)).thenReturn(activity);
        when(cmsTopicMapper.selectCmsTopicById(52L)).thenReturn(null);
        assertNull(service.info(TEAM_ID, null, LEADER_ID).get("topic"));

        when(cmsTopicMapper.selectCmsTopicById(52L)).thenThrow(new IllegalStateException("db down"));
        assertNull(service.info(TEAM_ID, null, LEADER_ID).get("topic"));

        topicFor(901L, 53L, "  ", "");
        @SuppressWarnings("unchecked")
        Map<String, Object> noCover = (Map<String, Object>) service.info(TEAM_ID, null, LEADER_ID).get("topic");
        assertEquals(53L, noCover.get("id"));
        assertNull(noCover.get("cover"));
    }

    @Test
    void topicCoverFallsBackToTheFirstCarouselImage() {
        assertEquals("https://img/u.jpg", PlayTeamServiceImpl.topicCover("https://img/u.jpg", "https://img/a.jpg"));
        assertEquals("https://img/a.jpg", PlayTeamServiceImpl.topicCover(null, "https://img/a.jpg;https://img/b.jpg"));
        assertEquals("https://img/a.jpg", PlayTeamServiceImpl.topicCover("", " ; https://img/a.jpg,https://img/b.jpg"));
        assertEquals("https://img/a.jpg", PlayTeamServiceImpl.topicCover(null, "[\"https://img/a.jpg\",\"https://img/b.jpg\"]"));
        assertNull(PlayTeamServiceImpl.topicCover(null, null));
        assertNull(PlayTeamServiceImpl.topicCover(" ", " ; "));
    }

    @Test
    void myTeamsCarryTheirOwnRouteWithoutMixingAndKeepRowsWithoutCover() {
        PlayTeamMyVO winter = new PlayTeamMyVO();
        winter.setId(31L);
        winter.setStatus(PlayTeam.STATUS_RECRUITING);
        winter.setTopicId(51L);
        winter.setTopicName("末日寒冬");
        winter.setTopicImgUrl("https://img/winter.jpg");
        winter.setLeaderName("阿北");
        PlayTeamMyVO night = new PlayTeamMyVO();
        night.setId(32L);
        night.setStatus(PlayTeam.STATUS_RECRUITING);
        night.setTopicId(52L);
        night.setTopicName("夜巡");
        night.setTopicImgArr("https://img/night-1.jpg;https://img/night-2.jpg");
        PlayTeamMyVO bare = new PlayTeamMyVO();
        bare.setId(33L);
        when(teamMapper.selectMyTeamCards(MEMBER_ID)).thenReturn(Arrays.asList(winter, night, bare));

        List<PlayTeam> mine = service.my(MEMBER_ID);

        assertEquals(3, mine.size());
        PlayTeamMyVO a = (PlayTeamMyVO) mine.get(0), b = (PlayTeamMyVO) mine.get(1), c = (PlayTeamMyVO) mine.get(2);
        assertEquals(51L, a.getTopicId());
        assertEquals("https://img/winter.jpg", a.getTopicCover());
        assertEquals("阿北", a.getLeaderName());
        assertEquals(52L, b.getTopicId());
        assertEquals("https://img/night-1.jpg", b.getTopicCover());
        assertNull(c.getTopicId());
        assertNull(c.getTopicCover());
        verify(teamMapper, never()).selectMyTeams(any());
    }
}
