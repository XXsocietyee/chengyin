package com.chengyinhub.business.service.author;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.AuthorTopicInsightMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** r17-L16 §5 作者节点漏斗：作者本人、聚合计数、无玩家身份。 */
class AuthorTopicFunnelServiceTest {
    private static final long TOPIC = 7201L, AUTHOR = 921L, STRANGER = 922L;
    private CmsTopicMapper topics;
    private AuthorTopicInsightMapper insight;
    private AuthorTopicFunnelService service;

    private static Map<String, Object> row(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    @BeforeEach
    void setUp() {
        topics = mock(CmsTopicMapper.class);
        insight = mock(AuthorTopicInsightMapper.class);
        service = new AuthorTopicFunnelService(topics, insight);
        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC); topic.setMemberId(AUTHOR);
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        when(insight.selectRunTotals(TOPIC)).thenReturn(row("runs", 120L, "finished", new java.math.BigDecimal("40")));
        when(insight.selectTopicNodes(TOPIC)).thenReturn(Arrays.asList(
                row("nodeId", 11L, "title", "第一站"), row("nodeId", 12L, "title", "第二站"), row("nodeId", 13L, "title", "终点")));
        when(insight.selectNodeProgressCounts(TOPIC)).thenReturn(Arrays.asList(
                row("nodeId", 11L, "reached", 120L, "passed", 110L),
                row("nodeId", 12L, "reached", 110L, "passed", 90L),
                row("nodeId", 13L, "reached", 45L, "passed", 40L)));
        when(insight.selectNodeHintCounts(TOPIC)).thenReturn(Arrays.asList(row("nodeId", 12L, "hintUsed", 12L)));
    }

    @Test
    @SuppressWarnings("unchecked")
    void authorSeesPerNodeAggregates() throws Exception {
        Map<String, Object> view = service.funnel(AUTHOR, TOPIC);
        assertEquals(TOPIC, view.get("topicId"));
        assertEquals(120L, view.get("runs"));
        assertEquals(40L, view.get("finished"));
        List<Map<String, Object>> nodes = (List<Map<String, Object>>) view.get("nodes");
        assertEquals(3, nodes.size());
        assertEquals(row("nodeId", 11L, "title", "第一站", "order", 1, "reached", 120L, "passed", 110L,
                "hintUsed", 0L, "dropAfter", 10L), nodes.get(0));
        assertEquals(12L, nodes.get(1).get("hintUsed"));
        assertEquals(65L, nodes.get(1).get("dropAfter"));
        assertEquals(5L, nodes.get(2).get("dropAfter"), "最后一站 = 到达 − 通过");
        String body = new ObjectMapper().writeValueAsString(view);
        assertFalse(body.contains("memberId"), body);
    }

    @Test
    void nodeWithoutProgressCountsZero() {
        when(insight.selectNodeProgressCounts(TOPIC)).thenReturn(java.util.Collections.emptyList());
        when(insight.selectRunTotals(TOPIC)).thenReturn(null);
        Map<String, Object> view = service.funnel(AUTHOR, TOPIC);
        assertEquals(0L, view.get("runs"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> nodes = (List<Map<String, Object>>) view.get("nodes");
        assertEquals(0L, nodes.get(0).get("reached"));
        assertEquals(0L, nodes.get(0).get("dropAfter"));
    }

    @Test
    void nonAuthorAndMissingTopicGetSameRefusalWithoutAggregates() {
        ServiceException stranger = assertThrows(ServiceException.class, () -> service.funnel(STRANGER, TOPIC));
        assertEquals("无权查看", stranger.getMessage());
        ServiceException missing = assertThrows(ServiceException.class, () -> service.funnel(AUTHOR, 999L));
        assertEquals("无权查看", missing.getMessage());
        verify(insight, never()).selectRunTotals(anyLong());
        verify(insight, never()).selectNodeProgressCounts(anyLong());
        assertThrows(ServiceException.class, () -> service.funnel(null, TOPIC));
    }

    @Test
    void mapperXmlParsesAndStaysAggregate() throws Exception {
        Configuration configuration = new Configuration();
        String resource = "mapper/business/AuthorTopicInsightMapper.xml";
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
        String ns = "com.chengyinhub.business.mapper.AuthorTopicInsightMapper.";
        Map<String, Object> params = new HashMap<>();
        params.put("topicId", TOPIC);
        params.put("memberIds", Arrays.asList(AUTHOR, STRANGER));
        String progress = configuration.getMappedStatement(ns + "selectNodeProgressCounts").getBoundSql(params).getSql()
                .replaceAll("\\s+", " ").toLowerCase();
        assertTrue(progress.contains("from player_node_progress"), progress);
        assertTrue(progress.contains("group by node_id"), progress);
        assertFalse(progress.matches(".*select\\s+member_id.*"), progress);
        String hints = configuration.getMappedStatement(ns + "selectNodeHintCounts").getBoundSql(params).getSql().toLowerCase();
        assertTrue(hints.contains("attempt_type = 5"), hints);
        String cleared = configuration.getMappedStatement(ns + "countCompletedRunsByMembers").getBoundSql(params).getSql()
                .replaceAll("\\s+", " ").toLowerCase();
        assertTrue(cleared.contains("status = 1"), cleared);
        assertTrue(cleared.contains("member_id in ( ? , ? )") || cleared.contains("member_id in (?,?)") || cleared.contains("member_id in ( ?,? )")
                || cleared.replace(" ", "").contains("member_idin(?,?)"), cleared);
    }
}
