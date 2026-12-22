package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import org.apache.ibatis.annotations.Param;

import java.util.Date;

/** 会员「使用数据」开关。 */
public interface MemberAnalyticsPreferenceMapper {
    MemberAnalyticsPreference selectByMemberId(@Param("memberId") Long memberId);

    /** 事件写入事务内的当前读：行锁让同一会员的开关改动与事件写入串行，关掉之后不会再混进一批。 */
    MemberAnalyticsPreference selectByMemberIdForUpdate(@Param("memberId") Long memberId);

    int upsert(@Param("memberId") Long memberId, @Param("enabled") boolean enabled,
               @Param("changedAt") Date changedAt);
}
