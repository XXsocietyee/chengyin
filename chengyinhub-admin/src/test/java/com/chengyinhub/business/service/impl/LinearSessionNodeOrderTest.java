package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * 线性局站序:state_json 是 MySQL JSON 列,读回来的 nodeStates 键序是 id 序(MySQL 重排对象键),开局顺序丢了。
 * 开局顺序另记在数组 nodeOrder(数组不会被重排)。圣诞颂歌把 id 最大的幽灵选择站挪到第二节 ——
 * 走完第一棵树下一站必须是选择站,而不是第二棵树(测试服实走 2026-12-14 复现)。
 */
class LinearSessionNodeOrderTest {

    private final ObjectMapper json = new ObjectMapper();

    private static CmsTopicNode node(long id) {
        CmsTopicNode n = new CmsTopicNode();
        n.setId(id);
        return n;
    }

    @SuppressWarnings("unchecked")
    private static List<Long> order(String stateJson, List<CmsTopicNode> live) throws Exception {
        TopicRouteRuntimeServiceImpl service = new TopicRouteRuntimeServiceImpl(null, null, null, null, null, null);
        Method m = TopicRouteRuntimeServiceImpl.class.getDeclaredMethod("linearSessionNodes", TopicRouteSession.class, List.class);
        m.setAccessible(true);
        TopicRouteSession session = new TopicRouteSession();
        session.setStateJson(stateJson);
        List<Long> ids = new ArrayList<>();
        for (CmsTopicNode n : (List<CmsTopicNode>) m.invoke(service, session, live)) ids.add(n.getId());
        return ids;
    }

    @Test
    void mysqlReorderedKeysStillFollowTheRunsStartingOrder() throws Exception {
        // MySQL 读回来的样子:nodeStates 键按 id 排;nodeOrder 数组保留开局顺序 21 → 24(选择) → 22 → 23
        String state = "{\"nodeStates\":{\"9920021\":\"COMPLETED\",\"9920022\":\"PLAYABLE\",\"9920023\":\"DISCOVERED_LOCKED\",\"9920024\":\"DISCOVERED_LOCKED\"},"
                + "\"nodeOrder\":[9920021,9920024,9920022,9920023]}";
        List<CmsTopicNode> live = Arrays.asList(node(9920021), node(9920022), node(9920023), node(9920024));
        assertEquals(Arrays.asList(9920021L, 9920024L, 9920022L, 9920023L), order(state, live));
    }

    @Test
    void runsWithoutNodeOrderKeepTheOldKeyOrder() throws Exception {
        String state = "{\"nodeStates\":{\"3\":\"COMPLETED\",\"1\":\"PLAYABLE\"}}";
        assertEquals(Arrays.asList(3L, 1L), order(state, Arrays.asList(node(1), node(2), node(3))));
    }

    @Test
    void preSnapshotSessionsKeepLiveNodes() throws Exception {
        assertEquals(Arrays.asList(2L, 1L), order("{}", Arrays.asList(node(2), node(1))));
    }

    @Test
    void nodeOrderRoundTripsAndStaysOutOfOldShapes() throws Exception {
        TopicRouteEngine.State empty = new TopicRouteEngine.State();
        assertFalse(json.writeValueAsString(empty).contains("nodeOrder"), "分支局 / 老局形状不变");
        TopicRouteEngine.State s = new TopicRouteEngine.State();
        s.getNodeOrder().addAll(Arrays.asList(5L, 9L, 7L));
        String text = json.writeValueAsString(s);
        assertTrue(text.contains("\"nodeOrder\":[5,9,7]"));
        assertEquals(Arrays.asList(5L, 9L, 7L), json.readValue(text, TopicRouteEngine.State.class).getNodeOrder());
        assertEquals(Arrays.asList(5L, 9L, 7L), s.copy().getNodeOrder());
    }
}
