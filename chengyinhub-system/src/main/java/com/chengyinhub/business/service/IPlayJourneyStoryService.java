package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.TopicRouteSession;

import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * 主题级剧情配置的玩家只读求值(R8-STORY):阶段结算与结局。
 *
 * <p>一局状态只读 {@code topic_route_session.state_json};条件一律走
 * {@link com.chengyinhub.business.service.support.TopicRouteEngine#conditionsPass}。
 * 只读自己的局,不写任何表。
 */
public interface IPlayJourneyStoryService {

    /**
     * 本章节阶段结算:本章节点全部完成后才可取。
     *
     * @return changed(按 when 取句) / open / costs(本局带注册 label 的 tag) / hp / luck
     */
    default Map<String, Object> stageEnd(Long memberId, Long topicId, Long chapterId) {
        return stageEnd(memberId, topicId, null, chapterId);
    }
    Map<String, Object> stageEnd(Long memberId, Long topicId, Long activityId, Long chapterId);

    /**
     * 本局结局:本局 COMPLETED 后才可取。
     *
     * @return code/title/summary/epilogues(relation 三态)/exhibits/badge/costs/found/total
     */
    default Map<String, Object> ending(Long memberId, Long topicId) {
        return ending(memberId, topicId, null);
    }
    Map<String, Object> ending(Long memberId, Long topicId, Long activityId);

    /**
     * 玩家本人在这一局留言站写下的话(与结局「这一生的档案」的 notes 同一来源、同一口径),按站序:[{title, text}]。
     * 调用方须先确认 session 属于 memberId。
     */
    default List<Map<String, Object>> notesOf(Long memberId, TopicRouteSession session) {
        return Collections.emptyList();
    }
}
