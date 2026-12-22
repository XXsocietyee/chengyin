package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.CmsSupportTicket;

public interface CmsSupportTicketMapper {
    int insertCmsSupportTicket(CmsSupportTicket ticket);

    /** 注销:工单清来源 IP;已完结的一并清联系方式,未完结的留到客服处理完。 */
    int scrubByMember(@org.apache.ibatis.annotations.Param("memberId") Long memberId);
}
