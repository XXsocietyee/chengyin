package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ClubBadgeRequestReceipt;
import org.apache.ibatis.annotations.Param;

/** club_badge_request_receipt 唯一的写入口。 */
public interface ClubBadgeRequestReceiptMapper {
    ClubBadgeRequestReceipt selectByRequest(@Param("actorMemberId") Long actorMemberId, @Param("requestId") String requestId);

    /** 占唯一键;同编号已有行(含另一事务未提交的行)时等锁,随后报重复键。 */
    int insertReceipt(ClubBadgeRequestReceipt receipt);

    /** 写事务内把本事务刚占的 PENDING 行改成终态。 */
    int finishReceipt(ClubBadgeRequestReceipt receipt);

    /** 注销:删除本人发起的全部凭证。 */
    int deleteByActor(@Param("memberId") Long memberId);
}
