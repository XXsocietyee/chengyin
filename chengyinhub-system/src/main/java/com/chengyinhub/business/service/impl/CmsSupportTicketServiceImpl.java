package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.mapper.CmsSupportTicketMapper;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class CmsSupportTicketServiceImpl implements ICmsSupportTicketService {

    private static final Set<String> ALLOWED_TYPES = new HashSet<>(
            Arrays.asList("consult", "refund", "complaint", "report"));
    /** 登录会员未填联系方式时的占位:回联走 member_id 与小程序客服会话。 */
    static final String MEMBER_CONTACT = "站内会员";
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;
    private static final SecureRandom RANDOM = new SecureRandom();

    /** iOS SupportTicketReadReader 的分页上限:列表 30、消息 / 事件 50。 */
    public static final int TICKET_PAGE = 30;
    public static final String READ_FLAG_KEY = "feature.flag.supportTickets";
    private static final int SUBJECT_MAX = 40;
    private static final Map<String, String> CATEGORY;
    private static final Map<Integer, String> STATUS;

    static {
        Map<String, String> c = new HashMap<>();
        c.put("consult", "OTHER");
        c.put("refund", "REFUND");
        c.put("complaint", "OTHER");
        c.put("report", "CONTENT");
        CATEGORY = Collections.unmodifiableMap(c);
        Map<Integer, String> st = new HashMap<>();
        st.put(0, "OPEN");          // 0 待处理
        st.put(1, "PENDING_AGENT"); // 1 处理中
        st.put(2, "RESOLVED");      // 2 已完结
        STATUS = Collections.unmodifiableMap(st);
    }

    @Autowired
    private CmsSupportTicketMapper ticketMapper;

    @Autowired
    private ISysConfigService configService;

    @Override
    public CmsSupportTicket createTicket(Long memberId, String type, String contact,
                                         String orderId, String content, String sourceIp) {
        String normalizedType = (type != null && ALLOWED_TYPES.contains(type.trim().toLowerCase()))
                ? type.trim().toLowerCase()
                : "consult";
        String cleanContact = contact == null ? "" : contact.trim();
        // r17-L22:游玩页「遇到问题」里登录会员提交的工单靠 member_id 回联(客服会话同时打开),不再逼玩家填手机号。
        // 匿名访客(官网)照旧必须留联系方式。
        if (cleanContact.isEmpty() && memberId != null && memberId > 0) {
            cleanContact = MEMBER_CONTACT;
        }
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

    @Override
    public int scrubByMember(Long memberId) {
        return ticketMapper.scrubByMember(memberId);
    }

    @Override
    public boolean ticketReadEnabled() {
        String v = configService.selectConfigByKey(READ_FLAG_KEY);
        return v != null && ("true".equalsIgnoreCase(v.trim()) || "1".equals(v.trim()));
    }

    @Override
    public Map<String, Object> listOwnTickets(Long memberId, long cursor) {
        requireMember(memberId);
        if (cursor < 0) {
            throw new IllegalArgumentException("分页游标不合法");
        }
        List<CmsSupportTicket> rows = ticketMapper.selectOwnTicketPage(memberId, cursor, TICKET_PAGE + 1);
        boolean hasMore = rows.size() > TICKET_PAGE;
        if (hasMore) {
            rows = rows.subList(0, TICKET_PAGE);
        }
        List<Map<String, Object>> list = new ArrayList<>();
        for (CmsSupportTicket t : rows) {
            list.add(ticketView(t));
        }
        Map<String, Object> page = new LinkedHashMap<>();
        page.put("list", list);
        page.put("has_more", hasMore);
        page.put("next_cursor", rows.isEmpty() ? 0L : rows.get(rows.size() - 1).getId());
        return page;
    }

    @Override
    public Map<String, Object> ownTicketDetail(Long memberId, String ticketNo, long cursor, Long eventCursor) {
        requireMember(memberId);
        if (cursor < 0 || (eventCursor != null && (eventCursor < 0 || cursor != 0))) {
            throw new IllegalArgumentException("分页游标不合法");
        }
        CmsSupportTicket t = ticketMapper.selectOwnTicketByNo(memberId, ticketNo);
        if (t == null) {
            return null;
        }
        // 现表只有会员提交时的一条正文,没有坐席回复与事件表:消息只有这一条(id=1),
        // 时间线只有「创建」一条(id=1)。接上回复/事件表后在这里换数据源,线上字段不变。
        List<Map<String, Object>> messages = new ArrayList<>();
        if (cursor < 1) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", 1L);
            m.put("sender_type", "MEMBER");
            m.put("content", t.getContent() == null ? "" : t.getContent());
            m.put("content_type", "TEXT");
            m.put("create_time", instant(t.getCreateTime()));
            m.put("attachments", Collections.emptyList());
            messages.add(m);
        }
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("ticket", ticketView(t));
        detail.put("messages", messages);
        detail.put("has_more", false);
        detail.put("next_cursor", messages.isEmpty() ? cursor : 1L);
        detail.put("business_result", "NO_FINANCIAL_ACTION");
        if (eventCursor != null) {
            List<Map<String, Object>> events = new ArrayList<>();
            if (eventCursor == 0 || eventCursor > 1) {
                Map<String, Object> e = new LinkedHashMap<>();
                e.put("id", 1L);
                e.put("event_type", "CREATED");
                e.put("actor_type", "MEMBER");
                e.put("created_at", instant(t.getCreateTime()));
                e.put("result_state", "APPLIED");
                events.add(e);
            }
            Map<String, Object> timeline = new LinkedHashMap<>();
            timeline.put("resource_type", "CS_TICKET");
            timeline.put("ticket_no", t.getTicketNo());
            timeline.put("audience", "MEMBER");
            timeline.put("source", "cs_ticket_event");
            timeline.put("events", events);
            timeline.put("has_more", false);
            timeline.put("next_before", events.isEmpty() ? eventCursor : 1L);
            detail.put("timeline", timeline);
        } else {
            detail.put("timeline", null);
        }
        return detail;
    }

    static Map<String, Object> ticketView(CmsSupportTicket t) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("ticket_no", t.getTicketNo());
        v.put("requester_role", "PLAYER");
        v.put("category", CATEGORY.getOrDefault(t.getTicketType(), "OTHER"));
        v.put("subject", subjectOf(t.getContent()));
        v.put("status", STATUS.getOrDefault(t.getStatus(), "OPEN"));
        // 现表没有版本列,会员侧也没有任何写操作:版本恒为 1(不是 CAS 依据)。
        v.put("version", 1L);
        v.put("create_time", instant(t.getCreateTime()));
        v.put("related_reference", null);
        return v;
    }

    static String subjectOf(String content) {
        String text = content == null ? "" : content.trim();
        int nl = text.indexOf('\n');
        if (nl >= 0) {
            text = text.substring(0, nl).trim();
        }
        if (text.codePointCount(0, text.length()) > SUBJECT_MAX) {
            text = text.substring(0, text.offsetByCodePoints(0, SUBJECT_MAX)) + "…";
        }
        return text.isEmpty() ? "客服工单" : text;
    }

    private static String instant(Date d) {
        if (d == null) {
            return null;
        }
        return d.toInstant().atZone(ZoneId.systemDefault()).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
    }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) {
            throw new IllegalArgumentException("请先登录");
        }
    }
}
