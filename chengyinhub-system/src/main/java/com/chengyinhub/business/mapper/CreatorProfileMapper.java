package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.CreatorProfile;

import java.util.List;

/**
 * P3 创作者档案 Mapper。
 */
public interface CreatorProfileMapper {
    CreatorProfile selectByMemberId(Long memberId);

    List<CreatorProfile> selectAdminCreatorList(CreatorProfile query);

    int insertCreatorProfile(CreatorProfile profile);

    int updatePendingCreatorProfile(CreatorProfile profile);

    /** 被驳回的申请重新提交:仅本人、仅 apply_status=2 时回到待审。 */
    int resubmitRejectedCreatorProfile(CreatorProfile profile);

    /** 注销清除本人公开内容:见 mapper XML 同名语句。 */
    int eraseByMember(@org.apache.ibatis.annotations.Param("memberId") Long memberId);
}
