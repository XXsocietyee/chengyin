package com.chengyinhub.business.mapper;

import java.util.List;
import java.util.Map;

import org.apache.ibatis.annotations.Param;

import com.chengyinhub.business.domain.ImDmRequest;

/** 私信消息请求 + 私信关系事实（互关 / 同俱乐部 / 同队伍）的只读查询。 */
public interface ImDmRequestMapper
{
    ImDmRequest selectByConversation(@Param("conversationId") Long conversationId);

    /** 与 send 的会话行锁同一事务内使用，串行化「第一条请求」的判定与落行。 */
    ImDmRequest selectByConversationForUpdate(@Param("conversationId") Long conversationId);

    /** 会话列表批量投影：只返回 viewer 作为请求方或收件方的行。 */
    List<ImDmRequest> selectForViewer(@Param("viewerId") Long viewerId, @Param("ids") List<Long> conversationIds);

    int insertRequest(ImDmRequest request);

    /** 只在 from→to 真实迁移时命中 1 行；并发的重复决定恒 0 行。 */
    int transition(@Param("id") Long id, @Param("fromStatuses") List<String> fromStatuses,
                   @Param("toStatus") String toStatus, @Param("decidedBy") Long decidedBy,
                   @Param("decisionSource") String decisionSource);

    /** 滚动窗口内该会员发起的消息请求数（发送频控）。 */
    int countRecentByRequester(@Param("requesterId") Long requesterId, @Param("hours") int hours);

    /** 请求收件箱：incoming=true 为收到的待处理请求，false 为我发出的请求。 */
    List<Map<String, Object>> selectInbox(@Param("viewerId") Long viewerId, @Param("incoming") boolean incoming,
                                          @Param("limit") int limit);

    int countMutualFollow(@Param("a") Long a, @Param("b") Long b);

    int countSharedClub(@Param("a") Long a, @Param("b") Long b);

    int countSharedTeam(@Param("a") Long a, @Param("b") Long b);

    // ---- 注销（AccountFootprintEraser） ----

    /** 本人发起、仍待处理的请求。 */
    List<ImDmRequest> selectPendingRequestedBy(@Param("memberId") Long memberId);

    /** 发起人注销：PENDING → DECLINED，decided_by 0，decision_source ACCOUNT_DELETED（之后不能再被接受或自动放行）。 */
    int declineForDeletedRequester(@Param("ids") List<Long> ids, @Param("memberId") Long memberId,
                                   @Param("now") java.util.Date now);

    /** 本人收到的全部请求（不分状态）。 */
    List<ImDmRequest> selectReceivedBy(@Param("memberId") Long memberId);

    int deleteReceivedByIds(@Param("ids") List<Long> ids, @Param("memberId") Long memberId);
}
