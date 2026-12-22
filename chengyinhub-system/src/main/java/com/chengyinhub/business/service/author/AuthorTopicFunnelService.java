package com.chengyinhub.business.service.author;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.AuthorTopicInsightMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.OwnershipUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * r17-L16 §5 作者节点漏斗：只有路线作者本人可看；输出只有节点标题和聚合计数，不含任何玩家身份。
 *
 * <p>来源：局数/完成局 = topic_route_session；到达/通过 = player_node_progress（一局 = member+activity+play_instance）；
 * 提示 = play_attempt_log（attempt_type=5 帮助请求，按 member+activity 计）。
 * dropAfter = 本节点到达 − 下一节点到达（最后一个节点 = 到达 − 通过），负数记 0。
 */
@Service
public class AuthorTopicFunnelService {

    public static final String NOT_AUTHOR = "无权查看";

    private final CmsTopicMapper topicMapper;
    private final AuthorTopicInsightMapper insightMapper;

    @Autowired
    public AuthorTopicFunnelService(CmsTopicMapper topicMapper, AuthorTopicInsightMapper insightMapper) {
        this.topicMapper = topicMapper;
        this.insightMapper = insightMapper;
    }

    public Map<String, Object> funnel(Long memberId, Long topicId) {
        if (memberId == null || memberId <= 0) throw new ServiceException("请先登录", 401);
        if (topicId == null || topicId <= 0) throw new ServiceException("参数不合规", 400);
        CmsTopic topic = topicMapper.selectCmsTopicById(topicId);
        if (topic == null || OwnershipUtils.notOwner(topic.getMemberId(), memberId)) {
            // 不存在与非作者同一回执，不让别人借此探测主题号
            throw new ServiceException(NOT_AUTHOR, 403);
        }
        Map<String, Object> totals = insightMapper.selectRunTotals(topicId);
        Map<Long, long[]> progress = new HashMap<>();
        for (Map<String, Object> row : nullSafe(insightMapper.selectNodeProgressCounts(topicId))) {
            Long nodeId = asLong(row.get("nodeId"));
            if (nodeId != null) progress.put(nodeId, new long[]{asCount(row.get("reached")), asCount(row.get("passed"))});
        }
        Map<Long, Long> hints = new HashMap<>();
        for (Map<String, Object> row : nullSafe(insightMapper.selectNodeHintCounts(topicId))) {
            Long nodeId = asLong(row.get("nodeId"));
            if (nodeId != null) hints.put(nodeId, asCount(row.get("hintUsed")));
        }

        List<Map<String, Object>> nodes = new ArrayList<>();
        int order = 0;
        for (Map<String, Object> row : nullSafe(insightMapper.selectTopicNodes(topicId))) {
            Long nodeId = asLong(row.get("nodeId"));
            if (nodeId == null) continue;
            long[] counts = progress.getOrDefault(nodeId, new long[]{0L, 0L});
            Map<String, Object> node = new LinkedHashMap<>();
            node.put("nodeId", nodeId);
            node.put("title", row.get("title") == null ? "" : String.valueOf(row.get("title")));
            node.put("order", ++order);
            node.put("reached", counts[0]);
            node.put("passed", counts[1]);
            node.put("hintUsed", hints.getOrDefault(nodeId, 0L));
            node.put("dropAfter", 0L);
            nodes.add(node);
        }
        for (int i = 0; i < nodes.size(); i++) {
            long reached = (Long) nodes.get(i).get("reached");
            long next = i + 1 < nodes.size() ? (Long) nodes.get(i + 1).get("reached") : (Long) nodes.get(i).get("passed");
            nodes.get(i).put("dropAfter", Math.max(0L, reached - next));
        }

        Map<String, Object> view = new LinkedHashMap<>();
        view.put("topicId", topicId);
        view.put("runs", totals == null ? 0L : asCount(totals.get("runs")));
        view.put("finished", totals == null ? 0L : asCount(totals.get("finished")));
        view.put("nodes", nodes);
        return view;
    }

    private static List<Map<String, Object>> nullSafe(List<Map<String, Object>> rows) {
        return rows == null ? new ArrayList<>() : rows;
    }

    private static Long asLong(Object value) {
        if (value instanceof Number) return ((Number) value).longValue();
        if (value == null) return null;
        try {
            return Long.valueOf(String.valueOf(value).trim());
        } catch (NumberFormatException invalid) {
            return null;
        }
    }

    private static long asCount(Object value) {
        Long parsed = asLong(value);
        return parsed == null || parsed < 0 ? 0L : parsed;
    }
}
