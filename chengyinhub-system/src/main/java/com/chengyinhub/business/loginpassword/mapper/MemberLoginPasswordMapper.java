package com.chengyinhub.business.loginpassword.mapper;

import org.apache.ibatis.annotations.Param;

/** 会员自设登录密码。哈希一律以字节进出：字符串参数会被 MyBatis 调试日志和 Druid 慢 SQL 日志打印出来。 */
public interface MemberLoginPasswordMapper {
    /** 没设过返回 null。 */
    byte[] selectHash(Long memberId);

    /** 当前读：有人正在改密码时等它提交，读到的一定是最新值。 */
    byte[] selectHashForUpdate(Long memberId);

    /** 首次设置插入，再次设置只改哈希和修改时间。 */
    int save(@Param("memberId") Long memberId, @Param("hash") byte[] hash);

    int deleteByMember(Long memberId);
}
