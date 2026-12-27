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
    /** r17 L15 队友进度:这些成员各自当前这一局(只填 id / memberId / playInstanceId / status / currentNodeId)。 */
    List<TopicRouteSession> selectTeamRuns(@Param("activityId") Long activityId, @Param("topicId") Long topicId,
                                           @Param("memberIds") List<Long> memberIds);
    /** 本人在这些主题上各自最新的一局(只填 id / activityId / topicId / status / createTime),一次查完。 */
    List<TopicRouteSession> selectLatestByTopics(@Param("memberId") Long memberId, @Param("topicIds") java.util.Collection<Long> topicIds);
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
    /**
     * L13 反应式台词的「说过了」记忆:只写 state_json,<b>不</b>递增 version。
     * 条件与 {@link #updateStateCas} 相同(本人、读到的 version、进行中),所以不会盖掉玩家已提交的新状态;
     * 不递增 version,玩家手上的 expectedVersion 仍然有效,背包操作 / 章末结算不会因为一句台词拿到「状态已更新」。
     * 代价:若玩家的写入与它交错,玩家那次写会带走这条记忆(只是可能重复说一句),玩家状态永不丢。
     */
    int updateMemoryCas(TopicRouteSession session);
    /**
     * 掷骰一局的写回。走到终点站本局就是已通关,结尾那一掷、支线、道具在那以后还要写,而 {@link #updateStateCas} 只写进行中的局。
     * 只写 state_json 和 version:状态、当前站、完成时间都不动,所以已通关的局不会被改回进行中,也不会再发一次完成奖励。
     */
    int updateDiceRunCas(TopicRouteSession session);
    TopicRouteAction selectActionByAction(@Param("sessionId") Long sessionId, @Param("memberId") Long memberId,
                                          @Param("actionId") String actionId);
    TopicRouteAction selectActionByReceipt(@Param("sessionId") Long sessionId, @Param("receiptId") String receiptId);
    int insertAction(TopicRouteAction action);

    boolean ownsDiceGame(@Param("sessionId") Long sessionId, @Param("memberId") Long memberId,
                         @Param("nodeId") Long nodeId, @Param("gameId") Long gameId, @Param("gameVersion") long gameVersion);

    List<java.util.Map<String, Object>> diceEntryCounts(@Param("sessionId") Long sessionId,
            @Param("memberId") Long memberId, @Param("nodeId") Long nodeId);
    int updateActionResponse(@Param("id") Long id, @Param("responseJson") String responseJson);
    List<Long> selectDistinctMemberIdsByTopic(@Param("topicId") Long topicId, @Param("status") Integer status);
    int countDistinctMembersByTopic(@Param("topicId") Long topicId, @Param("status") Integer status);
    /** 本人所有已通关的路线局(status=1)，供勋章墙合并主题级 3D 金属通关勋章。 */
    List<TopicRouteSession> selectCompletedByMember(@Param("memberId") Long memberId);

    /** 注销:本人逐站推进的动作回执。先无锁取主键(该表没有会员索引,直接按会员改会锁全表)。 */
    List<Long> selectActionIdsByMember(@Param("memberId") Long memberId);

    /** 按主键处理 selectActionIdsByMember 取到的行。 */
    int eraseActionsByIds(@Param("ids") List<Long> ids);

    /** 注销:路线局留作排行与积分结算的锚点,清掉走过哪些站的状态和当前/推荐站点。 */
    int scrubSessionsByMember(@Param("memberId") Long memberId);
}
