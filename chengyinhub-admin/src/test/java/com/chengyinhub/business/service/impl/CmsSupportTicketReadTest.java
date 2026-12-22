package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.mapper.CmsSupportTicketMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** routes-v11 support-tickets:会员只读自己的工单,线上字段与 iOS SupportTicketReadContracts 对齐。 */
class CmsSupportTicketReadTest {

    private static CmsSupportTicket ticket(long id, String type, int status, String content) {
        CmsSupportTicket t = new CmsSupportTicket();
        t.setId(id);
        t.setTicketNo("CK20261219-" + String.format("%06d", id));
        t.setMemberId(7L);
        t.setTicketType(type);
        t.setStatus(status);
        t.setContent(content);
        t.setContact("13800000000");
        t.setSourceIp("10.0.0.1");
        t.setCreateTime(new Date(1_766_000_000_000L));
        return t;
    }

    private static CmsSupportTicketServiceImpl service(CmsSupportTicketMapper mapper, String flag) {
        CmsSupportTicketServiceImpl s = new CmsSupportTicketServiceImpl();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(CmsSupportTicketServiceImpl.READ_FLAG_KEY)).thenReturn(flag);
        ReflectionTestUtils.setField(s, "ticketMapper", mapper);
        ReflectionTestUtils.setField(s, "configService", config);
        return s;
    }

    @Test
    void flagDefaultsOff() {
        assertFalse(service(mock(CmsSupportTicketMapper.class), null).ticketReadEnabled());
        assertFalse(service(mock(CmsSupportTicketMapper.class), "false").ticketReadEnabled());
        assertTrue(service(mock(CmsSupportTicketMapper.class), "true").ticketReadEnabled());
    }

    @Test
    @SuppressWarnings("unchecked")
    void listIsOwnerScopedAndMapsToIosVocabulary() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        List<CmsSupportTicket> rows = new ArrayList<>();
        rows.add(ticket(9, "refund", 1, "退款没到账\n第二行细节"));
        rows.add(ticket(4, "report", 2, "举报"));
        when(mapper.selectOwnTicketPage(7L, 0L, 31)).thenReturn(rows);

        Map<String, Object> page = service(mapper, "true").listOwnTickets(7L, 0L);

        List<Map<String, Object>> list = (List<Map<String, Object>>) page.get("list");
        assertEquals(2, list.size());
        assertEquals(false, page.get("has_more"));
        assertEquals(4L, page.get("next_cursor"));
        Map<String, Object> first = list.get(0);
        assertEquals("REFUND", first.get("category"));
        assertEquals("PENDING_AGENT", first.get("status"));
        assertEquals("PLAYER", first.get("requester_role"));
        assertEquals("退款没到账", first.get("subject"));
        assertEquals(1L, first.get("version"));
        assertFalse(first.containsKey("contact"), "不回显联系方式");
        assertFalse(first.containsKey("source_ip"), "不回显来源 IP");
        assertEquals("CONTENT", list.get(1).get("category"));
        assertEquals("RESOLVED", list.get(1).get("status"));
    }

    @Test
    void fullPageReportsMoreAndKeysetCursor() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        List<CmsSupportTicket> rows = new ArrayList<>();
        for (long id = 100; id > 69; id--) rows.add(ticket(id, "consult", 0, "q" + id));
        when(mapper.selectOwnTicketPage(7L, 101L, 31)).thenReturn(rows);

        Map<String, Object> page = service(mapper, "true").listOwnTickets(7L, 101L);

        assertEquals(true, page.get("has_more"));
        assertEquals(30, ((List<?>) page.get("list")).size());
        assertEquals(71L, page.get("next_cursor"));
    }

    @Test
    void emptyPageHasZeroCursor() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        when(mapper.selectOwnTicketPage(eq(7L), anyLong(), anyInt())).thenReturn(new ArrayList<>());
        Map<String, Object> page = service(mapper, "true").listOwnTickets(7L, 0L);
        assertEquals(0L, page.get("next_cursor"));
        assertEquals(false, page.get("has_more"));
    }

    @Test
    void anonymousCallerNeverQueries() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        assertThrows(IllegalArgumentException.class, () -> service(mapper, "true").listOwnTickets(0L, 0L));
        verify(mapper, never()).selectOwnTicketPage(any(), anyLong(), anyInt());
    }

    @Test
    void otherMembersTicketIsNotFound() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        when(mapper.selectOwnTicketByNo(8L, "CK20261219-000009")).thenReturn(null);
        assertNull(service(mapper, "true").ownTicketDetail(8L, "CK20261219-000009", 0L, null));
    }

    @Test
    @SuppressWarnings("unchecked")
    void detailCarriesSingleMemberMessageAndOptionalTimeline() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        when(mapper.selectOwnTicketByNo(7L, "CK20261219-000009")).thenReturn(ticket(9, "consult", 0, "问题"));
        CmsSupportTicketServiceImpl s = service(mapper, "true");

        Map<String, Object> d = s.ownTicketDetail(7L, "CK20261219-000009", 0L, null);
        List<Map<String, Object>> messages = (List<Map<String, Object>>) d.get("messages");
        assertEquals(1, messages.size());
        assertEquals("MEMBER", messages.get(0).get("sender_type"));
        assertFalse(messages.get(0).containsKey("is_internal"), "iOS 拒收带 is_internal 的消息");
        assertEquals(1L, d.get("next_cursor"));
        assertEquals("NO_FINANCIAL_ACTION", d.get("business_result"));
        assertNull(d.get("timeline"));

        Map<String, Object> after = s.ownTicketDetail(7L, "CK20261219-000009", 1L, null);
        assertTrue(((List<?>) after.get("messages")).isEmpty());
        assertEquals(1L, after.get("next_cursor"));

        Map<String, Object> withTimeline = s.ownTicketDetail(7L, "CK20261219-000009", 0L, 0L);
        Map<String, Object> timeline = (Map<String, Object>) withTimeline.get("timeline");
        assertEquals("CS_TICKET", timeline.get("resource_type"));
        assertEquals("MEMBER", timeline.get("audience"));
        assertEquals(1, ((List<?>) timeline.get("events")).size());
        assertEquals(1L, timeline.get("next_before"));
    }

    @Test
    void timelineRequiresZeroMessageCursor() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        assertThrows(IllegalArgumentException.class,
                () -> service(mapper, "true").ownTicketDetail(7L, "CK20261219-000009", 3L, 0L));
    }

    @Test
    void subjectIsFirstLineCapped() {
        String longText = "一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三";
        String subject = CmsSupportTicketServiceImpl.subjectOf(longText);
        assertEquals(41, subject.codePointCount(0, subject.length()));
        assertEquals("客服工单", CmsSupportTicketServiceImpl.subjectOf("  "));
    }

    private static <T> T any() {
        return org.mockito.ArgumentMatchers.any();
    }
}
