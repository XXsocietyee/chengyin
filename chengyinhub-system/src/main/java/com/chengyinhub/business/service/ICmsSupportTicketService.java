package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsSupportTicket;

public interface ICmsSupportTicketService {
    CmsSupportTicket createTicket(Long memberId, String type, String contact, String orderId, String content, String sourceIp);
}
