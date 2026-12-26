package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.route.TopicRouteState;
import com.chengyinhub.business.domain.vo.NodeMerchantOverride;
import com.chengyinhub.business.service.INodeMerchantOverrideService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.support.PlayNodeAccessService;
import com.chengyinhub.common.constant.PlayMode;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * CG-SH04-P1-3:前置关解出前，这一站的地址文字不下发;解出后照常下发。
 * QA-454:进行中的非主题、非共享线性局,locked / lockReason 跟 /arrive 的路线顺序判据(stationAccess)走。
 */
class PlayNodeAddressLockTest {

    @Test
    void lockedStationHidesAddressUntilPredecessorSolved() {
        CmsTopicNode node = node();
        Map<String, Object> locked = project(node, Set.of(), PlayMode.LINEAR_ORIENTEERING);
        assertEquals(true, locked.get("locked"));
        assertNull(locked.get("address"));
        assertEquals(true, locked.get("addressHidden"));

        Map<String, Object> open = project(node, Set.of(10L), PlayMode.LINEAR_ORIENTEERING);
        assertEquals(false, open.get("locked"));
        assertEquals("第四个街角", open.get("address"));
        assertFalse(open.containsKey("addressHidden"));
    }

    @Test
    void freeExploreStoresKeepAddress() {
        Map<String, Object> view = project(node(), Set.of(), PlayMode.FREE_COLLECT);
        assertEquals("第四个街角", view.get("address"));
        assertFalse(view.containsKey("addressHidden"));
    }

    @Test
    void stationWithoutPredecessorKeepsAddress() {
        CmsTopicNode node = node();
        node.setUnlockAfterNodeId(null);
        Map<String, Object> view = project(node, Set.of(), PlayMode.LINEAR_ORIENTEERING);
        assertEquals("第四个街角", view.get("address"));
        assertTrue(!view.containsKey("addressHidden"));
    }

    // ---- QA-454:站点列表 locked / lockReason 与 /arrive 同一判据 ----

    private static TopicRouteState linearRun() {
        TopicRouteState route = new TopicRouteState();
        route.setRouteMode(TopicRouteState.LINEAR);
        route.setSessionId(99L);
        return route;
    }

    private static Map<String, Object> stop(long id, boolean done, boolean locked) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("nodeId", id);
        view.put("done", done);
        view.put("locked", locked);
        return view;
    }

    private static PlayNodeQueryApplication.NodeProjection listRead(TopicRouteState route, CmsTopic topic, int playMode,
            boolean registered, List<Map<String, Object>> views) {
        return new PlayNodeQueryApplication.NodeProjection(7L, true, 21L, 0L, null, registered, false, null,
                List.of(), List.of(), Map.of(), Map.of(), Set.of(1L), 0, Set.of(), views, null, playMode, topic, false, route);
    }

    private static PlayNodeQueryApplication listQuery(ITopicRouteRuntimeService routes) {
        PlayNodeQueryApplication query = new PlayNodeQueryApplication();
        ReflectionTestUtils.setField(query, "topicRouteRuntimeService", routes);
        return query;
    }

    @Test
    void runningLinearRunLocksExactlyTheStopsArriveRefuses() {
        ITopicRouteRuntimeService routes = mock(ITopicRouteRuntimeService.class);
        Map<Long, Boolean> access = new LinkedHashMap<>();
        access.put(1L, true); access.put(2L, true); access.put(3L, false); access.put(4L, false); access.put(5L, false);
        when(routes.stationAccess(7L, 21L, 0L)).thenReturn(access);
        List<Map<String, Object>> views = new ArrayList<>(List.of(
                stop(1, true, false),    // 第一站,已完成
                stop(2, false, true),    // 下一站:今天按前置站标了锁,/arrive 收 → 开
                stop(3, false, false),   // 再往后:今天开着,/arrive 拒 → 锁
                stop(4, false, true),    // 挂前置站且 /arrive 拒 → 锁
                stop(5, true, false),    // 已完成的站从不上锁,判据怎么说都一样
                stop(6, false, true)));  // 判据没给出结论(读失败)的站维持原口径
        listQuery(routes).applyRouteOrderLocks(listRead(linearRun(), null, PlayMode.LINEAR_ORIENTEERING, true, views));

        assertEquals(false, views.get(0).get("locked"));
        assertFalse(views.get(0).containsKey("lockReason"));
        assertEquals(false, views.get(1).get("locked"));
        assertFalse(views.get(1).containsKey("lockReason"));
        assertEquals(true, views.get(2).get("locked"));
        assertEquals(PlayNodeAccessService.ROUTE_ORDER_LOCKED, views.get(2).get("lockReason"));
        assertEquals("该地点尚未解锁", views.get(3).get("lockReason"), "与 /arrive 给玩家的原话一致");
        assertEquals(true, views.get(3).get("locked"));
        assertEquals(false, views.get(4).get("locked"));
        assertFalse(views.get(4).containsKey("lockReason"));
        assertEquals(true, views.get(5).get("locked"));
        assertFalse(views.get(5).containsKey("lockReason"));
    }

    /** 早先判据给这行写过锁定原因、路线判据放行时:locked=false 的行不能还带着旧原因。 */
    @Test
    void unlockedStopDropsTheOlderLockReason() {
        ITopicRouteRuntimeService routes = mock(ITopicRouteRuntimeService.class);
        Map<Long, Boolean> access = new LinkedHashMap<>();
        access.put(2L, true); access.put(3L, false); access.put(5L, false);
        when(routes.stationAccess(7L, 21L, 0L)).thenReturn(access);
        Map<String, Object> opened = stop(2, false, true);
        opened.put("lockReason", "需先完成前置站");
        Map<String, Object> stillLocked = stop(3, false, true);
        stillLocked.put("lockReason", "需先完成前置站");
        Map<String, Object> done = stop(5, true, true);
        done.put("lockReason", "需先完成前置站");
        Map<String, Object> untouched = stop(6, false, true);
        untouched.put("lockReason", "需先完成前置站");
        List<Map<String, Object>> views = new ArrayList<>(List.of(opened, stillLocked, done, untouched));
        listQuery(routes).applyRouteOrderLocks(listRead(linearRun(), null, PlayMode.LINEAR_ORIENTEERING, true, views));

        assertEquals(false, opened.get("locked"));
        assertFalse(opened.containsKey("lockReason"));
        assertEquals(true, stillLocked.get("locked"));
        assertEquals(PlayNodeAccessService.ROUTE_ORDER_LOCKED, stillLocked.get("lockReason"));
        assertEquals(false, done.get("locked"));
        assertFalse(done.containsKey("lockReason"));
        assertEquals("需先完成前置站", untouched.get("lockReason"), "判据没给结论的站维持原口径");
    }

    @Test
    void ruleFailureOrNoAnswerKeepsTodaysFields() {
        ITopicRouteRuntimeService routes = mock(ITopicRouteRuntimeService.class);
        when(routes.stationAccess(7L, 21L, 0L)).thenThrow(new IllegalStateException("路线状态不可用"));
        List<Map<String, Object>> views = new ArrayList<>(List.of(stop(2, false, false), stop(3, false, true)));
        listQuery(routes).applyRouteOrderLocks(listRead(linearRun(), null, PlayMode.LINEAR_ORIENTEERING, true, views));
        assertEquals(List.of(stop(2, false, false), stop(3, false, true)), views, "判据抛错:列表照常下发,字段维持原口径");

        doReturn(null).when(routes).stationAccess(7L, 21L, 0L);
        listQuery(routes).applyRouteOrderLocks(listRead(linearRun(), null, PlayMode.LINEAR_ORIENTEERING, true, views));
        assertEquals(List.of(stop(2, false, false), stop(3, false, true)), views, "不适用的局(无本局、已结束、主题局、分支局)");
    }

    @Test
    void otherRunsDoNotAskTheRouteRule() {
        ITopicRouteRuntimeService routes = mock(ITopicRouteRuntimeService.class);
        PlayNodeQueryApplication query = listQuery(routes);
        List<Map<String, Object>> views = new ArrayList<>(List.of(stop(2, false, false)));

        PlayNodeQueryApplication.NodeProjection shared = listRead(linearRun(), null, PlayMode.LINEAR_ORIENTEERING, true, views);
        shared.contentSnapshot = new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode().put("gameSessionId", 5L);
        query.applyRouteOrderLocks(shared);

        TopicRouteState branch = linearRun();
        branch.setRouteMode(TopicRouteState.BRANCH_GRAPH);
        query.applyRouteOrderLocks(listRead(branch, null, PlayMode.LINEAR_ORIENTEERING, true, views));

        TopicRouteState noSession = linearRun();
        noSession.setSessionId(null);
        query.applyRouteOrderLocks(listRead(noSession, null, PlayMode.LINEAR_ORIENTEERING, true, views));
        query.applyRouteOrderLocks(listRead(null, null, PlayMode.LINEAR_ORIENTEERING, true, views));

        CmsTopic beta = new CmsTopic();
        beta.setBetaFlag(1);
        query.applyRouteOrderLocks(listRead(linearRun(), beta, PlayMode.LINEAR_ORIENTEERING, true, views));

        query.applyRouteOrderLocks(listRead(linearRun(), null, PlayMode.FREE_COLLECT, true, views));
        query.applyRouteOrderLocks(listRead(linearRun(), null, PlayMode.LINEAR_ORIENTEERING, false, views));

        verify(routes, never()).stationAccess(any(), any(), any());
        assertEquals(List.of(stop(2, false, false)), views);
    }

    private Map<String, Object> project(CmsTopicNode node, Set<Long> completed, int playMode) {
        PlayNodeQueryApplication query = new PlayNodeQueryApplication();
        INodeMerchantOverrideService overrides = mock(INodeMerchantOverrideService.class);
        when(overrides.forNode(11L)).thenReturn(NodeMerchantOverride.empty());
        ReflectionTestUtils.setField(query, "nodeMerchantOverrideService", overrides);
        ReflectionTestUtils.setField(query, "playNodeContext", new PlayNodeContext());
        PlayNodeQueryApplication.NodeProjection read = new PlayNodeQueryApplication.NodeProjection(
                7L, true, 21L, 0L, null, true, false, null, List.of(node), List.of(),
                Map.of(), Map.of(), completed, 10, Set.of(), new ArrayList<>(), null, playMode, null, false, null);
        read.playableNodeIds = new HashSet<>();
        read.puzzleHintLevelByNode = Map.of();
        read.nodeNpcCache = new java.util.HashMap<>();
        read.nodeNpcCache.put(11L, null);
        read.merchantClosedCache = new java.util.HashMap<>();
        read.merchantClosedCache.put(null, false);
        read.entitlementByChapter = new java.util.HashMap<>();
        read.perkByChapterMerchant = new java.util.HashMap<>();
        read.inStoreLoadByChapter = new java.util.HashMap<>();
        read.capacityByChapter = new java.util.HashMap<>();
        read.nodeXpCache = new java.util.HashMap<>();
        read.visitConfigByNode = new java.util.HashMap<>();
        read.visitedChapterIds = new HashSet<>();
        read.placeChapterIds = new HashSet<>();
        read.teamVisitedChapterIds = new HashSet<>();
        return query.projectNodeBeforeRuntime(read, node).view();
    }

    private static CmsTopicNode node() {
        CmsTopicNode node = new CmsTopicNode();
        node.setId(11L);
        node.setTopicId(21L);
        node.setName("终点");
        node.setAddress("第四个街角");
        node.setUnlockAfterNodeId(10L);
        node.setStatus(1L);
        return node;
    }
}
