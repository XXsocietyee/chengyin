package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.TopicRouteSession;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * 线性局的站序:state_json 是 MySQL JSON 列,读回来的 nodeStates 键序是 id 序(MySQL 重排对象键)。
 * 冻结表只定这一局有哪些站,顺序必须跟当前游玩顺序 —— 圣诞颂歌把 id 最大的幽灵选择站挪到第二节,
 * 走完第一棵树下一站必须是选择站,而不是第二棵树。
 */
class LinearSessionNodeOrderTest {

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
    void frozenKeysInIdOrderStillFollowPlayOrder() throws Exception {
        // MySQL 读回来的样子:键按 id 排;游玩顺序(nodes(topicId))是 21 → 24(选择) → 22 → 23
        String state = "{\"nodeStates\":{\"9920021\":\"COMPLETED\",\"9920022\":\"PLAYABLE\",\"9920023\":\"DISCOVERED_LOCKED\",\"9920024\":\"DISCOVERED_LOCKED\"}}";
        List<CmsTopicNode> live = Arrays.asList(node(9920021), node(9920024), node(9920022), node(9920023));
        assertEquals(Arrays.asList(9920021L, 9920024L, 9920022L, 9920023L), order(state, live));
    }

    @Test
    void stationsAddedAfterSessionStartStayOut() throws Exception {
        String state = "{\"nodeStates\":{\"1\":\"COMPLETED\",\"3\":\"PLAYABLE\"}}";
        List<CmsTopicNode> live = Arrays.asList(node(3), node(2), node(1));
        assertEquals(Arrays.asList(3L, 1L), order(state, live));
    }

    @Test
    void preSnapshotSessionsKeepLiveNodes() throws Exception {
        List<CmsTopicNode> live = Arrays.asList(node(2), node(1));
        assertEquals(Arrays.asList(2L, 1L), order("{}", live));
    }
}
