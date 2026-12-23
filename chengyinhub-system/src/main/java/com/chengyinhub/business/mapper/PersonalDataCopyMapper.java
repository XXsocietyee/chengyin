package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/**
 * 「我的数据副本」逐段只读查询（白名单见 PersonalDataCopyCatalog）。分页段：id 大于 afterId 的前 limit 行，按 id 升序。
 */
public interface PersonalDataCopyMapper {
    List<Map<String, Object>> selectProfile(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectSignInMethods(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectAddresses(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countAddresses(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectConsents(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countConsents(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectTickets(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countTickets(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectOrders(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countOrders(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectPoints(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countPoints(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectStamps(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countStamps(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectPosts(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countPosts(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectPostComments(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countPostComments(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectClubPosts(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countClubPosts(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectClubPostComments(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countClubPostComments(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectReviews(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countReviews(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectMessagesSent(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countMessagesSent(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectClubs(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countClubs(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectFollowing(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countFollowing(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectFollowers(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countFollowers(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectReportsMade(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countReportsMade(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectShopVisits(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countShopVisits(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectPlacesVisited(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countPlacesVisited(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectUsageEvents(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countUsageEvents(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectPageViews(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countPageViews(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectInterestProfile(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectSupportTickets(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countSupportTickets(@Param("memberId") Long memberId);
    String selectConversationLabel(@Param("conversationId") Long conversationId);
    List<Map<String, Object>> selectWalks(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countWalks(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectTracks(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countTracks(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectTimeCapsules(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countTimeCapsules(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectWithdrawals(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countWithdrawals(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectWechatWithdrawals(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countWechatWithdrawals(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectBalance(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countBalance(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectRefunds(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countRefunds(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectPassOrders(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countPassOrders(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectPasses(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countPasses(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectWorkshopOrders(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countWorkshopOrders(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectBundleOrders(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countBundleOrders(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectProductOrders(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countProductOrders(@Param("memberId") Long memberId);
    List<Map<String, Object>> selectTicketEntitlements(@Param("memberId") Long memberId, @Param("afterId") long afterId, @Param("limit") int limit);
    long countTicketEntitlements(@Param("memberId") Long memberId);
}
