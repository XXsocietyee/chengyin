package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.CmsSupportTicket;
import org.apache.ibatis.annotations.Param;

import java.util.List;

public interface CmsSupportTicketMapper {
    int insertCmsSupportTicket(CmsSupportTicket ticket);

    /** 注销:工单清来源 IP;已完结的一并清联系方式,未完结的留到客服处理完。 */
    int scrubByMember(@org.apache.ibatis.annotations.Param("memberId") Long memberId);

    /** 会员自己的工单,id 倒序;beforeId=0 表示从最新开始。member_id=0(匿名提交)永不返回。 */
    List<CmsSupportTicket> selectOwnTicketPage(@Param("memberId") Long memberId,
                                               @Param("beforeId") long beforeId,
                                               @Param("limit") int limit);

    /** 会员自己的一张工单;不属于该会员时为 null。 */
    CmsSupportTicket selectOwnTicketByNo(@Param("memberId") Long memberId, @Param("ticketNo") String ticketNo);

    /** 留存到期:给已完结却没有完结时间的工单记上 now(首次发现完结),一批最多 limit 行;update_time 不变。 */
    int stampRetentionClosedTime(@Param("now") java.util.Date now, @Param("limit") int limit);

    /** 留存到期:已完结却没有完结时间的工单数,最多数到 cap。 */
    int countClosedWithoutTime(@Param("cap") int cap);

    /** 留存到期:完结与最后更新都早于 cutoff、还有联系方式或来源 IP 的工单数,最多数到 cap。 */
    int countClosedContactCandidates(@Param("cutoff") java.util.Date cutoff, @Param("cap") int cap);

    /** 留存到期:清联系方式(置空串)与来源 IP,一批最多 limit 行;条件同 countClosedContactCandidates。 */
    int clearClosedContact(@Param("cutoff") java.util.Date cutoff, @Param("limit") int limit);

    /** 留存到期:未完结且最后更新早于 cutoff 的工单数;onlyTypes 为空时不限类型。 */
    int countOpenInactive(@Param("cutoff") java.util.Date cutoff, @Param("onlyTypes") List<String> onlyTypes,
                          @Param("cap") int cap);
}
