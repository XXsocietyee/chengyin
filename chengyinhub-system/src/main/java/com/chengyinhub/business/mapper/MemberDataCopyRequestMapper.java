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

    /** since 之后申请、且至少下载过一次的份数（没下载过的不算进「30 天 3 次」）。 */
    int countRequestedSince(@Param("memberId") Long memberId, @Param("since") Date since);

    /** 没下载过、仍有效的最近一份；没有返回 null。 */
    MemberDataCopyRequest selectUnusedValid(@Param("memberId") Long memberId, @Param("now") Date now);

    /** 把没下载过的申请改绑到新做了本人确认的会话。 */
    int rebindProofSession(@Param("id") Long id, @Param("memberId") Long memberId, @Param("sessionHash") String sessionHash,
                           @Param("proofMethod") String proofMethod);

    /** 原子占用一次下载：本人、做确认的同一会话、未过期、次数未用完才 +1。返回 1 = 占到。 */
    int consumeDownload(@Param("id") Long id, @Param("memberId") Long memberId,
                        @Param("sessionHash") String sessionHash, @Param("now") Date now);

    /** 文件没写完时退回一次。 */
    int refundDownload(@Param("id") Long id, @Param("memberId") Long memberId);
}
