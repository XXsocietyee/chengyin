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

    int countRequestedSince(@Param("memberId") Long memberId, @Param("since") Date since);

    /** 原子占用一次下载：本人、未过期、次数未用完才 +1。返回 1 = 占到。 */
    int consumeDownload(@Param("id") Long id, @Param("memberId") Long memberId, @Param("now") Date now);
}
