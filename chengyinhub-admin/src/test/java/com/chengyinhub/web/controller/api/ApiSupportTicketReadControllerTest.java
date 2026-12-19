package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** routes-v11 support-tickets:POST /api/support/tickets/list|detail 的登录、开关与参数闸。 */
class ApiSupportTicketReadControllerTest {

    private static class SignedIn extends ApiSupportController {
        @Override
        public Long getAppUserId() { return 7L; }
    }

    private static class SignedOut extends ApiSupportController {
        @Override
        public Long getAppUserId() { throw new IllegalStateException("no session"); }
    }

    private static ApiSupportController wire(ApiSupportController c, ICmsSupportTicketService s) {
        ReflectionTestUtils.setField(c, "supportTicketService", s);
        return c;
    }

    private static Map<String, Object> body(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    @Test
    void signedOutIs401AndNeverReads() {
        ICmsSupportTicketService s = mock(ICmsSupportTicketService.class);
        AjaxResult r = wire(new SignedOut(), s).myTickets(body("cursor", 0));
        assertEquals(401, r.get(AjaxResult.CODE_TAG));
        verify(s, never()).listOwnTickets(any(), anyLong());
    }

    @Test
    void flagOffIs409WithIosCapabilityReason() {
        ICmsSupportTicketService s = mock(ICmsSupportTicketService.class);
        when(s.ticketReadEnabled()).thenReturn(false);
        AjaxResult r = wire(new SignedIn(), s).myTickets(body("cursor", 0));
        assertEquals(409, r.get(AjaxResult.CODE_TAG));
        assertEquals("CS_CAPABILITY_NOT_ENABLED", r.get(AjaxResult.MSG_TAG));
        verify(s, never()).listOwnTickets(any(), anyLong());
    }

    @Test
    void listUsesSessionMemberOnly() {
        ICmsSupportTicketService s = mock(ICmsSupportTicketService.class);
        when(s.ticketReadEnabled()).thenReturn(true);
        when(s.listOwnTickets(7L, 0L)).thenReturn(new HashMap<>());
        AjaxResult r = wire(new SignedIn(), s).myTickets(body("cursor", 0, "member_id", 99));
        assertEquals(200, r.get(AjaxResult.CODE_TAG));
        verify(s).listOwnTickets(7L, 0L);
    }

    @Test
    void rejectsNonIntegerCursor() {
        ICmsSupportTicketService s = mock(ICmsSupportTicketService.class);
        when(s.ticketReadEnabled()).thenReturn(true);
        assertEquals(500, wire(new SignedIn(), s).myTickets(body("cursor", "0")).get(AjaxResult.CODE_TAG));
        assertEquals(500, wire(new SignedIn(), s).myTickets(body("cursor", -1)).get(AjaxResult.CODE_TAG));
        verify(s, never()).listOwnTickets(any(), anyLong());
    }

    @Test
    void detailNotOwnedIs404() {
        ICmsSupportTicketService s = mock(ICmsSupportTicketService.class);
        when(s.ticketReadEnabled()).thenReturn(true);
        when(s.ownTicketDetail(eq(7L), eq("CK20261219-000001"), eq(0L), any())).thenReturn(null);
        AjaxResult r = wire(new SignedIn(), s).myTicketDetail(body("ticket_no", "CK20261219-000001", "cursor", 0));
        assertEquals(404, r.get(AjaxResult.CODE_TAG));
    }

    @Test
    void timelineRequestPassesEventCursor() {
        ICmsSupportTicketService s = mock(ICmsSupportTicketService.class);
        when(s.ticketReadEnabled()).thenReturn(true);
        when(s.ownTicketDetail(7L, "CK20261219-000001", 0L, 5L)).thenReturn(new HashMap<>());
        AjaxResult r = wire(new SignedIn(), s).myTicketDetail(
                body("ticket_no", "CK20261219-000001", "cursor", 0, "event_cursor", 5));
        assertEquals(200, r.get(AjaxResult.CODE_TAG));
        assertEquals(500, wire(new SignedIn(), s).myTicketDetail(
                body("ticket_no", "CK20261219-000001", "cursor", 2, "event_cursor", 5)).get(AjaxResult.CODE_TAG));
        assertEquals(500, wire(new SignedIn(), s).myTicketDetail(
                body("ticket_no", "bad no!", "cursor", 0)).get(AjaxResult.CODE_TAG));
    }
}
