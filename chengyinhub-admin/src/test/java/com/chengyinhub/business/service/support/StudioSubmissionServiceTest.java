package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper.Totals;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper.Row;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.MessageDigest;
import java.sql.Statement;
import java.util.HexFormat;
import java.util.Map;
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
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.dao.DuplicateKeyException;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** MyBatis SQL and author transitions. MySQL concurrency and real HTTP identity are separate IT gates. */
class StudioSubmissionServiceTest {
    private static final long OWNER = 18L, OTHER = 19L;
    private final UUID vault = UUID.randomUUID(), project = UUID.randomUUID(), request = UUID.randomUUID();
    private final String document = new String(StudioVaultServiceTest.document("夜航 🌙"), UTF_8) + " \r\n";
    private final StudioVaultService vaults = mock(StudioVaultService.class);
    private SqlSession session;
    private Statement db;
    private StudioSubmissionMapper mapper;
    private StudioSubmissionService service;

    @BeforeEach void setup() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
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
        service = new StudioSubmissionService(vaults, mapper, new StudioPreviewService());
        db = session.getConnection().createStatement();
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
        when(vaults.read(OWNER, vault, project, 1)).thenReturn(new StudioVaultService.Copy(project, 1, document));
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
        when(vaults.read(OWNER, vault, project, 2)).thenReturn(new StudioVaultService.Copy(project, 2, next));
        var second = service.submit(OWNER, vault, project, 2, UUID.randomUUID());
        var result = service.compare(OWNER, first.submissionId(), second.submissionId());
        assertTrue(result.sameLayout());
        assertFalse(result.sameDocument());
        assertTrue(result.changedScenes().isEmpty());
        denied(404, () -> service.compare(OTHER, first.submissionId(), second.submissionId()));
        denied(400, () -> service.compare(OWNER, first.submissionId(), first.submissionId()));
        db.executeUpdate("update studio_submission set digest='broken'");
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
        when(vaults.read(OWNER, vault, project, 2)).thenReturn(new StudioVaultService.Copy(project, 2, document + " "));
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
        service = new StudioSubmissionService(vaults, race, new StudioPreviewService());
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
            context.register(StudioPreviewService.class, StudioSubmissionService.class);
            context.refresh();
            return !context.getBeansOfType(StudioSubmissionService.class).isEmpty();
        }
    }

    private static void denied(int code, Executable operation) {
        assertEquals(code, assertThrows(ServiceException.class, operation).getCode());
    }
}
