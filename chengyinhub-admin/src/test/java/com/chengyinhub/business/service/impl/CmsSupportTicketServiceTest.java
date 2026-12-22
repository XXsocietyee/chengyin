package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.mapper.CmsSupportTicketMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.*;

class CmsSupportTicketServiceTest {

    @Test
    void createsValidTicketAndNormalizesUnknownType() {
        List<CmsSupportTicket> inserted = new ArrayList<>();
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        when(mapper.insertCmsSupportTicket(any())).thenAnswer(call -> {
            CmsSupportTicket saved = call.getArgument(0);
            saved.setId(1L);
            inserted.add(saved);
            return 1;
        });
        CmsSupportTicketServiceImpl service = new CmsSupportTicketServiceImpl();
        ReflectionTestUtils.setField(service, "ticketMapper", mapper);

        CmsSupportTicket ticket = service.createTicket(0L, "unknown", "15229077803", "ORD-1", "测试工单", "127.0.0.1");

        assertEquals(1, inserted.size());
        assertTrue(ticket.getTicketNo().startsWith("CK"));
        assertEquals("consult", ticket.getTicketType());
        assertEquals(0L, ticket.getMemberId());
        assertEquals(0, ticket.getStatus());
    }

    @Test
    void rejectsBlankContactOrContent() {
        CmsSupportTicketServiceImpl service = new CmsSupportTicketServiceImpl();
        ReflectionTestUtils.setField(service, "ticketMapper", mock(CmsSupportTicketMapper.class));

        assertThrows(IllegalArgumentException.class,
                () -> service.createTicket(0L, "refund", "  ", "", "问题内容", "127.0.0.1"));
        assertThrows(IllegalArgumentException.class,
                () -> service.createTicket(null, "refund", null, "", "问题内容", "127.0.0.1"));
        assertThrows(IllegalArgumentException.class,
                () -> service.createTicket(1L, "refund", "15229077803", "", "  ", "127.0.0.1"));
    }

    @Test
    void loggedInMemberMayOmitContactFromPlayPage() {
        List<CmsSupportTicket> inserted = new ArrayList<>();
        CmsSupportTicketServiceImpl service = new CmsSupportTicketServiceImpl();
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        when(mapper.insertCmsSupportTicket(any())).thenAnswer(call -> { inserted.add(call.getArgument(0)); return 1; });
        ReflectionTestUtils.setField(service, "ticketMapper", mapper);

        CmsSupportTicket ticket = service.createTicket(9L, "consult", "", "", "[路线 42 · 站 7 · menu] 卡住了", "127.0.0.1");

        assertEquals(CmsSupportTicketServiceImpl.MEMBER_CONTACT, ticket.getContact());
        assertEquals(9L, ticket.getMemberId());
        assertEquals("consult", ticket.getTicketType());
        assertEquals(1, inserted.size());
    }
}
