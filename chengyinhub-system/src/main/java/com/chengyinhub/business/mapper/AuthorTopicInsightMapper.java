package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/**
 * r17-L16 §5 作者节点漏斗 + §6 先通关再发布 的只读聚合。只出计数，不出任何玩家身份。
 */
public interface AuthorTopicInsightMapper {

    /** 该主题的局数与完成局数（topic_route_session）：{runs, finished}。 */
    Map<String, Object> selectRunTotals(@Param("topicId") Long topicId);

    /** 主题节点（按章节、节点排序）：{nodeId, title}。 */
    List<Map<String, Object>> selectTopicNodes(@Param("topicId") Long topicId);

    /** 每节点到达 / 通过局数（player_node_progress，按 member+activity+play_instance 一局计一次）：{nodeId, reached, passed}。 */
    List<Map<String, Object>> selectNodeProgressCounts(@Param("topicId") Long topicId);

    /** 每节点用过提示的局数（play_attempt_log attempt_type=5，按 member+activity 计）：{nodeId, hintUsed}。 */
    List<Map<String, Object>> selectNodeHintCounts(@Param("topicId") Long topicId);

    /** 这些会员里是否有人在该主题上完成过一局（topic_route_session status=1）。 */
    int countCompletedRunsByMembers(@Param("topicId") Long topicId, @Param("memberIds") List<Long> memberIds);
}
