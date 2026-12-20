package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.service.support.StudioPublisherService.Apply;
import com.chengyinhub.business.service.support.StudioPublisherService.Decision;
import com.chengyinhub.business.service.support.StudioPublisherService.Revoke;
import com.chengyinhub.business.service.support.StudioPublisherService.Withdraw;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioPublisherController;
import com.chengyinhub.web.controller.business.StudioPublisherAdminController;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import java.sql.Connection;
import java.time.Duration;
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
class StudioPublisherServiceTest {
    private static final long OWNER = 11L, OTHER = 12L, REVIEWER = 81L;
    private Connection database;
    private JdbcTemplate sql;
    private TransactionTemplate tx;
    private StudioPublisherService service;

    @BeforeEach void setup() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:publisher_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        database = source.getConnection();
        sql = new JdbcTemplate(source);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioPublisherMapper.xml"));
        service = new StudioPublisherService(new SqlSessionTemplate(factory.getObject()).getMapper(StudioPublisherMapper.class));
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
        String prefix = "13" + "0".repeat(8);
        sql.update("insert into ums_member values(11,1,0,?),(12,1,0,?),(13,1,0,?)", prefix+"1", prefix+"2", prefix+"3");
        sql.update("insert into sys_user values(81,'0','0',?),(82,'0','0',?),(83,'0','0','')", prefix+"3", "+86"+prefix+"1");
        sql.update("insert into ums_member_identity values(101,11,'topic_publish',CURRENT_TIMESTAMP,null,?)", "a".repeat(64));
        sql.update("insert into consent_record values(51,11,'publisher_identity','v1','topic_publish','AGREE')");
    }

    @AfterEach void close() throws Exception {
        if (database != null) database.close();
    }

    private <T> T write(Supplier<T> work) { return tx.execute(s -> work.get()); }
    private static Apply apply(long previous) { return new Apply(UUID.randomUUID(), true, previous); }
    private static Decision approval(long id) { return new Decision(id, "ACTIVE", "已核对登记和发布责任", UUID.randomUUID()); }
    private static void denied(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }

    @Test void ownerReceiptsBoundToOperationAndWithdrawalCannotRaceApprovalIntoRenunciation() {
        var none = service.status(OWNER);
        assertEquals("NONE", none.status());
        assertEquals(0, none.grantId());
        assertTrue(none.identityRegistered());
        assertNull(none.appliedAt());
        denied(403, () -> write(() -> service.apply(OTHER, apply(0))));
        denied(400, () -> write(() -> service.apply(OWNER, new Apply(UUID.randomUUID(), false, 0L))));
        var input = apply(0);
        var pending = write(() -> service.apply(OWNER, input));
        long id = pending.grantId();
        assertEquals("PENDING", pending.status());
        assertNull(pending.expiresAt());
        assertEquals(pending, write(() -> service.apply(OWNER, input)));
        denied(409, () -> write(() -> service.apply(OWNER, apply(0))));
        denied(403, () -> service.requireActive(OWNER));
        var withdraw = new Withdraw(UUID.randomUUID(), id, "PENDING");
        denied(404, () -> write(() -> service.withdraw(OTHER, withdraw)));
        denied(409, () -> write(() -> service.withdraw(OWNER, new Withdraw(input.requestId(), id, "PENDING"))));
        assertEquals(id, service.queue(REVIEWER, null, "PENDING").items().getFirst().grantId());
        var decision = approval(id);
        var review = write(() -> service.decide(REVIEWER, decision));
        assertEquals(review, write(() -> service.decide(REVIEWER, decision)));
        denied(409, () -> write(() -> service.withdraw(OWNER, withdraw)));
        var active = service.status(OWNER);
        assertEquals(active, write(() -> service.apply(OWNER, input)));
        assertEquals("ACTIVE", active.status());
        assertTrue(active.expiresAt() >= active.appliedAt() + Duration.ofDays(30).toMillis());
        assertEquals(id, service.requireActive(OWNER));
        assertEquals(id, write(() -> service.requireActiveForUpdate(OWNER)).longValue());
        assertThrows(IllegalStateException.class, () -> service.requireActiveForUpdate(OWNER));
        assertNull(service.activeGrantId(OTHER));
        var revoke = new Revoke(id, "取消申请资格", UUID.randomUUID());
        var revoked = write(() -> service.revoke(REVIEWER, revoke));
        assertEquals(revoked, write(() -> service.revoke(REVIEWER, revoke)));
        assertNull(service.activeGrantId(OWNER));
        assertEquals(List.of("APPLY","DECIDE","REVOKE"),
                service.audit(REVIEWER, id).stream().map(StudioPublisherMapper.Event::operation).toList());
        long next = write(() -> service.apply(OWNER, apply(id))).grantId();
        assertTrue(next > id);
        denied(409, () -> write(() -> service.decide(REVIEWER, approval(id))));
        assertEquals("WITHDRAWN", write(() ->
                service.withdraw(OWNER, new Withdraw(UUID.randomUUID(), next, "PENDING"))).status());
    }

    @Test void independentReviewRequiresDifferentContactsNoActingAuthorityAndNoSharedRegistration() {
        long id = write(() -> service.apply(OWNER, apply(0))).grantId();
        assertTrue(service.queue(82L, null, "PENDING").items().isEmpty());
        denied(403, () -> write(() -> service.decide(82L, approval(id))));
        denied(403, () -> write(() -> service.decide(83L, approval(id))));
        sql.update("insert into official_event_operator_authorization values(81,11,'ACTIVE')");
        denied(403, () -> write(() -> service.decide(REVIEWER, approval(id))));
        sql.update("update official_event_operator_authorization set status='REVOKED',active_sys_user_id=null");
        sql.update("insert into ums_member_identity values(103,13,'topic_publish',CURRENT_TIMESTAMP,null,?)", "a".repeat(64));
        denied(403, () -> write(() -> service.decide(REVIEWER, approval(id))));
        sql.update("delete from ums_member_identity where member_id=13");
        denied(400, () -> write(() -> service.decide(REVIEWER,
                new Decision(id, "REJECTED", "https://example.invalid", UUID.randomUUID()))));
        assertEquals("REJECTED", write(() -> service.decide(REVIEWER,
                new Decision(id, "REJECTED", "未满足申请条件", UUID.randomUUID()))).status());
        assertNull(service.activeGrantId(OWNER));
    }

    @Test void changedIdentityRevokedConsentBlockedAccountAndExpiryEachCloseTheGate() {
        long id = write(() -> service.apply(OWNER, apply(0))).grantId();
        sql.update("update ums_member_identity set update_time=timestampadd(day,1,consent_time)");
        denied(403, () -> write(() -> service.decide(REVIEWER, approval(id))));
        sql.update("update ums_member_identity set update_time=null");
        write(() -> service.decide(REVIEWER, approval(id)));
        sql.update("update ums_member set status=0 where id=11");
        assertNull(service.activeGrantId(OWNER));
        sql.update("update ums_member set status=1 where id=11");
        assertEquals(id, service.requireActive(OWNER));
        sql.update("insert into consent_record values(52,11,'publisher_identity','v1','topic_publish','REVOKE')");
        assertNull(service.activeGrantId(OWNER));
        assertFalse(service.status(OWNER).identityRegistered());
        sql.update("insert into consent_record values(53,11,'publisher_identity','v1','topic_publish','AGREE')");
        assertNull(service.activeGrantId(OWNER), "A new agreement cannot resurrect an old grant");
        assertEquals("REVOKED", write(() ->
                service.withdraw(OWNER, new Withdraw(UUID.randomUUID(), id, "ACTIVE"))).status());
        long renewed = write(() -> service.apply(OWNER, apply(id))).grantId();
        write(() -> service.decide(REVIEWER, approval(renewed)));
        sql.update("update studio_publisher_grant set expires_at=timestampadd(day,-1,CURRENT_TIMESTAMP) where id=?", renewed);
        assertEquals("EXPIRED", service.status(OWNER).status());
        assertNull(service.activeGrantId(OWNER));
        assertTrue(service.audit(REVIEWER, renewed).stream().anyMatch(event -> event.operation().equals("EXPIRE")));
        denied(409, () -> write(() -> service.revoke(REVIEWER, new Revoke(renewed, "撤销资格", UUID.randomUUID()))));
    }

    @Test void concurrentFirstRequestsYieldOneGrantAndOneAppendOnlyReceipt() throws Exception {
        var ready = new CyclicBarrier(2);
        java.util.concurrent.Callable<Integer> open = () -> {
            ready.await(5, TimeUnit.SECONDS);
            try {
                write(() -> service.apply(OWNER, apply(0)));
                return 200;
            } catch (ServiceException failure) {
                return failure.getCode();
            }
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var left = pool.submit(open);
            var right = pool.submit(open);
            assertEquals(List.of(200, 409), java.util.stream.Stream.of(
                    left.get(10, TimeUnit.SECONDS), right.get(10, TimeUnit.SECONDS)).sorted().toList());
        }
        assertEquals(1L, sql.queryForObject("select count(*) from studio_publisher_grant", Long.class));
        assertEquals(1L, sql.queryForObject("select count(*) from studio_publisher_audit", Long.class));
    }

    @Test void anonymousDeniedAndPrivateStatusContainsNeitherIdentityNorAccountData() throws Exception {
        var guest = new ApiStudioPublisherController(service) {
            @Override public Long getAppUserId() { return null; }
        };
        var response = new MockHttpServletResponse();
        assertEquals(401, guest.status(response).get("code"));
        assertEquals(401, guest.apply(null, response).get("code"));
        assertEquals(401, guest.withdraw(null, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        var wire = new ObjectMapper().valueToTree(service.status(OWNER));
        assertEquals(6, wire.size());
        assertFalse(wire.has("identityId") || wire.has("memberId") || wire.has("phone") || wire.has("consentId"));
        var admin = StudioPublisherAdminController.class;
        var auth = admin.getMethod("decide", Decision.class, HttpServletResponse.class)
                .getAnnotation(PreAuthorize.class).value();
        assertTrue(auth.contains("LoginUser") && auth.contains("business:audit:review") && auth.contains("business:audit:list"));
        for (var type : List.of(StudioPublisherService.class, ApiStudioPublisherController.class, admin)) {
            assertEquals("studio-test & !prod & !production", type.getAnnotation(Profile.class).value()[0]);
            assertEquals("chengyin.studio.preview-enabled", type.getAnnotation(ConditionalOnProperty.class).name()[0]);
        }
    }
}
