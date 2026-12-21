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
            db.execute("""
                    create table studio_site_survey(binding_id char(36), revision int, owner_id bigint,
                        place_id bigint, place_stamp char(64), declaration text, mode varchar(16), reviewer_id bigint,
                        checked_at bigint, valid_until bigint, basis varchar(500), recorded_at bigint,
                        primary key(binding_id,revision))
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
                Clock.offset(clock, Duration.ofMinutes(minutes)),
                mock(com.chengyinhub.business.mapper.StudioPublisherMapper.class),
                (id, key) -> { throw new AssertionError("No media on the legacy path"); });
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

    private void searchCatalog(String... statements) throws Exception {
        try (var db = session.getConnection().createStatement()) {
            db.execute("""
                    create table roam_poi (
                        id bigint primary key, name varchar(256), address varchar(4096) default '广场',
                        city_code varchar(8) default 'SH',
                        tags varchar(512) default '["roam:landmark","roam:seed:v1:sh-test"]',
                        lat decimal(10,6) default 31.230400, lng decimal(10,6) default 121.473700,
                        radius_m int default 80, type int default 1, status int default 1,
                        merchant_id bigint, template_id bigint, application_type int
                    )
                    """);
            for (String sql : statements) db.executeUpdate(sql);
        }
    }

    private StudioSiteBindingService.Search searchRequest(String city, String query, Long afterId) {
        return new StudioSiteBindingService.Search(submission, project, 1, scene, city, query, afterId);
    }

    @Test void searchSqlRestrictsPublicDirectoryAndMatchesLiteralNameOnly() throws Exception {
        searchCatalog("""
                insert into roam_poi (id,name,city_code,type,status,merchant_id,template_id,application_type) values
                (12,'老钟楼','SH',1,1,null,null,null),
                (2,'老钟楼','BJ',1,1,null,null,null),
                (3,'老钟楼','SH',2,1,null,null,null),
                (4,'老钟楼','SH',1,0,null,null,null),
                (5,'老钟楼','SH',1,1,9,null,null),
                (6,'老钟楼','SH',1,1,null,9,null),
                (7,'老钟楼','SH',1,1,null,null,1),
                (8,'老钟楼','SH',null,1,null,null,null),
                (9,'老钟楼','SH',1,null,null,null,null),
                (10,'钟楼东门','SH',1,1,null,null,null)
                """,
                "insert into roam_poi (id,name,address) values (11,'城门','钟楼广场')",
                """
                insert into roam_poi (id,name) values
                (20,'城%_楼'),(21,'城甲_楼'),(22,'城%乙楼'),(23,'城甲乙楼')
                """);

        var rows = mapper.search("SH", "钟楼", null, 21);
        assertEquals(List.of(10L, 12L), rows.stream().map(CatalogPlaceVO::getPoiId).toList());
        assertEquals(List.of(2L), mapper.search("BJ", "钟楼", null, 21).stream()
                .map(CatalogPlaceVO::getPoiId).toList());
        assertEquals(List.of(20L), mapper.search("SH", "%_", null, 21).stream()
                .map(CatalogPlaceVO::getPoiId).toList());
        assertEquals(List.of(10L), mapper.search("SH", "钟楼", null, 1).stream()
                .map(CatalogPlaceVO::getPoiId).toList());
        assertEquals(List.of(12L), mapper.search("SH", "钟楼", 10L, 21).stream()
                .map(CatalogPlaceVO::getPoiId).toList());
        assertTrue(mapper.search("SH", "钟楼", 12L, 21).isEmpty());
    }

    @Test void searchReturnsOnlyAvailablePublicPlacesWithoutBindingOrVisit() throws Exception {
        seed("钟楼", "APPROVED");
        searchCatalog("""
                insert into roam_poi (id,name) values
                (1,'老钟楼'),(2,'钟楼东门'),(3,'钟楼西门'),(4,'钟楼南门'),
                (5,'钟楼北门'),(6,'钟楼旧址'),(7,'钟楼广场'),(8,'钟楼石桥'),
                (9,'钟楼公园'),(10,'钟楼码头'),(11,'钟楼花园')
                """,
                "update roam_poi set radius_m=150 where id=2",
                "update roam_poi set lat=39.900000 where id=3",
                "update roam_poi set lng=null where id=4",
                "update roam_poi set tags='[]' where id=5",
                "update roam_poi set tags='invalid' where id=6",
                "update roam_poi set address='   ' where id=7",
                "update roam_poi set address=repeat('长',4096) where id=8",
                "update roam_poi set merchant_id=99 where id=9",
                "update roam_poi set city_code='BJ',lat=39.9,lng=116.4 where id=10",
                "update roam_poi set address='公园南侧' where id=11");

        StudioSiteBindingService.PlacePage page = service.search(7L, searchRequest("SH", "钟楼", null));
        assertEquals(submission.toString(), page.submissionId());
        assertEquals(digest, page.digest());
        assertEquals(scene, UUID.fromString(page.sceneId()));
        assertEquals("SH", page.city());
        assertEquals(List.of(
                new StudioSiteBindingService.Place(1L, "老钟楼", "广场"),
                new StudioSiteBindingService.Place(11L, "钟楼花园", "公园南侧")), page.items());
        assertNull(page.nextAfterId());
        assertEquals(List.of("submissionId", "digest", "sceneId", "city", "items", "nextAfterId"),
                java.util.Arrays.stream(StudioSiteBindingService.PlacePage.class.getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getName).toList());
        assertEquals(List.of("placeId", "name", "address"),
                java.util.Arrays.stream(StudioSiteBindingService.Place.class.getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getName).toList());
        assertFalse(page.toString().contains("两处"));
        assertNull(visit(service));
        try (var db = session.getConnection().createStatement();
             var rows = db.executeQuery("select count(*) from studio_site_binding")) {
            assertTrue(rows.next());
            assertEquals(0, rows.getInt(1));
        }
        verifyNoInteractions(catalog);
    }

    @Test void searchPaginatesRawRowsEvenWhenFilteringLeavesAnEmptyPage() throws Exception {
        seed("钟楼", "APPROVED");
        searchCatalog();
        try (var insert = session.getConnection().prepareStatement(
                "insert into roam_poi (id,name,radius_m) values (?, '老钟楼', ?)")) {
            for (int index = 1; index <= 60; index++) {
                insert.setLong(1, index * 10L);
                insert.setInt(2, switch (index) { case 1, 19, 41, 60 -> 80; default -> 150; });
                insert.addBatch();
            }
            insert.executeBatch();
        }

        var raw = mapper.search("SH", "钟楼", null, 21);
        assertEquals(21, raw.size());
        assertEquals(200L, raw.get(19).getPoiId());
        assertEquals(210L, raw.get(20).getPoiId());

        var first = service.search(7L, searchRequest("SH", "钟楼", null));
        assertEquals(List.of(10L, 190L), first.items().stream()
                .map(StudioSiteBindingService.Place::placeId).toList());
        assertEquals(200L, first.nextAfterId());

        var second = service.search(7L, searchRequest("SH", "钟楼", first.nextAfterId()));
        assertTrue(second.items().isEmpty());
        assertEquals(400L, second.nextAfterId());

        var last = service.search(7L, searchRequest("SH", "钟楼", second.nextAfterId()));
        assertEquals(List.of(410L, 600L), last.items().stream()
                .map(StudioSiteBindingService.Place::placeId).toList());
        assertNull(last.nextAfterId());

        var empty = service.search(7L, searchRequest("SH", "钟楼", 600L));
        assertTrue(empty.items().isEmpty());
        assertNull(empty.nextAfterId());
    }

    @Test void searchValidatesCityUnicodeScalarsKeywordsAndCursor() throws Exception {
        seed("钟楼", "APPROVED");
        searchCatalog("insert into roam_poi (id,name) values (1,'城%_楼'),(2,'城甲乙楼')");

        for (String city : List.of("SH", "BJ", "HZ", "CD", "XA", "CQ", "SZ", "GZ", "WH", "HK", "XM")) {
            var page = service.search(7L, searchRequest(city, "钟楼", null));
            assertEquals(city, page.city());
            assertTrue(page.items().isEmpty());
            assertNull(page.nextAfterId());
        }
        assertEquals(List.of(new StudioSiteBindingService.Place(1L, "城%_楼", "广场")),
                service.search(7L, searchRequest("SH", "%_", null)).items());

        String supplementary = "\uD840\uDC00";
        assertTrue(service.search(7L, searchRequest("SH", supplementary + "楼", null)).items().isEmpty());
        assertTrue(service.search(7L, searchRequest("SH", supplementary.repeat(48), null)).items().isEmpty());

        for (String city : new String[]{null, "", "sh", " SH", "SH ", "NY", "上海"}) {
            error(400, () -> service.search(7L, searchRequest(city, "钟楼", null)));
        }
        for (String query : new String[]{null, "", "钟", supplementary, "钟".repeat(49),
                supplementary.repeat(49), "钟\uD800楼", "钟\uDC00楼",
                " 钟楼", "钟楼 ", "\u3000钟楼", "钟楼\u3000", "钟\n楼", "钟\t楼", "钟\u007F楼",
                "https://example.invalid", "https://example.invalid/钟楼", "13" + "0".repeat(9), "a@example.invalid"}) {
            error(400, () -> service.search(7L, searchRequest("SH", query, null)));
        }
        for (long cursor : new long[]{0L, -1L, Long.MIN_VALUE}) {
            error(400, () -> service.search(7L, searchRequest("SH", "钟楼", cursor)));
        }
    }

    @Test void searchRequiresOwnerAndExactApprovedSubmissionProjectVersionAndSiteScene() throws Exception {
        seed("钟楼", "APPROVED");
        searchCatalog("insert into roam_poi (id,name) values (1,'老钟楼')");
        var request = searchRequest("SH", "钟楼", null);

        assertEquals(1, service.search(7L, request).items().size());
        error(401, () -> service.search(null, request));
        error(404, () -> service.search(8L, request));
        error(404, () -> service.search(7L, new StudioSiteBindingService.Search(
                UUID.randomUUID(), project, 1, scene, "SH", "钟楼", null)));
        error(404, () -> service.search(7L, new StudioSiteBindingService.Search(
                submission, UUID.randomUUID(), 1, scene, "SH", "钟楼", null)));
        error(404, () -> service.search(7L, new StudioSiteBindingService.Search(
                submission, project, 2, scene, "SH", "钟楼", null)));
        error(404, () -> service.search(7L, new StudioSiteBindingService.Search(
                submission, project, 1, UUID.randomUUID(), "SH", "钟楼", null)));
        error(404, () -> service.search(7L, new StudioSiteBindingService.Search(
                submission, project, 1, UUID.fromString("7dcfabe1-3d15-4023-92ea-667a5ce2d192"),
                "SH", "钟楼", null)));

        try (var db = session.getConnection().createStatement()) {
            db.executeUpdate("update studio_submission set status='PENDING'");
            error(404, () -> service.search(7L, request));
            db.executeUpdate("update studio_submission set status='WITHDRAWN'");
            error(404, () -> service.search(7L, request));
        }
        verifyNoInteractions(catalog);
    }

    @Test void searchRejectsFictionalSceneEvenWithMatchingPublicPlaces() throws Exception {
        seed("杭州 仅 查 档 · 虚构码头", "APPROVED");
        searchCatalog("""
                insert into roam_poi (id,name,city_code,lat,lng)
                values (1,'杭州码头','HZ',30.25,120.16)
                """);
        assertEquals(1, mapper.search("HZ", "码头", null, 21).size());
        error(422, () -> service.search(7L, searchRequest("HZ", "码头", null)));
        verifyNoInteractions(catalog);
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

    @Test void legacyReviewIsNotSurveyProofAndCatalogChangesAreListedForRecheck() throws Exception {
        seed("钟楼", "APPROVED");
        var binding = service.bind(7L, candidate(0));
        var approved = service.review(91L, verify(binding.bindingId(),1));
        assertEquals("NONE", approved.surveyState());
        assertNull(approved.survey());
        assertNull(approved.checkedAt());
        assertFalse(approved.photoAvailable());
        var current = service.visitInstructions(submission.toString(),scene.toString(),digest);
        assertEquals(clock.millis() + Duration.ofHours(1).toMillis(), current.openUntil());
        assertNull(current.verifiedUntil());
        assertNull(current.indoorAlternative());
        assertNull(current.safetyNotice());
        assertTrue(service.queue(91L,null,true).items().isEmpty());
        place.setTags("[\"roam:seed:v1:sh-test\",\"roam:notice:expired\"]");
        assertNull(visit(service));
        var expired = service.queue(91L,null,true).items().getFirst();
        assertEquals("archiveOnly", expired.mode());
        assertEquals("NONE", expired.surveyState());
        error(409, () -> service.review(91L,verify(binding.bindingId(),2)));
        error(409, () -> service.photo(91L,new StudioSiteSurvey.Open(UUID.fromString(binding.bindingId()),2)));
        error(401, () -> service.photos(null, null));
        error(400, () -> service.photos(7L, 0L));
    }

    @Test void visitDeadlineCannotOutliveClosingTimeClosedMidnightOrReview() {
        long now = clock.millis();
        assertEquals(now + 60000, StudioSiteBindingService.visitDeadline(clock.instant(),"11:01",List.of(),Long.MAX_VALUE));
        assertEquals(now + 500, StudioSiteBindingService.visitDeadline(clock.instant(),"11:01",List.of(),now+500));
        Instant evening = Instant.parse("2026-12-20T15:00:00Z");
        assertEquals(evening.plusSeconds(7200).toEpochMilli(),
                StudioSiteBindingService.visitDeadline(evening,"01:00",List.of(),Long.MAX_VALUE));
        assertEquals(evening.plusSeconds(3600).toEpochMilli(),
                StudioSiteBindingService.visitDeadline(evening,"01:00",List.of("2026-12-21"),Long.MAX_VALUE));
    }

    @Test void surveyRejectsUntrustedPathsPrivateHintsAndNonStillThumbnailData() {
        for (String unsafe : List.of("https://example.org", "31.234,121.431", "经度：121.500",
                "31.2244、121.4545", "data:image/jpeg;base64,xxx"))
            assertFalse(StudioSiteBindingService.text(unsafe, 200));
        assertFalse(StudioSiteThumbnail.valid(null));
        assertFalse(StudioSiteThumbnail.valid(new byte[StudioSiteThumbnail.MAX_BYTES+1]));
        byte[] original = "RIFFbad!WEBPVP8 not a real rendition".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        assertFalse(StudioSiteThumbnail.valid(original));
        java.nio.ByteBuffer.wrap(original).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(4,original.length - 8);
        assertFalse(StudioSiteThumbnail.valid(original));
        for (String chunk : List.of("EXIF", "XMP ", "ANIM")) {
            byte[] metadata = ("RIFF....WEBP" + chunk + "....abcd").getBytes(java.nio.charset.StandardCharsets.US_ASCII);
            java.nio.ByteBuffer.wrap(metadata).order(java.nio.ByteOrder.LITTLE_ENDIAN)
                    .putInt(4,metadata.length-8).putInt(16,4);
            assertFalse(StudioSiteThumbnail.valid(metadata));
        }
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
