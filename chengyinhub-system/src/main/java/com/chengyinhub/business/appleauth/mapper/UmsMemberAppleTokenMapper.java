package com.chengyinhub.business.appleauth.mapper;

import com.chengyinhub.business.appleauth.UmsMemberAppleToken;
import org.apache.ibatis.annotations.Param;

import java.util.Date;
import java.util.List;

/** ums_member_apple_token 的唯一写入口（技术 owner：system / appleauth）。 */
public interface UmsMemberAppleTokenMapper {

    /** 按 member_id 插入或覆盖为最新 refresh_token；已撤销的行重新回到 NONE。 */
    int upsertToken(UmsMemberAppleToken token);

    /** 已注销（ums_member.del_flag = 2）且仍持有未撤销令牌、到了重试时间的行。 */
    List<UmsMemberAppleToken> selectDueRevocations(@Param("now") Date now, @Param("maxAttempts") int maxAttempts,
                                                   @Param("limit") int limit);

    /** 撤销成功（或 Apple 判定令牌已失效）：清空密文与 apple_sub，只留审计字段。 */
    int markRevoked(@Param("id") Long id, @Param("now") Date now, @Param("note") String note);

    /** 撤销失败：次数 +1，写下次重试时间与原因；达到上限时置 FAILED。 */
    int markRevokeAttemptFailed(@Param("id") Long id, @Param("now") Date now, @Param("nextAt") Date nextAt,
                                @Param("error") String error, @Param("terminal") boolean terminal);
}
