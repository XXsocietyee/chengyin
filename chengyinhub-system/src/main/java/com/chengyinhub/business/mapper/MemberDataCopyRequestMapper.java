package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.MemberDataCopyRequest;
import org.apache.ibatis.annotations.Param;

import java.util.Date;

/** 个人数据副本申请记录。所有读写都带 member_id。 */
public interface MemberDataCopyRequestMapper {
    int insert(MemberDataCopyRequest request);

    MemberDataCopyRequest selectByClientRequestId(@Param("memberId") Long memberId,
                                                  @Param("clientRequestId") String clientRequestId);

    MemberDataCopyRequest selectLatest(@Param("memberId") Long memberId);

    MemberDataCopyRequest selectByRequestNo(@Param("memberId") Long memberId, @Param("requestNo") String requestNo);

    /** 事务内锁住本会员的 ums_member 行,让同一会员的申请计数与插入排队。 */
    Long lockMember(@Param("memberId") Long memberId);

    int countRequestedSince(@Param("memberId") Long memberId, @Param("since") Date since);

    /** 原子占用一次下载：本人、做确认的同一会话、未过期、次数未用完才 +1。返回 1 = 占到。 */
    int consumeDownload(@Param("id") Long id, @Param("memberId") Long memberId,
                        @Param("sessionHash") String sessionHash, @Param("now") Date now);

    /** 文件没写完时退回一次。 */
    int refundDownload(@Param("id") Long id, @Param("memberId") Long memberId);
}
