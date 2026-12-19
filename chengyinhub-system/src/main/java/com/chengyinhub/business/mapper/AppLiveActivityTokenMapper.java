package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AppLiveActivityToken;
import org.apache.ibatis.annotations.Param;

/**
 * Live Activity 推送令牌 Mapper。所有语句都带 member_id(本人数据)。
 */
public interface AppLiveActivityTokenMapper
{
    /** 按唯一键幂等登记;已有行时用新令牌覆盖并恢复 ACTIVE。 */
    int upsert(AppLiveActivityToken row);

    AppLiveActivityToken selectOne(AppLiveActivityToken key);

    /** 把本人某个 planKey 的 ACTIVITY 令牌标为 ENDED;activityId 为空串时结束该 planKey 下全部。 */
    int endActivity(@Param("memberId") Long memberId, @Param("attributesType") String attributesType,
                    @Param("planKey") String planKey, @Param("activityId") String activityId,
                    @Param("environment") String environment, @Param("bundleId") String bundleId);

    int countActiveByMember(@Param("memberId") Long memberId);
}
