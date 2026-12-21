package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper.Totals;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper.Row;
import com.chengyinhub.business.service.support.StudioSubmissionService.Receipt;
import com.chengyinhub.business.service.support.StudioSubmissionService.Revise;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.MessageDigest;
import java.sql.Statement;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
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
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** MyBatis SQL and author transitions. MySQL concurrency and real HTTP identity are separate IT gates. */
class StudioSubmissionServiceTest {
    private static final long OWNER = 18L, OTHER = 19L;
    private final UUID vault = UUID.randomUUID(), project = UUID.randomUUID(), request = UUID.randomUUID();
    private final String document = new String(StudioVaultServiceTest.document("夜航 🌙"), UTF_8) + " \r\n";
    private final StudioAdaptationOrigin origins = org.mockito.Mockito.mock(StudioAdaptationOrigin.class);
    private final StudioVaultService vaults = mock(StudioVaultService.class);
    private UnpooledDataSource source;
    private SqlSession session;
    private Statement db;
    private StudioSubmissionMapper mapper;
    private StudioSubmissionService service;

    @BeforeEach void setup() throws Exception {
        source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:submission_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var config = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        for (Class<?> type : new Class<?>[]{StudioSubmissionMapper.class, StudioReleaseRunMapper.class}) {
            config.addMapper(type);
            String resource = "mapper/business/" + type.getSimpleName() + ".xml";
            try (var stream = Resources.getResourceAsStream(resource)) {
                new XMLMapperBuilder(stream, config, resource, config.getSqlFragments()).parse();
            }
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        mapper = session.getMapper(StudioSubmissionMapper.class);
        service = new StudioSubmissionService(vaults, mapper, new StudioPreviewService(), mock(StudioClipBinding.class), origins);
        db = session.getConnection().createStatement();
        db.execute("create table ums_member(id bigint primary key, status int, del_flag int)");
        db.execute("insert into ums_member values(18,1,0),(19,1,0)");
        db.execute("""
            create table studio_revision(
                owner_id bigint not null, request_id varchar(36) not null, base_submission_id varchar(36) not null unique,
                submission_id varchar(36) not null unique, intent_hash varchar(64) not null, primary key(owner_id, request_id))
            """);
        db.execute("""
            create table studio_submission(
                submission_id varchar(36) primary key, owner_id bigint not null,
                vault_id varchar(36) not null, project_id varchar(36) not null, version int not null,
                document clob not null, digest varchar(64) not null, status varchar(16) not null,
                feedback varchar(1000), submit_request_id varchar(36) not null, withdraw_request_id varchar(36),
                submitted_at timestamp not null, updated_at timestamp not null, listed_at timestamp,
                unique(owner_id,vault_id,project_id,version), unique(owner_id,submit_request_id),
                unique(owner_id,withdraw_request_id))
            """);
        when(vaults.read(OWNER, vault, project, 1)).thenReturn(ordinary(project, 1, document));
    }

    private static StudioVaultService.Copy ordinary(UUID project, int version, String document) {
        return new StudioVaultService.Copy(project, version, document, new StudioAdaptationService.Origin(project, null));
    }

    @AfterEach void close() throws Exception {
        if (db != null) db.close();
        if (session != null) session.close();
    }

    @Test void exactHistoricalVersionIsCopiedOnceAndReceiptSurvivesVaultExpiry() throws Exception {
        var receipt = service.submit(OWNER, vault, project, 1, request);
        assertEquals("PENDING", receipt.status());
        assertNull(receipt.feedback());
        assertEquals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(document.getBytes(UTF_8))),
                receipt.digest());
        when(vaults.read(OWNER, vault, project, 1)).thenThrow(new ServiceException("已过期", 404));
        assertEquals(receipt, service.submit(OWNER, vault, project, 1, request));
        assertEquals(receipt, service.submit(OWNER, vault, project, 1, UUID.randomUUID()));
        assertEquals(receipt, service.status(OWNER, vault, project, 1));
        verify(vaults, times(1)).read(OWNER, vault, project, 1);
        try (var rows = db.executeQuery("select owner_id,document,version from studio_submission")) {
            assertTrue(rows.next());
            assertEquals(OWNER, rows.getLong(1));
            assertEquals(document, rows.getString(2));
            assertEquals(1, rows.getInt(3));
            assertFalse(rows.next());
        }
        var wire = new ObjectMapper().valueToTree(receipt);
        assertEquals(7, wire.size());
        assertFalse(wire.has("document") || wire.has("ownerId") || wire.has("requestId"));
        assertFalse(wire.toString().contains("夜航"));
        denied(409, () -> service.submit(OWNER, vault, project, 2, request));
        denied(404, () -> service.status(OWNER, UUID.randomUUID(), project, 1));
        denied(404, () -> service.status(OWNER, vault, project, 2));
    }

    @Test void comparesOnlyOwnReviewedCopiesWithoutReturningText() throws Exception {
        var first = service.submit(OWNER, vault, project, 1, request);
        String next = new String(StudioVaultServiceTest.document("林间来信"), UTF_8);
        when(vaults.read(OWNER, vault, project, 2)).thenReturn(ordinary(project, 2, next));
        var second = service.submit(OWNER, vault, project, 2, UUID.randomUUID());
        var result = service.compare(OWNER, first.submissionId(), second.submissionId());
        assertTrue(result.sameLayout());
        assertFalse(result.sameDocument());
        assertTrue(result.changedScenes().isEmpty());
        denied(404, () -> service.compare(OTHER, first.submissionId(), second.submissionId()));
        denied(400, () -> service.compare(OWNER, first.submissionId(), first.submissionId()));
        assertEquals(2, db.executeUpdate("update studio_submission set digest='broken'"));
        session.clearCache(); // The direct JDBC mutation bypasses the first-level MyBatis cache.
        denied(409, () -> service.compare(OWNER, first.submissionId(), second.submissionId()));
    }

    @Test void authenticationAndOwnershipAreRequiredForEveryOperation() {
        denied(401, () -> service.submit(null, vault, project, 1, request));
        denied(401, () -> service.status(0L, vault, project, 1));
        denied(401, () -> service.withdraw(-1L, project, request));
        denied(400, () -> service.submit(OWNER, vault, project, 0, request));
        denied(400, () -> service.submit(OWNER, vault, project, 1, null));
        verifyNoInteractions(vaults);
        var receipt = service.submit(OWNER, vault, project, 1, request);
        when(vaults.read(OTHER, vault, project, 1)).thenThrow(new ServiceException("不可用", 404));
        denied(404, () -> service.submit(OTHER, vault, project, 1, request));
        denied(404, () -> service.status(OTHER, vault, project, 1));
        denied(404, () -> service.withdraw(OTHER, receipt.submissionId(), request));
        assertEquals(0, mapper.withdraw(OTHER, receipt.submissionId().toString(), request.toString()));
        assertEquals(receipt, service.status(OWNER, vault, project, 1));
    }

    @Test void withdrawalIsTerminalAndDoesNotChangeAnotherVersion() {
        var first = service.submit(OWNER, vault, project, 1, request);
        when(vaults.read(OWNER, vault, project, 2)).thenReturn(ordinary(project, 2, document + " "));
        var second = service.submit(OWNER, vault, project, 2, UUID.randomUUID());
        assertNotEquals(first.digest(), second.digest());
        UUID cancel = UUID.randomUUID();
        var withdrawn = service.withdraw(OWNER, first.submissionId(), cancel);
        assertEquals("WITHDRAWN", withdrawn.status());
        assertEquals(withdrawn, service.withdraw(OWNER, first.submissionId(), cancel));
        assertEquals(withdrawn, service.submit(OWNER, vault, project, 1, request));
        denied(409, () -> service.withdraw(OWNER, second.submissionId(), cancel));
        assertEquals(second, service.status(OWNER, vault, project, 2));
    }

    @Test void reviewDecisionCannotBeOverwrittenByAuthor() throws Exception {
        var pending = service.submit(OWNER, vault, project, 1, request);
        assertEquals(1, db.executeUpdate("update studio_submission set status='REJECTED',feedback='补充提示'"));
        session.clearCache();
        var reviewed = service.status(OWNER, vault, project, 1);
        assertEquals("REJECTED", reviewed.status());
        assertEquals("补充提示", reviewed.feedback());
        assertEquals(0, mapper.withdraw(OWNER, pending.submissionId().toString(), UUID.randomUUID().toString()));
        denied(409, () -> service.withdraw(OWNER, pending.submissionId(), UUID.randomUUID()));
        assertEquals(reviewed, service.submit(OWNER, vault, project, 1, request));
    }

    @Test void concurrentInsertReturnsWinnerAndConcurrentDecisionBlocksWithdrawal() {
        var race = mock(StudioSubmissionMapper.class);
        when(race.lockOwner(OWNER)).thenReturn(OWNER);
        service = new StudioSubmissionService(vaults, race, new StudioPreviewService(), mock(StudioClipBinding.class), origins);
        String id = UUID.randomUUID().toString(), digest = CanonicalDigest.sha256Hex(document);
        Row pending = new Row(id, vault.toString(), project.toString(), 1, "PENDING", digest, null);
        Row approved = new Row(id, vault.toString(), project.toString(), 1, "APPROVED", digest, null);
        when(race.bySource(OWNER, vault.toString(), project.toString(), 1)).thenReturn(null, pending);
        when(race.insert(eq(OWNER), anyString(), eq(vault.toString()), eq(project.toString()), eq(1),
                eq(document), eq(digest), eq(request.toString()))).thenThrow(new DuplicateKeyException("same version"));
        assertEquals(UUID.fromString(id), service.submit(OWNER, vault, project, 1, request).submissionId());
        when(race.byId(OWNER, id)).thenReturn(pending, approved);
        denied(409, () -> service.withdraw(OWNER, UUID.fromString(id), request));
        verify(race).withdraw(OWNER, id, request.toString());
    }

    @Test void onlyListedApprovalsStartRoomsAndOnlyTheirOwnerSeesTotals() throws Exception {
        db.execute("""
            create table studio_release_run(
                submission_id varchar(36) not null references studio_submission(submission_id),
                room_id varchar(36) not null unique, started_at timestamp not null, completed_at timestamp,
                primary key(submission_id,room_id))
            """);
        var runs = session.getMapper(StudioReleaseRunMapper.class);
        var id = service.submit(OWNER, vault, project, 1, request).submissionId().toString();
        String first = UUID.randomUUID().toString(), second = UUID.randomUUID().toString();
        assertEquals(0, runs.opened(id, first));
        db.executeUpdate("update studio_submission set status='APPROVED'");
        assertEquals(0, runs.opened(id, first));
        db.executeUpdate("update studio_submission set listed_at=current_timestamp");
        assertEquals(1, runs.opened(id, first));
        runs.opened(id, first);
        assertEquals(1, runs.opened(id, second));
        assertEquals(new Totals(2, 0), runs.totals(OWNER, id));
        db.executeUpdate("update studio_submission set listed_at=null");
        assertEquals(0, runs.opened(id, UUID.randomUUID().toString()));
        assertEquals(0, runs.finish(UUID.randomUUID().toString()));
        assertEquals(1, runs.finish(first));
        assertEquals(0, runs.finish(first));
        assertEquals(new Totals(2, 1), runs.totals(OWNER, id));
        assertEquals(new Totals(0, 0), runs.totals(OTHER, id));
        assertEquals(new Totals(0, 0), runs.totals(OWNER, UUID.randomUUID().toString()));
    }

    private static Revise revision(Receipt base, UUID sourceVault, UUID sourceProject, int version,
                                   String document, UUID request) {
        return new Revise(base.submissionId(), base.digest(), sourceVault, sourceProject, version,
                CanonicalDigest.sha256Hex(document), request);
    }

    @Test void copyIsExactAndOwnerOnlyAndRejectsBadHashOrUnplayableOriginal() throws Exception {
        var original = service.submit(OWNER, vault, project, 1, request);
        UUID id = original.submissionId();
        denied(401, () -> service.copy(null, id));
        denied(404, () -> service.copy(OTHER, id));
        denied(400, () -> service.copy(OWNER, null));
        var copy = service.copy(OWNER, id);
        assertEquals(id, copy.submissionId());
        assertEquals(document, copy.document());
        assertEquals(original.digest(), copy.digest());
        var json = new ObjectMapper().valueToTree(copy);
        assertEquals(7, json.size());
        assertEquals(project.toString(), json.path("adaptation").path("projectId").asText());
        assertTrue(json.path("adaptation").path("source").isNull());
        assertFalse(json.has("ownerId") || json.has("reviewerId") || json.has("feedback") || json.has("requestId"));
        db.executeUpdate("update studio_submission set document='{}'");
        session.clearCache();
        denied(409, () -> service.copy(OWNER, id));
        db.executeUpdate("update studio_submission set digest='" + CanonicalDigest.sha256Hex("{}") + "'");
        session.clearCache();
        denied(409, () -> service.copy(OWNER, id));
    }

    @Test void aDerivativeKeepsItsProjectAcrossVaultExpiryAndCannotExchangeCredit() {
        var credit = new StudioAdaptationService.Credit(UUID.randomUUID(), 1, 2);
        var binding = new StudioAdaptationService.Origin(project, credit);
        when(origins.requireProject(OWNER, project)).thenReturn(credit);
        denied(409, () -> service.submit(OWNER, vault, project, 1, request));
        when(vaults.read(OWNER, vault, project, 1)).thenReturn(new StudioVaultService.Copy(project, 1, document, binding));
        var parent = service.submit(OWNER, vault, project, 1, request);
        assertEquals(binding, service.copy(OWNER, parent.submissionId()).adaptation());

        UUID nextVault = UUID.randomUUID(), other = UUID.randomUUID();
        String text = new String(StudioVaultServiceTest.document("新风格"), UTF_8);
        when(vaults.readForRevision(OWNER, nextVault, other, 1, vault, project, 1))
                .thenReturn(ordinary(other, 1, text),
                        new StudioVaultService.Copy(other, 1, text, new StudioAdaptationService.Origin(other, credit)));
        denied(409, () -> service.revise(OWNER, revision(parent, nextVault, other, 1, text, UUID.randomUUID())));
        when(origins.requireProject(OWNER,other)).thenReturn(credit);
        denied(409, () -> service.revise(OWNER, revision(parent, nextVault, other, 1, text, UUID.randomUUID())));
        when(vaults.readForRevision(OWNER, nextVault, project, 1, vault, project, 1))
                .thenReturn(new StudioVaultService.Copy(project, 1, text, binding));
        var revised = service.revise(OWNER, revision(parent, nextVault, project, 1, text, UUID.randomUUID()));
        assertEquals(binding, service.copy(OWNER, revised.submissionId()).adaptation());
    }

    @Test void anOrdinaryProjectCannotAbsorbAnAdoptedDraft() {
        var parent = service.submit(OWNER, vault, project, 1, request);
        UUID nextVault = UUID.randomUUID(), other = UUID.randomUUID();
        String text = new String(StudioVaultServiceTest.document("新风格"), UTF_8);
        var credit = new StudioAdaptationService.Credit(UUID.randomUUID(), 2, 1);
        when(origins.requireProject(OWNER,other)).thenReturn(credit);
        when(vaults.readForRevision(OWNER, nextVault, other, 1, vault, project, 1))
                .thenReturn(new StudioVaultService.Copy(other, 1, text, new StudioAdaptationService.Origin(other, credit)));
        denied(409, () -> service.revise(OWNER, revision(parent, nextVault, other, 1, text, UUID.randomUUID())));
        assertNull(service.copy(OWNER, parent.submissionId()).adaptation().source());
    }

    @Test void expiredVaultAllowsSameNamedProjectButOnlyExplicitParentOwnsTheLineage() throws Exception {
        var parent = service.submit(OWNER, vault, project, 1, request);
        db.executeUpdate("update studio_submission set status='APPROVED', listed_at=current_timestamp");
        session.clearCache();
        UUID current = UUID.randomUUID(), revisionId = UUID.randomUUID();
        String text = new String(StudioVaultServiceTest.document("续航 🌙"), UTF_8) + "\r\n";
        when(vaults.readForRevision(OWNER, current, project, 1, vault, project, 1))
                .thenReturn(ordinary(project, 1, text))
                .thenThrow(new ServiceException("已过期", 404));
        var input = revision(parent, current, project, 1, text, revisionId);
        var submitted = service.revise(OWNER, input);
        assertEquals(vault, submitted.vaultId());
        assertEquals(project, submitted.projectId());
        assertEquals(2, submitted.version());
        assertEquals("PENDING", submitted.status());
        assertNull(submitted.feedback());
        assertEquals(text, service.copy(OWNER, submitted.submissionId()).document());
        assertEquals(submitted, service.status(OWNER, vault, project, 2));
        denied(404, () -> service.status(OWNER, current, project, 2));
        denied(404, () -> service.revise(OTHER, input));
        denied(409, () -> service.revise(OWNER, revision(parent, current, project, 1, text, UUID.randomUUID())));
        denied(409, () -> service.revise(OWNER, revision(parent, current, project, 2, text, revisionId)));
        denied(409, () -> service.submit(OWNER, vault, project, 2, revisionId));
        denied(409, () -> service.withdraw(OWNER, submitted.submissionId(), revisionId));
        db.executeUpdate("update studio_submission set status='REJECTED',feedback='再检查' where version=2");
        session.clearCache();
        assertEquals("REJECTED", service.revise(OWNER, input).status());
        verify(vaults, times(1)).readForRevision(OWNER, current, project, 1, vault, project, 1);
        try (var rows = db.executeQuery("select status,listed_at from studio_submission order by version")) {
            assertTrue(rows.next());
            assertEquals("APPROVED", rows.getString(1));
            assertNotNull(rows.getTimestamp(2));
            assertTrue(rows.next());
            assertNull(rows.getTimestamp(2));
            assertFalse(rows.next());
        }
    }

    @Test void malformedChangedOrDuplicateDocumentsAndConsumedRequestIdsCannotAppend() {
        var parent = service.submit(OWNER, vault, project, 1, request);
        UUID current = UUID.randomUUID(), next = UUID.randomUUID(), intent = UUID.randomUUID();
        String edited = new String(StudioVaultServiceTest.document("续作"), UTF_8);
        var input = revision(parent, current, next, 1, edited, intent);
        denied(401, () -> service.revise(null, input));
        denied(400, () -> service.revise(OWNER, revision(parent, current, next, 7, edited, intent)));
        denied(400, () -> service.submit(OWNER, vault, project, 7, intent));
        denied(409, () -> service.revise(OWNER, revision(parent, current, next, 1, edited, request)));
        denied(409, () -> service.revise(OWNER, new Revise(parent.submissionId(), "0".repeat(64),
                current, next, 1, input.digest(), intent)));
        verify(vaults, never()).readForRevision(anyLong(), any(), any(), anyInt(), any(), any(), anyInt());
        when(vaults.readForRevision(OWNER, current, next, 1, vault, project, 1))
                .thenReturn(ordinary(next, 1, document),
                        ordinary(next, 1, document + " "),
                        ordinary(next, 1, document))
                .thenThrow(new ServiceException("已过期", 404));
        denied(409, () -> service.revise(OWNER, revision(parent, current, next, 1, document, intent)));
        denied(409, () -> service.revise(OWNER, revision(parent, current, next, 1, document + " ", intent)));
        denied(409, () -> service.revise(OWNER, input));
        denied(404, () -> service.revise(OWNER, input));
        denied(404, () -> service.status(OWNER, vault, project, 2));
    }

    @Test @SuppressWarnings("unchecked")
    void activeSourceRequiresOriginalWorkflowUntilDeleteOrSixthVersion() {
        // Real vault serialization, tombstones and generation checks, with a single owner in-memory Redis transport.
        var redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> values = mock(ValueOperations.class);
        var stored = new java.util.HashMap<String, String>();
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(c -> stored.get(c.getArgument(0, String.class)));
        when(values.setIfAbsent(anyString(), anyString(), any(java.time.Duration.class))).thenAnswer(c ->
                stored.putIfAbsent(c.getArgument(0, String.class), c.getArgument(1, String.class)) == null);
        when(redis.execute(org.mockito.ArgumentMatchers.<RedisScript<Long>>any(), anyList(), anyString(), anyString()))
                .thenAnswer(c -> {
                    List<String> keys = c.getArgument(1);
                    return stored.replace(keys.getFirst(), c.getArgument(2, String.class),
                            c.getArgument(3, String.class)) ? 1L : 0L;
                });
        var now = new AtomicLong(10000);
        var live = new StudioVaultService(new StudioPreviewService(), redis, now::get, origins);
        service = new StudioSubmissionService(live, mapper, new StudioPreviewService(), mock(StudioClipBinding.class), origins);
        UUID generation = live.open(OWNER).vaultId(), alternate = UUID.randomUUID(), full = UUID.randomUUID();
        live.save(OWNER, new StudioVaultService.Change(generation, project, 0, UUID.randomUUID()), document.getBytes(UTF_8));
        var parent = service.submit(OWNER, generation, project, 1, request);
        now.addAndGet(3000);
        byte[] text = StudioVaultServiceTest.document("续作一");
        live.save(OWNER, new StudioVaultService.Change(generation, alternate, 0, UUID.randomUUID()), text);
        var input = revision(parent, generation, alternate, 1, new String(text, UTF_8), UUID.randomUUID());
        denied(409, () -> service.revise(OWNER, input));
        live.delete(OWNER, new StudioVaultService.Change(generation, project, 1, UUID.randomUUID()));
        assertEquals(2, service.revise(OWNER, input).version());
        for (int i = 0; i < 6; i++) {
            now.addAndGet(3000);
            live.save(OWNER, new StudioVaultService.Change(generation, full, i, UUID.randomUUID()),
                    StudioVaultServiceTest.document("原稿 " + (i + 1)));
        }
        var sixth = service.submit(OWNER, generation, full, 6, UUID.randomUUID());
        var seventh = service.revise(OWNER, revision(sixth, generation, alternate, 1,
                new String(text, UTF_8), UUID.randomUUID()));
        assertEquals(7, seventh.version());
        assertEquals(seventh, service.status(OWNER, generation, full, 7));
        assertEquals(7, service.copy(OWNER, seventh.submissionId()).version());
        denied(404, () -> live.read(OWNER, generation, full, 7));
        now.addAndGet(java.time.Duration.ofDays(1).toMillis());
        denied(404, () -> live.read(OWNER, generation, alternate, 1));
        assertEquals(2, service.revise(OWNER, input).version());
    }

    @Test void competingParentsSerializeAndRevisionFailureRollsBackThePendingCopy() throws Exception {
        var base = service.submit(OWNER, vault, project, 1, request);
        UUID next = UUID.randomUUID();
        String edited = new String(StudioVaultServiceTest.document("海灯"), UTF_8);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioSubmissionMapper.xml"));
        var sql = new SqlSessionTemplate(factory.getObject()).getMapper(StudioSubmissionMapper.class);
        var writer = new StudioSubmissionService(vaults, sql, new StudioPreviewService(), mock(StudioClipBinding.class), origins);
        var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        when(vaults.readForRevision(OWNER, next, project, 1, vault, project, 1))
                .thenReturn(ordinary(project, 1, edited));
        var barrier = new CyclicBarrier(2);
        java.util.concurrent.Callable<Integer> competing = () -> {
            barrier.await(5, TimeUnit.SECONDS);
            try {
                tx.execute(s -> writer.revise(OWNER,
                        revision(base, next, project, 1, edited, UUID.randomUUID())));
                return 200;
            } catch (ServiceException stale) { return stale.getCode(); }
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(competing);
            var other = executor.submit(competing);
            assertEquals(List.of(200, 409), java.util.stream.Stream.of(
                    first.get(10, TimeUnit.SECONDS), other.get(10, TimeUnit.SECONDS)).sorted().toList());
        }
        var winner = writer.status(OWNER, vault, project, 2);
        when(vaults.readForRevision(OWNER, next, project, 2, vault, project, 2))
                .thenReturn(ordinary(project, 2, document));
        // Reject the receipt insert at the SQL boundary after inserting the new PENDING row.
        UUID blocked = UUID.randomUUID();
        db.execute("alter table studio_revision add constraint reject_probe check (request_id != '" + blocked + "')");
        var third = revision(winner, next, project, 2, document, blocked);
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                () -> tx.execute(s -> writer.revise(OWNER, third)));
        denied(404, () -> writer.status(OWNER, vault, project, 3));
        assertNull(sql.revision(OWNER, blocked.toString()));
    }

    @Test void bothTestSwitchesRequiredAndProductionExplicitlyExcluded() {
        assertFalse(exposed(false, "studio-test"));
        assertFalse(exposed(true, "druid"));
        assertFalse(exposed(true, "studio-test", "prod"));
        assertFalse(exposed(true, "studio-test", "production"));
        assertTrue(exposed(true, "studio-test", "druid"));
    }

    private boolean exposed(boolean enabled, String... profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",
                    Map.of("chengyin.studio.preview-enabled", Boolean.toString(enabled))));
            context.registerBean(StudioSubmissionMapper.class, () -> mapper);
            context.registerBean(StudioVaultService.class, () -> vaults);
            context.registerBean(StudioAdaptationOrigin.class, () -> origins);
            context.registerBean(StudioClipBinding.class, () -> mock(StudioClipBinding.class));
            context.register(StudioPreviewService.class, StudioSubmissionService.class);
            context.refresh();
            return !context.getBeansOfType(StudioSubmissionService.class).isEmpty();
        }
    }

    private static void denied(int code, Executable operation) {
        assertEquals(code, assertThrows(ServiceException.class, operation).getCode());
    }
}
