package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper;
import com.chengyinhub.business.service.support.StudioPublicReviewService.Apply;
import com.chengyinhub.business.service.support.StudioPublicReviewService.Decision;
import com.chengyinhub.business.service.support.StudioPublicReviewService.Revoke;
import com.chengyinhub.business.service.support.StudioPublicReviewService.Withdraw;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioPublicReviewController;
import com.chengyinhub.web.controller.business.StudioPublicReviewAdminController;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import java.sql.Connection;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.support.TransactionTemplate;

/** Real XML and transaction manager. The fixture contains only synthetic identifiers, never legal names or ID cards. */
class StudioPublicReviewServiceTest {
    private static final long OWNER = 11L, OTHER = 12L, REVIEWER = 81L;
    private Connection database;
    private JdbcTemplate sql;
    private TransactionTemplate tx;
    private StudioPublisherService publisher;
    private final StudioAdaptationOrigin origins = org.mockito.Mockito.mock(StudioAdaptationOrigin.class);
    private StudioPublicReviewService service;
    private final UUID submission = UUID.randomUUID();
    private final String document = "{\"story\":\"冻存原文，谜底甲\"}";
    private final String digest = CanonicalDigest.sha256Hex(document);
    private long grant;

    @BeforeEach void setup() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:public_review_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        database = source.getConnection();
        sql = new JdbcTemplate(source);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioPublisherMapper.xml"),
                new ClassPathResource("mapper/business/StudioPublicReviewMapper.xml"));
        var session = new SqlSessionTemplate(factory.getObject());
        var accounts = session.getMapper(StudioPublisherMapper.class);
        publisher = new StudioPublisherService(accounts);
        service = new StudioPublicReviewService(session.getMapper(StudioPublicReviewMapper.class), publisher, accounts, origins);
        sql.execute("create table ums_member(id bigint primary key, status int, del_flag int, phone varchar(20))");
        sql.execute("create table sys_user(user_id bigint primary key, status char(1), del_flag char(1), phonenumber varchar(20))");
        sql.execute("create table official_event_operator_authorization(active_sys_user_id bigint, member_id bigint, status varchar(12))");
        sql.execute("create table ums_member_identity(id bigint primary key, member_id bigint unique, source varchar(24),"
                + " consent_time timestamp, update_time timestamp, id_card_hash char(64))");
        sql.execute("create table consent_record(id bigint primary key, member_id bigint, doc_type varchar(32),"
                + " doc_version varchar(32), scene varchar(32), event_type varchar(16))");
        sql.execute("""
                create table studio_publisher_grant(
                    id bigint auto_increment primary key, member_id bigint, identity_id bigint,
                    identity_changed_at timestamp, consent_id bigint, terms_version varchar(32), status varchar(16),
                    reason varchar(200) default '', applied_at timestamp(3), expires_at timestamp(3))
                """);
        sql.execute("""
                create table studio_publisher_audit(
                    id bigint auto_increment primary key, grant_id bigint, actor_type varchar(12), actor_id bigint,
                    request_id char(36), intent_hash char(64), operation varchar(16), result_status varchar(16),
                    reason varchar(200), created_at timestamp(3), unique(actor_type,actor_id,request_id))
                """);
        sql.execute("create table studio_submission(submission_id char(36) primary key, owner_id bigint,"
                + " version int, digest char(64), document text, status varchar(16), reviewer_id bigint, listed_at timestamp)");
        sql.execute("""
                create table studio_public_review(
                    id bigint auto_increment primary key, owner_id bigint, submission_id char(36), digest char(64),
                    grant_id bigint, materials_authorized tinyint, privacy_authorized tinyint, terms_version varchar(32),
                    status varchar(16), reason varchar(200) default '', applied_at timestamp(3))
                """);
        sql.execute("""
                create table studio_public_review_audit(
                    id bigint auto_increment primary key, review_id bigint, actor_type varchar(12), actor_id bigint,
                    request_id char(36), intent_hash char(64), operation varchar(16), result_status varchar(16),
                    reason varchar(200), created_at timestamp(3), unique(actor_type,actor_id,request_id))
                """);
        String prefix = "13" + "0".repeat(8);
        sql.update("insert into sys_user values(84,'0','0',?)", prefix+"4");
        sql.update("insert into ums_member values(11,1,0,?),(12,1,0,?),(13,1,0,?)", prefix+"1", prefix+"2", prefix+"3");
        sql.update("insert into sys_user values(81,'0','0',?),(82,'0','0',?),(83,'0','0','')", prefix+"3", "+86"+prefix+"1");
        sql.update("insert into ums_member_identity values(101,11,'topic_publish',CURRENT_TIMESTAMP,null,?)", "a".repeat(64));
        sql.update("insert into consent_record values(51,11,'publisher_identity','v1','topic_publish','AGREE')");
        sql.update("insert into studio_submission values(?,11,7,?,?,'APPROVED',81,null)",
                submission.toString(), digest, document);
        grant = approvePublisher(0);
    }

    private long approvePublisher(long previous) {
        var application = write(() -> publisher.apply(OWNER,
                new StudioPublisherService.Apply(UUID.randomUUID(), true, previous)));
        write(() -> publisher.decide(REVIEWER, new StudioPublisherService.Decision(
                application.grantId(), "ACTIVE", "已核验个人申请", UUID.randomUUID())));
        return application.grantId();
    }

    @AfterEach void close() throws Exception {
        if (database != null) database.close();
    }

    private <T> T write(Supplier<T> work) { return tx.execute(s -> work.get()); }

    private static void denied(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }

    private Apply apply(long previous) {
        return new Apply(submission, digest, grant, previous, true, true, UUID.randomUUID());
    }

    private Decision approve(long reviewId) {
        return new Decision(reviewId, digest, grant, "APPROVED", "已复核原稿与公开授权", UUID.randomUUID());
    }

    @Test void independentOptInAndReviewAreRequiredAndNeverMutateRehearsalOrListing() {
        assertNull(service.approvedId(OWNER, submission, digest, grant));
        assertEquals("NONE", service.status(OWNER, submission).status());
        denied(404, () -> service.status(OTHER, submission));
        denied(403, () -> write(() -> service.apply(OTHER, apply(0))));
        for (boolean materials : new boolean[]{true, false}) {
            var missing = new Apply(submission, digest, grant, 0L, materials, !materials, UUID.randomUUID());
            denied(400, () -> write(() -> service.apply(OWNER, missing)));
        }
        Apply input = apply(0);
        var pending = write(() -> service.apply(OWNER, input));
        assertEquals(pending, write(() -> service.apply(OWNER, input)));
        long id = pending.reviewId();
        assertEquals("PENDING", pending.status());
        assertNull(service.approvedId(OWNER, submission, digest, grant));
        denied(409, () -> write(() -> service.apply(OWNER, apply(0))));
        assertEquals(id, service.queue(REVIEWER, null, "PENDING").items().getFirst().reviewId());
        assertTrue(service.queue(82L, null, "PENDING").items().isEmpty());
        denied(403, () -> write(() -> service.detail(82L, id)));
        denied(403, () -> write(() -> service.decide(82L, approve(id))));
        var credit = new StudioAdaptationService.Credit(UUID.randomUUID(), 2, 1);
        org.mockito.Mockito.when(origins.requireSubmission(OWNER, submission)).thenReturn(credit);
        var detail = write(() -> service.detail(REVIEWER, id));
        assertEquals(document, detail.document());
        assertEquals(credit, detail.source());
        var fields = new ObjectMapper().valueToTree(detail);
        assertFalse(fields.has("owner") || fields.has("projectId") || fields.has("memberId"));
        assertEquals(3, fields.path("source").size());
        assertFalse(new ObjectMapper().valueToTree(pending).has("document"));
        var stale = new Decision(id, "0".repeat(64), grant, "APPROVED", "重新核对", UUID.randomUUID());
        denied(409, () -> write(() -> service.decide(REVIEWER, stale)));
        var decision = approve(id);
        var approved = write(() -> service.decide(REVIEWER, decision));
        assertEquals(approved, write(() -> service.decide(REVIEWER, decision)));
        assertEquals(id, service.approvedId(OWNER, submission, digest, grant));
        assertEquals(id, write(() -> service.requireApprovedForUpdate(OWNER, submission, digest, grant)).longValue());
        assertNull(service.approvedId(OTHER, submission, digest, grant));
        assertNull(service.approvedId(OWNER, submission, digest, grant + 1));
        assertNull(service.approvedId(OWNER, submission, "0".repeat(64), grant));
        var old = new Withdraw(submission, id, "PENDING", UUID.randomUUID());
        denied(409, () -> write(() -> service.withdraw(OWNER, old)));
        var revoke = new Revoke(id, digest, grant, "授权范围改变", UUID.randomUUID());
        var revoked = write(() -> service.revoke(REVIEWER, revoke));
        assertEquals(revoked, write(() -> service.revoke(REVIEWER, revoke)));
        assertNull(service.approvedId(OWNER, submission, digest, grant));
        assertEquals(List.of("APPLY","DECIDE","REVOKE"),
                service.audit(REVIEWER, id).stream().map(StudioPublicReviewMapper.Event::operation).toList());
        assertEquals(1L, sql.queryForObject("select count(*) from studio_submission where reviewer_id=81"
                + " and status='APPROVED' and listed_at is null", Long.class));
        long newer = write(() -> service.apply(OWNER, apply(id))).reviewId();
        assertTrue(newer > id);
        assertEquals(id, service.status(OWNER, submission).appealOf());
        assertTrue(service.queue(REVIEWER, null, "PENDING").items().isEmpty());
        denied(403, () -> write(() -> service.detail(REVIEWER, newer)));
        denied(403, () -> write(() -> service.decide(REVIEWER, approve(newer))));
        assertEquals(newer, service.queue(84L, null, "PENDING").items().getFirst().reviewId());
        var appeal = write(() -> service.detail(84L, newer));
        assertEquals(id, appeal.appealOf());
        assertEquals(revoke.reason(), appeal.priorReason());
        assertEquals("APPEAL", service.audit(84L, newer).getFirst().operation());
        write(() -> service.decide(84L, approve(newer)));
        assertEquals(newer, service.approvedId(OWNER, submission, digest, grant));
        var cancel = new Withdraw(submission, newer, "APPROVED", UUID.randomUUID());
        assertEquals("REVOKED", write(() -> service.withdraw(OWNER, cancel)).status());
        assertNull(service.approvedId(OWNER, submission, digest, grant));
        var voluntary = write(() -> service.apply(OWNER, apply(newer)));
        assertNull(voluntary.appealOf());
        assertNull(write(() -> service.detail(84L, voluntary.reviewId())).priorReason());
    }

    @Test void withdrawingAPendingAppealCannotRestoreTheOriginalReviewersAuthority() {
        long id = write(() -> service.apply(OWNER, apply(0))).reviewId();
        var negative = new Decision(id, digest, grant, "REJECTED", "需核对授权范围", UUID.randomUUID());
        write(() -> service.decide(REVIEWER, negative));
        var retry = apply(id);
        var first = write(() -> service.apply(OWNER, retry));
        assertEquals(first, write(() -> service.apply(OWNER, retry)));
        assertEquals(id, first.appealOf());
        var cancel = new Withdraw(submission, first.reviewId(), "PENDING", UUID.randomUUID());
        assertEquals(id, write(() -> service.withdraw(OWNER, cancel)).appealOf());
        var second = write(() -> service.apply(OWNER, apply(first.reviewId())));
        assertTrue(second.reviewId() > first.reviewId());
        assertEquals(id, second.appealOf());
        assertTrue(service.queue(REVIEWER, null, "PENDING").items().isEmpty());
        denied(403, () -> write(() -> service.decide(REVIEWER, approve(second.reviewId()))));
        var other = write(() -> service.detail(84L, second.reviewId()));
        assertEquals(negative.reason(), other.priorReason());
        var refusal = new Decision(second.reviewId(), digest, grant, "REJECTED", "复核不予通过", UUID.randomUUID());
        write(() -> service.decide(84L, refusal));
        var next = write(() -> service.apply(OWNER, apply(second.reviewId())));
        assertEquals(second.reviewId(), next.appealOf());
        denied(403, () -> write(() -> service.detail(84L, next.reviewId())));
        assertEquals(refusal.reason(), write(() -> service.detail(REVIEWER, next.reviewId())).priorReason());
    }

    @Test void pendingRehearsalTamperedDocumentAndRenewedGrantCannotInheritApproval() {
        sql.update("update studio_submission set status='PENDING'");
        denied(404, () -> write(() -> service.apply(OWNER, apply(0))));
        sql.update("update studio_submission set status='APPROVED'");
        long id = write(() -> service.apply(OWNER, apply(0))).reviewId();
        sql.update("update studio_submission set document=?", document + " ");
        denied(409, () -> write(() -> service.decide(REVIEWER, approve(id))));
        sql.update("update studio_submission set document=?", document);
        write(() -> service.decide(REVIEWER, approve(id)));
        sql.update("update studio_submission set document=?", document + " ");
        assertNull(service.approvedId(OWNER, submission, digest, grant));
        sql.update("update studio_submission set document=?", document);
        write(() -> publisher.revoke(REVIEWER, new StudioPublisherService.Revoke(grant, "资格中止", UUID.randomUUID())));
        assertEquals("INVALIDATED", service.status(OWNER, submission).status());
        grant = approvePublisher(grant);
        assertNull(service.approvedId(OWNER, submission, digest, grant));
        long next = write(() -> service.apply(OWNER, apply(id))).reviewId();
        assertTrue(next > id);
        var refusal = new Decision(next, digest, grant, "REJECTED", "需要补充素材授权", UUID.randomUUID());
        assertEquals("REJECTED", write(() -> service.decide(REVIEWER, refusal)).status());
        assertEquals(refusal.reason(), service.status(OWNER, submission).reason());
    }

    @Test void withdrawalAndApprovalCannotBothCommit() throws Exception {
        long id = write(() -> service.apply(OWNER, apply(0))).reviewId();
        var ready = new CyclicBarrier(2);
        java.util.concurrent.Callable<Integer> approve = () -> {
            ready.await(5, TimeUnit.SECONDS);
            try {
                write(() -> service.decide(REVIEWER, approve(id)));
                return 200;
            } catch (ServiceException e) { return e.getCode(); }
        };
        java.util.concurrent.Callable<Integer> withdraw = () -> {
            ready.await(5, TimeUnit.SECONDS);
            try {
                write(() -> service.withdraw(OWNER, new Withdraw(submission, id, "PENDING", UUID.randomUUID())));
                return 200;
            } catch (ServiceException e) { return e.getCode(); }
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var left = pool.submit(approve);
            var right = pool.submit(withdraw);
            assertEquals(List.of(200, 409), java.util.stream.Stream.of(
                    left.get(10, TimeUnit.SECONDS), right.get(10, TimeUnit.SECONDS)).sorted().toList());
        }
        assertEquals(2, service.audit(REVIEWER, id).size());
    }

    @Test void guestCannotReadStatusAndOnlyAuthorizedStaffCanReadAnswers() throws Exception {
        var guest = new ApiStudioPublicReviewController(service) {
            @Override public Long getAppUserId() { return null; }
        };
        var response = new MockHttpServletResponse();
        assertEquals(401, guest.status(submission, response).get("code"));
        assertEquals(401, guest.apply(null, response).get("code"));
        assertEquals(401, guest.withdraw(null, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        var admin = StudioPublicReviewAdminController.class;
        var auth = admin.getMethod("decide", Decision.class, HttpServletResponse.class)
                .getAnnotation(PreAuthorize.class).value();
        assertTrue(auth.contains("LoginUser") && auth.contains("business:audit:review") && auth.contains("business:audit:list"));
        assertTrue(admin.getMethod("detail", long.class, HttpServletResponse.class)
                .getAnnotation(PreAuthorize.class).value().contains("business:audit:list"));
        for (var type : List.of(StudioPublicReviewService.class, ApiStudioPublicReviewController.class, admin)) {
            assertEquals("studio-test & !prod & !production", type.getAnnotation(Profile.class).value()[0]);
            assertEquals("chengyin.studio.preview-enabled", type.getAnnotation(ConditionalOnProperty.class).name()[0]);
        }
    }
}
