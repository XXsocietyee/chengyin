package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.RegistrationEntitlement;
import com.chengyinhub.business.domain.vo.TopicCompletionAwardVO;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IGrowthService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IPerkLedgerService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.IPlayerProgressionService;
import com.chengyinhub.business.service.IPointsAwardService;
import com.chengyinhub.business.service.IRewardDropService;
import com.chengyinhub.business.service.IShopDayProofService;
import com.chengyinhub.business.service.ISmsCouponHistoryService;
import com.chengyinhub.business.service.ITopicCompletionAwardService;
import com.chengyinhub.business.service.IXpBudgetService;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.common.constant.PurchaseKind;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.Date;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * R10-10:GPS 到达围栏必须对玩家输入与站点配置做有限数与经纬范围校验。
 *
 * <p>旧写法只 {@code Double.parseDouble} 后比较 {@code dist > 50};Java 接受 "NaN",
 * 而 {@code NaN > 50} 恒 false ⇒ 无效坐标绕过围栏直接 {@code advanceProgress} 发进度和奖励。
 * 本测试钉住:NaN/Infinity/越界/坏文本/缺失/站点配置非法全部拒绝且不落进度不发奖;
 * 合法近点仍通过、远点仍拒(围栏没被放宽)。
 */
class ApiPlayGpsGeofenceValidationTest
{
    private static final Long PLAYER = 41L;
    private static final Long REGISTRATION = 42L;
    private static final Long ACTIVITY = 43L;
    private static final Long TOPIC = 44L;
    private static final Long CHAPTER = 45L;
    private static final Long NODE = 46L;
    private static final String CODE = "STORE-CODE";
    private static final String NODE_LNG = "121.4737";
    private static final String NODE_LAT = "31.2304";
    private static final String VALID_ACCURACY = "15";

    private IPlayerNodeProgressService progressService;
    private IPointsAwardService pointsAwardService;
    private IPlayerProgressionService progressionService;
    private ICmsMemberTemplateService templateService;
    private ITopicCompletionAwardService completionAwardService;
    private ApiPlayProgressController controller;
    private CmsTopicNode node;

    @BeforeEach
    void setUp()
    {
        ICmsTopicNodeService nodeService = mock(ICmsTopicNodeService.class);
        ICmsActivityService activityService = mock(ICmsActivityService.class);
        ICmsRegistrationService registrationService = mock(ICmsRegistrationService.class);
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        IPerkLedgerService perkLedgerService = mock(IPerkLedgerService.class);
        progressService = mock(IPlayerNodeProgressService.class);
        completionAwardService = mock(ITopicCompletionAwardService.class);
        pointsAwardService = mock(IPointsAwardService.class);
        progressionService = mock(IPlayerProgressionService.class);

        controller = spy(new ApiPlayProgressController());
        doReturn(PLAYER).when(controller).getAppUserId();
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "cmsTopicNodeService", nodeService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "cmsActivityService", activityService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "cmsRegistrationService", registrationService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "cmsTopicService", topicService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "perkLedgerService", perkLedgerService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "shopDayProofService", mock(IShopDayProofService.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "playerNodeProgressService", progressService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "topicCompletionAwardService", completionAwardService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "pointsAwardService", pointsAwardService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "playerProgressionService", progressionService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "growthService", mock(IGrowthService.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "xpBudgetService", mock(IXpBudgetService.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "rewardDropService", mock(IRewardDropService.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "smsCouponHistoryService", mock(ISmsCouponHistoryService.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "omsTicketService", mock(IOmsTicketService.class));
        templateService = mock(ICmsMemberTemplateService.class);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "cmsMemberTemplateService", templateService);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "cmsTopicChapterService", mock(ICmsTopicChapterService.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "clubLeadMapper",
                mock(com.chengyinhub.business.mapper.ClubLeadMapper.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "playAttemptLogMapper",
                mock(com.chengyinhub.business.mapper.PlayAttemptLogMapper.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "memberCollectibleMapper",
                mock(com.chengyinhub.business.mapper.MemberCollectibleMapper.class));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "nodeMerchantOverrideService",
                new com.chengyinhub.business.service.impl.NodeMerchantOverrideServiceImpl(
                        mock(com.chengyinhub.business.service.ICmsRegistrationMerchantService.class)));

        node = new CmsTopicNode();
        node.setId(NODE);
        node.setTopicId(TOPIC);
        node.setChapterId(CHAPTER);
        node.setCheckinCode(CODE);
        node.setSortId(1L);
        node.setStatus(1L);
        node.setLongitude(NODE_LNG);
        node.setLatitude(NODE_LAT);
        when(nodeService.selectCmsTopicNodeById(NODE)).thenReturn(node);
        when(nodeService.selectCmsTopicNodeList(any())).thenReturn(Collections.singletonList(node));

        CmsActivity activity = new CmsActivity();
        activity.setId(ACTIVITY);
        activity.setTopicId(TOPIC);
        // 探店日票(EXPLORE_PASS)按已定规则缺结束时间暂禁新使用；本类验 GPS 围栏，夹具给未到期的结束时间。
        activity.setEndDate(new java.util.Date(System.currentTimeMillis() + 86_400_000L));
        when(activityService.selectCmsActivityById(ACTIVITY)).thenReturn(activity);

        CmsRegistration registration = new CmsRegistration();
        registration.setId(REGISTRATION);
        registration.setMemberId(PLAYER);
        registration.setOwnerType(2L);
        registration.setOwnerId(ACTIVITY);
        registration.setRegistrationStatus(2);
        registration.setPaymentStatus(2);
        registration.setPurchaseKind(PurchaseKind.EXPLORE_PASS);
        when(registrationService.selectCmsRegistrationList(any())).thenReturn(Collections.singletonList(registration));

        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC);
        topic.setName("GPS 围栏真源测试");
        topic.setProductType(ProductType.ORIENTEERING);
        when(topicService.selectCmsTopicById(TOPIC)).thenReturn(topic);

        RegistrationEntitlement pending = new RegistrationEntitlement();
        pending.setRegistrationId(REGISTRATION);
        pending.setChapterId(CHAPTER);
        pending.setStatus(0);
        when(perkLedgerService.listEntitlements(REGISTRATION)).thenReturn(Collections.singletonList(pending));

        PlayerNodeProgress proof = new PlayerNodeProgress();
        proof.setMemberId(PLAYER);
        proof.setActivityId(ACTIVITY);
        proof.setTopicId(TOPIC);
        proof.setNodeId(NODE);
        proof.setStatus(0);
        proof.setCheckinTime(new Date());
        when(progressService.selectPlayerNodeProgressList(any())).thenReturn(Collections.singletonList(proof));
        when(progressService.insertPlayerNodeProgress(any())).thenReturn(1);
        when(progressionService.onNodeDone(PLAYER)).thenReturn(Collections.emptyList());
        when(completionAwardService.grantOnce(anyLong(), anyLong(), anyLong(), any()))
                .thenReturn(new TopicCompletionAwardVO());
        CurrentPlayControllerFixtures.install(controller);
        BasicPlayCommandFixtures.scope(controller, TOPIC);
    }

    /** 坐标判定路径必须带精度(O-01 已删空精度放行);本组用例只验坐标,精度给合法值 */
    private AjaxResult arrive(String longitude, String latitude)
    {
        return BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE), longitude, latitude, null, null, null, VALID_ACCURACY);
    }

    private void verifyNoProgressAndNoReward()
    {
        verify(progressService, never()).insertPlayerNodeProgress(any());
        verify(pointsAwardService, never()).award(anyLong(), anyLong(), anyLong(), any());
        verify(progressionService, never()).onNodeDone(anyLong());
        verify(completionAwardService, never()).grantOnce(anyLong(), anyLong(), anyLong(), any());
    }

    @Test
    void nanCoordinatesAreRejectedWithoutProgressOrReward()
    {
        AjaxResult result = arrive("NaN", "NaN");

        assertNotEquals(200, result.get("code"), "NaN 经纬度不得进入围栏后的推进");
        assertEquals("定位无效", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void infiniteCoordinatesAreRejectedWithoutProgressOrReward()
    {
        for (String[] pair : new String[][] {
                { "Infinity", "31.2304" },
                { "-Infinity", "31.2304" },
                { "121.4737", "Infinity" },
        }) {
            AjaxResult result = arrive(pair[0], pair[1]);
            assertNotEquals(200, result.get("code"), "Infinity 不得通过:" + pair[0] + "," + pair[1]);
        }
        verifyNoProgressAndNoReward();
    }

    @Test
    void outOfRangeCoordinatesAreRejectedWithoutProgressOrReward()
    {
        for (String[] pair : new String[][] {
                { "181", "31.2304" },
                { "-181", "31.2304" },
                { "121.4737", "91" },
                { "121.4737", "-91" },
        }) {
            AjaxResult result = arrive(pair[0], pair[1]);
            assertNotEquals(200, result.get("code"), "越界经纬度不得通过:" + pair[0] + "," + pair[1]);
            assertEquals("定位无效", result.get("msg"));
        }
        verifyNoProgressAndNoReward();
    }

    @Test
    void badTextAndMissingCoordinatesAreRejectedWithoutProgressOrReward()
    {
        assertNotEquals(200, arrive("abc", "31.2304").get("code"));
        assertNotEquals(200, arrive("121.4737", "3o.23").get("code"));
        assertNotEquals(200, arrive("", "31.2304").get("code"));
        assertNotEquals(200, arrive("121.4737", "").get("code"));
        assertEquals("请开启定位", arrive(null, null).get("msg"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void invalidNodeCoordinatesAreRejectedWithoutProgressOrReward()
    {
        for (String[] pair : new String[][] {
                { "NaN", "31.2304" },
                { "121.4737", "Infinity" },
                { "200", "31.2304" },
                { "121.4737", "95" },
        }) {
            node.setLongitude(pair[0]);
            node.setLatitude(pair[1]);
            AjaxResult result = arrive(NODE_LNG, NODE_LAT);
            assertNotEquals(200, result.get("code"), "站点配置无效不得通过:" + pair[0] + "," + pair[1]);
        }
        node.setLongitude(NODE_LNG);
        node.setLatitude(NODE_LAT);
        verifyNoProgressAndNoReward();
    }

    private com.chengyinhub.business.domain.TopicRouteSession freezeOrdinaryArrivalReading() {
        BasicPlayCommandFixtures.routeVersion(controller, ACTIVITY, TOPIC, 3);
        var routes = (com.chengyinhub.business.mapper.TopicRouteSessionMapper)
                PlayNodeAccessTestFixtures.getField(controller, "playCommandRouteMapper");
        var session = routes.selectCurrentByOwner(ACTIVITY, TOPIC, PLAYER);
        var snapshot = new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode();
        var station = snapshot.putArray("routeStations").addObject().put("nodeId", NODE);
        station.putObject("arrivalReading").put("level", 2).put("log", "原局到达读数").put("answer", "secret");
        session.setConfigSnapshotJson(snapshot.toString());
        return session;
    }

    @Test
    void ordinaryArrivalProjectsFrozenReadingWithoutChangingCompletion() {
        freezeOrdinaryArrivalReading();
        AjaxResult result = arrive(NODE_LNG, NODE_LAT);
        var data = new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(result.get("data"));
        assertEquals(200, result.get("code"));
        assertEquals(2, data.path("arrivalReading").path("level").asInt());
        assertEquals("原局到达读数", data.path("arrivalReading").path("log").asText());
        assertEquals(2, data.path("arrivalReading").size());
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void repeatedOrdinaryArrivalReturnsOriginalReadingAndAwardsOnce() throws Exception {
        var session = freezeOrdinaryArrivalReading();
        AjaxResult first = BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY),
                String.valueOf(NODE), NODE_LNG, NODE_LAT, null, "same-reading-request", 3, VALID_ACCURACY);
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        var originalData = json.readTree(json.writeValueAsBytes(first.get("data")));
        assertEquals(200, first.get("code"));
        session.setConfigSnapshotJson("{\"routeStations\":[]}");
        AjaxResult replay = BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY),
                String.valueOf(NODE), NODE_LNG, NODE_LAT, null, "same-reading-request", 3, VALID_ACCURACY);
        assertEquals(200, replay.get("code"));
        assertEquals(originalData, json.readTree(json.writeValueAsBytes(replay.get("data"))));
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void rejectedOrdinaryArrivalDoesNotExposeReadingOrAward() {
        freezeOrdinaryArrivalReading();
        AjaxResult result = arrive("120.0000", "30.0000");
        var data = new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(result.get("data"));
        assertNotEquals(200, result.get("code"));
        org.junit.jupiter.api.Assertions.assertFalse(data.has("arrivalReading"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void legacyOrdinaryArrivalKeepsReadingAbsent() {
        AjaxResult result = arrive(NODE_LNG, NODE_LAT);
        var data = new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(result.get("data"));
        assertEquals(200, result.get("code"));
        org.junit.jupiter.api.Assertions.assertFalse(data.has("arrivalReading"));
    }

    @Test
    void legalNearCoordinatesStillAdvanceAndAward()
    {
        AjaxResult result = arrive(NODE_LNG, NODE_LAT);

        assertEquals(200, result.get("code"));
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void farCoordinatesAreStillRejectedWithoutProgressOrReward()
    {
        AjaxResult result = arrive("121.6", "31.4");

        assertNotEquals(200, result.get("code"));
        assertEquals("离起点太远，请到起点 300 米内再开始", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    // ---- 业主 2026-11-13 拍板:约 300 米,开局时看一次,游戏中不再逐站定位 ----
    // 0.00225° 纬度 ≈ 250m,0.00272° ≈ 302m(1° ≈ 111.2km)。

    @Test
    void startWithinThreeHundredMetresIsAccepted()
    {
        AjaxResult result = arrive(NODE_LNG, "31.23265");   // ≈ 250m

        assertEquals(200, result.get("code"));
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
    }

    @Test
    void startBeyondThreeHundredMetresIsRejectedWithBusinessMessage()
    {
        AjaxResult result = arrive(NODE_LNG, "31.2334");    // ≈ 334m,精度 15m 只能抵 15m

        assertNotEquals(200, result.get("code"));
        assertEquals("ARRIVE_TOO_FAR", result.get("errorCode"));
        assertEquals("离起点太远，请到起点 300 米内再开始", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    /** F08 v2:定位差(精度 150m)时开局最远放宽到 300+150;再远仍拒。 */
    @Test
    void startRelaxesWithPoorAccuracyButStaysBounded()
    {
        assertEquals(200, BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE),
                NODE_LNG, "31.23418", null, null, null, "150").get("code"));   // ≈ 420m
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
    }

    @Test
    void startStillRejectedBeyondRelaxedRadius()
    {
        AjaxResult result = BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE),
                NODE_LNG, "31.23454", null, null, null, "150");                // ≈ 460m
        assertEquals("ARRIVE_TOO_FAR", result.get("errorCode"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void stationAfterStartIsAcceptedWithoutAnyLocation()
    {
        when(fixture(IShopDayProofService.class, "shopDayProofService").runStarted(eq(PLAYER), eq(ACTIVITY), any())).thenReturn(true);

        // 缺定位、缺精度、甚至人在很远处,开局之后都不再卡站点
        assertEquals(200, BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE),
                null, null, null, null, null).get("code"));
    }

    @Test
    void stationBeforeStartIsRejectedWithoutLocation()
    {
        when(fixture(IShopDayProofService.class, "shopDayProofService").runStarted(eq(PLAYER), eq(ACTIVITY), any())).thenReturn(false);

        AjaxResult result = BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE),
                null, null, null, null, null);

        assertNotEquals(200, result.get("code"));
        assertEquals("ARRIVE_LOCATION_MISSING", result.get("errorCode"));
        verifyNoProgressAndNoReward();
    }

    /** 业主 2026-11-13:开局闸不看首站玩法是否解开——解开了但无定位的开局到达一律拒,不落进度不发奖。 */
    @Test
    void solvedAdvancedGameOnFirstStationStillNeedsStartLocation()
    {
        com.chengyinhub.business.service.IAdvancedGameRuntimeService advanced =
                mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        when(advanced.solvedForArrival(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);

        AjaxResult result = BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE),
                null, null, null, null, null, null);

        assertNotEquals(200, result.get("code"), "首站玩法已解开也必须带起点 300 米内的定位");
        assertEquals("ARRIVE_LOCATION_MISSING", result.get("errorCode"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void solvedAdvancedGameOnFirstStationTooFarIsRejected()
    {
        com.chengyinhub.business.service.IAdvancedGameRuntimeService advanced =
                mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        when(advanced.solvedForArrival(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);

        AjaxResult result = arrive("121.6", "31.4");

        assertEquals("离起点太远，请到起点 300 米内再开始", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    /** 第十二轮 k2 保留部分:已开局(本局已有进度)的后续站,解开即完成,不再要现场定位。 */
    @Test
    void solvedAdvancedGameAfterRunStartedCompletesWithoutLocation()
    {
        com.chengyinhub.business.service.IAdvancedGameRuntimeService advanced =
                mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        when(advanced.solvedForArrival(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);
        when(fixture(IShopDayProofService.class, "shopDayProofService").runStarted(eq(PLAYER), eq(ACTIVITY), any())).thenReturn(true);

        AjaxResult result = BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE),
                null, null, null, null, null, null);

        assertEquals(200, result.get("code"), "已开局的后续站解开即完成");
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
    }

    @Test
    void unsolvedAdvancedGameStillNeedsArrivalFence()
    {
        com.chengyinhub.business.service.IAdvancedGameRuntimeService advanced =
                mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        when(advanced.solvedForArrival(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(false);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);

        AjaxResult result = arrive("121.6", "31.4");

        assertEquals("离起点太远，请到起点 300 米内再开始", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    private AjaxResult arriveWithAccuracy(String accuracy)
    {
        return BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE), NODE_LNG, NODE_LAT, null, null, null, accuracy);
    }

    /** O-01 终态:空精度不再放行,无论守卫是否装配、开关如何;拒绝在守卫之前,不落守卫表、不可申诉。 */
    @Test
    void blankAccuracyIsRejectedWithMachineCodeWithoutProgressOrReward()
    {
        for (String blank : new String[] { null, "", "  " }) {
            AjaxResult result = arriveWithAccuracy(blank);
            assertNotEquals(200, result.get("code"), "空精度不得放行:[" + blank + "]");
            assertEquals("ARRIVE_ACCURACY_MISSING", result.get("errorCode"));
            assertEquals(Boolean.FALSE, result.get("appealable"));
        }
        // 完整身份的合法命令省略精度时仍须命中原精度拒绝规则
        AjaxResult legacy = BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE), NODE_LNG, NODE_LAT, null, null, null);
        assertEquals("ARRIVE_ACCURACY_MISSING", legacy.get("errorCode"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void blankAccuracyIsRejectedBeforeGuardEvenWhenGuardInstalled()
    {
        com.chengyinhub.business.service.support.ArriveLocationGuard guard =
                mock(com.chengyinhub.business.service.support.ArriveLocationGuard.class);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "arriveLocationGuard", guard);

        AjaxResult result = arriveWithAccuracy(null);
        assertNotEquals(200, result.get("code"));
        assertEquals("ARRIVE_ACCURACY_MISSING", result.get("errorCode"));
        verify(guard, never()).check(any(), any(), any(), any(), org.mockito.ArgumentMatchers.anyDouble(),
                org.mockito.ArgumentMatchers.anyDouble(), any());
        verifyNoProgressAndNoReward();
    }

    @Test
    void validAccuracyBehaviourIsUnchangedWithGuardInstalled()
    {
        com.chengyinhub.business.service.support.ArriveLocationGuard guard =
                mock(com.chengyinhub.business.service.support.ArriveLocationGuard.class);
        when(guard.check(any(), any(), any(), any(), org.mockito.ArgumentMatchers.anyDouble(),
                org.mockito.ArgumentMatchers.anyDouble(), any()))
                .thenReturn(new com.chengyinhub.business.service.support.ArriveLocationGuard.Result(null, null, null, false));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "arriveLocationGuard", guard);

        assertEquals(200, arriveWithAccuracy("30").get("code"));
        verify(guard).check(PLAYER, ACTIVITY, TOPIC, NODE, Double.parseDouble(NODE_LAT), Double.parseDouble(NODE_LNG), 30d);
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void guardRejectionReturnsAppealReferenceWithoutProgressOrReward()
    {
        com.chengyinhub.business.service.support.ArriveLocationGuard guard =
                mock(com.chengyinhub.business.service.support.ArriveLocationGuard.class);
        when(guard.check(any(), any(), any(), any(), org.mockito.ArgumentMatchers.anyDouble(),
                org.mockito.ArgumentMatchers.anyDouble(), any()))
                .thenReturn(new com.chengyinhub.business.service.support.ArriveLocationGuard.Result(
                        "ARRIVE_GUARD_SPEED", "移动速度异常，本次到达未记录；如有误判可申诉", 9007199254740993L, true));
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "arriveLocationGuard", guard);

        AjaxResult result = arriveWithAccuracy("20");
        assertNotEquals(200, result.get("code"));
        assertEquals("ARRIVE_GUARD_SPEED", result.get("errorCode"));
        assertEquals("9007199254740993", result.get("guardLogId"));
        assertEquals("0", result.get("routeSessionId"));
        assertEquals(String.valueOf(NODE), result.get("nodeId"));
        assertEquals(Boolean.TRUE, result.get("appealable"));
        assertEquals("play_arrive_guard", result.get("appealBizType"));
        verify(guard).check(PLAYER, ACTIVITY, TOPIC, NODE, Double.parseDouble(NODE_LAT), Double.parseDouble(NODE_LNG), 20d);
        verifyNoProgressAndNoReward();
    }

    @Test
    void guardIsNotConsultedWhenGeofenceAlreadyRejects()
    {
        com.chengyinhub.business.service.support.ArriveLocationGuard guard =
                mock(com.chengyinhub.business.service.support.ArriveLocationGuard.class);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "arriveLocationGuard", guard);

        assertEquals("离起点太远，请到起点 300 米内再开始", arrive("121.6", "31.4").get("msg"));
        assertEquals("请开启定位", arrive(null, null).get("msg"));
        verify(guard, never()).check(any(), any(), any(), any(), org.mockito.ArgumentMatchers.anyDouble(),
                org.mockito.ArgumentMatchers.anyDouble(), any());
    }

    @Test
    void accuracyWithinLimitStillAdvances()
    {
        assertEquals(200, arriveWithAccuracy("30").get("code"));
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void accuracyAboveLimitIsRejectedBeforeDistanceCheckWithoutProgressOrReward()
    {
        AjaxResult result = arriveWithAccuracy("201");   // F08 v2:开局精度上限 200 米

        assertNotEquals(200, result.get("code"));
        assertEquals("定位不准，再试一次", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void invalidAccuracyIsRejectedAsInvalidLocation()
    {
        for (String bad : new String[] { "NaN", "Infinity", "-1", "abc" }) {
            AjaxResult result = arriveWithAccuracy(bad);
            assertNotEquals(200, result.get("code"), "非法精度不得通过:" + bad);
            assertEquals("定位无效", result.get("msg"));
            assertEquals("ARRIVE_ACCURACY_INVALID", result.get("errorCode"));
            assertEquals(Boolean.FALSE, result.get("appealable"));
        }
        verifyNoProgressAndNoReward();
    }

    @Test
    void accuracyIsIgnoredWhenNodeHasNoCoordinate()
    {
        node.setLongitude(null);
        node.setLatitude(null);

        assertEquals(200, BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE), null, null, null, null, null, "500").get("code"), "无坐标节点不走坐标判定,精度闸不适用");
    }

    @Test
    void verifiedPhotoGameReplacesTheOldPhotoSheetButNoProofStillRefuses() {
        node.setTemplateId(60L);
        CmsMemberTemplate template = new CmsMemberTemplate(); template.setValidationMethod(2);
        when(templateService.selectCmsMemberTemplateById(60L)).thenReturn(template);
        com.chengyinhub.business.service.IAdvancedGameRuntimeService advanced = mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);
        assertEquals("该站需完成对应任务后才能打卡", arrive(null, null).get("msg"));
        verifyNoProgressAndNoReward();
        when(advanced.hasStationGameProof(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        // 2026-11-13:开局闸不看玩法凭证——本局还没开局时,照片玩法已核验也必须带起点 300 米内定位。
        assertEquals("ARRIVE_LOCATION_MISSING", arrive(null, null).get("errorCode"));
        verifyNoProgressAndNoReward();
        when(fixture(IShopDayProofService.class, "shopDayProofService").runStarted(eq(PLAYER), eq(ACTIVITY), any())).thenReturn(true);
        assertEquals(200, arrive(null, null).get("code"));
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void confirmedPhotoSkipFinishesAPhotoStopOnArrivalButKeepsTheStartCheck() {
        node.setTemplateId(60L);
        CmsMemberTemplate template = new CmsMemberTemplate(); template.setValidationMethod(2);
        when(templateService.selectCmsMemberTemplateById(60L)).thenReturn(template);
        var advanced = mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);
        assertEquals("该站需完成对应任务后才能打卡", arrive(null, null).get("msg"));
        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        // 跳过照片不是现场证明:还没开局时仍要起点 300 米内的定位。
        assertEquals("ARRIVE_LOCATION_MISSING", arrive(null, null).get("errorCode"));
        verifyNoProgressAndNoReward();
        when(fixture(IShopDayProofService.class, "shopDayProofService").runStarted(eq(PLAYER), eq(ACTIVITY), any())).thenReturn(true);
        assertEquals(200, arrive(null, null).get("code"));
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void photoSkipDoesNotFinishScanStopsPhotoFiltersOrStores() {
        var advanced = freeCollectStation(2, true, false);
        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        assertEquals("该站需完成对应任务后才能打卡", arrive(null, null).get("msg"));
        fixture(ICmsTopicService.class, "cmsTopicService").selectCmsTopicById(TOPIC)
                .setProductType(com.chengyinhub.common.constant.PlayMode.LINEAR_ORIENTEERING);
        CmsMemberTemplate template = templateService.selectCmsMemberTemplateById(60L);
        template.setSensorType("filter_shot");
        assertEquals("该站需完成对应任务后才能打卡", arrive(null, null).get("msg"));
        template.setSensorType(null); template.setValidationMethod(4);
        assertEquals("该站需完成对应任务后才能打卡", arrive(null, null).get("msg"));
        verifyNoProgressAndNoReward();
    }

    // ---- QA-451:主题路线(本局有主题配置、按发布冻结站点内容)上的「不拍照继续」 ----

    private static final String THEME_SNAPSHOT = "\"runtimeSnapshotVersion\":1,"
            + "\"themeConfig\":{\"schemaVersion\":1,\"hpName\":\"体力\","
            + "\"endings\":[{\"id\":\"walked\",\"title\":\"走完了\",\"fallback\":true,\"success\":true}]},";
    /** 新制冻结:判定方式冻在模板呈现里(contentSnapshotVersion=1)。 */
    private static final String FROZEN_PHOTO_STOP = "{\"contentSnapshotVersion\":1,\"templateId\":60,"
            + "\"nodePresentation\":{\"id\":46,\"topicId\":44,\"templateId\":60},"
            + "\"templatePresentation\":{\"title\":\"拍下路灯\",\"validationMethod\":2}}";
    /** 改动前开的局:老快照只有答案区的 validationMethod。 */
    private static final String LEGACY_PHOTO_STOP = "{\"validationMethod\":2}";

    private com.chengyinhub.business.service.IAdvancedGameRuntimeService themedPhotoRun(String frozenStop,
            com.chengyinhub.business.domain.route.TopicRouteState next) {
        fixture(ICmsTopicService.class, "cmsTopicService").selectCmsTopicById(TOPIC)
                .setProductType(com.chengyinhub.common.constant.PlayMode.LINEAR_ORIENTEERING);
        node.setTemplateId(60L);
        // 草稿已改成到点即完成:本局仍按冻结的拍照站判,不读当前模板。
        CmsMemberTemplate draft = new CmsMemberTemplate(); draft.setValidationMethod(0);
        when(templateService.selectCmsMemberTemplateById(60L)).thenReturn(draft);
        BasicPlayCommandFixtures.routeVersion(controller, ACTIVITY, TOPIC, 3);
        com.chengyinhub.business.mapper.TopicRouteSessionMapper routes = fixture(
                com.chengyinhub.business.mapper.TopicRouteSessionMapper.class, "playCommandRouteMapper");
        routes.selectCurrentByOwner(ACTIVITY, TOPIC, PLAYER).setConfigSnapshotJson(
                "{" + THEME_SNAPSHOT + "\"nodeAnswers\":{\"" + NODE + "\":" + frozenStop + "}}");
        var route = mock(com.chengyinhub.business.service.ITopicRouteRuntimeService.class);
        when(route.canPlay(eq(PLAYER), eq(TOPIC), eq(ACTIVITY), eq(NODE), any())).thenReturn(true);
        PlayNodeAccessTestFixtures.setField(controller, "topicRouteRuntimeService", route);
        var coordinator = mock(com.chengyinhub.web.service.TopicRouteCompletionCoordinator.class);
        when(coordinator.advanceOriginal(eq(PLAYER), eq(TOPIC), eq(ACTIVITY), eq(NODE), eq(99L), any(), eq(3),
                eq("player-node-progress:701"), any(), any())).thenReturn(next);
        PlayNodeAccessTestFixtures.setField(controller, "topicRouteCompletionCoordinator", coordinator);
        var advanced = mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        // 跳过与留念照都只是记录不是核验:奖励封顶同一档(真服务见 AdvancedGameRuntimeServiceImplTest)。
        when(advanced.rewardCappedToXpBadge(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);
        PlayNodeAccessTestFixtures.setField(controller, "photoUploadFactVerifier",
                (com.chengyinhub.web.service.play.PlayPhotoCommandApplication.PlayPhotoUploadFactVerifier) (picUrl, memberId) -> { });
        when(fixture(IShopDayProofService.class, "shopDayProofService").runStarted(eq(PLAYER), eq(ACTIVITY), any())).thenReturn(true);
        when(progressService.insertPlayerNodeProgress(any())).thenAnswer(call -> {
            call.<PlayerNodeProgress>getArgument(0).setId(701L); return 1;
        });
        when(completionAwardService.grantOnce(anyLong(), anyLong(), anyLong(), any(), any())).thenReturn(new TopicCompletionAwardVO());
        return advanced;
    }

    private static com.chengyinhub.business.domain.route.TopicRouteState routeAt(Long current, String status) {
        var state = new com.chengyinhub.business.domain.route.TopicRouteState();
        state.setRouteMode("LINEAR"); state.setStatus(status); state.setSessionId(99L); state.setVersion(4);
        state.setCurrentNodeId(current);
        return state;
    }

    /** 本次完成带出的全部奖励写入(积分、成长、徽章、掉落、券、通关奖)与路线推进参数,用来比对跳过与交照片。 */
    private java.util.List<String> rewardAndRouteCalls() {
        java.util.List<String> calls = new java.util.ArrayList<>();
        for (Object rewards : new Object[] { pointsAwardService, progressionService, completionAwardService,
                fixture(IGrowthService.class, "growthService"), fixture(IRewardDropService.class, "rewardDropService"),
                fixture(ISmsCouponHistoryService.class, "smsCouponHistoryService") })
            for (var call : org.mockito.Mockito.mockingDetails(rewards).getInvocations())
                calls.add(call.getMethod().getName() + java.util.Arrays.toString(call.getArguments()));
        for (var call : org.mockito.Mockito.mockingDetails(PlayNodeAccessTestFixtures.getField(controller,
                "topicRouteCompletionCoordinator")).getInvocations()) {
            Object[] args = call.getArguments().clone();
            args[5] = "<routeActionId>"; // 每次请求自带的动作标识,其余参数必须一致
            calls.add(call.getMethod().getName() + java.util.Arrays.toString(args));
        }
        java.util.Collections.sort(calls);
        return calls;
    }

    private void clearRewardAndRouteCalls() {
        org.mockito.Mockito.clearInvocations(pointsAwardService, progressionService, completionAwardService,
                fixture(IGrowthService.class, "growthService"), fixture(IRewardDropService.class, "rewardDropService"),
                fixture(ISmsCouponHistoryService.class, "smsCouponHistoryService"),
                PlayNodeAccessTestFixtures.getField(controller, "topicRouteCompletionCoordinator"));
    }

    @Test
    void themedRunConfirmedPhotoSkipFinishesTheStopWithThePhotoRewardOnceAndOpensTheNextStop() throws Exception {
        var advanced = themedPhotoRun(FROZEN_PHOTO_STOP, routeAt(47L, "ACTIVE"));
        assertEquals("该站需完成对应任务后才能打卡", arrive(null, null).get("msg"), "冻结的是拍照站,不按草稿到点即完成");
        verifyNoProgressAndNoReward();

        AjaxResult photo = BasicPlayCommandFixtures.photo(controller, ACTIVITY.toString(), NODE.toString(),
                "/profile/upload/2026/12/25/0123456789abcdef0123456789abcdef.jpg", null, "themed-photo", 3);
        assertEquals(200, photo.get("code"), String.valueOf(photo));
        java.util.List<String> photoRewards = rewardAndRouteCalls();
        org.junit.jupiter.api.Assertions.assertTrue(photoRewards.stream().anyMatch(call -> call.startsWith("advanceOriginal"))
                && photoRewards.stream().anyMatch(call -> call.startsWith("onNodeDone")), "交照片确实收了尾:" + photoRewards);
        clearRewardAndRouteCalls();

        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        AjaxResult skip = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "themed-skip", 3, null);
        assertEquals(200, skip.get("code"), String.valueOf(skip));
        Map<?, ?> data = (Map<?, ?>) skip.get("data");
        assertEquals(Boolean.TRUE, data.get("firstTime"), "这一站完成了");
        assertEquals("XP_BADGE_ONLY", data.get("rewardCeiling"));
        assertEquals(47L, ((com.chengyinhub.business.domain.route.TopicRouteState) data.get("routeState")).getCurrentNodeId(), "下一站打开");
        assertEquals(photoRewards, rewardAndRouteCalls(), "跳过与交照片:同样的奖励、同样的路线推进");
        verify(pointsAwardService, never()).award(anyLong(), anyLong(), anyLong(), any());
        verify(progressionService).onNodeDone(PLAYER);

        // 同一请求重发:原样回执,不再发奖、不再推进。
        clearRewardAndRouteCalls();
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        AjaxResult replay = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "themed-skip", 3, null);
        assertEquals(json.readTree(json.writeValueAsBytes(skip)), json.readTree(json.writeValueAsBytes(replay)));
        assertEquals(java.util.List.of(), rewardAndRouteCalls(), "重发不发第二份奖励");
    }

    @Test
    void themedRunPhotoSkipAgainAfterFinishingNeverPaysASecondReward() {
        var advanced = themedPhotoRun(FROZEN_PHOTO_STOP, routeAt(47L, "ACTIVE"));
        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        assertEquals(200, BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "themed-skip-first", 3, null).get("code"));
        clearRewardAndRouteCalls();
        // 换了请求标识再点一次:进度行已在(唯一键冲突),只回「该节点已完成」。
        PlayerNodeProgress done = new PlayerNodeProgress();
        done.setId(701L); done.setMemberId(PLAYER); done.setActivityId(ACTIVITY); done.setTopicId(TOPIC);
        done.setNodeId(NODE); done.setStatus(1);
        when(progressService.selectPlayerNodeProgressList(any())).thenReturn(Collections.singletonList(done));
        org.mockito.Mockito.doThrow(new org.springframework.dao.DuplicateKeyException("uk_progress"))
                .when(progressService).insertPlayerNodeProgress(any());
        AjaxResult again = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "themed-skip-again", 3, null);
        assertEquals(200, again.get("code"));
        assertEquals("该节点已完成", again.get("msg"));
        assertEquals(Boolean.FALSE, ((Map<?, ?>) again.get("data")).get("firstTime"));
        verify(pointsAwardService, never()).award(anyLong(), anyLong(), anyLong(), any());
        verify(progressionService, never()).onNodeDone(anyLong());
        verify(fixture(IGrowthService.class, "growthService"), never()).addExp(anyLong(), org.mockito.ArgumentMatchers.anyInt(), any());
    }

    @Test
    void themedRunUnconfirmedPhotoSkipFinishesNothing() {
        themedPhotoRun(FROZEN_PHOTO_STOP, routeAt(47L, "ACTIVE"));
        AjaxResult refused = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "themed-not-confirmed", 3, null);
        assertEquals("TASK_REQUIRED", refused.get("errorCode"));
        verifyNoProgressAndNoReward();
        verify(fixture(IGrowthService.class, "growthService"), never()).addExp(anyLong(), org.mockito.ArgumentMatchers.anyInt(), any());
        org.mockito.Mockito.verifyNoInteractions(PlayNodeAccessTestFixtures.getField(controller, "topicRouteCompletionCoordinator"));
    }

    @Test
    void themedRunLastStopSkippedEndsTheRunNormally() {
        var advanced = themedPhotoRun(FROZEN_PHOTO_STOP, routeAt(null, "COMPLETED"));
        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        PlayerNodeProgress done = new PlayerNodeProgress();
        done.setMemberId(PLAYER); done.setActivityId(ACTIVITY); done.setTopicId(TOPIC); done.setNodeId(NODE); done.setStatus(1);
        when(progressService.selectPlayerNodeProgressList(any())).thenReturn(Collections.singletonList(done));
        AjaxResult last = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "themed-skip-last", 3, null);
        assertEquals(200, last.get("code"), String.valueOf(last));
        Map<?, ?> data = (Map<?, ?>) last.get("data");
        assertEquals(Boolean.TRUE, data.get("completed"), "最后一站收尾即通关");
        assertEquals("COMPLETED", ((com.chengyinhub.business.domain.route.TopicRouteState) data.get("routeState")).getStatus());
        // 通关奖与拍照站同口径封顶:只发探索值、徽章与通关勋章,发一次。
        verify(completionAwardService).grantOnce(PLAYER, TOPIC, ACTIVITY, null,
                com.chengyinhub.common.constant.RewardPolicy.XP_BADGE_ONLY);
        verify(completionAwardService, never()).grantOnce(anyLong(), anyLong(), anyLong(), any());
    }

    @Test
    void themedRunFrozenBeforeThisChangeStillFinishesBySkip() {
        var advanced = themedPhotoRun(LEGACY_PHOTO_STOP, routeAt(47L, "ACTIVE"));
        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        AjaxResult skip = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "legacy-skip", 3, null);
        assertEquals(200, skip.get("code"), String.valueOf(skip));
        assertEquals(Boolean.TRUE, ((Map<?, ?>) skip.get("data")).get("firstTime"));
        verify(progressionService).onNodeDone(PLAYER);
        verify(templateService, never()).selectCmsMemberTemplateById(60L);
    }

    @Test
    void themedTaskRunConfirmedPhotoSkipRecordsTheArrivalForTheTaskWithoutTheOldNodeReward() {
        var advanced = themedPhotoRun(FROZEN_PHOTO_STOP, routeAt(47L, "ACTIVE"));
        var route = fixture(com.chengyinhub.business.service.ITopicRouteRuntimeService.class, "topicRouteRuntimeService");
        when(route.genericPlayer(PLAYER, TOPIC, ACTIVITY)).thenReturn(true);
        when(route.nodeArrivalConfig(PLAYER, TOPIC, ACTIVITY, NODE)).thenReturn(new com.fasterxml.jackson.databind.ObjectMapper()
                .createObjectNode().put("longitude", NODE_LNG).put("latitude", NODE_LAT));
        when(route.recordPlayerArrival(eq(PLAYER), eq(TOPIC), eq(ACTIVITY), eq(NODE), eq("task-skip"), eq(3), eq("GPS")))
                .thenReturn(Collections.singletonMap("version", 4));
        assertEquals("TASK_REQUIRED", BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "task-not-confirmed", 3, null).get("errorCode"), "没确认不记到达");
        verify(route, never()).recordPlayerArrival(anyLong(), anyLong(), anyLong(), anyLong(), any(), any(), any());

        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        when(fixture(com.chengyinhub.business.mapper.CmsRegistrationMapper.class, "cmsRegistrationMapper")
                .markFirstSuccessfulScan(anyLong(), anyLong(), anyLong(), anyLong(), any())).thenReturn(1);
        AjaxResult skip = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "task-skip", 3, null);
        assertEquals(200, skip.get("code"), String.valueOf(skip));
        assertEquals(Collections.singletonMap("version", 4), ((Map<?, ?>) skip.get("data")).get("themeRuntime"));
        verify(route).recordPlayerArrival(PLAYER, TOPIC, ACTIVITY, NODE, "task-skip", 3, "GPS");
        // 任务局的奖励只由任务结算发,到达这一步不走旧节点奖励链。
        verifyNoProgressAndNoReward();
        org.mockito.Mockito.verifyNoInteractions(PlayNodeAccessTestFixtures.getField(controller, "topicRouteCompletionCoordinator"));
    }

    @Test
    void themedRunLockedStopCannotBeFinishedBySkip() {
        var advanced = themedPhotoRun(FROZEN_PHOTO_STOP, routeAt(47L, "ACTIVE"));
        when(advanced.photoSkippedAtStation(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        var route = fixture(com.chengyinhub.business.service.ITopicRouteRuntimeService.class, "topicRouteRuntimeService");
        when(route.canPlay(eq(PLAYER), eq(TOPIC), eq(ACTIVITY), eq(NODE), any())).thenReturn(false);
        AjaxResult locked = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "locked-skip", 3, null);
        assertNotEquals(200, locked.get("code"));
        assertEquals("该地点尚未解锁", locked.get("msg"));
        verifyNoProgressAndNoReward();
        org.mockito.Mockito.verifyNoInteractions(PlayNodeAccessTestFixtures.getField(controller, "topicRouteCompletionCoordinator"));
    }

    @Test
    void freeCollectStoreArrivalAloneCannotFinishAnAdvancedScan() {
        freeCollectStation(4, true, false);
        assertEquals("该站需完成对应任务后才能打卡", arrive(null, null).get("msg"));
        verifyNoProgressAndNoReward();
        verify(fixture(IShopDayProofService.class, "shopDayProofService"), never())
                .markGameDone(anyLong(), anyLong(), anyLong(), anyLong());
    }

    @Test
    void freeCollectStoreProofWithoutCheckinCannotCreateArrivalOrCompletion() {
        freeCollectStation(4, false, true);
        // F08:实体店不再只认扫码;未到店时 /arrive 走「我已到店」定位判定,没带定位就拒,不写到店也不完成。
        assertEquals("ARRIVE_LOCATION_MISSING", arrive(null, null).get("errorCode"));
        verifyNoProgressAndNoReward();
        verify(fixture(IShopDayProofService.class, "shopDayProofService"), never()).markArrived(anyLong(), anyLong(), any());
    }

    @Test
    void freeCollectStoreOrdinaryArrivalCannotUseASolvedGameAsStationProof() {
        var advanced = freeCollectStation(0, true, true);
        when(advanced.solvedForArrival(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(true);
        // 已到店再点「我已到店」:幂等回执,解开的玩法不当到站凭证、不发分不完成。
        assertEquals("已到店", arrive(NODE_LNG, NODE_LAT).get("msg"));
        verify(advanced, never()).hasStationGameProof(anyLong(), anyLong(), anyLong(), anyLong());
        verifyNoProgressAndNoReward();
    }

    // ---- F08 3.2 / FE-STORY 5.2:自由探索 300 米内点「我已到店」 ----
    // 纬度 0.00255° ≈ 284m,0.00279° ≈ 310m,0.00432° ≈ 480m(1° ≈ 111.2km)

    private PlayerNodeProgress stubStoreArrival() {
        PlayerNodeProgress row = new PlayerNodeProgress();
        row.setId(9100L); row.setMemberId(PLAYER); row.setActivityId(ACTIVITY); row.setTopicId(TOPIC);
        row.setNodeId(NODE); row.setPlayInstanceId("run-1"); row.setCheckinTime(new Date());
        when(fixture(IShopDayProofService.class, "shopDayProofService").markArrived(eq(PLAYER), eq(ACTIVITY), any()))
                .thenReturn(row);
        // 到店即开始使用这张票(与扫码同一个首次使用时间)
        when(fixture(com.chengyinhub.business.mapper.CmsRegistrationMapper.class, "cmsRegistrationMapper")
                .markFirstSuccessfulScan(any(), any(), any(), any(), any())).thenReturn(1);
        return row;
    }

    private AjaxResult storeTap(String latitude, String accuracy) {
        return BasicPlayCommandFixtures.arrive(controller, String.valueOf(ACTIVITY), String.valueOf(NODE),
                NODE_LNG, latitude, null, null, null, accuracy);
    }

    @Test
    void freeCollectStoreTapWithinThreeHundredMetresRecordsGeoTapArrivalAndVisit() {
        freeCollectStation(0, false, false);
        PlayerNodeProgress row = stubStoreArrival();
        IShopDayProofService proof = fixture(IShopDayProofService.class, "shopDayProofService");

        AjaxResult result = storeTap("31.23295", "5");

        assertEquals(200, result.get("code"));
        assertEquals("已到店", result.get("msg"));
        verify(proof).recordArrivalSource(row, com.chengyinhub.business.service.support.ArrivalSource.GEO_TAP);
        verify(proof).markVisited(eq(row), any(), eq(com.chengyinhub.business.service.support.FreeExploreVisit.METHOD_GPS),
                eq(NODE_LNG), eq("31.23295"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void freeCollectStoreTapBeyondRadiusIsRejectedWithDistance() {
        freeCollectStation(0, false, false);
        AjaxResult result = storeTap("31.23319", "5");

        assertEquals("ARRIVE_TOO_FAR", result.get("errorCode"));
        assertEquals(310L, result.get("distanceMeters"));
        assertEquals("离这里还有约 310 米", result.get("msg"));
        verify(fixture(IShopDayProofService.class, "shopDayProofService"), never()).markArrived(anyLong(), anyLong(), any());
        verifyNoProgressAndNoReward();
    }

    @Test
    void freeCollectStoreTapUsesConfiguredRadiusUpToFiveHundredMetres() {
        freeCollectStation(0, false, false);
        stubStoreArrival();
        when(fixture(IShopDayProofService.class, "shopDayProofService").visitConfig(NODE))
                .thenReturn(new com.chengyinhub.business.domain.FreeExploreVisitConfig(NODE, 0, 500));

        assertEquals(200, storeTap("31.23472", "5").get("code"));
    }

    @Test
    void freeCollectStoreConfiguredForScanRejectsLocation() {
        freeCollectStation(0, false, false);
        when(fixture(IShopDayProofService.class, "shopDayProofService").visitConfig(NODE))
                .thenReturn(new com.chengyinhub.business.domain.FreeExploreVisitConfig(NODE, 1, null));

        AjaxResult result = storeTap(NODE_LAT, "5");

        assertEquals("VISIT_SCAN_REQUIRED", result.get("errorCode"));
        verify(fixture(IShopDayProofService.class, "shopDayProofService"), never()).markArrived(anyLong(), anyLong(), any());
    }

    @Test
    void freeCollectStoreTapWithPoorAccuracyAsksToRetry() {
        freeCollectStation(0, false, false);
        AjaxResult result = storeTap(NODE_LAT, "250");

        assertEquals("ARRIVE_ACCURACY_LOW", result.get("errorCode"));
        assertEquals("定位不准，再试一次", result.get("msg"));
    }

    @Test
    void freeCollectStoreCurrentPhotoProofCompletesGameWithoutRedeemingOrEconomicRewards() {
        freeCollectStation(2, true, true);
        assertFreeCollectGameCompletion();
    }

    @Test
    void freeCollectStoreCurrentScanProofCompletesOnceAcrossReceiptReplayAndNewIntent() {
        freeCollectStation(4, true, true);
        assertFreeCollectGameCompletion();
    }

    @Test
    void freeCollectStoreVerifiedProofStillMustPassTheExistingCompletionGate() {
        var advanced = freeCollectStation(4, true, true);
        when(advanced.completeGate(PLAYER, ACTIVITY, TOPIC, NODE))
                .thenThrow(new com.chengyinhub.common.exception.ServiceException("原局任务尚未通过"));
        AjaxResult result = arrive(null, null);
        assertEquals("ADVANCED_FIRST", result.get("errorCode"));
        assertEquals("原局任务尚未通过", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void freeCollectStoreProofCannotBypassPendingCompassOrRewriteArrival() {
        var advanced = freeCollectStation(4, true, true);
        var route = mock(com.chengyinhub.business.service.ITopicRouteRuntimeService.class);
        when(route.pendingCompassCheck(PLAYER, TOPIC, ACTIVITY, NODE)).thenReturn(true);
        PlayNodeAccessTestFixtures.setField(controller, "topicRouteRuntimeService", route);
        // The service's real D20 guard is covered by completedCompassCannotBypassTheCoLocatedOriginalCheck.
        when(advanced.completeGate(PLAYER, ACTIVITY, TOPIC, NODE)).thenAnswer(call -> {
            if (route.pendingCompassCheck(PLAYER, TOPIC, ACTIVITY, NODE))
                throw new com.chengyinhub.common.exception.ServiceException("请先完成本站 D20 检定", 409);
            return null;
        });
        assertEquals("请先完成本站 D20 检定", arrive(null, null).get("msg"));
        verify(advanced).completeGate(PLAYER, ACTIVITY, TOPIC, NODE);
        verify(fixture(IShopDayProofService.class, "shopDayProofService"), never()).markArrived(anyLong(), anyLong(), any());
        verifyNoProgressAndNoReward();
    }

    @Test
    void freeCollectStorePersonalRuntimeCannotBorrowTheLegacyCompletionOrArrivalWrite() {
        freeCollectStation(4, true, true);
        var route = mock(com.chengyinhub.business.service.ITopicRouteRuntimeService.class);
        when(route.genericPlayer(PLAYER, TOPIC, ACTIVITY)).thenReturn(true);
        when(route.nodeArrivalConfig(PLAYER, TOPIC, ACTIVITY, NODE)).thenReturn(
                new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode()
                        .put("longitude", NODE_LNG).put("latitude", NODE_LAT));
        PlayNodeAccessTestFixtures.setField(controller, "topicRouteRuntimeService", route);
        var session = new com.chengyinhub.business.domain.TopicRouteSession();
        session.setId(99L); session.setPlayInstanceId("default");
        session.setConfigSnapshotJson("{\"nodeAnswers\":{\"" + NODE + "\":{\"validationMethod\":4}}}");
        var denied = org.junit.jupiter.api.Assertions.assertThrows(com.chengyinhub.common.exception.ServiceException.class,
                () -> PlayNodeAccessTestFixtures.invokeMethod(controller, "arriveOnce", PLAYER,
                        ACTIVITY.toString(), NODE.toString(), null, null, null, "personal-proof", 0,
                        null, null, null, null, new com.chengyinhub.web.service.play.PlayOriginalRun(session, 99L, null, null)));
        assertEquals("通用个人任务请使用任务结算，不能领取旧节点奖励", denied.getMessage());
        verify(fixture(IShopDayProofService.class, "shopDayProofService"), never()).markArrived(anyLong(), anyLong(), any());
        verify(route, never()).recordPlayerArrival(anyLong(), anyLong(), anyLong(), anyLong(), any(), any(), any());
        verifyNoProgressAndNoReward();
    }

    @Test
    void freeCollectStoreSharedRuntimeCannotBorrowTheLegacyCompletionOrArrivalWrite() {
        freeCollectStation(4, true, true);
        var shared = mock(com.chengyinhub.business.service.IGameSessionRuntimeService.class);
        when(shared.sharedRouteSnapshot(PLAYER, TOPIC, ACTIVITY, NODE))
                .thenReturn(new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode());
        PlayNodeAccessTestFixtures.setField(controller, "gameSessionRuntimeService", shared);
        var route = mock(com.chengyinhub.business.service.ITopicRouteRuntimeService.class);
        var snapshot = new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode()
                .put("runtimeInstance", "game:90").put("authorityEpoch", 1);
        snapshot.putObject("nodeAnswers").putObject(NODE.toString()).put("validationMethod", 4);
        when(route.queryNodeContentSnapshot(PLAYER, TOPIC, ACTIVITY, NODE)).thenReturn(snapshot);
        when(route.nodeArrivalConfig(PLAYER, TOPIC, ACTIVITY, NODE)).thenReturn(
                new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode()
                        .put("longitude", NODE_LNG).put("latitude", NODE_LAT));
        PlayNodeAccessTestFixtures.setField(controller, "topicRouteRuntimeService", route);
        var denied = org.junit.jupiter.api.Assertions.assertThrows(com.chengyinhub.common.exception.ServiceException.class,
                () -> PlayNodeAccessTestFixtures.invokeMethod(controller, "arriveOnce", PLAYER,
                        ACTIVITY.toString(), NODE.toString(), null, null, null, "shared-proof", 0,
                        null, null, "game:90", 1, new com.chengyinhub.web.service.play.PlayOriginalRun(null, 90L, "game:90", 1)));
        assertEquals("共享局任务请使用本队任务结算入口", denied.getMessage());
        verify(fixture(IShopDayProofService.class, "shopDayProofService"), never()).markArrived(anyLong(), anyLong(), any());
        verify(shared, never()).recordSharedBasicArrival(anyLong(), anyLong(), anyLong(), anyLong(), any(), any(), any(), any());
        verifyNoProgressAndNoReward();
    }

    private com.chengyinhub.business.service.IAdvancedGameRuntimeService freeCollectStation(
            int validation, boolean arrived, boolean passed) {
        fixture(ICmsTopicService.class, "cmsTopicService").selectCmsTopicById(TOPIC)
                .setProductType(com.chengyinhub.common.constant.PlayMode.FREE_COLLECT);
        node.setTemplateId(60L);
        CmsMemberTemplate template = new CmsMemberTemplate();
        template.setValidationMethod(validation);
        template.setCouponId(91L);
        when(templateService.selectCmsMemberTemplateById(60L)).thenReturn(template);
        when(fixture(IShopDayProofService.class, "shopDayProofService").hasArrived(PLAYER, ACTIVITY, NODE))
                .thenReturn(arrived);
        var advanced = mock(com.chengyinhub.business.service.IAdvancedGameRuntimeService.class);
        when(advanced.hasStationGameProof(PLAYER, ACTIVITY, TOPIC, NODE)).thenReturn(passed);
        PlayNodeAccessTestFixtures.setField(controller, "advancedGameRuntimeService", advanced);
        return advanced;
    }

    private void assertFreeCollectGameCompletion() {
        PlayerNodeProgress row = new PlayerNodeProgress();
        row.setId(9001L); row.setMemberId(PLAYER); row.setActivityId(ACTIVITY);
        row.setTopicId(TOPIC); row.setNodeId(NODE); row.setStatus(0); row.setCheckinTime(new Date());
        when(progressService.selectPlayerNodeProgressList(any())).thenReturn(Collections.singletonList(row));
        when(progressService.insertPlayerNodeProgress(any()))
                .thenThrow(new org.springframework.dao.DuplicateKeyException("uk_progress"));
        IShopDayProofService proof = fixture(IShopDayProofService.class, "shopDayProofService");
        when(proof.markGameDone(PLAYER, ACTIVITY, TOPIC, NODE)).thenAnswer(call -> {
            if (row.getStatus() != 0) return false;
            row.setStatus(1); return true;
        });
        AjaxResult first = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "free-collect-station", null, null);
        assertEquals(200, first.get("code"));
        assertEquals(Boolean.TRUE, ((java.util.Map<?, ?>) first.get("data")).get("firstTime"));
        AjaxResult replay = BasicPlayCommandFixtures.arrive(controller, ACTIVITY.toString(), NODE.toString(),
                null, null, null, "free-collect-station", null, null);
        assertEquals(com.chengyinhub.common.utils.JsonUtils.toJsonString(first),
                com.chengyinhub.common.utils.JsonUtils.toJsonString(replay));
        AjaxResult duplicate = arrive(null, null);
        assertEquals(200, duplicate.get("code"));
        assertEquals(Boolean.FALSE, ((java.util.Map<?, ?>) duplicate.get("data")).get("firstTime"));
        assertEquals(Boolean.FALSE, ((java.util.Map<?, ?>) duplicate.get("data")).get("completed"));
        assertEquals(1, row.getStatus());
        verify(proof, org.mockito.Mockito.times(2)).markGameDone(PLAYER, ACTIVITY, TOPIC, NODE);
        verify(proof, never()).markArrived(anyLong(), anyLong(), any());
        verify(proof, never()).submitPhoto(anyLong(), anyLong(), anyLong(), any());
        verify(progressionService).onNodeDone(PLAYER);
        verify(fixture(IGrowthService.class, "growthService"))
                .addExp(org.mockito.ArgumentMatchers.eq(PLAYER), org.mockito.ArgumentMatchers.anyInt(),
                        org.mockito.ArgumentMatchers.eq("节点探索"));
        verify(pointsAwardService, never()).award(anyLong(), anyLong(), anyLong(), any());
        verify(fixture(ISmsCouponHistoryService.class, "smsCouponHistoryService"), never()).grantCouponById(anyLong(), anyLong());
        verify(fixture(IRewardDropService.class, "rewardDropService"), never()).rollDrop(anyLong(), anyLong(), anyLong(), anyLong(), anyLong());
        IPerkLedgerService ledger = fixture(IPerkLedgerService.class, "perkLedgerService");
        verify(ledger, never()).redeemChapter(anyLong(), anyLong(), anyLong(), anyLong());
        assertEquals(0, ledger.listEntitlements(REGISTRATION).get(0).getStatus());
        verify(completionAwardService, never()).grantOnce(anyLong(), anyLong(), anyLong(), any());
        verify(completionAwardService, never()).grantOnce(anyLong(), anyLong(), anyLong(), any(), any());
    }

    private <T> T fixture(Class<T> type, String field) {
        return type.cast(PlayNodeAccessTestFixtures.getField(controller, field));
    }

    private void stubGpsValidationNode()
    {
        node.setTemplateId(60L);
        CmsMemberTemplate tpl = new CmsMemberTemplate();
        tpl.setValidationMethod(5);
        when(templateService.selectCmsMemberTemplateById(60L)).thenReturn(tpl);
    }

    @Test
    void gpsValidationNodeMissingSiteCoordinateIsRejectedWithoutProgressOrReward()
    {
        stubGpsValidationNode();

        // 经、纬都缺
        node.setLongitude(null);
        node.setLatitude(null);
        AjaxResult both = arrive(NODE_LNG, NODE_LAT);
        assertNotEquals(200, both.get("code"), "vm=5 缺经纬不得当普通线上节点放行");
        assertEquals("站点未设坐标，暂时无法打卡", both.get("msg"));

        // 只缺纬
        node.setLongitude(NODE_LNG);
        node.setLatitude(null);
        AjaxResult latOnly = arrive(NODE_LNG, NODE_LAT);
        assertNotEquals(200, latOnly.get("code"), "vm=5 只缺纬同样拒绝");

        // 只缺经
        node.setLongitude(null);
        node.setLatitude(NODE_LAT);
        AjaxResult lngOnly = arrive(NODE_LNG, NODE_LAT);
        assertNotEquals(200, lngOnly.get("code"), "vm=5 只缺经同样拒绝");

        verifyNoProgressAndNoReward();
    }

    @Test
    void gpsValidationNodeWithSiteCoordinateAndNearPlayerStillAdvances()
    {
        stubGpsValidationNode();

        AjaxResult result = arrive(NODE_LNG, NODE_LAT);

        assertEquals(200, result.get("code"), "vm=5 有站点坐标且玩家在附近必须放行");
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
        verify(progressionService).onNodeDone(PLAYER);
    }

    @Test
    void gpsValidationNodeWithFarPlayerIsStillRejected()
    {
        stubGpsValidationNode();

        AjaxResult result = arrive("121.6", "31.4");

        assertNotEquals(200, result.get("code"));
        assertEquals("离起点太远，请到起点 300 米内再开始", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    @Test
    void plainOnlineNodeWithoutCoordinatesStillArrives()
    {
        // 正控:普通无验证(未配模板)的纯线上节点没有坐标不是漏配,不能被 vm=5 规则误禁。
        node.setTemplateId(null);
        node.setLongitude(null);
        node.setLatitude(null);

        AjaxResult result = arrive(null, null);

        assertEquals(200, result.get("code"));
        verify(pointsAwardService).award(PLAYER, 12L, NODE, "节点打卡");
    }

    @Test
    void danglingTemplateIdNeverFallsThroughToArriveCompletion()
    {
        // G-R1:templateId 指向的模板行读不到(悬空引用)时,不能因 arriveValidationMethod=null
        // 就当普通线上节点放行;vm=5 节点更是缺坐标也照样完成。缺合同必须清楚失败且不推进。
        node.setTemplateId(61L);
        when(templateService.selectCmsMemberTemplateById(61L)).thenReturn(null);
        node.setLongitude(null);
        node.setLatitude(null);

        AjaxResult result = arrive(NODE_LNG, NODE_LAT);

        assertEquals(500, result.get("code"));
        assertEquals("该站配置异常，暂时无法打卡", result.get("msg"));
        verifyNoProgressAndNoReward();
    }

    // ---- CG-ALL-11 替代站 / 桌面完成(开局方式由开局闸原 owner IShopDayProofService 读写) ----

    private IShopDayProofService runStart;

    private void installRunModes()
    {
        runStart = mock(IShopDayProofService.class);
        com.chengyinhub.web.controller.api.PlayNodeAccessTestFixtures.setField(controller, "shopDayProofService", runStart);
        java.util.Map<String, Object> alt = new java.util.LinkedHashMap<>();
        alt.put("id", 7L);
        alt.put("name", "替代站");
        alt.put("longitude", "121.6");
        alt.put("latitude", "31.4");
        when(runStart.altStation(TOPIC, 7L)).thenReturn(alt);
    }

    private AjaxResult arriveWithStartMode(String longitude, String latitude, String startMode, String altStationId)
    {
        org.springframework.mock.web.MockHttpServletRequest request = new org.springframework.mock.web.MockHttpServletRequest();
        if (startMode != null) request.setParameter("startMode", startMode);
        if (altStationId != null) request.setParameter("altStationId", altStationId);
        org.springframework.web.context.request.RequestContextHolder.setRequestAttributes(
                new org.springframework.web.context.request.ServletRequestAttributes(request));
        try {
            return arrive(longitude, latitude);
        } finally {
            org.springframework.web.context.request.RequestContextHolder.resetRequestAttributes();
        }
    }

    @Test
    void deskStartNeedsNoLocationRecordsDeskAndCapsRewards()
    {
        installRunModes();
        when(runStart.deskRun(PLAYER, ACTIVITY, TOPIC)).thenReturn(true);
        AjaxResult result = arriveWithStartMode(null, null, "DESK", null);

        assertEquals(200, result.get("code"), String.valueOf(result));
        verify(runStart).recordRunStart(PLAYER, ACTIVITY, TOPIC, "DESK", null);
        verify(pointsAwardService, never()).award(anyLong(), anyLong(), anyLong(), any());
    }

    @Test
    void deskStartFailsClosedWhenModeCannotBeRecorded()
    {
        installRunModes();
        org.mockito.Mockito.doThrow(new IllegalStateException("开局方式暂时不可用"))
                .when(runStart).recordRunStart(PLAYER, ACTIVITY, TOPIC, "DESK", null);
        try {
            AjaxResult result = arriveWithStartMode(null, null, "DESK", null);
            assertNotEquals(200, result.get("code"));
        } catch (RuntimeException refused) {
            // 开局随之失败(异常外抛同样算拒绝)
        }
        verifyNoProgressAndNoReward();
    }

    @Test
    void altStartUsesAltStationFenceAndUnknownAltIsRejected()
    {
        installRunModes();
        AjaxResult unknown = arriveWithStartMode("121.6", "31.4", "ALT", "99");
        assertEquals("替代站不可用", unknown.get("msg"));
        verifyNoProgressAndNoReward();

        AjaxResult result = arriveWithStartMode("121.6", "31.4", "ALT", "7");
        assertEquals(200, result.get("code"), String.valueOf(result));
        verify(runStart).recordRunStart(PLAYER, ACTIVITY, TOPIC, "ALT", 7L);
    }

    @Test
    void normalStartClearsStaleModeAndUnknownModeIsIgnored()
    {
        installRunModes();
        assertEquals("离起点太远，请到起点 300 米内再开始", arriveWithStartMode("121.6", "31.4", "TELEPORT", null).get("msg"));
        AjaxResult result = arriveWithStartMode(NODE_LNG, NODE_LAT, null, null);
        assertEquals(200, result.get("code"));
        verify(runStart).recordRunStart(PLAYER, ACTIVITY, TOPIC, null, null);
        verify(runStart, never()).recordRunStart(any(), any(), any(), org.mockito.ArgumentMatchers.eq("DESK"), any());
    }
}
