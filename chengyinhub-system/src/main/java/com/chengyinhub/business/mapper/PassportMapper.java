package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PassportRewardClaim;
import com.chengyinhub.business.domain.PassportSet;
import com.chengyinhub.business.domain.PassportSetReward;
import com.chengyinhub.business.domain.PassportSetStation;
import com.chengyinhub.business.domain.PassportStamp;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/** 护照 2.0 季节印章(docs/api/passport.md)。所有写都带 member / holder 条件,不信客户端传的归属。 */
public interface PassportMapper {

    /* ---------- 印章册与站点 ---------- */

    /** LIVE 的册,加上本人盖过章的 ARCHIVED 册(往季)。cityCode 可空。 */
    List<PassportSet> selectVisibleSets(@Param("memberId") Long memberId, @Param("cityCode") String cityCode);

    PassportSet selectSetById(@Param("id") Long id);

    List<PassportSetStation> selectStationsBySet(@Param("setId") Long setId);

    PassportSetStation selectStationById(@Param("id") Long id);

    /** 每册:total(非隐藏站数)、hiddenTotal。键 setId / total / hiddenTotal。 */
    List<Map<String, Object>> countStationsBySets(@Param("setIds") Collection<Long> setIds);

    /** 本人每册基础印章:got(非隐藏)、hiddenGot。键 setId / got / hiddenGot。 */
    List<Map<String, Object>> countMemberBaseBySets(@Param("memberId") Long memberId, @Param("setIds") Collection<Long> setIds);

    /** 每站基础印章人数。键 stationId / n。 */
    List<Map<String, Object>> countCollectorsBySet(@Param("setId") Long setId);

    /* ---------- 印章 ---------- */

    List<PassportStamp> selectMemberStampsInSet(@Param("memberId") Long memberId, @Param("setId") Long setId);

    PassportStamp selectStamp(@Param("memberId") Long memberId, @Param("stationId") Long stationId,
                              @Param("variant") String variant);

    PassportStamp selectStampByIdem(@Param("memberId") Long memberId, @Param("idemKey") String idemKey);

    int insertStamp(PassportStamp stamp);

    /** 集齐徽章写既有 member_badge,uk_member_badge 幂等(INSERT IGNORE)。返回 1 = 本次新写。 */
    int insertBadgeIgnore(@Param("memberId") Long memberId, @Param("badgeCode") String badgeCode,
                          @Param("sourceId") Long sourceId, @Param("unlockTime") LocalDateTime unlockTime);

    /* ---------- 商家(只读公开字段) ---------- */

    /** 审核通过、未删除的商家:id / name / address / businessTime。 */
    List<Map<String, Object>> selectMerchantsByIds(@Param("ids") Collection<Long> ids);

    /* ---------- 奖励与领取 ---------- */

    List<PassportSetReward> selectRewardsBySet(@Param("setId") Long setId);

    /** 同一册的领取串行化:锁住该册全部奖励行。 */
    List<PassportSetReward> lockRewardsBySet(@Param("setId") Long setId);

    /** 原子取新号:issued &lt; stock 时 +1,并把新值放进 LAST_INSERT_ID()。返回影响行数。 */
    int bumpIssued(@Param("rewardId") Long rewardId);

    Integer selectLastInsertId();

    /** 已过期 / 已放弃退回、且没有被在册领取单占着的最小号码。 */
    Integer selectRecyclableNo(@Param("rewardId") Long rewardId);

    PassportRewardClaim selectClaimBySetMember(@Param("setId") Long setId, @Param("memberId") Long memberId);

    PassportRewardClaim selectClaimById(@Param("id") Long id);

    PassportRewardClaim selectClaimByIdForUpdate(@Param("id") Long id);

    /** 只找保留中(HELD)的取件码。 */
    PassportRewardClaim selectLiveClaimByPickupCode(@Param("code") String code);

    List<PassportRewardClaim> selectClaimsByHolder(@Param("memberId") Long memberId);

    int insertClaim(PassportRewardClaim claim);

    int updateClaimShop(@Param("id") Long id, @Param("holderMemberId") Long holderMemberId,
                        @Param("merchantId") Long merchantId);

    int forfeitClaim(@Param("id") Long id, @Param("holderMemberId") Long holderMemberId,
                     @Param("now") LocalDateTime now);

    int giftClaim(@Param("id") Long id, @Param("fromMemberId") Long fromMemberId, @Param("toMemberId") Long toMemberId,
                  @Param("pickupCode") String pickupCode, @Param("now") LocalDateTime now);

    int pickupClaim(@Param("id") Long id, @Param("merchantId") Long merchantId,
                    @Param("verifierMemberId") Long verifierMemberId, @Param("now") LocalDateTime now);

    int expireDueClaims(@Param("now") LocalDateTime now, @Param("limit") int limit);

    /** 互相关注 = 好友(ums_member_follow 两个方向都有)。 */
    int countMutualFollow(@Param("a") Long a, @Param("b") Long b);
}
