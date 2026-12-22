package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsSupportTicket;

public interface ICmsSupportTicketService {
    CmsSupportTicket createTicket(Long memberId, String type, String contact, String orderId, String content, String sourceIp);

    /** 账号注销:清本人工单的来源 IP;已完结的一并清联系方式。在调用方事务内执行。 */
    int scrubByMember(Long memberId);
}
