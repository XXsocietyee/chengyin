package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsSupportTicket;

import java.util.List;
import java.util.Map;

public interface ICmsSupportTicketService {
    CmsSupportTicket createTicket(Long memberId, String type, String contact, String orderId, String content, String sourceIp);

    /** 后台工单列表(r17-L16 §7)。 */
    List<CmsSupportTicket> selectTicketList(CmsSupportTicket query);

    /** 后台改处理状态:0 待处理 / 1 处理中 / 2 已关闭;其它值拒绝。返回影响行数。 */
    int updateTicketStatus(Long id, Integer status);

    /** 账号注销:清本人工单的来源 IP;已完结的一并清联系方式。在调用方事务内执行。 */
    int scrubByMember(Long memberId);

    /** 功能开关 feature.flag.supportTickets:关时「我的工单」读取一律拒绝。 */
    boolean ticketReadEnabled();

    /** 当前会员自己的工单列表(按 id 倒序 keyset 分页,cursor=0 为第一页)。契约:docs/api/support-tickets.md */
    Map<String, Object> listOwnTickets(Long memberId, long cursor);

    /**
     * 当前会员自己的一张工单详情;eventCursor 非空时附带时间线。
     * 工单不存在或不属于该会员时返回 null(两者不区分,不泄露他人工单是否存在)。
     */
    Map<String, Object> ownTicketDetail(Long memberId, String ticketNo, long cursor, Long eventCursor);
}
