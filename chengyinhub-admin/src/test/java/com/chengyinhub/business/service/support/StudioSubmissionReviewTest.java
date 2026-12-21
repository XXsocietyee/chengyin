package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService.Decision;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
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

class StudioSubmissionReviewTest {
    private static final String DOCUMENT = "{ \"title\":\"车站\", \"privateAnswer\":\"旅人\" }\n";
    private static final String DIGEST = CanonicalDigest.sha256Hex(DOCUMENT);
    private SqlSession session;
    private StudioSubmissionMapper author;
    private StudioSubmissionReviewMapper reviews;
    private final StudioAdaptationOrigin origins = org.mockito.Mockito.mock(StudioAdaptationOrigin.class);
    private StudioSubmissionReviewService service;

    @BeforeEach void setUp() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:review_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var config = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        config.setLocalCacheScope(LocalCacheScope.STATEMENT);
        for (Class<?> type : new Class<?>[]{StudioSubmissionMapper.class, StudioSubmissionReviewMapper.class}) {
            config.addMapper(type);
            String resource = "mapper/business/" + type.getSimpleName() + ".xml";
            try (var in = Resources.getResourceAsStream(resource)) {
                new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
            }
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        try (var sql = session.getConnection().createStatement()) {
            sql.execute("""
                    create table studio_submission (
                        id bigint auto_increment primary key, submission_id char(36) unique, owner_id bigint,
                        vault_id char(36), project_id char(36), version int, document text, digest char(64),
                        status varchar(16), feedback varchar(1000), submit_request_id char(36),
                        withdraw_request_id char(36), reviewer_id bigint, review_request_id char(36),
                        submitted_at timestamp(3), updated_at timestamp(3), reviewed_at timestamp(3),
                        unique (reviewer_id, review_request_id))
                    """);
        }
        author = session.getMapper(StudioSubmissionMapper.class);
        reviews = session.getMapper(StudioSubmissionReviewMapper.class);
        service = new StudioSubmissionReviewService(reviews, origins);
    }

    @AfterEach void close() {
        if (session != null) session.close();
    }

    private static String id() { return UUID.randomUUID().toString(); }

    private String submit(long owner) {
        String key = id();
        assertEquals(1, author.insert(owner, key, id(), id(), 1, DOCUMENT, DIGEST, id()));
        return key;
    }

    private static void error(int code, Runnable action) {
        var failure = assertThrows(ServiceException.class, action::run);
        assertEquals(Integer.valueOf(code), failure.getCode());
    }

    @Test void queueIsBoundedPendingOnlyAndHasNoContentOrIdentity() throws Exception {
        String oldest = submit(7);
        for (int i = 1; i <= 20; i++) submit(7);
        String withdrawn = submit(7);
        assertEquals(1, author.withdraw(7, withdrawn, id()));
        var page = service.queue(9L, null);
        assertEquals(20, page.items().size());
        assertNotNull(page.nextBeforeId());
        var last = service.queue(9L, Long.valueOf(page.nextBeforeId()));
        assertEquals(1, last.items().size());
        assertEquals(oldest, last.items().getFirst().submissionId());
        assertNull(last.nextBeforeId());
        var fields = StudioSubmissionReviewMapper.Entry.class.getRecordComponents();
        assertEquals(java.util.List.of("id", "submissionId", "version", "submittedAt"),
                java.util.Arrays.stream(fields).map(java.lang.reflect.RecordComponent::getName).toList());
        var credit = new StudioAdaptationService.Credit(UUID.randomUUID(), 2, 1);
        org.mockito.Mockito.when(origins.requireSubmission(7, UUID.fromString(oldest))).thenReturn(credit);
        var detail = service.detail(9L, oldest);
        assertEquals(DOCUMENT, detail.document());
        assertEquals(credit, detail.source());
        var fieldsOnWire = new ObjectMapper().findAndRegisterModules().valueToTree(detail);
        assertFalse(fieldsOnWire.has("owner") || fieldsOnWire.has("projectId") || fieldsOnWire.has("memberId"));
        assertEquals(3, fieldsOnWire.path("source").size());
        error(404, () -> service.detail(9L, withdrawn));
        error(401, () -> service.queue(null, null));
        error(400, () -> service.queue(9L, -1L));
        error(400, () -> service.detail(9L, "1-2-3-4-5"));
    }

    @Test void rejectionReadbackExactRetryAndTerminalRaceUseBothActualMappers() throws Exception {
        String submission = submit(7);
        var command = new Decision(submission, DIGEST, id(), "REJECTED", "请补充室内线路");
        var receipt = service.decide(9L, command);
        assertEquals(receipt, service.decide(9L, command));
        assertEquals("REJECTED", author.byId(7, submission).status());
        assertEquals(receipt.feedback(), author.byId(7, submission).feedback());
        assertNull(author.byId(8, submission));
        assertFalse(new ObjectMapper().writeValueAsString(receipt).contains("privateAnswer"));
        assertEquals(0, author.withdraw(7, submission, id()));
        assertTrue(service.queue(9L, null).items().isEmpty());
        error(404, () -> service.detail(9L, submission));
        error(409, () -> service.decide(10L, command));
        error(409, () -> service.decide(9L, new Decision(submission, DIGEST, command.requestId(), "REJECTED", "不同理由")));
        String next = submit(7);
        error(409, () -> service.decide(9L, new Decision(next, DIGEST, command.requestId(), "APPROVED", null)));
        assertEquals("PENDING", author.byId(7, next).status());
        assertEquals(0, reviews.decide(10, id(), submission, DIGEST, "APPROVED", null));
    }

    @Test void approvalRecordsOnlyTheDecisionAndPreservesBytes() throws Exception {
        // 后台 sys_user 与作者会员编号属于不同的身份域。
        String submission = submit(9);
        assertEquals(DOCUMENT, service.detail(9L, submission).document());
        var command = new Decision(submission, DIGEST, id(), "APPROVED", null);
        assertEquals("APPROVED", service.decide(9L, command).status());
        assertEquals("APPROVED", service.decide(9L, command).status());
        assertNull(author.byId(9, submission).feedback());
        try (var sql = session.getConnection().createStatement();
             var rows = sql.executeQuery("select document, reviewer_id, reviewed_at from studio_submission")) {
            assertTrue(rows.next());
            assertEquals(DOCUMENT, rows.getString(1));
            assertEquals(9L, rows.getLong(2));
            assertNotNull(rows.getTimestamp(3));
            assertFalse(rows.next());
        }
    }

    @Test void withdrawnMismatchOrDamagedDocumentCannotBeApproved() throws Exception {
        String submission = submit(7);
        var command = new Decision(submission, DIGEST, id(), "APPROVED", null);
        assertEquals(0, reviews.decide(9, id(), submission, "0".repeat(64), "APPROVED", null));
        error(409, () -> service.decide(9L, new Decision(submission, "0".repeat(64), id(), "APPROVED", null)));
        try (var sql = session.getConnection().createStatement()) {
            sql.executeUpdate("update studio_submission set document='changed'");
        }
        error(409, () -> service.detail(9L, submission));
        error(409, () -> service.decide(9L, command));
        assertEquals(1, author.withdraw(7, submission, id()));
        error(409, () -> service.decide(9L, command));
        assertEquals(0, reviews.decide(9, id(), submission, DIGEST, "APPROVED", null));
        assertEquals("WITHDRAWN", author.byId(7, submission).status());
    }

    @Test void rejectsBadCommandsBeforeAnyTransition() {
        String submission = submit(7);
        assertEquals(0, reviews.decide(9, id(), submission, DIGEST, "WITHDRAWN", null));
        error(400, () -> service.decide(9L, new Decision(submission, DIGEST, id(), "PUBLISHED", "拒绝发布")));
        error(400, () -> service.decide(9L, new Decision(submission, DIGEST, id(), "REJECTED", "  ")));
        error(400, () -> service.decide(9L, new Decision(submission, DIGEST, id(), "REJECTED", "字".repeat(1001))));
        error(400, () -> service.decide(9L, new Decision(submission, DIGEST, "invalid", "APPROVED", null)));
        assertEquals("PENDING", author.byId(7, submission).status());
    }
}
