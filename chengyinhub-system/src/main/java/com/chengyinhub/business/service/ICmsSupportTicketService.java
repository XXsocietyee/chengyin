package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsSupportTicket;

import java.util.Map;

public interface ICmsSupportTicketService {
    CmsSupportTicket createTicket(Long memberId, String type, String contact, String orderId, String content, String sourceIp);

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

    // ---- 留存到期(dataRetentionEndDateTask)。均不开事务:每批一条语句,各自提交。 ----

    /** 给已完结却没有完结时间的工单记上 now,一批最多 limit 行;返回本批行数。 */
    int stampRetentionClosedTime(java.util.Date now, int limit);

    /** 已完结却没有完结时间的工单数,最多数到 cap。 */
    int countClosedWithoutTime(int cap);

    /** 完结早于 cutoff、还有联系方式或来源 IP 的工单数,最多数到 cap。 */
    int countClosedContactCandidates(java.util.Date cutoff, int cap);

    /** 清完结早于 cutoff 的工单联系方式(置空串)与来源 IP,一批最多 limit 行;返回本批行数。 */
    int clearClosedContact(java.util.Date cutoff, int limit);

    /** 未完结且最后更新早于 cutoff 的工单数;onlyTypes 为空时不限类型。 */
    int countOpenInactive(java.util.Date cutoff, java.util.List<String> onlyTypes, int cap);
}
