package com.chengyinhub.business.platformpass.mapper;

import org.apache.ibatis.annotations.Param;

import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 通行证（平台会员）四张表的读写。所有写都带状态/归属前置条件，返回影响行数供调用方判定。 */
public interface PlatformPassMapper {

    List<Map<String, Object>> selectOnSalePlans();

    Map<String, Object> selectPlanByCode(@Param("planCode") String planCode);

    int insertOrder(Map<String, Object> row);

    Map<String, Object> selectOrderByNo(@Param("orderNo") String orderNo);

    Map<String, Object> selectOrderByNoForUpdate(@Param("orderNo") String orderNo);

    Map<String, Object> selectOrderByRefundNoForUpdate(@Param("refundNo") String refundNo);

    Map<String, Object> selectOrderByMemberRequest(@Param("memberId") long memberId,
                                                   @Param("requestId") String requestId);

    List<Map<String, Object>> selectOrdersByMember(@Param("memberId") long memberId, @Param("limit") int limit);

    int markJsapiPaid(@Param("id") long id, @Param("factId") long factId, @Param("factHash") String factHash,
                      @Param("transactionId") String transactionId, @Param("paidTime") Date paidTime);

    int markXpayPaid(@Param("id") long id, @Param("wxOrderId") String wxOrderId, @Param("env") int env,
                     @Param("paidTime") Date paidTime, @Param("deliveryStatus") int deliveryStatus);

    int freezeXpayIntent(@Param("id") long id, @Param("productId") String productId,
                         @Param("offerId") String offerId, @Param("env") int env);

    int markDeliveryConfirmed(@Param("id") long id);

    int markDeliveryRetry(@Param("id") long id, @Param("nextTime") Date nextTime);

    List<Map<String, Object>> selectOrdersPendingDelivery(@Param("now") Date now, @Param("limit") int limit);

    Map<String, Object> selectOrderByIdForUpdate(@Param("id") long id);

    /** T10:同会员串行锁。先 insert ignore 保证锁行存在，再 for update。锁序固定：订单行 → 会员锁 → 段。 */
    int insertMemberLock(@Param("memberId") long memberId);

    Long lockMember(@Param("memberId") long memberId);

    int markRefundedFromChannel(@Param("id") long id, @Param("factId") Long factId, @Param("factHash") String factHash,
                                @Param("refundedTime") Date refundedTime, @Param("amount") Long amount,
                                @Param("source") String source);

    int recordPartialChannelRefund(@Param("id") long id, @Param("amount") long amount, @Param("facts") String facts);

    int requestReview(@Param("id") long id, @Param("reason") String reason, @Param("facts") String facts);

    int decideReview(@Param("id") long id, @Param("decision") int decision, @Param("handler") String handler,
                     @Param("note") String note, @Param("time") Date time);

    int markReviewReceipt(@Param("id") long id, @Param("receipt") String receipt);

    List<Map<String, Object>> selectOrdersForAdmin(@Param("status") Integer status,
                                                   @Param("reviewStatus") Integer reviewStatus,
                                                   @Param("limit") int limit);

    Map<String, Object> selectMembershipById(@Param("id") long id);

    Map<String, Object> selectMembershipByIdForUpdate(@Param("id") long id);

    List<Map<String, Object>> selectActiveSegments(@Param("memberId") long memberId);

    List<Map<String, Object>> selectActiveClaims(@Param("memberId") long memberId);

    int markClaimsStopped(@Param("membershipId") long membershipId, @Param("now") Date now);

/** 覆盖与可领取同一口径用：已发布主题的自玩/价格/生命周期列。 */
    List<Map<String, Object>> selectCoverageTopics(@Param("topicIds") List<Long> topicIds);

    int markCancelled(@Param("id") long id, @Param("memberId") long memberId, @Param("cancelTime") Date cancelTime);

    int markRefundRequested(@Param("id") long id, @Param("refundNo") String refundNo,
                            @Param("reason") String reason, @Param("operator") String operator,
                            @Param("requestedTime") Date requestedTime);

    int markRefundRolledBack(@Param("id") long id, @Param("refundNo") String refundNo);

    /** 本会员最后一段仍有效（未撤销且未到期）的 valid_to；用于续买顺延。加锁串行同会员的并发开通。 */
    Date selectLatestValidToForUpdate(@Param("memberId") long memberId, @Param("now") Date now);

    int insertMembership(Map<String, Object> row);

    Map<String, Object> selectMembershipByOrder(@Param("orderId") long orderId);

    /** now 落在 [valid_from, valid_to) 内的有效段。 */
    Map<String, Object> selectActiveMembership(@Param("memberId") long memberId, @Param("now") Date now);

    /** 主题详情页一次查出：已发布主题的可领列 + 本人有效段（memberId 为空时不带段列）；主题未发布返回空。 */
    Map<String, Object> selectRouteAccess(@Param("memberId") Long memberId, @Param("topicId") long topicId, @Param("now") Date now);

    /** 首次开通后保留编号，包括过期或已退款的首段。 */
    Long selectFirstMembershipId(@Param("memberId") long memberId);

    List<Map<String, Object>> selectPaidSegments(@Param("memberId") long memberId, @Param("now") Date now);

    int revokeMembership(@Param("orderId") long orderId);

    /** 撤销中间一段后，把它之后的段整体前移，保证有效期连续且不白送。 */
    int shiftLaterMemberships(@Param("memberId") long memberId, @Param("after") Date after,
                              @Param("seconds") long seconds);

    int insertClaim(Map<String, Object> row);

    int countClaimsByMembership(@Param("membershipId") long membershipId);

    /** 已发布主题，不按官方/玩家/俱乐部来源、交付形态或售卖生命周期缩小覆盖范围。 */
    int isPublishedTopic(@Param("topicId") long topicId);

    List<Long> selectPublishedTopicIds(@Param("topicIds") List<Long> topicIds);

    List<Map<String, Object>> selectLibrary(@Param("productType") Integer productType, @Param("limit") int limit);

    int countLibrary(@Param("topicIds") Set<Long> topicIds);

    // ---------------------------------------------------------------- Apple 内购

    /** 每人固定一个账号码；已有则不变。 */
    int insertAppleAccountCode(@Param("memberId") long memberId, @Param("code") String code);

    String selectAppleAccountCode(@Param("memberId") long memberId);

    /** 账号码 → 现在归谁（合并后的保留账号优先）。唯一调用方是 ApplePassService.memberByAccountCode。 */
    Long selectMemberIdByAppleAccountCode(@Param("code") String code);

    /** 同一笔 Apple 交易的串行锁：先占行再 for update。锁序：交易 → 订单 → 会员锁 → 段。 */
    int insertAppleTransaction(@Param("transactionId") String transactionId);

    Map<String, Object> lockAppleTransaction(@Param("transactionId") String transactionId);

    int updateAppleTransactionState(@Param("transactionId") String transactionId, @Param("revoked") boolean revoked,
                                    @Param("signedAt") long signedAt);

    Map<String, Object> selectOrderByAppleTransaction(@Param("transactionId") String transactionId);

    int insertAppleOrder(Map<String, Object> row);

    int markAppleRestored(@Param("id") long id);

    int restoreMembership(@Param("orderId") long orderId, @Param("validFrom") Date validFrom,
                          @Param("validTo") Date validTo);

    List<Long> selectStoppedClaimRegistrations(@Param("membershipId") long membershipId);

    int markClaimsResumed(@Param("membershipId") long membershipId);

    /** 返回 0 = 这条 Apple 消息已处理过。 */
    int insertAppleNotification(@Param("uuid") String uuid, @Param("type") String type,
                                @Param("transactionId") String transactionId, @Param("environment") String environment);

    int updateAppleNotificationOutcome(@Param("uuid") String uuid, @Param("outcome") String outcome);

    /** 公开目录中、在覆盖范围内且此刻自玩可领的主题数（与服务内 selfPlayAvailable 同口径）。 */
    int countIncludedLibrary(@Param("topicIds") Set<Long> topicIds, @Param("now") Date now);
}
