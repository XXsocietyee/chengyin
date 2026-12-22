package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.mapper.CmsSupportTicketMapper;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class CmsSupportTicketServiceImpl implements ICmsSupportTicketService {

    private static final Set<String> ALLOWED_TYPES = new HashSet<>(
            Arrays.asList("consult", "refund", "complaint", "report"));
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;
    private static final SecureRandom RANDOM = new SecureRandom();

    @Autowired
    private CmsSupportTicketMapper ticketMapper;

    @Override
    public CmsSupportTicket createTicket(Long memberId, String type, String contact,
                                         String orderId, String content, String sourceIp) {
        String normalizedType = (type != null && ALLOWED_TYPES.contains(type.trim().toLowerCase()))
                ? type.trim().toLowerCase()
                : "consult";
        String cleanContact = contact == null ? "" : contact.trim();
        String cleanOrderNo = orderId == null ? "" : orderId.trim();
        String cleanContent = content == null ? "" : content.trim();
        if (cleanContact.isEmpty() || cleanContact.length() > 120) {
            throw new IllegalArgumentException("请填写有效的联系方式（1-120字）");
        }
        if (cleanOrderNo.length() > 64) {
            throw new IllegalArgumentException("关联订单号长度不能超过64位");
        }
        if (cleanContent.isEmpty() || cleanContent.length() > 2000) {
            throw new IllegalArgumentException("请填写问题描述（1-2000字）");
        }

        String ticketNo = "CK" + LocalDate.now().format(DATE_FMT) + "-" + String.format("%06d", RANDOM.nextInt(1_000_000));
        CmsSupportTicket ticket = new CmsSupportTicket();
        ticket.setTicketNo(ticketNo);
        ticket.setMemberId(memberId != null && memberId > 0 ? memberId : 0L);
        ticket.setTicketType(normalizedType);
        ticket.setContact(cleanContact);
        ticket.setOrderNo(cleanOrderNo);
        ticket.setContent(cleanContent);
        ticket.setStatus(0);
        ticket.setSourceIp(sourceIp == null ? "" : sourceIp.trim());

        ticketMapper.insertCmsSupportTicket(ticket);
        return ticket;
    }

    @Override
    public List<CmsSupportTicket> selectTicketList(CmsSupportTicket query) {
        return ticketMapper.selectCmsSupportTicketList(query == null ? new CmsSupportTicket() : query);
    }

    @Override
    public int updateTicketStatus(Long id, Integer status) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException("缺少工单");
        }
        if (status == null || status < 0 || status > 2) {
            throw new IllegalArgumentException("状态只能是 0 待处理 / 1 处理中 / 2 已关闭");
        }
        return ticketMapper.updateCmsSupportTicketStatus(id, status);
    }
}
