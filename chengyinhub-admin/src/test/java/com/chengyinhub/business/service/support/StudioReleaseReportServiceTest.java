package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.mapper.StudioReleaseReportMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.support.StudioReleaseReportService.Decision;
import com.chengyinhub.business.service.support.StudioReleaseReportService.Report;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioReleaseReportController;
import com.chengyinhub.web.controller.business.ApiStudioReleaseReviewController;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import java.sql.Connection;
import java.util.List;
import java.util.UUID;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.access.prepost.PreAuthorize;

/** Component fixture for the report XML. The directory, signed run and review dependencies are tested separately. */
class StudioReleaseReportServiceTest {
    private static final long OWNER = 12, PLAYER = 20, ADMIN = 31, TEAM = 61;
    private static final String DIGEST = "a".repeat(64);
    private final UUID work = UUID.randomUUID(), submission = UUID.randomUUID(), room = UUID.randomUUID();
    private final String edition = UUID.randomUUID().toString();
    private final Report input = new Report(work, 4, null, null, "UNSAFE_SITE", UUID.randomUUID());
    private final StudioDirectoryMapper works = mock(StudioDirectoryMapper.class);
    private final StudioPublisherMapper accounts = mock(StudioPublisherMapper.class);
    private final StudioPublicReviewService reviews = mock(StudioPublicReviewService.class);
    private final StudioCmsProjectionService cms = mock(StudioCmsProjectionService.class);
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final StudioChannelService games = mock(StudioChannelService.class);
    private final StudioReleaseRunMapper runs = mock(StudioReleaseRunMapper.class);
    private Connection db;
    private JdbcTemplate sql;
    private StudioReleaseReportService service;

    @BeforeEach void setup() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:release_report_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        db = source.getConnection();
        sql = new JdbcTemplate(source);
        sql.execute("""
                create table studio_release_report(
                    id bigint auto_increment primary key, report_id char(36) unique, reporter_id bigint,
                    work_id char(36), revision int, reason varchar(16), status varchar(16), request_id char(36),
                    reported_at_ms bigint, reviewer_id bigint, review_request_id char(36),
                    reviewed_at timestamp,
                    unique(reporter_id,work_id,revision), unique(reporter_id,request_id),
                    unique(reviewer_id,review_request_id))
                """);
        sql.execute("""
                create table studio_public_change(work_id char(36), revision int, owner_id bigint, edition_id char(36),
                    submission_id char(36), digest char(64), grant_id bigint, review_id bigint, rollout int,
                    primary key(work_id,revision))
                """);
        sql.update("insert into studio_public_change values (?,4,?,?,?, ?,8,11,100)",
                work.toString(), OWNER, edition, submission.toString(), DIGEST);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioPublisherMapper.xml"),
                new ClassPathResource("mapper/business/StudioReleaseReportMapper.xml"));
        var mapper = new SqlSessionTemplate(factory.getObject()).getMapper(StudioReleaseReportMapper.class);
        var directory = new StudioDirectoryService(works, mock(StudioReleaseMapper.class),
                mock(StudioPublisherService.class), reviews, cms, new StudioPreviewService(), games, mock(StudioClipBinding.class));
        service = new StudioReleaseReportService(mapper, works, directory, teams, games, runs, accounts, reviews);
    }

    @AfterEach void close() throws Exception { if (db != null) db.close(); }

    private StudioDirectoryMapper.Row row(int revision, int rollout, boolean listed) {
        return row(revision, rollout, listed, edition);
    }

    private StudioDirectoryMapper.Row row(int revision, int rollout, boolean listed, String editionId) {
        return new StudioDirectoryMapper.Row(1, work.toString(), OWNER, revision, editionId, submission.toString(),
                DIGEST, 3, 8, 11, rollout, "CN", "内部备注", 52, 72, listed, "船灯", 1);
    }

    private void visible() {
        when(works.current(work.toString(), true)).thenReturn(row(4, 100, true));
        when(games.signingEnabled()).thenReturn(true);
        when(reviews.approvedId(OWNER, submission, DIGEST, 8)).thenReturn(11L);
        when(cms.findVisible(OWNER, submission, DIGEST))
                .thenReturn(new StudioCmsProjectionService.Projection(52L, 72L, List.of(135L)));
    }

    private static void denied(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }

    @Test void onlyVisibleExactCardAndPrivateIdempotentReceipt() {
        denied(400, () -> service.report(PLAYER, new Report(work, 4, TEAM, null, "RIGHTS", UUID.randomUUID())));
        denied(400, () -> service.report(PLAYER, new Report(work, 4, null, null, "自由内容", UUID.randomUUID())));
        denied(404, () -> service.report(PLAYER, input));
        visible();
        when(works.current(work.toString(), true)).thenReturn(row(5, 100, true), row(4, 0, true),
                row(4, 100, false), row(4, 100, true));
        for (int i = 0; i < 3; i++) denied(404, () -> service.report(PLAYER, input));
        when(games.signingEnabled()).thenReturn(false);
        denied(404, () -> service.report(PLAYER, input));
        when(games.signingEnabled()).thenReturn(true);
        var pending = service.report(PLAYER, input);
        assertEquals("PENDING", pending.status());
        assertEquals(pending, service.report(PLAYER, input));
        assertEquals(pending, service.report(PLAYER, new Report(work, 4, null, null, input.reason(), UUID.randomUUID())));
        denied(409, () -> service.report(PLAYER, new Report(work, 4, null, null, "RIGHTS", UUID.randomUUID())));
        denied(409, () -> service.report(PLAYER, new Report(work, 5, null, null, input.reason(), input.requestId())));
        denied(404, () -> service.status(OWNER, work, 4));
        denied(404, () -> service.status(PLAYER, work, 3));
        var wire = new ObjectMapper().valueToTree(service.status(PLAYER, work, 4));
        assertEquals(5, wire.size());
        assertEquals(pending.reportId(), wire.path("reportId").asText());
        assertEquals(work.toString(), wire.path("workId").asText());
        assertEquals(4, wire.path("revision").asInt());
        assertEquals("UNSAFE_SITE", wire.path("reason").asText());
        assertEquals("PENDING", wire.path("status").asText());
        verify(reviews, never()).revoke(anyLong(), any());
    }

    @Test void privateHistoryUsesAnOwnedExclusiveCursorAndSurvivesDelisting() {
        denied(401, () -> service.history(null, null));
        assertTrue(service.history(PLAYER, null).items().isEmpty());
        visible();
        var first = service.report(PLAYER, input);
        for (int revision = 5; revision <= 24; revision++) {
            String editionId = UUID.randomUUID().toString();
            sql.update("insert into studio_public_change values (?,?,?,?,?,?,8,11,100)",
                    work.toString(), revision, OWNER, editionId, submission.toString(), DIGEST);
            when(works.current(work.toString(), true)).thenReturn(row(revision, 100, true, editionId));
            service.report(PLAYER, new Report(work, revision, null, null, "RIGHTS", UUID.randomUUID()));
        }
        var other = service.report(PLAYER + 1, new Report(work, 24, null, null, "BROKEN", UUID.randomUUID()));
        reset(works, games, teams);
        var page = service.history(PLAYER, null);
        assertTrue(page.hasMore());
        assertEquals(20, page.items().size());
        for (int i = 0; i < 20; i++) assertEquals(24 - i, page.items().get(i).revision());
        UUID cursor = UUID.fromString(page.items().getLast().reportId());
        denied(404, () -> service.history(PLAYER + 1, cursor));
        denied(404, () -> service.history(PLAYER, UUID.fromString(other.reportId())));
        denied(404, () -> service.history(PLAYER, UUID.randomUUID()));
        var last = service.history(PLAYER, cursor);
        assertFalse(last.hasMore());
        assertEquals(1, last.items().size());
        assertEquals(first.reportId(), last.items().getFirst().reportId());
        assertTrue(service.history(PLAYER, UUID.fromString(first.reportId())).items().isEmpty());
        var wire = new ObjectMapper().valueToTree(last.items().getFirst());
        assertEquals(6, wire.size());
        assertTrue(wire.path("reportedAt").asLong() > 0);
        assertFalse(wire.has("id") || wire.has("reporterId") || wire.has("title"));
        verifyNoInteractions(works, games, teams);
    }

    @Test void retainedRoomUsesSignedHistoricalEditionAndRealRosterGate() {
        Report playing = new Report(work, 4, TEAM, room, "PRIVACY", UUID.randomUUID());
        denied(404, () -> service.report(PLAYER, playing));
        when(teams.selectPlayTeamByIdForUpdate(TEAM)).thenReturn(new PlayTeam());
        var view = mock(StudioChannelService.View.class);
        when(games.state(PLAYER, TEAM)).thenReturn(view);
        when(view.roomId()).thenReturn(room.toString());
        when(view.releaseId()).thenReturn(edition);
        denied(404, () -> service.report(PLAYER, playing));
        when(view.publication()).thenReturn(new StudioChannelService.Reference(work.toString(), 4, 52, 72, null));
        denied(404, () -> service.report(PLAYER, playing));
        when(view.stationPack()).thenReturn(new StudioStationCompiler.Pack(new byte[]{1}, new byte[]{2}));
        denied(404, () -> service.report(PLAYER, new Report(work, 5, TEAM, room, "PRIVACY", UUID.randomUUID())));
        denied(404, () -> service.report(PLAYER, new Report(work, 4, TEAM, UUID.randomUUID(), "PRIVACY", UUID.randomUUID())));
        denied(404, () -> service.report(PLAYER, playing));
        when(runs.publishedRelease(room.toString(), work.toString(), 4, edition)).thenReturn(submission.toString());
        var saved = service.report(PLAYER, playing);
        when(games.state(OWNER, TEAM)).thenThrow(new ServiceException("试局不可用", 404));
        denied(404, () -> service.report(OWNER, playing));
        assertEquals(saved, service.status(PLAYER, work, 4));
        verifyNoInteractions(works);
    }

    private Decision decision(String status) {
        visible();
        when(accounts.independent(OWNER, ADMIN)).thenReturn(ADMIN);
        when(accounts.independent(PLAYER, ADMIN)).thenReturn(ADMIN);
        return new Decision(UUID.fromString(service.report(PLAYER, input).reportId()), status, UUID.randomUUID());
    }

    @Test void independentDecisionRevokesOnlyBoundReviewAndIsReplaySafe() {
        Decision action = decision("REVOKED");
        when(accounts.independent(OWNER, ADMIN)).thenReturn(null, ADMIN);
        when(accounts.independent(PLAYER, ADMIN)).thenReturn(null, ADMIN);
        denied(403, () -> service.decide(ADMIN, action));
        denied(403, () -> service.decide(ADMIN, action));
        assertEquals("PENDING", service.status(PLAYER, work, 4).status());
        var receipt = service.decide(ADMIN, action);
        assertEquals("REVOKED", receipt.status());
        assertEquals(receipt, service.status(PLAYER, work, 4));
        assertEquals("REVOKED", service.history(PLAYER, null).items().getFirst().status());
        assertEquals(receipt, service.decide(ADMIN, action));
        denied(409, () -> service.decide(ADMIN, new Decision(action.reportId(), "DISMISSED", action.requestId())));
        denied(409, () -> service.decide(ADMIN, new Decision(action.reportId(), action.status(), UUID.randomUUID())));
        verify(reviews, times(1)).revoke(eq(ADMIN), argThat(command -> command.reviewId() == 11L
                && command.grantId() == 8L && command.digest().equals(DIGEST) && action.requestId().equals(command.requestId())));
    }

    @Test void replacementWithSameReviewIsStaleAndDoesNotTouchNewEdition() {
        Decision action = decision("REVOKED");
        when(works.current(work.toString(), true)).thenReturn(row(5, 100, true));
        denied(409, () -> service.decide(ADMIN, action));
        assertEquals("PENDING", service.status(PLAYER, work, 4).status());
        Decision archive = new Decision(action.reportId(), "STALE", UUID.randomUUID());
        assertEquals("STALE", service.decide(ADMIN, archive).status());
        assertEquals("STALE", service.decide(ADMIN, archive).status());
        verify(reviews, never()).revoke(anyLong(), any());
    }

    @Test void invalidatedReviewCannotBeRevokedAgain() {
        Decision action = decision("REVOKED");
        var archive = new Decision(action.reportId(), "STALE", UUID.randomUUID());
        denied(409, () -> service.decide(ADMIN, archive));
        when(reviews.approvedId(OWNER, submission, DIGEST, 8)).thenReturn(null);
        denied(409, () -> service.decide(ADMIN, action));
        assertEquals("STALE", service.decide(ADMIN, archive).status());
        verify(reviews, never()).revoke(anyLong(), any());
    }

    @Test void dismissalDoesNotChangeLaunchRights() {
        Decision action = decision("DISMISSED");
        assertEquals("DISMISSED", service.decide(ADMIN, action).status());
        verify(reviews, never()).revoke(anyLong(), any());
    }

    @Test void queueChecksCurrentRevisionWithoutDisclosingTheInternalBinding() {
        var reports = mock(StudioReleaseReportMapper.class);
        var desk = new StudioReleaseReportService(reports, works, mock(StudioDirectoryService.class),
                teams, games, runs, accounts, reviews);
        var pending = new StudioReleaseReportMapper.Pending(1, UUID.randomUUID().toString(), work.toString(),
                4, 3, "船灯", 11, "BROKEN", 123L, OWNER, edition, submission.toString(), DIGEST, 8);
        when(reports.queue(ADMIN, null)).thenReturn(List.of(pending));
        when(works.current(work.toString(), false)).thenReturn(row(4, 100, true), row(6, 100, true));
        when(reviews.approvedId(OWNER, submission, DIGEST, 8)).thenReturn(11L);
        var ticket = desk.queue(ADMIN, null).items().getFirst();
        assertTrue(ticket.current());
        var wire = new ObjectMapper().valueToTree(ticket);
        assertEquals(10, wire.size());
        assertFalse(wire.has("owner") || wire.has("submissionId") || wire.has("grantId") || wire.has("digest"));
        assertFalse(desk.queue(ADMIN, null).items().getFirst().current());
        verify(reviews, never()).revoke(anyLong(), any());
    }

    @Test void anonymousAndBackOfficeBoundaries() throws Exception {
        var guest = new ApiStudioReleaseReportController(service) {
            @Override public Long getAppUserId() { return null; }
        };
        var response = new MockHttpServletResponse();
        assertEquals(401, guest.report(input, response).get("code"));
        assertEquals(401, guest.status(work, 4, response).get("code"));
        assertEquals(401, guest.history(null, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        denied(403, () -> service.queue(null, null));
        var controller = ApiStudioReleaseReviewController.class;
        String read = controller.getMethod("queue", Long.class, HttpServletResponse.class)
                .getAnnotation(PreAuthorize.class).value();
        String write = controller.getMethod("decide", Decision.class, HttpServletResponse.class)
                .getAnnotation(PreAuthorize.class).value();
        assertTrue(read.contains("LoginUser") && read.contains("business:audit:list"));
        assertTrue(write.contains(read) && write.contains("business:audit:review"));
    }
}
