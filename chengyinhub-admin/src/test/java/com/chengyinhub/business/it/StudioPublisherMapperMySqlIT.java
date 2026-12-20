package com.chengyinhub.business.it;

import static org.junit.jupiter.api.Assertions.*;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.service.support.StudioPublisherService;
import com.chengyinhub.business.service.support.StudioPublisherService.Apply;
import com.chengyinhub.business.service.support.StudioPublisherService.Decision;
import com.chengyinhub.business.service.support.StudioPublisherService.Revoke;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

/** Explicit isolated MySQL IT. Real grant DDL and mapper; unrelated identity tables are minimal synthetic fixtures. */
class StudioPublisherMapperMySqlIT {
    @Test @Timeout(45)
    void publicationHoldsItsGrantUntilCommitAndNextWriteSeesRevocation() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host), "必须显式指定隔离的回环测试实例");
        String suite = "studio_publisher_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        var source = new DriverManagerDataSource(MybatisItDatabase.url(suite),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_publisher.sql");
        }
        var db = new JdbcTemplate(source);
        db.execute("create table ums_member(id bigint primary key, status int, del_flag int, phone varchar(20)) engine=InnoDB");
        db.execute("create table sys_user(user_id bigint primary key, status char(1), del_flag char(1), phonenumber varchar(20))");
        db.execute("create table official_event_operator_authorization(active_sys_user_id bigint, member_id bigint, status varchar(16))");
        db.execute("create table ums_member_identity(id bigint primary key, member_id bigint unique, source varchar(24),"
                + " consent_time datetime, update_time datetime, id_card_hash char(64))");
        db.execute("create table consent_record(id bigint primary key, member_id bigint, doc_type varchar(32),"
                + " doc_version varchar(32), scene varchar(32), event_type varchar(16))");
        String prefix = "13" + "0".repeat(8);
        db.update("insert into ums_member values(11,1,0,?)", prefix+"1");
        db.update("insert into sys_user values(81,'0','0',?),(82,'0','0',?)", prefix+"2", "+86"+prefix+"1");
        db.update("insert into ums_member_identity values(101,11,'topic_publish',CURRENT_TIMESTAMP,null,?)", "a".repeat(64));
        db.update("insert into consent_record values(51,11,'publisher_identity','v1','topic_publish','AGREE')");
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioPublisherMapper.xml"));
        var service = new StudioPublisherService(
                new SqlSessionTemplate(factory.getObject()).getMapper(StudioPublisherMapper.class));
        var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        Apply input = new Apply(UUID.randomUUID(), true, 0L);
        tx.executeWithoutResult(status -> {
            service.apply(11, input);
            status.setRollbackOnly();
        });
        assertEquals("NONE", service.status(11).status());
        assertEquals(0L, db.queryForObject("select count(*) from studio_publisher_audit", Long.class));
        var pending = tx.execute(status -> service.apply(11, input));
        assertNotNull(pending);
        long grant = pending.grantId();
        assertTrue(service.queue(82L, null, "PENDING").items().isEmpty());
        assertEquals(grant, service.queue(81L, null, "PENDING").items().getFirst().grantId());
        var approve = new Decision(grant, "ACTIVE", "已核验申请", UUID.randomUUID());
        assertEquals(403, assertThrows(ServiceException.class,
                () -> tx.execute(status -> service.decide(82L, approve))).getCode());
        tx.executeWithoutResult(status -> service.decide(81L, approve));
        var locked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var revoking = new CountDownLatch(1);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var write = workers.submit(() -> tx.execute(status -> {
                long id = service.requireActiveForUpdate(11);
                locked.countDown();
                try {
                    assertTrue(release.await(10, TimeUnit.SECONDS));
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw new AssertionError(interrupted);
                }
                return id;
            }));
            try {
                assertTrue(locked.await(10, TimeUnit.SECONDS));
                var revoke = workers.submit(() -> tx.execute(status -> {
                    revoking.countDown();
                    return service.revoke(81L, new Revoke(grant, "撤销公开发布资格", UUID.randomUUID()));
                }));
                assertTrue(revoking.await(5, TimeUnit.SECONDS));
                assertThrows(TimeoutException.class, () -> revoke.get(200, TimeUnit.MILLISECONDS));
                release.countDown();
                assertEquals(grant, write.get(10, TimeUnit.SECONDS).longValue());
                assertEquals("REVOKED", revoke.get(10, TimeUnit.SECONDS).status());
            } finally {
                release.countDown();
            }
        }
        assertNull(service.activeGrantId(11));
        assertEquals(403, assertThrows(ServiceException.class,
                () -> tx.execute(status -> service.requireActiveForUpdate(11))).getCode());
        assertEquals(3, service.audit(81L, grant).size());
    }
}
