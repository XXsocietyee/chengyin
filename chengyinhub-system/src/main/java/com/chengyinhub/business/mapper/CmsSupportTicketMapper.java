package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.CmsSupportTicket;
import org.apache.ibatis.annotations.Param;

import java.util.List;

public interface CmsSupportTicketMapper {
    int insertCmsSupportTicket(CmsSupportTicket ticket);

    /** 后台工单列表(r17-L16 §7):按类型/状态/工单号过滤,新单在前。 */
    List<CmsSupportTicket> selectCmsSupportTicketList(CmsSupportTicket query);

    /** 后台改处理状态:0 待处理 / 1 处理中 / 2 已关闭。 */
    int updateCmsSupportTicketStatus(@Param("id") Long id, @Param("status") Integer status);

    /** 注销:工单清来源 IP;已完结的一并清联系方式,未完结的留到客服处理完。 */
    int scrubByMember(@org.apache.ibatis.annotations.Param("memberId") Long memberId);
}
