package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.vo.CatalogPlaceVO;
import com.chengyinhub.business.mapper.RoamMapper;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper;
import com.chengyinhub.business.service.support.StudioSiteBindingService.Bind;
import com.chengyinhub.business.service.support.StudioSiteBindingService.Review;
import com.chengyinhub.common.exception.ServiceException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.LocalCacheScope;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudioSiteBindingTest {
    private final UUID submission = UUID.randomUUID(), project = UUID.randomUUID(), scene = UUID.randomUUID();
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-20T03:00:00Z"), ZoneOffset.UTC);
    private final RoamMapper catalog = mock(RoamMapper.class);
    private final CatalogPlaceVO place = new CatalogPlaceVO();
    private StudioSiteBindingMapper mapper;
    private StudioSiteBindingService service;
    private SqlSession session;
    private String digest;

    @BeforeEach void open() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:binding_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var config = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        config.setLocalCacheScope(LocalCacheScope.STATEMENT);
        config.addMapper(StudioSiteBindingMapper.class);
        String resource = "mapper/business/StudioSiteBindingMapper.xml";
        try (var in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        try (var db = session.getConnection().createStatement()) {
            db.execute("""
                    create table studio_submission (submission_id char(36) primary key, owner_id bigint,
                    project_id char(36), version int, document text, digest char(64), status varchar(16))
                    """);
            db.execute("""
                    create table studio_site_binding (id bigint auto_increment primary key, binding_id char(36) unique,
                    submission_id char(36), scene_id char(36), digest char(64), revision int, mode varchar(16),
                    place_id bigint, place_stamp char(64), observation varchar(300), accessible_alternative varchar(300),
                    opens_at char(5), closes_at char(5), closed_dates varchar(4096),
                    valid_until bigint, checked_at bigint, reviewer_id bigint,
                    basis varchar(500), feedback varchar(500), request_id char(36), request_hash char(64),
                    unique(submission_id, scene_id))
                    """);
        }
        mapper = session.getMapper(StudioSiteBindingMapper.class);
        service = at(0);
        place.setPoiId(16L);
        place.setName("钟楼");
        place.setAddress("广场");
        place.setLat(new BigDecimal("31.230400"));
        place.setLng(new BigDecimal("121.473700"));
        place.setCityCode("SH");
        place.setRadiusM(80);
        place.setTags("[\"roam:landmark\",\"roam:seed:v1:sh-test\"]");
        when(catalog.selectCatalogPlaceById(16L)).thenReturn(place);
    }

    @AfterEach void close() {
        if (session != null) session.close();
    }

    private StudioSiteBindingService at(long minutes) {
        return new StudioSiteBindingService(mapper, catalog, new StudioPreviewService(),
                Clock.offset(clock, Duration.ofMinutes(minutes)));
    }

    private void seed(String label, String status) throws Exception {
        String doc = """
                {"format":"chein.studio/1","story":{"title":"城门","style":"paper","scenes":[
                {"id":"7dcfabe1-3d15-4023-92ea-667a5ce2d192","game":"field","items":"sound","prompt":"听",
                "route":"both","payoff":"响了","hint":"","clueA":"非站点的线索","clueB":""},
                {"id":"%s","game":"field","items":"site","prompt":"观察刻痕","route":"both",
                "payoff":"完成","hint":"可查档","clueA":"%s","clueB":"档案有两处刻痕。\\n答案：两处"}]}}
                """.formatted(scene.toString().toUpperCase(java.util.Locale.ROOT), label);
        digest = CanonicalDigest.sha256Hex(doc);
        try (var insert = session.getConnection().prepareStatement(
                "insert into studio_submission values (?,7,?,1,?,?,?)")) {
            insert.setString(1, submission.toString());
            insert.setString(2, project.toString());
            insert.setString(3, doc);
            insert.setString(4, digest);
            insert.setString(5, status);
            insert.executeUpdate();
        }
    }

    private Bind candidate(int revision) {
        return new Bind(submission, project, 1, scene, UUID.randomUUID(), revision, "candidate",
                16L, "公共广场停稳观察", "可在室内查档", "09:00", "12:00", null);
    }

    private Review verify(String bindingId, int revision) {
        return new Review(UUID.fromString(bindingId), UUID.randomUUID(), revision, "reviewed", "审核笔记",
                clock.millis() + Duration.ofHours(24).toMillis(), "请注意开放时段");
    }

    private static void error(int code, Runnable action) {
        assertEquals(Integer.valueOf(code), assertThrows(ServiceException.class, action::run).getCode());
    }

    private String visit(StudioSiteBindingService reader) {
        var projection = reader.visitInstructions(submission.toString(), scene.toString().toUpperCase(java.util.Locale.ROOT), digest);
        return projection == null ? null : projection.landmark();
    }

    @Test void landmarksReadOnlyTheOwnersApprovedCopyAndKeepOriginalSceneNumbers() throws Exception {
        seed("钟楼", "APPROVED");
        var result = service.landmarks(7L, submission);
        assertEquals(submission.toString(), result.submissionId());
        assertEquals(digest, result.digest());
        assertEquals(1, result.sites().size());
        assertEquals(2, result.sites().getFirst().number());
        assertEquals("钟楼", result.sites().getFirst().landmark());
        assertEquals(scene, UUID.fromString(result.sites().getFirst().sceneId()));
        assertFalse(result.toString().contains("两处"));
        error(404, () -> service.landmarks(8L, submission));
        error(404, () -> service.status(7L, submission, project, 1, UUID.fromString("7dcfabe1-3d15-4023-92ea-667a5ce2d192")));
        try (var db = session.getConnection().createStatement()) {
            db.executeUpdate("update studio_submission set status='WITHDRAWN'");
        }
        error(404, () -> service.landmarks(7L, submission));
    }

    @Test void reviewUsesExactSubmissionAndExpiresAtTheExclusiveBoundary() throws Exception {
        seed("钟楼", "APPROVED");
        assertEquals("archiveOnly", service.status(7L, submission, project, 1, scene).mode());
        var command = candidate(0);
        var first = service.bind(7L, command);
        assertEquals(first, service.bind(7L, command));
        assertEquals(1, first.bindingRevision());
        assertNull(visit(service));
        assertEquals(first.bindingId(), service.queue(91L, null).items().getFirst().bindingId());
        error(409, () -> service.bind(7L, candidate(0)));
        var check = verify(first.bindingId(), 1);
        assertTrue(service.detail(91L, check.bindingId()).matchesCatalog());
        var reviewed = service.review(91L, check);
        assertEquals(reviewed, service.review(91L, check));
        assertTrue(reviewed.canVisit());
        var visible = service.visitInstructions(submission.toString(), scene.toString(), digest);
        assertEquals("公共广场停稳观察", visible.observation());
        assertEquals("可在室内查档", visible.alternative());
        assertEquals("广场", visible.address());
        assertFalse(visible.toString().contains("审核笔记"));
        assertEquals("钟楼", visit(service));
        assertNull(service.visitInstructions(submission.toString(), scene.toString(), "0".repeat(64)));
        assertNull(visit(at(60)));
        assertNull(visit(at(1440)));
        assertEquals("archiveOnly", at(1440).status(7L, submission, project, 1, scene).mode());
        assertEquals("archiveOnly", at(1440).queue(91L, null).items().getFirst().mode());
        assertFalse(reviewed.toString().contains("审核笔记"));
        assertFalse(reviewed.toString().contains("两处"));
        try (var db = session.getConnection().createStatement()) {
            db.executeUpdate("update studio_submission set status='WITHDRAWN'");
        }
        assertNull(visit(service));
    }

    @Test void noApprovalOrWrongAuthorProjectVersionOrSceneCanRead() throws Exception {
        seed("钟楼", "APPROVED");
        error(401, () -> service.bind(null, candidate(0)));
        error(404, () -> service.bind(8L, candidate(0)));
        error(404, () -> service.status(7L, submission, UUID.randomUUID(), 1, scene));
        error(404, () -> service.status(7L, submission, project, 2, scene));
        error(404, () -> service.status(7L, submission, project, 1, UUID.randomUUID()));
        try (var db = session.getConnection().createStatement()) {
            db.executeUpdate("update studio_submission set status='PENDING'");
        }
        error(404, () -> service.bind(7L, candidate(0)));
        verifyNoInteractions(catalog);
    }

    @Test void fictionalSceneCannotBecomeAnOutdoorCandidateEvenWithRealCatalogId() throws Exception {
        seed("杭州 仅 查 档 · 虚构码头", "APPROVED");
        error(422, () -> service.bind(7L, candidate(0)));
        error(400, () -> service.bind(7L, new Bind(submission, project, 1, scene, UUID.randomUUID(), 0,
                "reviewed", null, null, null, null, null, null)));
        assertTrue(service.queue(91L, null).items().isEmpty());
        verifyNoInteractions(catalog);
    }

    @Test void directoryChangeSuspensionAndRebindingInvalidatePriorReview() throws Exception {
        seed("钟楼", "APPROVED");
        var first = service.bind(7L, candidate(0));
        var check = verify(first.bindingId(), 1);
        service.review(91L, check);
        place.setAddress("其他地点");
        assertNull(visit(service));
        error(409, () -> service.review(91L, verify(first.bindingId(), 2)));
        var stopped = service.review(91L, new Review(check.bindingId(), UUID.randomUUID(), 2,
                "suspended", "临时封闭", null, "请更换站位"));
        assertEquals("suspended", stopped.mode());
        assertFalse(stopped.canVisit());
        error(409, () -> service.review(91L, check));
        var rebound = service.bind(7L, candidate(3));
        assertFalse(rebound.canVisit());
        assertNull(rebound.validUntil());
        assertNull(rebound.feedback());
        service.review(91L, verify(first.bindingId(), 4));
        assertEquals("钟楼", visit(service));
        when(catalog.selectCatalogPlaceById(16L)).thenReturn(null);
        assertNull(visit(service));
        var archived = service.bind(7L, new Bind(submission, project, 1, scene, UUID.randomUUID(), 5,
                "archiveOnly", null, null, null, null, null, null));
        assertNull(archived.placeId());
        assertNull(visit(service));
    }

    private Bind overnight(List<String> closed) {
        return new Bind(submission, project, 1, scene, UUID.randomUUID(), 0, "candidate",
                16L, "公共广场停稳观察", "可在室内查档", "22:00", "02:00", closed);
    }

    private Bind closures(int revision, String day) {
        return new Bind(submission, project, 1, scene, UUID.randomUUID(), revision, "closures",
                null, null, null, null, null, List.of(day));
    }

    @Test void overnightHasInclusiveStartExclusiveEndAndSameDayClosureStopsCarryOver() throws Exception {
        seed("钟楼", "APPROVED");
        var first = service.bind(7L, overnight(null));
        var approved = service.review(91L, verify(first.bindingId(), 1));
        assertNull(visit(at(659))); // 21:59 local
        assertEquals("钟楼", visit(at(660))); // 22:00
        assertEquals("钟楼", visit(at(780))); // midnight
        assertEquals("钟楼", visit(at(899))); // 01:59
        assertNull(visit(at(900))); // 02:00
        var close = closures(2, "2026-12-20");
        error(404, () -> service.bind(8L, close));
        var restricted = service.bind(7L, close);
        assertEquals(restricted, service.bind(7L, close));
        assertEquals(approved.validUntil(), restricted.validUntil());
        assertEquals("reviewed", restricted.mode());
        assertEquals(3, restricted.bindingRevision());
        assertNull(visit(at(660)));
        assertNull(visit(at(780)));
        assertFalse(at(780).status(7L, submission, project, 1, scene).canVisit());
        error(409, () -> service.bind(7L, closures(2, "2026-12-21")));
        var next = service.bind(7L, closures(3, "2026-12-21"));
        assertEquals(List.of("2026-12-20", "2026-12-21"), next.closedDates());
    }

    @Test void nextDayExceptionClosesAtMidnightAndCannotBeSilentlyRemoved() throws Exception {
        seed("钟楼", "APPROVED");
        error(400, () -> service.bind(7L, overnight(List.of("2026-02-29"))));
        error(400, () -> service.bind(7L, overnight(List.of("2026-12-21", "2026-12-21"))));
        var first = service.bind(7L, overnight(List.of("2026-12-21")));
        error(409, () -> service.bind(7L, closures(1, "2026-12-20")));
        service.review(91L, verify(first.bindingId(), 1));
        assertEquals("钟楼", visit(at(779)));
        assertNull(visit(at(780)));
        error(400, () -> service.bind(7L, new Bind(submission, project, 1, scene, UUID.randomUUID(), 2, "closures",
                17L, null, null, null, null, List.of("2026-12-20"))));
        assertEquals("candidate", service.bind(7L, candidate(2)).mode());
        assertNull(visit(service));
    }

    @Test void missingCrossCityOrApproximateCoordinatesNeverAllowAVisit() throws Exception {
        seed("钟楼", "APPROVED");
        var first = service.bind(7L, candidate(0));
        service.review(91L, verify(first.bindingId(), 1));
        assertTrue(service.status(7L, submission, project, 1, scene).canVisit());
        place.setRadiusM(150);
        assertNull(visit(service));
        assertEquals("archiveOnly", service.status(7L, submission, project, 1, scene).mode());
        error(422, () -> service.bind(7L, candidate(2)));
        place.setRadiusM(80);
        place.setCityCode("BJ");
        error(422, () -> service.bind(7L, candidate(2)));
        place.setCityCode("SH");
        place.setLat(null);
        error(422, () -> service.bind(7L, candidate(2)));
        place.setLat(BigDecimal.ZERO);
        assertNull(visit(service));
        place.setLat(new BigDecimal("31.230400"));
        place.setTags("[]");
        assertNull(visit(service));
        error(409, () -> service.review(91L, verify(first.bindingId(), 2)));
    }
}
