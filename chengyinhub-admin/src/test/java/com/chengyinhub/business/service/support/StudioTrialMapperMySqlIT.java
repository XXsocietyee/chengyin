package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.mapper.StudioTrialMapper;
import com.chengyinhub.business.service.support.StudioTrialRules.Review;
import com.chengyinhub.business.service.support.StudioTrialService.*;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/** Disposable SQL fixture. No trial packet is sealed and no experience score is asserted. */
class StudioTrialMapperMySqlIT {
    @Test void independentWritersSerializeAndTheAuthorCannotReadIndividualVotes() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host));
        String suite = "studio_trial_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        var db = new DriverManagerDataSource(MybatisItDatabase.url(suite),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = db.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_submission.sql", "sql/migration_studio_trial.sql");
        }
        var sql = new JdbcTemplate(db);
        sql.execute("CREATE TABLE ums_member(id BIGINT PRIMARY KEY, status INT, del_flag INT, phone VARCHAR(20))");
        sql.execute("CREATE TABLE sys_user(user_id BIGINT PRIMARY KEY, status CHAR(1), del_flag CHAR(1), phonenumber VARCHAR(20))");
        sql.execute("CREATE TABLE official_event_operator_authorization(active_sys_user_id BIGINT, member_id BIGINT, status VARCHAR(16))");
        sql.execute("CREATE TABLE ums_member_identity(member_id BIGINT PRIMARY KEY, id_card_hash CHAR(64))");
        sql.update("INSERT INTO ums_member VALUES (11,1,0,'13900000011'),(12,1,0,'13900000012')");
        sql.update("INSERT INTO sys_user VALUES (20,0,0,'13900000011'),(21,0,0,'13900000021'),"
                + "(22,0,0,'13900000022'),(23,0,0,'13900000023'),(24,0,0,'+8613900000022')");
        var tx = new TransactionTemplate(new DataSourceTransactionManager(db));
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(db);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioSubmissionMapper.xml"),
                new ClassPathResource("mapper/business/StudioSubmissionReviewMapper.xml"),
                new ClassPathResource("mapper/business/StudioPublisherMapper.xml"),
                new ClassPathResource("mapper/business/StudioTrialMapper.xml"));
        var session = new SqlSessionTemplate(factory.getObject());
        var trials = session.getMapper(StudioTrialMapper.class);
        var accounts = session.getMapper(StudioPublisherMapper.class);
        var service = new StudioTrialService(trials, accounts);
        var judge = new StudioSubmissionReviewService(session.getMapper(StudioSubmissionReviewMapper.class),
                org.mockito.Mockito.mock(StudioAdaptationOrigin.class));
        UUID id = UUID.randomUUID();
        String document;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio24/wintergarden.json")) {
            assertNotNull(stream);
            document = new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        }
        String digest = CanonicalDigest.sha256Hex(document);
        assertEquals(1, session.getMapper(StudioSubmissionMapper.class).insert(11L, id.toString(),
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), 1, document, digest, UUID.randomUUID().toString()));
        assertThrows(ServiceException.class, () -> service.result(11, id));
        tx.execute(t -> judge.decide(21L, new StudioSubmissionReviewService.Decision(
                id.toString(), digest, UUID.randomUUID().toString(), "APPROVED", null)));
        assertEquals("NONE", service.result(11, id).stage());
        assertThrows(ServiceException.class, () -> service.result(12, id));
        assertThrows(ServiceException.class, () -> service.status(20, id));
        assertFalse(trials.distinctReviewers(22, 24));
        var slots = new ArrayList<Slot>();
        for (int r = 1; r <= 2; r++) for (int i = 1; i <= 12; i++) {
            slots.add(new Slot("R%d-G%02d".formatted(r, i), i < 7 ? List.of(UUID.randomUUID()) :
                    List.of(UUID.randomUUID(), UUID.randomUUID())));
        }
        var forms = List.of("PXI", "GUESS-18").stream().map(name -> new Protocol(name, CanonicalDigest.sha256Hex(name),
                30, BigDecimal.ONE, BigDecimal.TEN)).toList();
        var json = new ObjectMapper();
        byte[] registration = json.writeValueAsBytes(new Register(id, digest, "1".repeat(40), "2".repeat(40),
                CanonicalDigest.sha256Hex("fixture"), slots, forms));
        var plan = tx.execute(t -> service.register(21, registration));
        assertNotNull(plan);
        assertEquals(plan, tx.execute(t -> service.register(21, registration)));
        String snapshot = sql.queryForObject("SELECT summary FROM studio_trial_entry WHERE entry_type='PLAN'", String.class);
        assertNotNull(snapshot);
        assertFalse(snapshot.contains(slots.get(0).players().get(0).toString()));
        var ready = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var writes = List.of(22, 23).stream().map(actor -> pool.submit(() -> {
                var vote = new Review(List.of(7, 6, 7, 5, 6, 8, 7, 8, 4, 8).stream().map(BigDecimal::valueOf).toList(), CanonicalDigest.sha256Hex("fixture-" + actor));
                byte[] data = json.writeValueAsBytes(new Ballot(id, digest, plan.registration(), true, vote));
                ready.await(10, TimeUnit.SECONDS);
                return tx.execute(t -> service.review(actor, data));
            })).toList();
            for (var future : writes) assertTrue(future.get(30, TimeUnit.SECONDS).voted());
        }
        assertEquals(2, tx.execute(t -> service.status(21, id)).reviewCount());
        var hidden = new StudioTrialService(trials, accounts).result(11, id);
        assertEquals("COLLECTING", hidden.stage());
        assertNull(hidden.assessment());
        assertEquals(3, sql.queryForObject("SELECT COUNT(*) FROM studio_trial_entry", Integer.class));
    }
}
