package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.IShopDayProofService;
import com.chengyinhub.business.service.ITeamSocialService;
import com.chengyinhub.business.service.impl.NpcProfileService;
import com.chengyinhub.business.service.impl.PlayEncounterServiceImpl;
import com.chengyinhub.business.service.support.NodeJourneySnapshot;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

/**
 * r17 L15 组队社交层在 /api/play/encounter 上的两段:互补线索(roleViews.requiredFragments)与集合点(rendezvous)。
 * 都只对声明 social=1 的新客户端生效;老客户端拿到的形状保证不缺块、不设闸。
 */
class ApiPlayEncounterTeamSocialTest {

    private static final Long MEMBER = 71L;
    private static final Long PARTNER = 72L;
    private static final Long THIRD = 73L;
    private static final Long FOURTH = 74L;
    private static final Long TOPIC = 81L;
    private static final Long NODE = 102L;
    private static final Long TEMPLATE = 502L;
    private static final Long RUN = 9002L;
    private static final Long TEAM = 660L;
    private static final Long ACTIVITY = 11L;

    /** 四块互补线索 + 集合点(等 600 秒)。 */
    private static final String CONFIG = "{\"schemaVersion\":1,\"roleViews\":{"
            + "\"enabled\":true,\"requiredFragments\":true,"
            + "\"roles\":[{\"id\":\"A\",\"label\":\"门牌前半\"},{\"id\":\"B\",\"label\":\"门牌后半\"},"
            + "{\"id\":\"C\",\"label\":\"朝向\"},{\"id\":\"D\",\"label\":\"楼层\"}],"
            + "\"views\":["
            + "{\"roleId\":\"A\",\"body\":\"甲\"},{\"roleId\":\"B\",\"body\":\"乙\"},"
            + "{\"roleId\":\"C\",\"body\":\"丙\"},{\"roleId\":\"D\",\"body\":\"丁\"}]},"
            + "\"rendezvous\":{\"enabled\":true,\"timeoutSec\":600,\"title\":\"钟楼下\",\"body\":\"全员到齐\"}}";

    private ApiPlayEncounterController controller;
    private CmsMemberTemplate template;
    private TopicRouteSession session;
    private PlayTeamMapper teamMapper;
    private IShopDayProofService shopDayProofService;
    private ITeamSocialService teamSocialService;

    @BeforeEach
    void setUp() {
        ICmsTopicNodeService nodeService = mock(ICmsTopicNodeService.class);
        ICmsMemberTemplateService templateService = mock(ICmsMemberTemplateService.class);
        TopicRouteSessionMapper routeSessionMapper = mock(TopicRouteSessionMapper.class);
        shopDayProofService = mock(IShopDayProofService.class);
        IPlayerNodeProgressService progressService = mock(IPlayerNodeProgressService.class);
        NpcProfileService npcProfileService = mock(NpcProfileService.class);
        teamMapper = mock(PlayTeamMapper.class);

        PlayEncounterServiceImpl service = new PlayEncounterServiceImpl();
        ReflectionTestUtils.setField(service, "cmsTopicNodeService", nodeService);
        ReflectionTestUtils.setField(service, "cmsMemberTemplateService", templateService);
        ReflectionTestUtils.setField(service, "topicRouteSessionMapper", routeSessionMapper);
        ReflectionTestUtils.setField(service, "shopDayProofService", shopDayProofService);
        ReflectionTestUtils.setField(service, "npcProfileService", npcProfileService);
        ReflectionTestUtils.setField(service, "playerNodeProgressService", progressService);
        ReflectionTestUtils.setField(service, "playTeamMapper", teamMapper);
        teamSocialService = mock(ITeamSocialService.class);
        ReflectionTestUtils.setField(service, "teamSocialService", teamSocialService);

        controller = spy(new ApiPlayEncounterController());
        doReturn(MEMBER).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "playEncounterService", service);

        CmsTopicNode node = new CmsTopicNode();
        node.setId(NODE);
        node.setTopicId(TOPIC);
        node.setName("码头仓房");
        node.setTemplateId(TEMPLATE);
        when(nodeService.selectCmsTopicNodeById(NODE)).thenReturn(node);

        template = new CmsMemberTemplate();
        template.setId(TEMPLATE);
        template.setTitle("对不上的两本账");
        template.setAdvancedConfigJson(CONFIG);
        when(templateService.selectCmsMemberTemplateById(TEMPLATE)).thenReturn(template);

        session = new TopicRouteSession();
        session.setId(RUN);
        session.setMemberId(MEMBER);
        session.setTopicId(TOPIC);
        session.setActivityId(0L);
        session.setVersion(1);
        session.setStateJson("{\"status\":\"ACTIVE\",\"variables\":{},\"tags\":[],\"completedNodeIds\":[]}");
        when(routeSessionMapper.selectMemberTopicSessions(MEMBER, TOPIC)).thenReturn(java.util.Collections.singletonList(session));
        // Current lookup follows this fixture's exact scope, including activity changes in team cases.
        // The legacy list above still controls missing/ambiguous/foreign omitted-activity gates.
        when(routeSessionMapper.selectCurrentByOwner(any(), any(), any())).thenAnswer(invocation -> {
            Long activity = invocation.getArgument(0);
            Long topic = invocation.getArgument(1);
            Long memberId = invocation.getArgument(2);
            return session != null && java.util.Objects.equals(activity, session.getActivityId())
                    && java.util.Objects.equals(topic, session.getTopicId())
                    && java.util.Objects.equals(memberId, session.getMemberId()) ? session : null;
        });

        when(shopDayProofService.hasArrived(any(), any(), any())).thenReturn(false);
        when(progressService.selectPlayerNodeProgressList(any())).thenReturn(Collections.emptyList());
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> data(AjaxResult response) {
        assertEquals(200, response.get("code"));
        return (Map<String, Object>) response.get("data");
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> views(Map<String, Object> roleView) {
        return (List<Map<String, Object>>) roleView.get("views");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return (Map<String, Object>) value;
    }

    private PlayTeamMember member(Long memberId, String name) {
        PlayTeamMember member = new PlayTeamMember();
        member.setTeamId(TEAM);
        member.setMemberId(memberId);
        member.setMemberName(name);
        member.setStatus(PlayTeamMember.STATUS_JOINED);
        return member;
    }

    private void givenTeam(PlayTeamMember... members) {
        session.setActivityId(ACTIVITY);
        PlayTeam team = new PlayTeam();
        team.setId(TEAM);
        team.setOwnerType(2);
        team.setOwnerId(ACTIVITY);
        team.setStatus(PlayTeam.STATUS_STARTED);
        when(teamMapper.selectMyTeams(MEMBER)).thenReturn(Collections.singletonList(team));
        when(teamMapper.selectActiveMembers(TEAM)).thenReturn(Arrays.asList(members));
    }

    /** 2 人 4 块:第 1 人拿 A、C,第 2 人拿 B、D —— 每块都有人拿着,而且必须交换才能拼全。 */
    @Test
    void twoMembersSplitFourFragmentsWithoutGaps() {
        givenTeam(member(MEMBER, "甲"), member(PARTNER, "乙"));
        Map<String, Object> mine = map(data(controller.encounter(TOPIC, null, NODE, 1)).get("roleView"));
        assertEquals("A", mine.get("role"));
        assertEquals(Arrays.asList("A", "C"), views(mine).stream().map(v -> v.get("roleId")).collect(java.util.stream.Collectors.toList()));
        assertEquals(Arrays.asList("门牌后半", "楼层"), mine.get("otherRoleLabels"));
        assertEquals(4, map(mine.get("requiredFragments")).get("total"));
        assertEquals(2, map(mine.get("requiredFragments")).get("held"));

        when(teamMapper.selectActiveMembers(TEAM)).thenReturn(Arrays.asList(member(PARTNER, "乙"), member(MEMBER, "甲")));
        Map<String, Object> second = map(data(controller.encounter(TOPIC, null, NODE, 1)).get("roleView"));
        assertEquals(Arrays.asList("B", "D"), views(second).stream().map(v -> v.get("roleId")).collect(java.util.stream.Collectors.toList()));
    }

    /** 老客户端只认一块:宁可整份给全(SOLO),也不让谁手上缺块。 */
    @Test
    void legacyClientGetsEverythingInsteadOfMissingFragments() {
        givenTeam(member(MEMBER, "甲"), member(PARTNER, "乙"));
        Map<String, Object> roleView = map(data(controller.encounter(TOPIC, null, NODE)).get("roleView"));
        assertEquals("SOLO", roleView.get("role"));
        assertEquals(4, views(roleView).size());
        assertFalse(data(controller.encounter(TOPIC, null, NODE)).containsKey("rendezvous"));
    }

    /** 人数够时一人一块(与 R16-DUO 同一轮转),计数仍下发。 */
    @Test
    void fullTeamHoldsOneFragmentEach() {
        givenTeam(member(MEMBER, "甲"), member(PARTNER, "乙"), member(THIRD, "丙"), member(FOURTH, "丁"));
        Map<String, Object> mine = map(data(controller.encounter(TOPIC, null, NODE, 1)).get("roleView"));
        assertEquals(1, views(mine).size());
        assertEquals(1, map(mine.get("requiredFragments")).get("held"));
    }

    /** 集合点:自己到了、队友没到 → 不开,玩法入口收起,正文不下发,列出还在路上的人。 */
    @Test
    void rendezvousWaitsForTeamAndHidesContent() {
        givenTeam(member(MEMBER, "甲"), member(PARTNER, "乙"), member(THIRD, "丙"));
        when(shopDayProofService.hasArrived(MEMBER, ACTIVITY, NODE)).thenReturn(true);
        when(shopDayProofService.hasArrived(PARTNER, ACTIVITY, NODE)).thenReturn(true);
        when(teamSocialService.rendezvousSince(TEAM, NODE)).thenReturn(System.currentTimeMillis() - 60_000L);
        Map<String, Object> view = data(controller.encounter(TOPIC, null, NODE, 1));
        Map<String, Object> rdv = map(view.get("rendezvous"));
        assertEquals(Boolean.FALSE, rdv.get("open"));
        assertEquals(3, rdv.get("total"));
        assertEquals(2, rdv.get("arrived"));
        assertEquals(Collections.singletonList("丙"), rdv.get("waiting"));
        assertFalse(rdv.containsKey("body"));
        assertTrue(((Long) rdv.get("waitSeconds")) > 500L);
        assertEquals(Collections.emptyList(), view.get("allowedActions"));
    }

    /** 等满 timeoutSec:先到的人可以先看,不被一人掉队卡住。 */
    @Test
    void rendezvousOpensAfterTimeout() {
        givenTeam(member(MEMBER, "甲"), member(PARTNER, "乙"));
        when(shopDayProofService.hasArrived(MEMBER, ACTIVITY, NODE)).thenReturn(true);
        when(teamSocialService.rendezvousSince(TEAM, NODE)).thenReturn(System.currentTimeMillis() - 601_000L);
        Map<String, Object> rdv = map(data(controller.encounter(TOPIC, null, NODE, 1)).get("rendezvous"));
        assertEquals(Boolean.TRUE, rdv.get("open"));
        assertEquals(Boolean.TRUE, rdv.get("timedOut"));
        assertEquals("全员到齐", rdv.get("body"));
    }

    /** 全员到齐立即开;单人永远不设闸。 */
    @Test
    void rendezvousOpensWhenAllArriveAndNeverBlocksSolo() {
        givenTeam(member(MEMBER, "甲"), member(PARTNER, "乙"));
        when(shopDayProofService.hasArrived(any(), any(), any())).thenReturn(true);
        Map<String, Object> rdv = map(data(controller.encounter(TOPIC, null, NODE, 1)).get("rendezvous"));
        assertEquals(Boolean.TRUE, rdv.get("open"));
        assertEquals(Boolean.FALSE, rdv.get("timedOut"));
        assertEquals("钟楼下", rdv.get("title"));

        when(teamMapper.selectMyTeams(MEMBER)).thenReturn(Collections.emptyList());
        Map<String, Object> solo = map(data(controller.encounter(TOPIC, null, NODE, 1)).get("rendezvous"));
        assertEquals(Boolean.TRUE, solo.get("open"));
        assertEquals(1, solo.get("total"));
    }
}
