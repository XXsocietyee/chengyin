package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AppPushOutbox;
import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/**
 * APNs 推送发件箱与会员推送开关。所有时间比较都用数据库 UTC_TIMESTAMP(3),不传 java.util.Date,避免连接时区换算。
 */
public interface AppPushOutboxMapper
{
    /** 幂等写入:event_key 已存在时不写(INSERT IGNORE)。返回 1=新写入,0=已存在。 */
    int insertIgnore(@Param("row") AppPushOutbox row, @Param("ttlSeconds") long ttlSeconds);

    /**
     * 聊天专用:同一会员同一会话 30 秒内已有一行则不写。调用方持有该会话行锁(ImServiceImpl.send 的 FOR UPDATE),
     * 同会话的并发发送已串行。
     */
    int insertChatIfQuiet(@Param("row") AppPushOutbox row, @Param("ttlSeconds") long ttlSeconds,
                          @Param("quietSeconds") int quietSeconds);

    /** 到期过期:PENDING 或领取已失效的 SENDING,expires_at 已过 → EXPIRED。 */
    int expireDue(@Param("reason") String reason, @Param("limit") int limit);

    /** 领取候选(FOR UPDATE SKIP LOCKED,须在事务内调用)。 */
    List<Long> selectClaimable(@Param("limit") int limit);

    int claim(@Param("ids") List<Long> ids, @Param("claimToken") String claimToken,
              @Param("leaseSeconds") int leaseSeconds);

    List<AppPushOutbox> selectClaimed(@Param("claimToken") String claimToken);

    int finish(@Param("id") Long id, @Param("claimToken") String claimToken, @Param("state") String state,
               @Param("reason") String reason, @Param("sentTokenIds") String sentTokenIds);

    int retryLater(@Param("id") Long id, @Param("claimToken") String claimToken,
                   @Param("delaySeconds") long delaySeconds, @Param("reason") String reason,
                   @Param("sentTokenIds") String sentTokenIds);

    int countWaiting();

    /** 终态行保留 retentionDays 天后删除。 */
    int pruneFinished(@Param("retentionDays") int retentionDays, @Param("limit") int limit);

    /**
     * 聊天发送前复核:消息仍可见、收件人仍在会话里且未删除、未免打扰、双方无拉黑。返回 1 = 仍可推。
     */
    Integer chatStillDeliverable(@Param("messageId") Long messageId, @Param("conversationId") Long conversationId,
                                 @Param("memberId") Long memberId);

    /** ChatPushGate:当前库里有没有私信消息请求表 im_dm_request(#445 的 migration 建)。返回 1 = 有。 */
    Integer countDmRequestTable();

    /** ChatPushGate:该会话的私信消息请求处于 PENDING / DECLINED 的行数(>0 = 不推)。只能在表存在时调用。 */
    Integer countDmRequestNotAccepted(@Param("conversationId") Long conversationId);

    /** 出发前提醒标题兜底:owner_type=2 取 cms_activity.name,owner_type=1 取 cms_topic.name。 */
    String selectEventTitle(@Param("ownerType") Long ownerType, @Param("ownerId") Long ownerId);

    /**
     * 出发前提醒(只给推送用):start_time 在 [from, to] 的未删除票,任何 mode;活动票(owner_type=2)要求活动已发布、
     * 未删除、未取消。按 id 升序分页。微信出发提醒仍用 OmsTicketMapper.selectTeamFormedStartingSoon,不受影响。
     */
    List<Map<String, Object>> selectStartReminderTickets(@Param("from") java.util.Date from, @Param("to") java.util.Date to,
                                                         @Param("afterId") long afterId, @Param("limit") int limit);

    /** 该票已支付报名(与 CmsRegistrationMapper.selectPaidByTicket 同一判据),按 id 升序分页。 */
    List<Map<String, Object>> selectPaidSignupsPage(@Param("ticketId") Long ticketId, @Param("afterId") long afterId,
                                                    @Param("limit") int limit);

    Map<String, Object> selectPreference(@Param("memberId") Long memberId);

    int upsertPreference(@Param("memberId") Long memberId, @Param("event") boolean event,
                         @Param("order") boolean order, @Param("chat") boolean chat);

    int deleteByMember(@Param("memberId") Long memberId);

    int deletePreference(@Param("memberId") Long memberId);
}
