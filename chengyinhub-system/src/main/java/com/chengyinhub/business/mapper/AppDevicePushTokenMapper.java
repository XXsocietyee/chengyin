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

    /** 发送用:会员全部 ACTIVE 令牌(含 token,只在内存里用,不进日志)。 */
    java.util.List<AppDevicePushToken> selectActiveByMember(@Param("memberId") Long memberId);

    /**
     * 苹果报告令牌失效时置 INACTIVE;notAfterUtc(UTC,yyyy-MM-dd HH:mm:ss)之后又登记过的(update_time 更晚)不动。
     */
    int deactivateIfNotRenewed(@Param("id") Long id, @Param("token") String token,
                               @Param("notAfterUtc") String notAfterUtc);

    /** 退出登录:只撤销本会员名下这一个令牌。 */
    int revokeOwn(@Param("memberId") Long memberId, @Param("token") String token,
                  @Param("environment") String environment, @Param("bundleId") String bundleId);

    /** 账号注销:删除该会员的全部令牌。 */
    int deleteByMember(@Param("memberId") Long memberId);
}
