package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.TopicRouteAction;
import com.chengyinhub.business.domain.TopicRouteSession;
import org.apache.ibatis.annotations.Param;

import java.util.List;

public interface TopicRouteSessionMapper {
    String selectMemberNickname(@Param("memberId") Long memberId);
    int insertSession(TopicRouteSession session);
    TopicRouteSession selectAccessibleByIdForUpdate(@Param("id") Long id,@Param("memberId") Long memberId);
    List<TopicRouteSession> selectHistoryPage(@Param("memberId") Long memberId,@Param("topicId") Long topicId,@Param("beforeSessionId") Long beforeSessionId,@Param("limit") int limit);
    List<String> selectEndingResults(@Param("memberId") Long memberId, @Param("topicId") Long topicId);
    /** r17 L12 结局图鉴:本主题各结局的玩家数(每人每个结局只算一次)。只读聚合,不建表。行键 endingId / players。 */
    List<java.util.Map<String, Object>> selectEndingShares(@Param("topicId") Long topicId);
    /** r17 L12 结局图鉴:本主题达成过任一结局的玩家数(全城占比的分母)。 */
    int countEndingPlayers(@Param("topicId") Long topicId);
    int countRuns(@Param("activityId") Long activityId,@Param("topicId") Long topicId,@Param("memberId") Long memberId);
    TopicRouteSession selectCurrentByOwner(@Param("activityId") Long activityId, @Param("topicId") Long topicId, @Param("memberId") Long memberId);
    /** Same row as {@link #selectCurrentByOwner} with identity columns only (no config/state JSON). */
    TopicRouteSession selectCurrentIdentityByOwner(@Param("activityId") Long activityId, @Param("topicId") Long topicId, @Param("memberId") Long memberId);
    List<TopicRouteSession> selectHistory(@Param("memberId") Long memberId, @Param("topicId") Long topicId);
    TopicRouteSession selectByOwner(@Param("activityId") Long activityId, @Param("topicId") Long topicId,
                                    @Param("memberId") Long memberId,
                                    @Param("playInstanceId") String playInstanceId);
    /** 旧客户端未带场次时仅用于证明唯一局，最多取两条；禁止按最新局猜测。 */
    List<TopicRouteSession> selectMemberTopicSessions(@Param("memberId") Long memberId,
                                                     @Param("topicId") Long topicId);
    TopicRouteSession selectAccessibleById(@Param("id") Long id, @Param("memberId") Long memberId);
    /** 只读按主键取局(圣诞卡领取码核验:码里只有局号,店员不是局主);不加锁,不做归属过滤,调用方必须先核签名。 */
    TopicRouteSession selectById(@Param("id") Long id);
    List<TopicRouteSession> selectByOwners(@Param("scopes") List<TopicRouteSession> scopes);
    int updateStateCas(TopicRouteSession session);
    TopicRouteAction selectActionByAction(@Param("sessionId") Long sessionId, @Param("memberId") Long memberId,
                                          @Param("actionId") String actionId);
    TopicRouteAction selectActionByReceipt(@Param("sessionId") Long sessionId, @Param("receiptId") String receiptId);
    int insertAction(TopicRouteAction action);
    int updateActionResponse(@Param("id") Long id, @Param("responseJson") String responseJson);
    List<Long> selectDistinctMemberIdsByTopic(@Param("topicId") Long topicId, @Param("status") Integer status);
    int countDistinctMembersByTopic(@Param("topicId") Long topicId, @Param("status") Integer status);
    /** 本人所有已通关的路线局(status=1)，供勋章墙合并主题级 3D 金属通关勋章。 */
    List<TopicRouteSession> selectCompletedByMember(@Param("memberId") Long memberId);
}
