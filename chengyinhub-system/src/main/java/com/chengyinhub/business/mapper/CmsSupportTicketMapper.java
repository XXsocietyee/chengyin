package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.CmsSupportTicket;
import org.apache.ibatis.annotations.Param;

import java.util.List;

public interface CmsSupportTicketMapper {
    int insertCmsSupportTicket(CmsSupportTicket ticket);

    /** 会员自己的工单,id 倒序;beforeId=0 表示从最新开始。member_id=0(匿名提交)永不返回。 */
    List<CmsSupportTicket> selectOwnTicketPage(@Param("memberId") Long memberId,
                                               @Param("beforeId") long beforeId,
                                               @Param("limit") int limit);

    /** 会员自己的一张工单;不属于该会员时为 null。 */
    CmsSupportTicket selectOwnTicketByNo(@Param("memberId") Long memberId, @Param("ticketNo") String ticketNo);
}
