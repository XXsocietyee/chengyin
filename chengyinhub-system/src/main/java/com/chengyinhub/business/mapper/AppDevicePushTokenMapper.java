package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AppDevicePushToken;
import org.apache.ibatis.annotations.Param;

/**
 * APNs 设备推送令牌 Mapper
 */
public interface AppDevicePushTokenMapper
{
    /** 按 (token, environment, bundle_id) 幂等登记;同一令牌再次登记时改挂到本次会员并恢复 ACTIVE。 */
    int upsert(AppDevicePushToken row);

    AppDevicePushToken selectByToken(@Param("token") String token, @Param("environment") String environment,
                                     @Param("bundleId") String bundleId);

    int countActiveByMember(@Param("memberId") Long memberId);
}
