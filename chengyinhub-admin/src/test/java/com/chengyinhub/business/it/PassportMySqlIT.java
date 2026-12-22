package com.chengyinhub.business.it;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.domain.PassportRewardClaim;
import com.chengyinhub.business.domain.PassportStamp;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.PassportMapper;
import com.chengyinhub.business.service.passport.PassportCodes;
import com.chengyinhub.business.service.passport.PassportException;
import com.chengyinhub.business.service.passport.PassportFeatureGate;
import com.chengyinhub.business.service.passport.PassportRewardService;
import com.chengyinhub.business.service.passport.PassportService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;

/**
 * 护照 2.0 真迁移 + 真 MyBatis XML + 真 MySQL 8:
 * 迁移跑两遍证幂等;一人一站一枚的唯一键;限量编号的原子取号、售罄、退回号码复用;
 * 生成列让放弃 / 过期的号码与取件码立即释放;集齐徽章 INSERT IGNORE;互关判定。
 * 由 ci/backend-test.sh 的 MYBATIS_ITS 点名执行。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PassportMySqlIT {
    private JdbcTemplate db;
    private PassportMapper mapper;
    private PassportRewardService rewards;
    private TransactionTemplate tx;

    @BeforeAll
    void schema() throws Exception {
        DriverManagerDataSource source = new DriverManagerDataSource(MybatisItDatabase.url("passport"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        db.execute("CREATE TABLE sys_config (config_id BIGINT PRIMARY KEY AUTO_INCREMENT, config_name VARCHAR(100),"
                + " config_key VARCHAR(100), config_value VARCHAR(500), config_type CHAR(1), create_by VARCHAR(64),"
                + " create_time DATETIME, update_by VARCHAR(64), update_time DATETIME, remark VARCHAR(500)) ENGINE=InnoDB");
        db.execute("CREATE TABLE sys_job (job_id BIGINT NOT NULL AUTO_INCREMENT, job_name VARCHAR(64) NOT NULL DEFAULT '',"
                + " job_group VARCHAR(64) NOT NULL DEFAULT 'DEFAULT', invoke_target VARCHAR(500) NOT NULL,"
                + " cron_expression VARCHAR(255) DEFAULT '', misfire_policy VARCHAR(20) DEFAULT '3', concurrent CHAR(1) DEFAULT '1',"
                + " status CHAR(1) DEFAULT '0', create_by VARCHAR(64) DEFAULT '', create_time DATETIME, update_by VARCHAR(64) DEFAULT '',"
                + " update_time DATETIME, remark VARCHAR(500) DEFAULT '', PRIMARY KEY (job_id, job_name, job_group)) ENGINE=InnoDB");
        db.execute("CREATE TABLE member_badge (id BIGINT NOT NULL AUTO_INCREMENT, member_id BIGINT NOT NULL,"
                + " badge_code VARCHAR(80) NOT NULL, unlock_time DATETIME NOT NULL, source_type VARCHAR(40) DEFAULT NULL,"
                + " source_id BIGINT DEFAULT NULL, create_time DATETIME DEFAULT NULL, PRIMARY KEY (id),"
                + " UNIQUE KEY uk_member_badge (member_id, badge_code)) ENGINE=InnoDB");
        db.execute("CREATE TABLE ums_member_follow (id BIGINT NOT NULL AUTO_INCREMENT, member_id BIGINT, follow_member_id BIGINT,"
                + " PRIMARY KEY (id)) ENGINE=InnoDB");
        db.execute("CREATE TABLE mms_merchant (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, member_id BIGINT, name VARCHAR(255),"
                + " phone VARCHAR(50) DEFAULT '', address VARCHAR(200) DEFAULT '', business_time VARCHAR(50) DEFAULT '',"
                + " status INT DEFAULT 0, del_flag TINYINT DEFAULT 0, PRIMARY KEY (id)) ENGINE=InnoDB");
        new ResourceDatabasePopulator(new FileSystemResource("sql/migration_business_audit_event_20260823.sql")).execute(source);
        for (int pass = 0; pass < 2; pass++) {
            new ResourceDatabasePopulator(new FileSystemResource("sql/migration_20261219_passport.sql")).execute(source);
        }
        assertEquals("false", db.queryForObject(
                "SELECT config_value FROM sys_config WHERE config_key = 'feature.flag.passportSets'", String.class), "开关默认关");
        assertEquals(Integer.valueOf(1), db.queryForObject(
                "SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'passportRewardExpiryTask.run()' AND status = '1'", Integer.class),
                "过期任务登记一次且暂停");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/PassportMapper.xml"),
                new ClassPathResource("mapper/business/BusinessAuditEventMapper.xml"));
        SqlSessionTemplate session = new SqlSessionTemplate(factory.getObject());
        mapper = session.getMapper(PassportMapper.class);
        PassportFeatureGate gate = mock(PassportFeatureGate.class);
        IMerchantAccessService access = mock(IMerchantAccessService.class);
        BusinessAuditEventMapper audit = session.getMapper(BusinessAuditEventMapper.class);
        PassportService passport = new PassportService(mapper, gate, access, audit, "it-secret");
        rewards = new PassportRewardService(mapper, passport, gate, access, audit);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
    }

    @BeforeEach
    void clean() {
        for (String t : new String[] {"passport_reward_claim", "passport_set_reward", "passport_stamp",
                "passport_set_station", "passport_set", "member_badge", "ums_member_follow", "mms_merchant"}) {
            db.update("DELETE FROM " + t);
        }
        db.update("INSERT INTO passport_set (id,set_code,name,region_code,city_code,time_zone,kind,starts_at_utc,ends_at_utc,status,create_time,update_time)"
                + " VALUES (11,'it-set','冬季','CN','310100','Asia/Shanghai','LIMITED','2026-01-01','2099-01-01','LIVE',NOW(),NOW())");
        for (int i = 1; i <= 2; i++) {
            db.update("INSERT INTO passport_set_station (id,set_id,station_code,name,glyph,lat,lng,plate_code_sha256,hidden,create_time)"
                    + " VALUES (?,11,?,?, '园', 31.2272, 121.4921, ?, 0, NOW())",
                    100 + i, "s" + i, "站" + i, PassportCodes.sha256Hex("CODE-" + i));
        }
        db.update("INSERT INTO passport_set_reward (id,set_id,tier,item_kind,name,stock,hold_days,pickup_merchant_ids,create_time)"
                + " VALUES (21,11,'WHITE','PIN','珐琅徽章',2,14,'7',NOW())");
        db.update("INSERT INTO mms_merchant (id,member_id,name,address,status,del_flag) VALUES (7,50,'城隍庙文创店','方浜中路 249 号',1,0)");
    }

    private void complete(long member) {
        for (int i = 1; i <= 2; i++) {
            db.update("INSERT INTO passport_stamp (member_id,set_id,station_id,variant,source,earned_at_utc) VALUES (?,11,?,'BASE','ARRIVAL_SCAN',NOW(3))",
                    member, 100 + i);
        }
    }

    private <T> T inTx(Supplier<T> call) {
        return tx.execute(status -> call.get());
    }

    @SuppressWarnings("unchecked")
    private int claimNo(long member) {
        Map<String, Object> data = inTx(() -> rewards.claim(member, 11L, "WHITE", 7L, null));
        return (Integer) ((Map<String, Object>) data.get("claim")).get("claimNo");
    }

    @Test
    void oneBaseStampPerMemberPerStationButColourVersionIsSeparate() {
        PassportStamp s = new PassportStamp();
        s.setMemberId(9L);
        s.setSetId(11L);
        s.setStationId(101L);
        s.setVariant("BASE");
        s.setSource("ARRIVAL_SCAN");
        s.setEarnedAtUtc(LocalDateTime.now(ZoneOffset.UTC));
        mapper.insertStamp(s);
        assertNotNull(s.getId());
        s.setId(null);
        assertThrows(DuplicateKeyException.class, () -> mapper.insertStamp(s), "uk_passport_stamp_member_station");
        s.setVariant("MERCHANT");
        s.setSource("MERCHANT_VERIFY");
        mapper.insertStamp(s);
        assertEquals(2, mapper.selectMemberStampsInSet(9L, 11L).size());
        assertNotNull(mapper.selectStamp(9L, 101L, "MERCHANT"));
    }

    @Test
    void numbersAreAtomicSoldOutThenReturnedNumberIsReused() {
        complete(1L);
        complete(2L);
        complete(3L);
        assertEquals(1, claimNo(1L));
        assertEquals(2, claimNo(2L));
        PassportException sold = assertThrows(PassportException.class, () -> claimNo(3L));
        assertEquals("SOLD_OUT", sold.getErrorCode());
        assertEquals(Integer.valueOf(2), db.queryForObject("SELECT issued FROM passport_set_reward WHERE id = 21", Integer.class));

        PassportRewardClaim first = mapper.selectClaimBySetMember(11L, 1L);
        assertEquals(1, mapper.forfeitClaim(first.getId(), 1L, LocalDateTime.now(ZoneOffset.UTC)));
        assertNull(mapper.selectLiveClaimByPickupCode(first.getPickupCode()), "放弃后取件码立即失效");
        assertEquals(1, claimNo(3L), "放弃的 #1 退回给下一个人");
        assertEquals("ALREADY_CLAIMED_SET",
                assertThrows(PassportException.class, () -> claimNo(1L)).getErrorCode(), "放弃后这一季不能再领");
        assertEquals(Integer.valueOf(2), db.queryForObject(
                "SELECT COUNT(*) FROM passport_reward_claim WHERE reward_id = 21 AND active_no IS NOT NULL", Integer.class));
    }

    @Test
    void activeNumberIsUniqueAtTheDatabaseLevel() {
        db.update("INSERT INTO passport_reward_claim (reward_id,set_id,tier,member_id,holder_member_id,claim_no,status,pickup_merchant_id,pickup_code,hold_until_utc,claimed_at_utc)"
                + " VALUES (21,11,'WHITE',1,1,1,'HELD',7,'111111','2099-01-01',NOW(3))");
        assertThrows(DuplicateKeyException.class, () -> db.update(
                "INSERT INTO passport_reward_claim (reward_id,set_id,tier,member_id,holder_member_id,claim_no,status,pickup_merchant_id,pickup_code,hold_until_utc,claimed_at_utc)"
                        + " VALUES (21,11,'WHITE',2,2,1,'HELD',7,'222222','2099-01-01',NOW(3))"), "同号两张在册单");
        assertThrows(DuplicateKeyException.class, () -> db.update(
                "INSERT INTO passport_reward_claim (reward_id,set_id,tier,member_id,holder_member_id,claim_no,status,pickup_merchant_id,pickup_code,hold_until_utc,claimed_at_utc)"
                        + " VALUES (21,11,'WHITE',3,3,2,'HELD',7,'111111','2099-01-01',NOW(3))"), "同码两张在册单");
        db.update("INSERT INTO passport_reward_claim (reward_id,set_id,tier,member_id,holder_member_id,claim_no,status,pickup_merchant_id,pickup_code,hold_until_utc,claimed_at_utc)"
                + " VALUES (21,11,'WHITE',4,4,1,'EXPIRED',7,'111111','2026-01-01',NOW(3))");
        assertEquals(Integer.valueOf(2), db.queryForObject("SELECT COUNT(*) FROM passport_reward_claim WHERE claim_no = 1", Integer.class),
                "已释放的旧单不占号也不占码");
    }

    @Test
    void expiryJobReleasesOnlyOverdueHeldClaims() {
        complete(1L);
        complete(2L);
        claimNo(1L);
        claimNo(2L);
        db.update("UPDATE passport_reward_claim SET hold_until_utc = '2026-01-01' WHERE member_id = 1");
        assertEquals(1, rewards.expireDue());
        assertEquals("EXPIRED", mapper.selectClaimBySetMember(11L, 1L).getStatus());
        assertEquals("HELD", mapper.selectClaimBySetMember(11L, 2L).getStatus());
        assertEquals(0, rewards.expireDue(), "重跑不重复处理");
    }

    @Test
    void pickupCasRefusesOtherShopAndSecondScan() {
        complete(1L);
        claimNo(1L);
        PassportRewardClaim c = mapper.selectClaimBySetMember(11L, 1L);
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        assertEquals(0, mapper.pickupClaim(c.getId(), 8L, 60L, now), "别家店");
        assertEquals(1, mapper.pickupClaim(c.getId(), 7L, 60L, now));
        assertEquals(0, mapper.pickupClaim(c.getId(), 7L, 60L, now), "第二次扫");
        assertNull(mapper.selectLiveClaimByPickupCode(c.getPickupCode()));
    }

    @Test
    void badgeInsertIsIdempotentAndMutualFollowNeedsBothDirections() {
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC).withNano(0);
        assertEquals(1, mapper.insertBadgeIgnore(9L, "passport:it-set", 11L, now));
        assertEquals(0, mapper.insertBadgeIgnore(9L, "passport:it-set", 11L, now));
        db.update("INSERT INTO ums_member_follow (member_id, follow_member_id) VALUES (9, 88)");
        assertEquals(0, mapper.countMutualFollow(9L, 88L));
        db.update("INSERT INTO ums_member_follow (member_id, follow_member_id) VALUES (88, 9)");
        assertEquals(1, mapper.countMutualFollow(9L, 88L));
    }

    @Test
    void progressCountsAndMerchantReadsRunOnRealSchema() {
        complete(9L);
        Map<String, Object> mine = mapper.countMemberBaseBySets(9L, java.util.List.of(11L)).get(0);
        assertEquals(2, ((Number) mine.get("got")).intValue());
        Map<String, Object> totals = mapper.countStationsBySets(java.util.List.of(11L)).get(0);
        assertEquals(2, ((Number) totals.get("total")).intValue());
        assertEquals(1, mapper.selectVisibleSets(9L, "310100").size());
        assertEquals("城隍庙文创店", mapper.selectMerchantsByIds(java.util.List.of(7L)).get(0).get("name"));
        assertEquals(1, mapper.selectRewardsBySet(11L).size());
    }
}
