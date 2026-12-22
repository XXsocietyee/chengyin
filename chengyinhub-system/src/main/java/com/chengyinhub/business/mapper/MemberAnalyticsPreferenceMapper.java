package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import org.apache.ibatis.annotations.Param;

import java.util.Date;

/** 会员「使用数据」开关。 */
public interface MemberAnalyticsPreferenceMapper {
    MemberAnalyticsPreference selectByMemberId(@Param("memberId") Long memberId);

    int upsert(@Param("memberId") Long memberId, @Param("enabled") boolean enabled,
               @Param("changedAt") Date changedAt);

    /** 账号合并时写保留账号的选择：取值与时间都按调用方给的写（不做「同值不改时间」）。 */
    int writeChoice(@Param("memberId") Long memberId, @Param("enabled") boolean enabled,
                    @Param("changedAt") Date changedAt);

    int deleteByMemberId(@Param("memberId") Long memberId);
}
