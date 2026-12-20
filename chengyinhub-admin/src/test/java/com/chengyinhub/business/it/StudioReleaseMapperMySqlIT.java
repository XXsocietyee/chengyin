package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.StudioReleaseMapper;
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

    @BeforeAll void schema() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host), "必须显式指定隔离的回环测试实例");
        String suite = "studio_release_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        var source = new DriverManagerDataSource(MybatisItDatabase.url(suite),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_submission.sql",
                    "sql/migration_studio_submission_default.sql", "sql/migration_studio_release_stage.sql");
        }
        db = new JdbcTemplate(source);
        transactions = new TransactionTemplate(new DataSourceTransactionManager(source));
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioSubmissionMapper.xml"),
                new ClassPathResource("mapper/business/StudioSubmissionReviewMapper.xml"),
                new ClassPathResource("mapper/business/StudioReleaseMapper.xml"),
                new ClassPathResource("mapper/business/StudioReleaseRunMapper.xml"));
        var session = new SqlSessionTemplate(factory.getObject());
        submissions = session.getMapper(StudioSubmissionMapper.class);
        reviews = session.getMapper(StudioSubmissionReviewMapper.class);
        releases = session.getMapper(StudioReleaseMapper.class);
        runs = session.getMapper(StudioReleaseRunMapper.class);
        service = new StudioReleaseService(releases, channel);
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
        assertEquals(ids.subList(0, 20), first.items().stream().map(StudioReleaseMapper.Entry::submissionId).toList());
        assertEquals("渡口 🌙", first.items().getFirst().title());
        var last = service.mine(owner, first.items().getLast().id());
        assertFalse(last.hasMore());
        assertEquals(List.of(ids.getLast()), last.items().stream().map(StudioReleaseMapper.Entry::submissionId).toList());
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
        var journey = service.journey(owner, submission);
        assertEquals(java.util.List.of(new StudioReleaseMapper.Stage(1, 1, 1),
                new StudioReleaseMapper.Stage(3, 1, 0)), journey.stages());
        assertTrue(releases.journey(owner + 1, id).isEmpty());
        assertEquals(1L, service.info(owner, submission).runs());
        assertEquals(0L, service.info(owner, submission).completed());
        var hidden = transactions.execute(tx -> service.listing(owner, submission, 1, false));
        assertNotNull(hidden);
        assertFalse(hidden.listed());
        assertEquals(2, hidden.revision());
        assertNull(releases.listedForUpdate(id));
        assertEquals(0, runs.opened(id, UUID.randomUUID().toString()));
        assertEquals(1, runs.finish(room));
        assertEquals(0, runs.finish(room));
        assertEquals(1L, service.info(owner, submission).completed());
        assertEquals(new StudioReleaseRunMapper.Totals(0, 0), runs.totals(721, id));
        assertEquals(new StudioReleaseRunMapper.Totals(1, 1), runs.totals(owner, id));
        assertEquals(409, assertThrows(ServiceException.class,
                () -> transactions.execute(tx -> service.listing(owner, submission, 0, true))).getCode());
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

    @Test void changedReviewedBytesCannotStartEvenWhenTheDocumentRemainsValidJson() {
        UUID submission = submit(730, "APPROVED");
        assertEquals(1, releases.change(730, submission.toString(), 0, true));
        assertEquals(1, db.update("update studio_submission set document=? where submission_id=? and owner_id=?",
                DOCUMENT + " ", submission.toString(), 730));
        var error = assertThrows(ServiceException.class, () -> transactions.execute(tx ->
                service.launch(740, submission, 820L, UUID.randomUUID())));
        assertEquals(404, error.getCode());
        verifyNoInteractions(channel);
        assertEquals(0L, service.info(730, submission).runs());
    }
}
