package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.StudioReviewAppealMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService.Decision;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService.NoteInput;
import com.chengyinhub.common.exception.ServiceException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Disposable MySQL 8 schema built from the real migrations. Covers code guessing, the race for the last
 * tester place, a withdrawal racing a join, notes with emoji and out-of-range marks, and the appeal rules.
 */
class StudioInviteReviewMySqlIT {
    private static final long AUTHOR = 11, RETURNER = 21, OTHER_REVIEWER = 22;
    private static JdbcTemplate sql;
    private static TransactionTemplate tx;
    private static SqlSessionTemplate session;
    private static final MutableClock CLOCK = new MutableClock();
    private static final MemoryAttempts ATTEMPTS = new MemoryAttempts();
    private static final IImService CHANNELS = mock(IImService.class);
    private static StudioTesterInviteService invites;
    private static StudioSubmissionReviewService judge;
    private static StudioReviewAppealService appeals;
    private static String document;

    @BeforeAll static void schema() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host));
        var db = new DriverManagerDataSource(MybatisItDatabase.url("studio_invite_review"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = db.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_submission.sql",
                    "sql/migration_studio_tester_invite.sql", "sql/migration_studio_review_note.sql",
                    "sql/migration_studio_review_appeal.sql");
            // Repeatable: running the new files again as written (no DROP) is a no-op.
            for (String file : List.of("sql/migration_studio_tester_invite.sql",
                    "sql/migration_studio_review_note.sql", "sql/migration_studio_review_appeal.sql")) {
                String text = java.nio.file.Files.readString(java.nio.file.Path.of(file))
                        .lines().filter(line -> !line.strip().startsWith("--")).collect(java.util.stream.Collectors.joining("\n"));
                try (var statement = connection.createStatement()) {
                    for (String part : text.split(";")) if (!part.isBlank()) statement.execute(part);
                }
            }
        }
        sql = new JdbcTemplate(db);
        sql.execute("CREATE TABLE ums_member(id BIGINT PRIMARY KEY, status INT, del_flag INT, nickname VARCHAR(64), avatar VARCHAR(255))");
        for (long id = 11; id < 400; id++) sql.update("INSERT INTO ums_member VALUES (?,1,0,?,NULL)", id, "会员" + id);
        sql.update("UPDATE ums_member SET status=0 WHERE id=399");
        // Same columns and key as migration_im.sql. Both routes read blocks from this table.
        sql.execute("CREATE TABLE im_block(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, member_id BIGINT NOT NULL,"
                + " blocked_member_id BIGINT NOT NULL, create_time DATETIME NULL, UNIQUE KEY uk_block(member_id, blocked_member_id))");
        // join asks IImService; answer it from the same rows, as ImBlockMapper.existsBetween does.
        when(CHANNELS.isBlockedBetween(anyLong(), anyLong())).thenAnswer(call -> sql.queryForObject(
                "SELECT COUNT(*) FROM im_block WHERE (member_id=? AND blocked_member_id=?) OR (member_id=? AND blocked_member_id=?)",
                Integer.class, call.getArgument(0), call.getArgument(1), call.getArgument(1), call.getArgument(0)) > 0);
        tx = new TransactionTemplate(new DataSourceTransactionManager(db));
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(db);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioSubmissionMapper.xml"),
                new ClassPathResource("mapper/business/StudioSubmissionReviewMapper.xml"),
                new ClassPathResource("mapper/business/StudioTesterInviteMapper.xml"),
                new ClassPathResource("mapper/business/StudioReviewAppealMapper.xml"));
        session = new SqlSessionTemplate(factory.getObject());
        invites = new StudioTesterInviteService(session.getMapper(StudioTesterInviteMapper.class), ATTEMPTS, CHANNELS, CLOCK);
        judge = new StudioSubmissionReviewService(session.getMapper(StudioSubmissionReviewMapper.class),
                mock(StudioAdaptationOrigin.class));
        appeals = new StudioReviewAppealService(session.getMapper(StudioReviewAppealMapper.class),
                session.getMapper(StudioSubmissionReviewMapper.class));
        document = StudioReviewNotesAppealTest.DOCUMENT;
    }

    private static <T> T inTx(Supplier<T> work) { return tx.execute(status -> work.get()); }

    private static UUID submission(int version) {
        UUID id = UUID.randomUUID();
        assertEquals(1, session.getMapper(StudioSubmissionMapper.class).insert(AUTHOR, id.toString(),
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), version, document,
                CanonicalDigest.sha256Hex(document), UUID.randomUUID().toString()));
        return id;
    }

    private static UUID submission(String vault, String project, int version, String text) {
        UUID id = UUID.randomUUID();
        assertEquals(1, session.getMapper(StudioSubmissionMapper.class).insert(AUTHOR, id.toString(), vault, project,
                version, text, CanonicalDigest.sha256Hex(text), UUID.randomUUID().toString()));
        return id;
    }

    private static void block(long who, long whom) {
        sql.update("INSERT INTO im_block(member_id, blocked_member_id, create_time) VALUES (?,?,NOW())", who, whom);
    }

    /** Every table preview could touch, as MySQL checksums. Equal before and after means nothing was written. */
    private static List<Map<String, Object>> tables() {
        return sql.queryForList("CHECKSUM TABLE studio_tester, studio_tester_invite, studio_tester_invite_request,"
                + " studio_submission, ums_member, im_block");
    }

    private static List<String> names(List<StudioTesterInviteService.Person> people) {
        return people.stream().map(StudioTesterInviteService.Person::nickname).toList();
    }

    private static String invite(UUID version) {
        return inTx(() -> invites.create(AUTHOR, version, UUID.randomUUID(), null)).code();
    }

    private static ServiceException refused(Callable<?> call) {
        try {
            call.call();
        } catch (ServiceException expected) {
            return expected;
        } catch (Exception other) {
            throw new AssertionError(other);
        }
        throw new AssertionError("expected a refusal");
    }

    private static String wrongCode(String right) {
        String code;
        do code = StudioTesterInviteService.code(); while (code.equals(right));
        return code;
    }

    @Test void guessingIsLimitedPerPersonAndPerAddressWithOneAnswer() {
        UUID version = submission(1);
        String code = invite(version);
        for (int i = 0; i < StudioTesterAttempts.MEMBER_LIMIT; i++) {
            String guess = wrongCode(code);
            var e = refused(() -> inTx(() -> invites.join(50L, guess, "203.0.113.1")));
            assertEquals(404, e.getCode());
            assertEquals("邀请码无效或已失效", e.getMessage());
        }
        assertEquals(429, refused(() -> inTx(() -> invites.join(50L, code, "203.0.113.2"))).getCode(),
                "the person is locked out even with the right code from another address");
        // Four people share one address: 20 failures lock the address for everyone else.
        for (long member = 51; member <= 54; member++) {
            for (int i = 0; i < StudioTesterAttempts.MEMBER_LIMIT; i++) {
                long who = member;
                String guess = wrongCode(code);
                assertEquals(404, refused(() -> inTx(() -> invites.join(who, guess, "203.0.113.9"))).getCode());
            }
        }
        assertEquals(429, refused(() -> inTx(() -> invites.join(55L, code, "203.0.113.9"))).getCode());
        assertEquals(version, inTx(() -> invites.join(55L, code.toLowerCase(), "203.0.113.10")).submissionId());
        assertEquals(0, sql.queryForObject("SELECT COUNT(*) FROM studio_tester WHERE member_id BETWEEN 50 AND 54", Integer.class));
    }

    @Test void expiredWithdrawnAndBlockedLookLikeAWrongCode() {
        UUID version = submission(1);
        String code = invite(version);
        when(CHANNELS.isBlockedBetween(60L, AUTHOR)).thenReturn(true);
        var blocked = refused(() -> inTx(() -> invites.join(60L, code, "a60")));
        var wrong = refused(() -> inTx(() -> invites.join(61L, wrongCode(code), "a61")));
        assertEquals(wrong.getCode(), blocked.getCode());
        assertEquals(wrong.getMessage(), blocked.getMessage());
        long joinedAt = inTx(() -> invites.join(62L, code, "a62")).joinedAt();
        assertEquals(joinedAt, inTx(() -> invites.join(62L, code, "a62")).joinedAt(), "joining twice changes nothing");
        assertEquals(1, sql.queryForObject("SELECT COUNT(*) FROM studio_tester WHERE submission_id=?", Integer.class, version.toString()));

        var self = refused(() -> inTx(() -> invites.join(AUTHOR, code, "a11")));
        assertEquals("不能加入自己作品的试玩", self.getMessage());
        assertEquals(0, session.getMapper(StudioTesterInviteMapper.class).join(version.toString(), AUTHOR, new java.util.Date()),
                "the SQL refuses the author as a tester even when the service is bypassed");

        CLOCK.advance(Duration.ofDays(8));
        try {
            var expired = refused(() -> inTx(() -> invites.join(63L, code, "a63")));
            assertEquals(wrong.getMessage(), expired.getMessage());
            var status = invites.status(AUTHOR, version);
            assertEquals("EXPIRED", status.state());
            assertNull(status.code());
            assertEquals(1, status.testerCount(), "people who joined stay after expiry");
            // Renewing an expired invite issues a new code. The old one stays dead.
            var renewed = inTx(() -> invites.renew(AUTHOR, version, UUID.randomUUID(), 2));
            assertEquals("LIVE", renewed.state());
            assertNotEquals(code, renewed.code());
            assertEquals(404, refused(() -> inTx(() -> invites.join(64L, code, "a64"))).getCode());
            UUID withdraw = UUID.randomUUID();
            assertEquals("WITHDRAWN", inTx(() -> invites.withdraw(AUTHOR, version, withdraw)).state());
            var withdrawn = refused(() -> inTx(() -> invites.join(65L, renewed.code(), "a65")));
            assertEquals(wrong.getMessage(), withdrawn.getMessage());
            assertEquals(List.of("会员62"), invites.status(AUTHOR, version).testers().stream()
                    .map(StudioTesterInviteService.TesterView::nickname).toList());
            // A delayed retry of the withdrawal cannot withdraw a later renewal.
            var again = inTx(() -> invites.renew(AUTHOR, version, UUID.randomUUID(), 1));
            assertEquals("LIVE", inTx(() -> invites.withdraw(AUTHOR, version, withdraw)).state());
            assertEquals(again.code(), invites.status(AUTHOR, version).code());
            // Renewing a live invite keeps the code.
            assertEquals(again.code(), inTx(() -> invites.renew(AUTHOR, version, UUID.randomUUID(), 5)).code());
        } finally {
            CLOCK.reset();
        }
        assertEquals(404, refused(() -> invites.status(70L, version)).getCode(), "only the author reads the roster");
    }

    @Test void twoPeopleRaceForTheLastPlace() throws Exception {
        UUID version = submission(1);
        String code = invite(version);
        for (long member = 100; member < 100 + StudioTesterInviteService.MAX_TESTERS - 1; member++) {
            long who = member;
            inTx(() -> invites.join(who, code, "r" + who));
        }
        var results = race(() -> inTx(() -> invites.join(300L, code, "r300")),
                () -> inTx(() -> invites.join(301L, code, "r301")));
        assertEquals(1, results.stream().filter(r -> r instanceof StudioTesterInviteService.Joined).count(), results.toString());
        var full = (ServiceException) results.stream().filter(r -> r instanceof ServiceException).findFirst().orElseThrow();
        assertEquals("试玩名额已满", full.getMessage());
        assertEquals(StudioTesterInviteService.MAX_TESTERS,
                sql.queryForObject("SELECT COUNT(*) FROM studio_tester WHERE submission_id=?", Integer.class, version.toString()));
    }

    @Test void aWithdrawalRacingAJoinLeavesOneConsistentOutcome() throws Exception {
        int joinedFirst = 0, withdrawnFirst = 0;
        for (int round = 0; round < 12; round++) {
            UUID version = submission(1);
            String code = invite(version);
            long tester = 310 + round;
            var results = race(() -> inTx(() -> invites.withdraw(AUTHOR, version, UUID.randomUUID())),
                    () -> inTx(() -> invites.join(tester, code, "w" + tester)));
            assertEquals("WITHDRAWN", ((StudioTesterInviteService.InviteView) results.get(0)).state());
            int rows = sql.queryForObject("SELECT COUNT(*) FROM studio_tester WHERE submission_id=?", Integer.class, version.toString());
            if (results.get(1) instanceof StudioTesterInviteService.Joined) {
                assertEquals(1, rows, "a join that answered success is kept after the withdrawal");
                joinedFirst++;
            } else {
                assertEquals("邀请码无效或已失效", ((ServiceException) results.get(1)).getMessage());
                assertEquals(0, rows);
                withdrawnFirst++;
            }
            assertEquals(rows, invites.status(AUTHOR, version).testerCount());
            assertNull(sql.queryForObject("SELECT live_code FROM studio_tester_invite WHERE submission_id=?", String.class, version.toString()));
        }
        assertEquals(12, joinedFirst + withdrawnFirst);
    }

    @Test void notesWithEmojiRoundTripAndOutOfRangeMarksStoreNothing() {
        UUID version = submission(1);
        String id = version.toString(), digest = CanonicalDigest.sha256Hex(document);
        String scene = "f57944c7-2846-5543-9f6b-1a1572b724a6";
        var outside = refused(() -> inTx(() -> judge.decide(RETURNER, new Decision(id, digest, UUID.randomUUID().toString(),
                "REJECTED", "请修改", List.of(new NoteInput(scene, "prompt", 6, 2, "越界"))))));
        assertEquals("批注范围超出该段原文", outside.getMessage());
        assertEquals("PENDING", sql.queryForObject("SELECT status FROM studio_submission WHERE submission_id=?", String.class, id));
        assertEquals(0, sql.queryForObject("SELECT COUNT(*) FROM studio_review_note WHERE submission_id=?", Integer.class, id));

        String request = UUID.randomUUID().toString();
        var notes = List.of(new NoteInput(scene, "prompt", 1, 2, "表情😀后面这句要改"));
        inTx(() -> judge.decide(RETURNER, new Decision(id, digest, request, "REJECTED", "请修改", notes)));
        inTx(() -> judge.decide(RETURNER, new Decision(id, digest, request, "REJECTED", "请修改", notes)));
        assertEquals(409, refused(() -> inTx(() -> judge.decide(RETURNER, new Decision(id, digest, request, "REJECTED", "请修改",
                List.of(new NoteInput(scene, "prompt", 0, 1, "别的批注")))))).getCode(), "a retry cannot change the notes");
        var result = appeals.review(AUTHOR, version);
        assertEquals("REJECTED", result.status());
        assertEquals("请修改", result.feedback());
        assertEquals(1, result.notes().size());
        assertEquals("😀B", result.notes().getFirst().quote());
        assertEquals("表情😀后面这句要改", result.notes().getFirst().note());
        assertEquals(404, refused(() -> appeals.review(70L, version)).getCode());
    }

    @Test void appealRulesHoldOnTheRealSchema() throws Exception {
        UUID version = submission(1);
        String id = version.toString(), digest = CanonicalDigest.sha256Hex(document), returned = UUID.randomUUID().toString();
        assertEquals("只有被退回的版本可以申诉", refused(() -> inTx(() -> appeals.submit(AUTHOR,
                new StudioReviewAppealService.Submit(version, UUID.randomUUID(), "x")))).getMessage());
        inTx(() -> judge.decide(RETURNER, new Decision(id, digest, returned, "REJECTED", "请修改")));

        // Two appeals at the same moment: exactly one is stored.
        var results = race(() -> inTx(() -> appeals.submit(AUTHOR, new StudioReviewAppealService.Submit(version, UUID.randomUUID(), "第一份"))),
                () -> inTx(() -> appeals.submit(AUTHOR, new StudioReviewAppealService.Submit(version, UUID.randomUUID(), "第二份"))));
        assertEquals(1, results.stream().filter(r -> r instanceof StudioReviewAppealService.AppealView).count(), results.toString());
        assertEquals("该版本已申诉过", ((ServiceException) results.stream().filter(r -> r instanceof ServiceException)
                .findFirst().orElseThrow()).getMessage());
        assertEquals(1, sql.queryForObject("SELECT COUNT(*) FROM studio_review_appeal WHERE submission_id=?", Integer.class, id));
        var appeal = appeals.review(AUTHOR, version).appeal();
        assertEquals("PENDING", appeal.status());
        assertEquals(1, appeals.queue(OTHER_REVIEWER, null).items().stream()
                .filter(e -> e.appealId().equals(appeal.appealId().toString())).count());

        // The reviewer who returned the version cannot decide, neither through the service nor in SQL.
        var same = refused(() -> inTx(() -> appeals.decide(RETURNER, new StudioReviewAppealService.Decision(
                appeal.appealId().toString(), UUID.randomUUID().toString(), "ACCEPTED", "我自己同意"))));
        assertEquals(403, same.getCode());
        assertEquals(0, session.getMapper(StudioReviewAppealMapper.class).decide(appeal.appealId().toString(), RETURNER,
                UUID.randomUUID().toString(), "ACCEPTED", "绕过服务"));
        assertTrue(appeals.detail(RETURNER, appeal.appealId().toString()).returnedByMe());

        var accepted = inTx(() -> appeals.decide(OTHER_REVIEWER, new StudioReviewAppealService.Decision(
                appeal.appealId().toString(), UUID.randomUUID().toString(), "ACCEPTED", "退回理由不成立")));
        assertEquals("ACCEPTED", accepted.status());
        assertEquals("PENDING", sql.queryForObject("SELECT status FROM studio_submission WHERE submission_id=?", String.class, id),
                "accepted means back in review, not approved");
        assertNull(sql.queryForObject("SELECT listed_at FROM studio_submission WHERE submission_id=?", java.sql.Timestamp.class, id));
        assertEquals("申诉已有结论，无法撤回", refused(() -> inTx(() -> appeals.withdraw(AUTHOR,
                new StudioReviewAppealService.Withdraw(version, UUID.randomUUID())))).getMessage());
        // Neither a stale retry nor a fresh decision by the returning reviewer can return the reopened version again.
        for (String request : List.of(returned, UUID.randomUUID().toString())) {
            for (String status : List.of("REJECTED", "APPROVED")) {
                var refusedAgain = refused(() -> inTx(() -> judge.decide(RETURNER, new Decision(id, digest, request, status,
                        "REJECTED".equals(status) ? "请修改" : null))));
                assertEquals(StudioSubmissionReviewService.REOPENED_BY_ME, refusedAgain.getCode());
                assertEquals("该版本申诉已通过，请由另一位审核员处理", refusedAgain.getMessage());
            }
        }
        var mine = judge.queue(RETURNER, null).items().stream().filter(i -> i.submissionId().equals(id)).findFirst().orElseThrow();
        assertTrue(mine.reopened() && mine.returnedByMe());
        var theirs = judge.queue(OTHER_REVIEWER, null).items().stream().filter(i -> i.submissionId().equals(id)).findFirst().orElseThrow();
        assertTrue(theirs.reopened() && !theirs.returnedByMe());
        assertTrue(judge.detail(RETURNER, id).returnedByMe());
        assertFalse(judge.detail(OTHER_REVIEWER, id).returnedByMe());
        assertEquals("PENDING", sql.queryForObject("SELECT status FROM studio_submission WHERE submission_id=?", String.class, id));
        var review = appeals.review(AUTHOR, version);
        assertTrue(review.notes().isEmpty());
        assertEquals("退回理由不成立", review.appeal().reason());

        // A second return of the same version cannot be appealed again.
        inTx(() -> judge.decide(OTHER_REVIEWER, new Decision(id, digest, UUID.randomUUID().toString(), "REJECTED", "仍需修改")));
        assertEquals("该版本已申诉过", refused(() -> inTx(() -> appeals.submit(AUTHOR,
                new StudioReviewAppealService.Submit(version, UUID.randomUUID(), "再申诉")))).getMessage());

        // A new version does not inherit the old version's appeal.
        UUID next = submission(2);
        assertNull(appeals.review(AUTHOR, next).appeal());
    }

    /** Reopen a returned version through an accepted appeal and return its id. */
    private static String reopened() {
        UUID version = submission(1);
        String id = version.toString(), digest = CanonicalDigest.sha256Hex(document);
        inTx(() -> judge.decide(RETURNER, new Decision(id, digest, UUID.randomUUID().toString(), "REJECTED", "请修改")));
        var appeal = inTx(() -> appeals.submit(AUTHOR, new StudioReviewAppealService.Submit(version, UUID.randomUUID(), "请复核")));
        inTx(() -> appeals.decide(OTHER_REVIEWER, new StudioReviewAppealService.Decision(
                appeal.appealId().toString(), UUID.randomUUID().toString(), "ACCEPTED", "退回理由不成立")));
        return id;
    }

    @Test void twoReviewersAtOnceOnAReopenedVersionOnlyTheOtherOneDecides() throws Exception {
        String digest = CanonicalDigest.sha256Hex(document);
        int otherWon = 0;
        for (int round = 0; round < 10; round++) {
            String id = reopened();
            String status = round % 2 == 0 ? "REJECTED" : "APPROVED";
            String feedback = "REJECTED".equals(status) ? "仍需修改" : null;
            var results = race(
                    () -> inTx(() -> judge.decide(RETURNER, new Decision(id, digest, UUID.randomUUID().toString(), "REJECTED", "再退"))),
                    () -> inTx(() -> judge.decide(OTHER_REVIEWER, new Decision(id, digest, UUID.randomUUID().toString(), status, feedback))));
            var returner = (ServiceException) results.get(0);
            // Either the rule refuses the returner (423), or the other reviewer already decided (409). Never a success.
            assertTrue(returner.getCode() == StudioSubmissionReviewService.REOPENED_BY_ME || returner.getCode() == 409, returner.getMessage());
            assertInstanceOf(StudioSubmissionReviewMapper.Receipt.class, results.get(1), results.toString());
            otherWon++;
            assertEquals(OTHER_REVIEWER, sql.queryForObject("SELECT reviewer_id FROM studio_submission WHERE submission_id=?", Long.class, id));
            assertEquals(status, sql.queryForObject("SELECT status FROM studio_submission WHERE submission_id=?", String.class, id));
        }
        assertEquals(10, otherWon);
    }

    @Test void otherVersionsBehaveAsToday() {
        String digest = CanonicalDigest.sha256Hex(document);
        // A version that was never appealed: the same reviewer may decide it as before.
        UUID fresh = submission(1);
        assertFalse(judge.queue(RETURNER, null).items().stream()
                .filter(i -> i.submissionId().equals(fresh.toString())).findFirst().orElseThrow().reopened());
        assertEquals("REJECTED", inTx(() -> judge.decide(RETURNER, new Decision(fresh.toString(), digest,
                UUID.randomUUID().toString(), "REJECTED", "请修改"))).status());
        // After another reviewer decided the reopened version, the rule no longer applies to it.
        String id = reopened();
        inTx(() -> judge.decide(OTHER_REVIEWER, new Decision(id, digest, UUID.randomUUID().toString(), "REJECTED", "仍需修改")));
        assertNull(session.getMapper(StudioSubmissionReviewMapper.class).reopenedBy(id));
    }

    @Test void withdrawnAppealCountsAsTheOneAppealAndDeclinedKeepsTheReturn() {
        UUID version = submission(1);
        String id = version.toString(), digest = CanonicalDigest.sha256Hex(document);
        inTx(() -> judge.decide(RETURNER, new Decision(id, digest, UUID.randomUUID().toString(), "REJECTED", "请修改")));
        UUID request = UUID.randomUUID();
        var first = inTx(() -> appeals.submit(AUTHOR, new StudioReviewAppealService.Submit(version, request, "请复核")));
        assertEquals(first.appealId(), inTx(() -> appeals.submit(AUTHOR,
                new StudioReviewAppealService.Submit(version, request, "请复核"))).appealId(), "retry is idempotent");
        assertEquals("WITHDRAWN", inTx(() -> appeals.withdraw(AUTHOR, new StudioReviewAppealService.Withdraw(version, UUID.randomUUID()))).status());
        assertEquals(409, refused(() -> inTx(() -> appeals.decide(OTHER_REVIEWER, new StudioReviewAppealService.Decision(
                first.appealId().toString(), UUID.randomUUID().toString(), "ACCEPTED", "迟到")))).getCode());
        assertEquals("该版本已申诉过", refused(() -> inTx(() -> appeals.submit(AUTHOR,
                new StudioReviewAppealService.Submit(version, UUID.randomUUID(), "再来")))).getMessage());

        UUID other = submission(3);
        inTx(() -> judge.decide(RETURNER, new Decision(other.toString(), digest, UUID.randomUUID().toString(), "REJECTED", "请修改")));
        var appeal = inTx(() -> appeals.submit(AUTHOR, new StudioReviewAppealService.Submit(other, UUID.randomUUID(), "请复核")));
        var declined = inTx(() -> appeals.decide(OTHER_REVIEWER, new StudioReviewAppealService.Decision(
                appeal.appealId().toString(), UUID.randomUUID().toString(), "DECLINED", "退回成立")));
        assertEquals("DECLINED", declined.status());
        assertEquals("REJECTED", appeals.review(AUTHOR, other).status());
        assertEquals(404, refused(() -> appeals.review(70L, other)).getCode());
    }

    // ---------- preview ----------

    @Test void previewShowsEachStateFromTheFrozenVersionAndWritesNothing() {
        String vault = UUID.randomUUID().toString(), project = UUID.randomUUID().toString();
        UUID version = submission(vault, project, 1, document);
        String code = invite(version);
        // A newer version of the same project with another title and more chapters. The code still names version 1.
        submission(vault, project, 2, document.replace("\"title\":\"t\"", "\"title\":\"新稿\"")
                .replace("]}}", ",{\"id\":\"" + UUID.randomUUID() + "\",\"game\":\"quiz\",\"route\":\"both\","
                        + "\"prompt\":\"p\",\"items\":\"x\\ny\",\"payoff\":\"p\",\"hint\":\"\",\"clueA\":\"\",\"clueB\":\"\"}]}}"));
        for (long tester = 201; tester <= 205; tester++) {
            long who = tester;
            inTx(() -> invites.join(who, code, "p" + who));
        }
        sql.update("UPDATE ums_member SET status=0 WHERE id=205");
        sql.update("UPDATE ums_member SET avatar='https://img.example/202.png' WHERE id=202");
        block(200, 203);
        block(204, 200);

        var before = tables();
        var open = invites.preview(200L, code.toLowerCase(), "p200");
        assertEquals("OPEN", open.state());
        assertEquals("t", open.title());
        assertEquals(1, open.version());
        assertEquals(2, open.chapterCount());
        assertNull(open.cover());
        assertNull(open.distanceMeters());
        assertNull(open.durationMinutes());
        assertEquals(new StudioTesterInviteService.Person("会员11", null), open.author());
        assertEquals(5, open.testerCount(), "the count is the one join compares with maxTesters");
        assertEquals(StudioTesterInviteService.MAX_TESTERS, open.maxTesters());
        assertEquals(List.of("会员202", "会员201"), names(open.testers()),
                "newest first, without a closed account or anyone blocked in either direction");
        assertEquals("https://img.example/202.png", open.testers().getFirst().avatar());
        long expires = sql.queryForObject("SELECT expires_at FROM studio_tester_invite WHERE submission_id=?",
                java.sql.Timestamp.class, version.toString()).getTime();
        assertEquals(expires, open.expiresAt());

        var joined = invites.preview(201L, code, "p201");
        assertEquals("JOINED", joined.state());
        assertEquals(List.of("会员204", "会员203", "会员202"), names(joined.testers()), "at most three");
        assertEquals("OWN", invites.preview(AUTHOR, code, "p11").state());
        assertEquals(before, tables(), "looking writes no row");
        assertEquals(0, sql.queryForObject("SELECT COUNT(*) FROM studio_tester WHERE member_id=200", Integer.class));
        // The code is not used up: the person who looked can still join with it.
        assertEquals(version, inTx(() -> invites.join(200L, code, "p200")).submissionId());
        assertEquals("JOINED", invites.preview(200L, code, "p200").state());
    }

    @Test void previewSaysFullAtTheSameLimitJoinUses() {
        UUID version = submission(1);
        String code = invite(version);
        for (long member = 140; member < 140 + StudioTesterInviteService.MAX_TESTERS; member++) {
            long who = member;
            inTx(() -> invites.join(who, code, "f" + who));
        }
        var before = tables();
        var full = invites.preview(190L, code, "f190");
        assertEquals("FULL", full.state());
        assertEquals(StudioTesterInviteService.MAX_TESTERS, full.testerCount());
        assertEquals(3, full.testers().size());
        assertEquals(before, tables());
        assertEquals("试玩名额已满", refused(() -> inTx(() -> invites.join(190L, code, "f190"))).getMessage());
        assertEquals("JOINED", invites.preview(140L, code, "f140").state());
    }

    /** Unknown, withdrawn, expired, a withdrawn story and a block either way: one answer, as join gives. */
    @Test void previewRefusalsAreEqualAndMatchJoin() {
        UUID live = submission(1);
        String code = invite(live);
        var wrongJoin = refused(() -> inTx(() -> invites.join(240L, wrongCode(code), "e240")));
        var answers = new java.util.LinkedHashMap<String, ServiceException>();
        var before = tables();
        answers.put("unknown", refused(() -> invites.preview(241L, wrongCode(code), "e241")));

        UUID gone = submission(1);
        String withdrawn = invite(gone);
        inTx(() -> invites.withdraw(AUTHOR, gone, UUID.randomUUID()));
        before = tables();
        answers.put("withdrawn", refused(() -> invites.preview(242L, withdrawn, "e242")));

        UUID deleted = submission(1);
        String orphan = invite(deleted);
        sql.update("UPDATE studio_submission SET status='WITHDRAWN' WHERE submission_id=?", deleted.toString());
        answers.put("story withdrawn", refused(() -> invites.preview(243L, orphan, "e243")));

        block(244, AUTHOR);
        block(AUTHOR, 245);
        before = tables();
        answers.put("caller blocked the author", refused(() -> invites.preview(244L, code, "e244")));
        answers.put("author blocked the caller", refused(() -> invites.preview(245L, code, "e245")));
        assertEquals(wrongJoin.getMessage(), refused(() -> inTx(() -> invites.join(244L, code, "e244b"))).getMessage());
        assertEquals(wrongJoin.getMessage(), refused(() -> inTx(() -> invites.join(245L, code, "e245b"))).getMessage());

        CLOCK.advance(Duration.ofDays(8));
        try {
            answers.put("expired", refused(() -> invites.preview(246L, code, "e246")));
        } finally {
            CLOCK.reset();
        }
        assertEquals(before, tables(), "refused looks write nothing either");
        answers.forEach((why, e) -> {
            assertEquals(wrongJoin.getCode(), e.getCode(), why);
            assertEquals(wrongJoin.getMessage(), e.getMessage(), why);
        });
        assertEquals(6, answers.size());
        assertEquals("OPEN", invites.preview(247L, code, "e247").state(), "the same code is fine for someone else");
    }

    /** Preview and join count into one counter: a mix of both reaches the limit and then both answer 429. */
    @Test void previewAndJoinShareTheWrongTryLimit() {
        UUID version = submission(1);
        String code = invite(version);
        for (int i = 0; i < StudioTesterAttempts.MEMBER_LIMIT; i++) {
            String guess = wrongCode(code);
            boolean viaPreview = i % 2 == 0;
            var e = refused(() -> viaPreview ? invites.preview(250L, guess, "s250")
                    : inTx(() -> invites.join(250L, guess, "s250")));
            assertEquals(404, e.getCode(), "try " + i);
            if (i == 2) assertEquals("OPEN", invites.preview(250L, code, "s250").state(), "a right code does not reset");
        }
        assertEquals(429, refused(() -> invites.preview(250L, code, "s250b")).getCode());
        assertEquals(429, refused(() -> inTx(() -> invites.join(250L, code, "s250b"))).getCode());
        assertEquals(0, sql.queryForObject("SELECT COUNT(*) FROM studio_tester WHERE member_id=250", Integer.class));
    }

    private static List<Object> race(Callable<?>... calls) throws Exception {
        var pool = Executors.newFixedThreadPool(calls.length);
        var barrier = new CyclicBarrier(calls.length);
        try {
            var futures = new ArrayList<java.util.concurrent.Future<Object>>();
            for (Callable<?> call : calls) {
                futures.add(pool.submit(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    try {
                        return call.call();
                    } catch (ServiceException refused) {
                        return refused;
                    }
                }));
            }
            var out = new ArrayList<Object>();
            for (var f : futures) out.add(f.get(30, TimeUnit.SECONDS));
            return out;
        } finally {
            pool.shutdownNow();
        }
    }

    /** Same limits as the Redis implementation, kept in memory for the SQL fixture. */
    static final class MemoryAttempts extends StudioTesterAttempts {
        private final Map<String, AtomicInteger> counts = new ConcurrentHashMap<>();

        MemoryAttempts() { super(null); }

        @Override public boolean blocked(long member, String address) {
            var keys = keys(member, address);
            return count(keys.get(0)) >= MEMBER_LIMIT || count(keys.get(1)) >= ADDRESS_LIMIT;
        }

        @Override public void fail(long member, String address) {
            for (String key : keys(member, address)) counts.computeIfAbsent(key, k -> new AtomicInteger()).incrementAndGet();
        }

        private int count(String key) {
            var value = counts.get(key);
            return value == null ? 0 : value.get();
        }
    }

    static final class MutableClock extends Clock {
        private volatile Duration offset = Duration.ZERO;
        void advance(Duration by) { offset = offset.plus(by); }
        void reset() { offset = Duration.ZERO; }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return Instant.now().plus(offset); }
    }
}
