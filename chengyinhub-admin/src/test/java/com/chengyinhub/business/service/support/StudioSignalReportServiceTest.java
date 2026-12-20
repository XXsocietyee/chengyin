package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.mapper.StudioSignalReportMapper;
import com.chengyinhub.business.service.support.StudioSignalReportService.Decision;
import com.chengyinhub.business.service.support.StudioSignalReportService.Report;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioSignalReportController;
import com.chengyinhub.web.controller.business.ApiStudioSignalReviewController;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.access.prepost.PreAuthorize;

class StudioSignalReportServiceTest {
    private final StudioChannelService channel = mock(StudioChannelService.class);
    private final UUID room = UUID.randomUUID(), signal = UUID.randomUUID();
    private final Report input = new Report(3L, room, signal, "SPAM", UUID.randomUUID());
    private SqlSession session;
    private StudioSignalReportMapper mapper;
    private StudioSignalReportService service;

    @BeforeEach void setup() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:signal_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var config = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        config.addMapper(StudioSignalReportMapper.class);
        String file = "mapper/business/StudioSignalReportMapper.xml";
        try (var stream = Resources.getResourceAsStream(file)) {
            new XMLMapperBuilder(stream, config, file, config.getSqlFragments()).parse();
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        try (var db = session.getConnection().createStatement()) {
            db.execute("""
                    create table studio_signal_report(
                        id bigint auto_increment primary key, report_id char(36) unique,
                        team_id bigint, room_id char(36), signal_id char(36), reporter_id bigint, sender_id bigint,
                        signal_kind varchar(16), scene int, sent_at_ms bigint, reason varchar(16), status varchar(16),
                        request_id char(36), reported_at timestamp, reviewer_id bigint,
                        review_request_id char(36), reviewed_at timestamp,
                        unique(reporter_id,room_id,signal_id), unique(reporter_id,request_id),
                        unique(reviewer_id,review_request_id))
                    """);
        }
        mapper = session.getMapper(StudioSignalReportMapper.class);
        service = new StudioSignalReportService(channel, mapper);
        when(channel.receivedSignal(7L, 3L, room, signal, true))
                .thenReturn(new StudioChannelService.SignalEvidence(8L, "help", 4, 17L));
    }

    @AfterEach void close() {
        if (session != null) session.close();
    }

    private static void denied(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }

    @Test void liveRecipientOnlyAndNoRawIdsInReceipt() {
        denied(404, () -> service.status(7L, 3L, room, signal));
        denied(400, () -> service.report(7L, new Report(3L, room, signal, "free text", UUID.randomUUID())));
        var pending = service.report(7L, input);
        assertEquals(pending, service.report(7L, input));
        assertEquals(pending, service.report(7L, new Report(3L, room, signal, "SPAM", UUID.randomUUID())));
        assertEquals(pending, service.status(7L, 3L, room, signal));
        assertEquals("PENDING", pending.status());
        var wire = new ObjectMapper().valueToTree(pending);
        assertEquals(5, wire.size());
        assertEquals(room.toString(), wire.path("roomId").asText());
        assertEquals(signal.toString(), wire.path("signalId").asText());
        assertFalse(wire.has("senderId") || wire.has("reporterId") || wire.has("requestId"));
        assertNull(mapper.receipt(8L, 3L, room.toString(), signal.toString()));
        assertNull(mapper.receipt(7L, 4L, room.toString(), signal.toString()));
        denied(409, () -> service.report(7L, new Report(3L, room, signal, "HARASSMENT", UUID.randomUUID())));
        denied(409, () -> service.report(7L, new Report(3L, room, UUID.randomUUID(), "SPAM", input.requestId())));
        when(channel.receivedSignal(7L, 3L, room, signal, false)).thenThrow(new ServiceException("旧局", 409));
        when(channel.receivedSignal(7L, 3L, room, signal, true)).thenThrow(new ServiceException("旧局", 409));
        denied(409, () -> service.status(7L, 3L, room, signal));
        denied(409, () -> service.report(7L, input));
        assertEquals(1, service.queue(20L, null).items().size());
    }

    @Test void pendingReviewUsesStoredEvidenceAndCanOnlyBeDecidedOnce() {
        var pending = service.report(7L, input);
        denied(403, () -> service.queue(null, null));
        var page = service.queue(20L, null);
        assertFalse(page.hasMore());
        var ticket = page.items().getFirst();
        assertEquals(pending.reportId(), ticket.reportId());
        assertEquals("help", ticket.kind());
        assertEquals(17L, ticket.sentAt());
        assertEquals(4, ticket.scene());
        assertTrue(service.queue(20L, ticket.id()).items().isEmpty());
        UUID id = UUID.fromString(ticket.reportId());
        var decision = new Decision(id, "UPHELD", UUID.randomUUID());
        denied(400, () -> service.decide(20L, new Decision(id, "other", UUID.randomUUID())));
        var finalTicket = service.decide(20L, decision);
        assertEquals(finalTicket, service.decide(20L, decision));
        denied(409, () -> service.decide(20L, new Decision(id, "DISMISSED", decision.requestId())));
        denied(409, () -> service.decide(21L, new Decision(id, "DISMISSED", UUID.randomUUID())));
        assertTrue(service.queue(20L, null).items().isEmpty());
        assertEquals("UPHELD", service.status(7L, 3L, room, signal).status());
        assertEquals("UPHELD", service.report(7L, input).status());
    }

    @Test void guestCannotReportAndReviewRequiresBackOfficePermissions() throws Exception {
        var guest = new ApiStudioSignalReportController(service) {
            @Override public Long getAppUserId() { return null; }
        };
        var response = new MockHttpServletResponse();
        assertEquals(401, guest.report(input, response).get("code"));
        assertEquals(401, guest.status(3L, room, signal, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        verifyNoInteractions(channel);
        var controller = ApiStudioSignalReviewController.class;
        String read = controller.getMethod("queue", Long.class, HttpServletResponse.class)
                .getAnnotation(PreAuthorize.class).value();
        String write = controller.getMethod("decide", Decision.class, HttpServletResponse.class)
                .getAnnotation(PreAuthorize.class).value();
        assertTrue(read.contains("LoginUser") && read.contains("business:audit:list"));
        assertTrue(write.contains(read) && write.contains("business:audit:review"));
    }
}
