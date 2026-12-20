package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

import java.util.Date;

public interface MemberInvitationMapper {

    /** 只给 {@code createdAfter} 之后注册的账号绑(新号窗口);老账号、已有邀请人、自邀、无效邀请人都是 0 行。 */
    int bindInviterIfAbsent(@Param("memberId") Long memberId,
                            @Param("inviterId") Long inviterId,
                            @Param("createdAfter") Date createdAfter);
}
