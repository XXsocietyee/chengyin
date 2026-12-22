package com.chengyinhub.business.accountlink.mapper;

import com.chengyinhub.business.accountlink.AccountLinkReview;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/** 客服合并申请。时间一律由数据库取，避免与应用服务器时区不一致。 */
public interface AccountLinkReviewMapper {
    int expire(@Param("requesterId") Long requesterId, @Param("otherId") Long otherId);

    /** 同一对账号已有未结申请时只更新号码索引，沿用原申请与有效期。 */
    int open(@Param("requesterId") Long requesterId, @Param("otherId") Long otherId,
             @Param("reasonType") String reasonType, @Param("phoneHash") String phoneHash,
             @Param("validDays") int validDays);

    /** 该会员所有未结且未过期申请里的号码索引。 */
    List<String> selectOpenPhoneHashes(Long requesterId);

    String selectPhoneHash(Long id);

    AccountLinkReview selectById(Long id);

    AccountLinkReview selectByIdForUpdate(Long id);

    List<AccountLinkReview> selectList(@Param("status") String status);

    int prepare(@Param("id") Long id, @Param("keepSide") String keepSide, @Param("fingerprint") String fingerprint,
                @Param("operator") String operator);

    int complete(@Param("id") Long id, @Param("fingerprint") String fingerprint, @Param("operator") String operator);

    int reject(@Param("id") Long id, @Param("operator") String operator, @Param("reason") String reason);
}
