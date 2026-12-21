package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.StudioAdaptationMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.service.support.StudioAdaptationService.*;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.function.Executable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/** Isolated public-ledger fixtures. Exercises MySQL locks, constraints, mappings and real layout filtering.
 * Signing, identity verification, content moderation and CMS visibility are separate integration boundaries. */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT_HOST", matches = "127[.]0[.]0[.]1|localhost")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StudioAdaptationMySqlIT {
    private JdbcTemplate db;
    private TransactionTemplate tx;
    private StudioAdaptationOrigin origins;
    private StudioAdaptationService service;

    @BeforeAll void setup() throws Exception {
        var source = new DriverManagerDataSource(MybatisItDatabase.url("studio_adapt_"+id().substring(0,8)),
                MybatisItDatabase.user(),MybatisItDatabase.password());
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection,"sql/migration_studio_submission.sql",
                    "sql/migration_studio_publisher.sql","sql/migration_studio_public_review.sql",
                    "sql/migration_studio_cms_projection.sql","sql/migration_studio_public_directory.sql",
                    "sql/migration_studio_adaptation.sql");
        }
        db = new JdbcTemplate(source);
        db.execute("create table ums_member(id bigint primary key, status int, del_flag int)");
        db.update("insert into ums_member values(11,1,0),(12,1,0),(13,1,0)");
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioSubmissionMapper.xml"),
                new ClassPathResource("mapper/business/StudioDirectoryMapper.xml"),
                new ClassPathResource("mapper/business/StudioAdaptationMapper.xml"));
        var sql = new SqlSessionTemplate(factory.getObject());
        var ledger = sql.getMapper(StudioAdaptationMapper.class);
        origins = new StudioAdaptationOrigin(ledger);
        var reviews = mock(StudioPublicReviewService.class);
        when(reviews.requireApprovedForUpdate(anyLong(),any(),anyString(),anyLong()))
                .thenAnswer(call -> call.<Long>getArgument(3));
        var directory = mock(StudioDirectoryService.class);
        when(directory.visible(any())).thenReturn(true);
        service = new StudioAdaptationService(ledger,origins,sql.getMapper(StudioDirectoryMapper.class),
                directory,reviews,sql.getMapper(StudioSubmissionMapper.class),new StudioPreviewService());
    }

    @Test void lockSerializesRetriesAndPreservesAttributionAfterRemoval() throws Exception {
        var original = fixture(101,11,UUID.randomUUID());
        var enable = original.change(0,true);
        assertFalse(service.status(12,original.status()).enabled());
        var first = transact(() -> service.change(11,enable));
        assertEquals(1,first.licenseRevision());
        assertTrue(first.enabled());
        assertEquals(first,transact(() -> service.change(11,enable)));
        fails(409,() -> transact(() -> service.change(11,original.change(0,true))));

        var request = original.adopt(1);
        var barrier = new CyclicBarrier(2);
        Callable<Copy> attempt = () -> transact(() -> {
            try {
                barrier.await(10,TimeUnit.SECONDS);
            } catch (Exception failure) {
                throw new AssertionError(failure);
            }
            return service.adopt(12,request);
        });
        var pool = Executors.newFixedThreadPool(2);
        Copy copy;
        try {
            var a = pool.submit(attempt);
            var b = pool.submit(attempt);
            copy = a.get(30,TimeUnit.SECONDS);
            assertEquals(copy,b.get(30,TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1,count(original,"ADOPT"));
        assertEquals(first.credit(),copy.source());
        var derived = fixture(102,12,copy.projectId());
        assertEquals(copy.source(),service.status(13,derived.status()).source());
        assertEquals(copy.source(),origins.requireSubmission(12,derived.submission()));
        fails(409,() -> transact(() -> service.change(12,derived.change(0,true))));
        fails(404,() -> origins.requireProject(13,copy.projectId()));

        db.update("update studio_submission set listed_at=null where submission_id=?",original.submission().toString());
        var stopped = transact(() -> service.change(11,original.change(1,false)));
        assertFalse(stopped.enabled());
        assertEquals(2,stopped.licenseRevision());
        assertEquals(stopped,transact(() -> service.change(11,enable)));
        assertEquals(copy,transact(() -> service.adopt(12,request)));
        assertEquals(copy.source(),service.origin(12,new Lookup(copy.projectId())).source());
        fails(404,() -> service.origin(13,new Lookup(copy.projectId())));
        fails(409,() -> transact(() -> service.adopt(13,original.adopt(1))));
        assertEquals(1,count(original,"ADOPT"));
        assertEquals(1,count(original,"WITHDRAW"));
    }

    @Test void rollbackAndReopeningCannotRestoreOldPermissionOrChangeTheRequest() {
        var work = fixture(103,11,UUID.randomUUID());
        var enable = work.change(0,true);
        tx.executeWithoutResult(s -> {
            assertTrue(service.change(11,enable).enabled());
            s.setRollbackOnly();
        });
        assertEquals(0,count(work,"ALLOW"));
        assertEquals(0,service.status(13,work.status()).licenseRevision());
        transact(() -> service.change(11,enable));
        transact(() -> service.change(11,work.change(1,false)));
        fails(409,() -> transact(() -> service.adopt(12,work.adopt(1))));
        transact(() -> service.change(11,work.change(2,true)));
        fails(409,() -> transact(() -> service.adopt(12,work.adopt(1))));
        var request = work.adopt(3);
        var installed = transact(() -> service.adopt(13,request));
        assertEquals(installed,transact(() -> service.adopt(13,request)));
        fails(409,() -> transact(() -> service.adopt(13,new Adopt(work.work(),1,"CN",1,request.requestId()))));
        db.update("update studio_publisher_grant set status='REVOKED' where id=103");
        fails(409,() -> transact(() -> service.adopt(12,work.adopt(3))));
        assertEquals(1,count(work,"ADOPT"));
        assertFalse(transact(() -> service.change(11,work.change(3,false))).enabled());
    }

    private record Fixture(UUID work, UUID submission, String digest) {
        Status status() { return new Status(work,1,"CN"); }
        Change change(int expected, boolean enabled) {
            return new Change(work,1,submission,digest,expected,enabled,UUID.randomUUID());
        }
        Adopt adopt(int license) { return new Adopt(work,1,"CN",license,UUID.randomUUID()); }
    }

    private Fixture fixture(long sequence, long owner, UUID project) {
        var submission = UUID.randomUUID();
        var work = UUID.randomUUID();
        String document = StudioAdaptationServiceTest.story(), digest = CanonicalDigest.sha256Hex(document);
        String vault = id();
        db.update("""
                insert into studio_submission(submission_id,owner_id,vault_id,project_id,version,document,digest,status,
                    submit_request_id,submitted_at,updated_at,listed_at,listing_revision)
                values(?,?,?,?,1,?,?,'APPROVED',?,now(3),now(3),now(3),1)
                """,submission.toString(),owner,vault,project.toString(),document,digest,id());
        db.update("""
                insert into studio_publisher_grant(id,member_id,identity_id,identity_changed_at,consent_id,
                    terms_version,status,applied_at,expires_at)
                values(?,?,?,now(),?,'fixture','ACTIVE',now(3),now(3)+interval 1 day)
                """,sequence,owner,sequence,sequence);
        db.update("""
                insert into studio_public_review(id,owner_id,submission_id,digest,grant_id,materials_authorized,
                    privacy_authorized,terms_version,status,applied_at)
                values(?,?,?,?,?,1,1,'fixture','APPROVED',now(3))
                """,sequence,owner,submission.toString(),digest,sequence);
        db.update("""
                insert into studio_cms_projection(submission_id,owner_id,digest,topic_id,activity_id,chapter_id,scene_count)
                values(?,?,?,?,?,?,4)
                """,submission.toString(),owner,digest,sequence,sequence,sequence);
        db.update("insert into studio_public_work(work_id,owner_id,vault_id,project_id,revision) values(?,?,?,?,1)",
                work.toString(),owner,vault,project.toString());
        db.update("""
                insert into studio_public_change(work_id,revision,edition_id,owner_id,submission_id,digest,listing_revision,
                    grant_id,review_id,rollout,region,reason,request_id)
                values(?,1,?,?,?,?,1,?,?,100,'CN','fixture',?)
                """,work.toString(),id(),owner,submission.toString(),digest,sequence,sequence,id());
        return new Fixture(work,submission,digest);
    }

    private int count(Fixture work, String operation) {
        return db.queryForObject("select count(*) from studio_adaptation_event where work_id=? and operation=?",
                Integer.class,work.work().toString(),operation);
    }
    private <T> T transact(Supplier<T> call) { return tx.execute(s -> call.get()); }
    private static String id() { return UUID.randomUUID().toString(); }
    private static void fails(int code, Executable call) {
        assertEquals(code,assertThrows(ServiceException.class,call).getCode());
    }
}
