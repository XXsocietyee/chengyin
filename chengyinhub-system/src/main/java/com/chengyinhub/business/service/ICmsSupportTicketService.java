package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsSupportTicket;

import java.util.List;

public interface ICmsSupportTicketService {
    CmsSupportTicket createTicket(Long memberId, String type, String contact, String orderId, String content, String sourceIp);

    /** 后台工单列表(r17-L16 §7)。 */
    List<CmsSupportTicket> selectTicketList(CmsSupportTicket query);

    /** 后台改处理状态:0 待处理 / 1 处理中 / 2 已关闭;其它值拒绝。返回影响行数。 */
    int updateTicketStatus(Long id, Integer status);

    /** 账号注销:清本人工单的来源 IP;已完结的一并清联系方式。在调用方事务内执行。 */
    int scrubByMember(Long memberId);
}
