package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

/**
 * 身份验证结论(member_identity_verification)的只读入口。
 * 本仓库暂不接任何验证服务商;行只由将来的服务商回调写入,不在这里提供写方法。
 */
public interface MemberIdentityVerificationMapper {
    /** 给定成员里当前有效(status=1、未撤销、未过期)的成员 id,任意地区 / 服务商。 */
    List<Long> selectVerifiedMemberIds(@Param("memberIds") Collection<Long> memberIds);
}
