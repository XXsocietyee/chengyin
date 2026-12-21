package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.StudioMetricsSnapshotMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.service.support.StudioMetrics;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.service.support.CanonicalDigest;
import com.chengyinhub.business.service.support.StudioChannelService;
import com.chengyinhub.business.service.support.StudioReleaseService;
import com.chengyinhub.common.exception.ServiceException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Explicit isolated MySQL IT. Runs the repository DDL and XML, not an H2 translation of JSON_EXTRACT. */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StudioReleaseMapperMySqlIT {
    private static final String DOCUMENT = """
            {"format":"chein.studio/1","story":{"title":"渡口 🌙","style":"paper","scenes":[
            {"id":"ed2237e0-1111-4210-bbaa-4356572700b9","game":"shake","prompt":"检查船铃",
            "items":"","payoff":"信已送到","route":"both","hint":"","clueA":"","clueB":""}]}}
            """;
    private static final String DIGEST = CanonicalDigest.sha256Hex(DOCUMENT);
    private JdbcTemplate db;
    private TransactionTemplate transactions;
    private StudioSubmissionMapper submissions;
    private StudioSubmissionReviewMapper reviews;
    private StudioReleaseMapper releases;
    private StudioReleaseRunMapper runs;
    private final StudioChannelService channel = mock(StudioChannelService.class);
    private StudioReleaseService service;
    private StudioMetricsSnapshotMapper snapshots;

    @BeforeAll void schema() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host), "必须显式指定隔离的回环测试实例");
        String suite = "studio_release_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        var source = new DriverManagerDataSource(MybatisItDatabase.url(suite),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_submission.sql",
                    "sql/migration_studio_submission_default.sql", "sql/migration_studio_release_stage.sql",
                    "sql/migration_studio_metrics_snapshot.sql", "sql/migration_studio_journey.sql");
        }
        db = new JdbcTemplate(source);
        transactions = new TransactionTemplate(new DataSourceTransactionManager(source));
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioSubmissionMapper.xml"),
                new ClassPathResource("mapper/business/StudioSubmissionReviewMapper.xml"),
                new ClassPathResource("mapper/business/StudioReleaseMapper.xml"),
                new ClassPathResource("mapper/business/StudioMetricsSnapshotMapper.xml"),
                new ClassPathResource("mapper/business/StudioReleaseRunMapper.xml"));
        var session = new SqlSessionTemplate(factory.getObject());
        submissions = session.getMapper(StudioSubmissionMapper.class);
        reviews = session.getMapper(StudioSubmissionReviewMapper.class);
        releases = session.getMapper(StudioReleaseMapper.class);
        runs = session.getMapper(StudioReleaseRunMapper.class);
        snapshots = session.getMapper(StudioMetricsSnapshotMapper.class);
        service = new StudioReleaseService(releases, channel, snapshots);
    }

    private UUID submit(long owner, String decision) {
        return submit(owner, decision, UUID.randomUUID(), UUID.randomUUID(), 1);
    }

    private UUID submit(long owner, String decision, UUID vault, UUID project, int version) {
        UUID id = UUID.randomUUID();
        assertEquals(1, submissions.insert(owner, id.toString(), vault.toString(),
                project.toString(), version, DOCUMENT, DIGEST, UUID.randomUUID().toString()));
        if (decision != null) {
            assertEquals(1, reviews.decide(900L, UUID.randomUUID().toString(), id.toString(), DIGEST, decision, null));
        }
        return id;
    }

    @Test void approvedOwnerPagesAreStableAndExcludePendingRejectedWithdrawnAndForeignDrafts() {
        long owner = 710;
        List<String> ids = new ArrayList<>();
        for (int i = 0; i < 21; i++) ids.add(submit(owner, "APPROVED").toString());
        Collections.reverse(ids);
        UUID pending = submit(owner, null), rejected = submit(owner, "REJECTED");
        UUID withdrawn = submit(owner, null), foreign = submit(711, "APPROVED");
        assertEquals(1, submissions.withdraw(owner, withdrawn.toString(), UUID.randomUUID().toString()));
        for (UUID blocked : List.of(pending, rejected, withdrawn, foreign)) {
            assertNull(releases.info(owner, blocked.toString()));
            assertEquals(0, releases.change(owner, blocked.toString(), 0, true));
            assertNull(releases.listedForUpdate(blocked.toString()));
        }
        var first = service.mine(owner, null);
        assertTrue(first.hasMore());
        assertEquals(ids.subList(0, 20), first.items().stream().map(StudioReleaseService.Metadata::submissionId).toList());
        assertEquals("渡口 🌙", first.items().getFirst().title());
        var last = service.mine(owner, first.items().getLast().id());
        assertFalse(last.hasMore());
        assertEquals(List.of(ids.getLast()), last.items().stream().map(StudioReleaseService.Metadata::submissionId).toList());
        assertEquals(foreign.toString(), service.mine(711, null).items().getFirst().submissionId());
    }

    @Test void compareAndSetKeepsRunsAndOldRoomCanFinishAfterDelisting() {
        long owner = 720;
        UUID submission = submit(owner, "APPROVED");
        String id = submission.toString(), room = UUID.randomUUID().toString();
        assertNull(releases.listedForUpdate(id));
        assertEquals(0, runs.opened(id, room));
        var listed = transactions.execute(tx -> service.listing(owner, submission, 0, true));
        assertNotNull(listed);
        assertTrue(listed.listed());
        assertEquals(1, listed.revision());
        assertEquals(listed, transactions.execute(tx -> service.listing(owner, submission, 0, true)));
        assertEquals(0, releases.change(721, id, 1, false));
        assertEquals(0, releases.change(owner, id, 0, false));
        assertEquals(new StudioReleaseMapper.Approved(DOCUMENT, DIGEST),
                transactions.execute(tx -> releases.listedForUpdate(id)));
        assertEquals(1, runs.opened(id, room));
        runs.opened(id, room);
        runs.stage(room, 1, false);
        runs.stage(room, 1, true);
        runs.stage(room, 1, false);
        runs.stage(room, 3, false);
        var journey = transactions.execute(tx -> service.journey(owner, submission));
        assertNotNull(journey);
        assertEquals(4, journey.weeks().size());
        assertTrue(journey.weeks().stream().allMatch(w -> w.rooms() == StudioMetrics.Band.NONE));
        assertEquals(java.util.List.of(new StudioReleaseMapper.Stage(1, 1, 1),
                new StudioReleaseMapper.Stage(3, 1, 0)), releases.journey(owner, id));
        assertTrue(releases.journey(owner + 1, id).isEmpty());
        assertEquals(1L, releases.info(owner, id).runs());
        assertEquals(0L, releases.info(owner, id).completed());
        var hidden = transactions.execute(tx -> service.listing(owner, submission, 1, false));
        assertNotNull(hidden);
        assertFalse(hidden.listed());
        assertEquals(2, hidden.revision());
        assertNull(releases.listedForUpdate(id));
        assertEquals(0, runs.opened(id, UUID.randomUUID().toString()));
        assertEquals(1, runs.finish(room));
        assertEquals(0, runs.finish(room));
        assertEquals(1L, releases.info(owner, id).completed());
        assertEquals(new StudioReleaseRunMapper.Totals(0, 0), runs.totals(721, id));
        assertEquals(new StudioReleaseRunMapper.Totals(1, 1), runs.totals(owner, id));
        assertEquals(409, assertThrows(ServiceException.class,
                () -> transactions.execute(tx -> service.listing(owner, submission, 0, true))).getCode());
    }

    @Test void lostSqlCommitCanBeRepairedAfterDelistingWithoutMovingRoomsOrRegressingStages() {
        long owner = 721;
        String id = submit(owner, "APPROVED").toString();
        String other = submit(owner + 1, "APPROVED").toString();
        String room = UUID.randomUUID().toString();
        assertEquals(1, releases.change(owner, id, 0, true));
        transactions.executeWithoutResult(tx -> {
            assertEquals(1, runs.opened(id, room));
            assertEquals(id, runs.lockedRelease(room, DIGEST));
            runs.stage(room, 1, false);
            tx.setRollbackOnly();
        });
        assertEquals(0, runs.totals(owner, id).runs());
        assertEquals(1, releases.change(owner, id, 1, false));
        long opened = System.currentTimeMillis() - 10000;
        assertEquals(0, runs.restore(id, room, "f".repeat(64), opened));
        assertNull(runs.lockedRelease(room, DIGEST));
        for (int retry = 0; retry < 2; retry++) {
            transactions.executeWithoutResult(tx -> {
                runs.restore(id, room, DIGEST, opened);
                assertEquals(id, runs.lockedRelease(room, DIGEST));
                runs.passed(room, List.of(1, 3));
                runs.stage(room, 1, false);
                runs.completeAt(id, room, opened + 3000);
            });
        }
        assertEquals(new StudioReleaseRunMapper.Totals(1, 1), runs.totals(owner, id));
        assertEquals(List.of(new StudioReleaseMapper.Stage(1, 1, 1), new StudioReleaseMapper.Stage(3, 1, 1)),
                releases.journey(owner, id));
        runs.restore(other, room, DIGEST, opened);
        assertEquals(id, runs.lockedRelease(room, DIGEST));
        assertEquals(0, runs.completeAt(other, room, opened + 1000));
        assertEquals(new StudioReleaseRunMapper.Totals(0, 0), runs.totals(owner + 1, other));
        assertEquals(3000000L, db.queryForObject(
                "select timestampdiff(microsecond, started_at, completed_at) from studio_release_run where room_id=?",
                Long.class, room));
    }

    @Test void oneStableInviteAdvancesAndRollsBackOnlyWithinTheApprovedOwnersProject() {
        long owner = 760;
        UUID vault = UUID.randomUUID(), project = UUID.randomUUID(), request = UUID.randomUUID();
        UUID v1 = submit(owner, "APPROVED", vault, project, 1);
        UUID v2 = submit(owner, "APPROVED", vault, project, 2);
        UUID otherProject = submit(owner, "APPROVED", vault, UUID.randomUUID(), 1);
        UUID otherVault = submit(owner, "APPROVED", UUID.randomUUID(), project, 1);
        UUID denied = submit(owner, "REJECTED", vault, project, 3);
        assertEquals(new StudioReleaseMapper.Pointer(null, null, 0, 0, false, ""),
                service.defaultInvite(owner, v1));
        assertEquals(404, assertThrows(ServiceException.class, () -> transactions.execute(tx ->
                service.switchDefault(owner, v1, 0, request, "尚未上架"))).getCode());
        assertNull(service.defaultInvite(owner, v1).inviteId());
        for (UUID id : List.of(v1, v2, otherProject, otherVault))
            assertEquals(1, releases.change(owner, id.toString(), 0, true));

        var first = transactions.execute(tx -> service.switchDefault(owner, v1, 0, request, "首次邀请"));
        assertNotNull(first);
        String invite = first.inviteId();
        assertNotNull(invite);
        assertEquals(new StudioReleaseMapper.Pointer(invite, v1.toString(), 1, 1, true, "首次邀请"), first);
        assertEquals(first, service.defaultInvite(owner, v2));
        assertEquals(first, transactions.execute(tx -> service.switchDefault(owner, v1, 0, request, "首次邀请")));
        assertEquals(404, assertThrows(ServiceException.class, () -> service.defaultInvite(761, v1)).getCode());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.defaultInvite(owner, denied)).getCode());
        assertEquals(409, assertThrows(ServiceException.class, () -> transactions.execute(tx ->
                service.switchDefault(owner, v2, 0, UUID.randomUUID(), "过期修订"))).getCode());
        for (UUID other : List.of(otherProject, otherVault)) {
            assertEquals(0, service.defaultInvite(owner, other).revision());
            assertEquals(0, releases.recordSwitch(owner, invite,
                    new StudioReleaseMapper.Switch(other.toString(), 2, "跨项目"), UUID.randomUUID().toString()));
        }
        var second = transactions.execute(tx -> service.switchDefault(owner, v2, 1, UUID.randomUUID(), "更新剧情"));
        assertEquals(new StudioReleaseMapper.Pointer(invite, v2.toString(), 2, 2, true, "更新剧情"), second);
        assertEquals(v2.toString(), releases.invitedForUpdate(invite));
        assertEquals(1, releases.change(owner, v2.toString(), 1, false));
        assertFalse(service.defaultInvite(owner, v1).listed());
        assertNull(releases.invitedForUpdate(invite), "下架时不能悄悄改用另一份已上架稿");
        assertNotNull(releases.listedForUpdate(v1.toString()), "单版本邀请独立有效");
        var restored = transactions.execute(tx -> service.switchDefault(owner, v1, 2, UUID.randomUUID(), "恢复首版"));
        assertEquals(new StudioReleaseMapper.Pointer(invite, v1.toString(), 1, 3, true, "恢复首版"), restored);
        assertEquals(v1.toString(), releases.invitedForUpdate(invite));
        assertEquals(restored, transactions.execute(tx -> service.switchDefault(owner, v1, 0, request, "首次邀请")));
        assertEquals(List.of(1, 2, 1), db.queryForList("select version from studio_release_switch"
                + " where invite_id=? and operator_id=? and changed_at is not null order by revision",
                Integer.class, invite, owner));
    }

    @Test void versionWeekIsSealedAcrossRelistingAndLowSamplesNeverExposeRoomCounts() throws Exception {
        long owner = 740;
        UUID submission = submit(owner, "APPROVED");
        String id = submission.toString();
        assertEquals(1, releases.change(owner, id, 0, true));
        var monday = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        long end = monday.atStartOfDay().toEpochSecond(java.time.ZoneOffset.UTC);
        List<String> rooms = new ArrayList<>();
        for (int i = 0; i < 11; i++) {
            String room = UUID.randomUUID().toString();
            rooms.add(room);
            assertEquals(1, runs.opened(id, room));
            long epoch = end - (i < 10 ? 2 : 9) * 86400;
            db.update("update studio_release_run set started_at=from_unixtime(?) where submission_id=? and room_id=?",
                    epoch, id, room);
            if (i < 5) runs.finish(room);
            runs.stage(room, 1, i < 9);
        }
        var journey = transactions.execute(tx -> service.journey(owner, submission));
        assertNotNull(journey);
        var last = journey.weeks().getFirst();
        assertEquals(StudioMetrics.Band.TEN, last.rooms());
        assertEquals(StudioMetrics.Share.MEDIUM, last.completion());
        assertEquals(1, last.stages().size());
        assertEquals(StudioMetrics.Share.PENDING, last.stages().getFirst().pass());
        assertEquals(StudioMetrics.Band.PENDING, journey.weeks().get(1).rooms());
        assertEquals(StudioMetrics.Share.PENDING, journey.weeks().get(1).completion());
        assertEquals(StudioMetrics.Band.NONE, journey.weeks().getLast().rooms());
        String wire = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(journey);
        for (String privateKey : List.of("entered", "passed", "runs", "completed", "roomId", rooms.getFirst()))
            assertFalse(wire.contains(privateKey));
        assertEquals(1, releases.change(owner, id, 1, false));
        assertEquals(1, runs.finish(rooms.getLast()));
        assertEquals(new StudioReleaseRunMapper.Totals(11, 6), runs.totals(owner, id));
        assertEquals(journey, transactions.execute(tx -> service.journey(owner, submission)));
        assertEquals(1, releases.change(owner, id, 2, true));
        assertEquals(journey, transactions.execute(tx -> service.journey(owner, submission)));
        assertEquals(404, assertThrows(ServiceException.class, () -> service.journey(741, submission)).getCode());
        assertEquals(4, db.queryForObject("select count(*) from studio_metrics_snapshot where owner_id=?",
                Integer.class, owner));
    }

    @Test void memoryUsesOnlyPassedScenesFromTheExactCompletedEditionWithoutAnswerText() throws Exception {
        var file = new ClassPathResource("fixtures/studio24/lowtide.json");
        String text = file.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        String hash = CanonicalDigest.sha256Hex(text), id = UUID.randomUUID().toString();
        assertEquals(1, submissions.insert(792L, id, UUID.randomUUID().toString(),
                UUID.randomUUID().toString(), 1, text, hash, UUID.randomUUID().toString()));
        assertEquals(1, reviews.decide(900L, UUID.randomUUID().toString(), id, hash, "APPROVED", null));
        assertEquals(1, releases.change(792L, id, 0, true));
        String room = UUID.randomUUID().toString();
        assertEquals(1, runs.opened(id, room));
        for (int scene : List.of(5, 6, 9)) runs.stage(room, scene, true);
        runs.stage(room, 14, false);
        assertTrue(runs.completedStages(id, room).isEmpty());
        assertEquals(1, runs.finish(room));
        var passed = runs.completedStages(id, room);
        assertEquals(3, passed.size());
        assertTrue(passed.contains(new StudioReleaseRunMapper.MemoryStage("field", "site")));
        assertTrue(passed.contains(new StudioReleaseRunMapper.MemoryStage("partners", "")));
        assertTrue(passed.contains(new StudioReleaseRunMapper.MemoryStage("fork", "")));
        assertTrue(runs.completedStages(UUID.randomUUID().toString(), room).isEmpty());
        assertTrue(runs.completedStages(id, UUID.randomUUID().toString()).isEmpty());
    }

    @Test void roomFactsAreMonotonicAndPublishedOnlyInIndependentCohorts() {
        long owner = 780;
        String text = DOCUMENT.replace("\"shake\"", "\"quiz\"").replace("\"items\":\"\"", "\"items\":\"甲\\n乙\"");
        String hash = CanonicalDigest.sha256Hex(text), id = UUID.randomUUID().toString();
        assertEquals(1, submissions.insert(owner, id, UUID.randomUUID().toString(),
                UUID.randomUUID().toString(), 1, text, hash, UUID.randomUUID().toString()));
        assertEquals(1, reviews.decide(900L, UUID.randomUUID().toString(), id, hash, "APPROVED", null));
        assertEquals(1, releases.change(owner, id, 0, true));
        long end = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY))
                .atStartOfDay().toEpochSecond(java.time.ZoneOffset.UTC);
        for (int i = 0; i < 10; i++) {
            String room = UUID.randomUUID().toString();
            assertEquals(1, runs.opened(id, room));
            db.update("update studio_release_run set started_at=from_unixtime(?) where submission_id=? and room_id=?",
                    end - 86400, id, room);
            runs.stage(room, 1, false);
            assertNull(runs.observedStage(id, room, 1)); // legacy or not instrumented
            runs.measures(room, List.of(new StudioReleaseRunMapper.Measure(1, 0, null)));
            assertEquals(1, runs.observedStage(id, room, 1));
            String other = UUID.randomUUID().toString();
            assertNull(runs.observedStage(other, room, 1));
            assertNull(runs.observedStage(id, room, 2));
            assertEquals(0, runs.report(other, room, 1, 2, 1));
            assertEquals(0, runs.report(id, room, 2, 2, 1));
            runs.report(id, room, 1, i < 5 ? 2 : 1, 0);
            runs.report(id, room, 1, 1, 0);
            if (i == 0) {
                runs.report(id, room, 1, 0, 1);
                runs.report(id, room, 1, 0, 1);
            }
            runs.stage(room, 1, true);
            runs.measures(room, List.of(new StudioReleaseRunMapper.Measure(1, i < 5 ? 3 : 0, i == 9 ? 2 : 1)));
            runs.measures(room, List.of(new StudioReleaseRunMapper.Measure(1, 0, null)));
            assertNull(runs.observedStage(id, room, 1));
            assertEquals(0, runs.report(id, room, 1, 0, 1));
            runs.finish(room);
        }
        var exact = releases.stages(owner, id, end - 604800, end);
        assertEquals(List.of(new StudioReleaseMapper.Metrics(1, 10, 10, 10, 5, 10, 1, 10, 1, 10, 5)), exact);
        assertTrue(releases.stages(owner + 1, id, end - 604800, end).isEmpty());
        var report = transactions.execute(tx -> service.journey(owner, UUID.fromString(id)));
        assertNotNull(report);
        var stage = report.weeks().getFirst().stages().getFirst();
        assertEquals(StudioMetrics.Share.MEDIUM, stage.wrong());
        assertEquals(StudioMetrics.Share.MEDIUM, stage.reportedDeepHint());
        assertEquals(StudioMetrics.Share.PENDING, stage.reportedExit());
        assertEquals(StudioMetrics.Share.PENDING, stage.slow());
    }

    private UUID listedStory(long owner, UUID vault, UUID project, int version, String document) {
        UUID id = UUID.randomUUID();
        String digest = CanonicalDigest.sha256Hex(document);
        assertEquals(1, submissions.insert(owner, id.toString(), vault.toString(), project.toString(), version,
                document, digest, UUID.randomUUID().toString()));
        assertEquals(1, reviews.decide(900L, UUID.randomUUID().toString(), id.toString(), digest, "APPROVED", null));
        assertEquals(1, releases.change(owner, id.toString(), 0, true));
        return id;
    }

    /** Synthetic accounting receipts, not live play or survey results. The room, not either seat,
     * is the unit. A new room is another opening, never evidence of a different person or team. */
    @Test void distinctWeeklyDenominatorsSurviveBranchingRetriesAndAnotherEdition() throws Exception {
        long owner = 793, other = 794;
        UUID project = UUID.randomUUID(), vault = UUID.randomUUID();
        String text = new ClassPathResource("fixtures/studio24/lowtide.json")
                .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        String revised = text.replace("潮退之前的借阅证", "潮退之前的借阅证·修订");
        assertNotEquals(text, revised);
        var paths = new com.chengyinhub.business.service.support.StudioPreviewService()
                .inspect(text.getBytes(java.nio.charset.StandardCharsets.UTF_8)).paths();
        var first = paths.getFirst().scenes();
        assertEquals(List.of(9, 10), first.subList(8, 10));
        assertEquals(List.of(9, 12), paths.getLast().scenes().subList(8, 10));
        assertEquals(24, first.getLast());
        UUID original = listedStory(owner, vault, project, 1, text);
        UUID next = listedStory(owner, vault, project, 2, revised);
        UUID peer = listedStory(other, UUID.randomUUID(), UUID.randomUUID(), 1, text);
        String id = original.toString(), digest = CanonicalDigest.sha256Hex(text);
        var monday = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        long end = monday.atStartOfDay().toEpochSecond(java.time.ZoneOffset.UTC), start = end - 604800;
        List<String> rooms = new ArrayList<>();
        transactions.executeWithoutResult(tx -> {
            for (int i = 0; i < 50; i++) {
                String room = UUID.randomUUID().toString();
                rooms.add(room);
                long opened = i == 49 ? end * 1000 - 1 : (start + i * 3600L) * 1000;
                assertEquals(1, runs.restore(id, room, digest, opened));
                runs.restore(id, room, digest, opened); // replay the same receipt
                runs.passed(room, first.subList(0, i < 45 ? 9 : 8));
                runs.stage(room, 6, true); // second seat on the shared partners scene
                if (i >= 40) {
                    runs.stage(room, i < 45 ? 12 : 9, false);
                    continue;
                }
                runs.stage(room, 10, false);
                if (i < 20 || i >= 30) { // ten legacy rooms have no instrumented facts
                    runs.measures(room, List.of(new StudioReleaseRunMapper.Measure(10, i < 13 ? 3 : 0, null)));
                    if (i < 10) {
                        runs.report(id, room, 10, i < 5 ? 2 : 1, 0);
                        runs.report(id, room, 10, 1, 0);
                    }
                    if (i >= 9 && i < 16) {
                        runs.report(id, room, 10, 0, 1);
                        runs.report(id, room, 10, 0, 1);
                    }
                }
                if (i >= 30) continue;
                runs.passed(room, first.subList(9, first.size() - 1));
                if (i < 20)
                    runs.measures(room, List.of(new StudioReleaseRunMapper.Measure(10, 0, i < 14 ? 2 : 1)));
                runs.stage(room, 24, i < 15);
                if (i < 15) assertEquals(1, runs.completeAt(id, room, opened + 600000));
            }
            // UTC half-open interval. Neither the preceding millisecond nor this week's Monday belongs.
            for (long outside : List.of(start * 1000 - 1, end * 1000))
                runs.restore(id, UUID.randomUUID().toString(), digest, outside);
            runs.restore(next.toString(), UUID.randomUUID().toString(), CanonicalDigest.sha256Hex(revised), start * 1000);
            runs.restore(peer.toString(), UUID.randomUUID().toString(), digest, start * 1000);
        });

        assertEquals(new StudioReleaseMapper.Batch(24, 50, 15), releases.batch(owner, id, start, end));
        assertNull(releases.batch(other, id, start, end));
        var exact = releases.stages(owner, id, start, end);
        assertEquals(50L, exact.stream().filter(m -> m.scene() == 6).findFirst().orElseThrow().entered());
        assertEquals(new StudioReleaseMapper.Metrics(10, 40, 30, 30, 13, 20, 14, 16, 7, 10, 5),
                exact.stream().filter(m -> m.scene() == 10).findFirst().orElseThrow());
        var report = transactions.execute(tx -> service.journey(owner, original));
        assertEquals(digest, report.digest());
        var week = report.weeks().getFirst();
        assertEquals(monday.minusWeeks(1).toString(), week.weekStart());
        assertEquals(StudioMetrics.Band.TWENTY_FIVE, week.rooms());
        assertEquals(StudioMetrics.Share.LOW, week.completion()); // 15 / 50 openings
        assertEquals(StudioMetrics.Share.PENDING, report.weeks().get(1).completion());
        assertEquals(StudioMetrics.Share.HIGH, week.stages().get(9).pass()); // 30 / 40 entered
        assertEquals(StudioMetrics.Share.MEDIUM, week.stages().get(9).wrong()); // 13 / 30 judged
        assertEquals(StudioMetrics.Share.HIGH, week.stages().get(9).slow()); // 14 / 20 timed
        // One room reported both. Exit is intent among 16 voluntary reporters, not team attrition.
        // The deep hint base excludes exit-only rooms and anyone who did not report a hint.
        assertEquals(StudioMetrics.Share.MEDIUM, week.stages().get(9).reportedExit()); // 7 / 16
        assertEquals(StudioMetrics.Share.MEDIUM, week.stages().get(9).reportedDeepHint()); // 5 / 10
        assertEquals(StudioMetrics.Share.ZERO, week.stages().get(11).pass()); // 0 / 5 entered
        assertEquals(StudioMetrics.Share.PENDING, week.stages().get(11).wrong()); // no judged facts
        assertEquals(StudioMetrics.Share.PENDING, week.stages().get(12).pass()); // unseen branch
        assertEquals(StudioMetrics.Share.MEDIUM, week.stages().getLast().pass()); // 15 / 30 at finale
        assertEquals(StudioMetrics.Band.PENDING, service.journey(owner, next).weeks().getFirst().rooms());
        assertEquals(StudioMetrics.Band.PENDING, service.journey(other, peer).weeks().getFirst().rooms());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.journey(other, original)).getCode());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.journey(owner, peer)).getCode());

        // A delayed voluntary fact changes the underlying fraction to 15 / 20 but cannot reopen a sealed week.
        for (String room : rooms.subList(30,40)) runs.report(id, room, 10, 2, 0);
        var updated = releases.stages(owner, id, start, end).stream().filter(m -> m.scene() == 10)
                .findFirst().orElseThrow();
        assertEquals(20, updated.helped());
        assertEquals(15, updated.deep());
        assertEquals(report, transactions.execute(tx -> service.journey(owner, original)));
    }

    @Test @SuppressWarnings("unchecked")
    void firstSealRepairsAllSixPendingRoomsAndRollsBackWhenASeventhAppears() throws Exception {
        long owner = 781;
        UUID submission = submit(owner, "APPROVED");
        String id = submission.toString(), key = "studio:pending:v1:" + id;
        long end = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY))
                .atStartOfDay().toEpochSecond(java.time.ZoneOffset.UTC);
        var redis = mock(org.springframework.data.redis.core.StringRedisTemplate.class);
        org.springframework.data.redis.core.HashOperations<String, String, String> pending =
                mock(org.springframework.data.redis.core.HashOperations.class);
        when(redis.<String, String>opsForHash()).thenReturn(pending);
        var channelWithJournal = new StudioChannelService(null, null, null, redis, runs, null);
        var reports = new StudioReleaseService(releases, channelWithJournal, snapshots);
        var facts = new java.util.LinkedHashMap<String, String>();
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        for (int i = 0; i < 7; i++) {
            String room = UUID.randomUUID().toString();
            facts.put(room, json.writeValueAsString(java.util.Map.of(
                    "room", room, "release", id, "digest", DIGEST, "opened", (end - 86400) * 1000,
                    "completed", 0L, "current", 1, "passed", List.of())));
        }
        var initial = new java.util.LinkedHashMap<>(facts);
        initial.remove(initial.keySet().iterator().next());
        when(pending.entries(key)).thenReturn(initial).thenReturn(facts);
        assertEquals(409, assertThrows(ServiceException.class,
                () -> transactions.execute(tx -> reports.journey(owner, submission))).getCode());
        assertEquals(new StudioReleaseRunMapper.Totals(0, 0), runs.totals(owner, id));
        assertEquals(0, db.queryForObject("select count(*) from studio_metrics_snapshot where owner_id=?",
                Integer.class, owner));
        var report = transactions.execute(tx -> reports.journey(owner, submission));
        assertNotNull(report);
        assertEquals(StudioMetrics.Band.FIVE, report.weeks().getFirst().rooms());
        assertEquals(new StudioReleaseRunMapper.Totals(7, 0), runs.totals(owner, id));
        assertEquals(4, db.queryForObject("select count(*) from studio_metrics_snapshot where owner_id=?",
                Integer.class, owner));
        assertEquals(report, transactions.execute(tx -> reports.journey(owner, submission)));
        verify(pending, times(4)).entries(key); // two reads per first seal, none for a frozen replay
    }

    @Test void brokenJsonDoesNotHideTheOwnerDelistingActionOrLeakItToAnotherAccount() {
        UUID submission = submit(750, "APPROVED");
        String id = submission.toString();
        assertEquals(1, releases.change(750, id, 0, true));
        assertEquals(1, db.update("update studio_submission set document=? where submission_id=? and owner_id=?",
                "{", id, 750));
        assertEquals("内容待复核", service.mine(750, null).items().getFirst().title());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.info(751, submission)).getCode());
        assertEquals(404, assertThrows(ServiceException.class, () -> service.journey(750, submission)).getCode());
        assertFalse(service.listing(750, submission, 1, false).listed());
        assertNull(releases.listedForUpdate(id));
    }

    @Test void changedReviewedBytesCannotStartEvenWhenTheDocumentRemainsValidJson() {
        clearInvocations(channel);
        UUID submission = submit(730, "APPROVED");
        assertEquals(1, releases.change(730, submission.toString(), 0, true));
        assertEquals(1, db.update("update studio_submission set document=? where submission_id=? and owner_id=?",
                DOCUMENT + " ", submission.toString(), 730));
        var error = assertThrows(ServiceException.class, () -> transactions.execute(tx ->
                service.launch(740, submission, 820L, UUID.randomUUID())));
        assertEquals(404, error.getCode());
        verifyNoInteractions(channel);
        assertEquals(0L, releases.info(730, submission.toString()).runs());
    }
}
