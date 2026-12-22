package com.chengyinhub.business.it;

import com.chengyinhub.business.appleauth.AppleSignInClient;
import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.appleauth.UmsMemberAppleToken;
import com.chengyinhub.business.appleauth.mapper.UmsMemberAppleTokenMapper;
import com.chengyinhub.business.domain.AccountDeregistration;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.impl.AlarmService;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.io.InputStream;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Apple 令牌撤销 × 账号关联(#455)在真 MySQL 上的边界:真迁移建表、真 mapper XML 选行、真注销匿名化语句。
 *
 * <ul>
 *   <li>普通注销:del_flag = 2 且没有存活账号持有同一 Apple id ⇒ 撤销一次;</li>
 *   <li>合并:空账号退役(del_flag = 2,apple_id 挪到存活账号)⇒ 不撤销,那位仍在用的人不掉 Apple 授权;</li>
 *   <li>合并后存活账号也注销 ⇒ 退役行撤销且只撤销一次。</li>
 * </ul>
 * Apple 是假的(mock 的 {@link AppleSignInClient}),不联网。
 */
class AppleTokenRevocationMySqlIT {

    private static final String SUITE = "apple_token_revoke";
    private static final String SUB_PLAIN = "fixture-sub-plain";
    private static final String SUB_JOINED = "fixture-sub-joined";

    private static DriverManagerDataSource ds;
    private static JdbcTemplate db;
    private static UmsMemberAppleTokenMapper tokens;
    private static AccountDeregistrationMapper deregistration;

    private AppleSignInClient apple;
    private AppleTokenService service;

    @BeforeAll
    static void schema() throws Exception {
        ds = new DriverManagerDataSource(MybatisItDatabase.url(SUITE), MybatisItDatabase.user(),
                MybatisItDatabase.password());
        db = new JdbcTemplate(ds);
        P0AcceptanceSchema.baseTables(db, "ums_member", "sys_config");
        P0AcceptanceSchema.migrations(ds, "migration_app_open_id.sql", "migration_20261217_member_hero_bg.sql",
                "migration_20261219_apple_token.sql");

        Configuration config = new Configuration(new Environment("apple-token-revoke",
                new SpringManagedTransactionFactory(), ds));
        config.getTypeAliasRegistry().registerAlias("AccountDeregistration", AccountDeregistration.class);
        for (String xml : new String[]{"mapper/appleauth/UmsMemberAppleTokenMapper.xml",
                "mapper/business/AccountDeregistrationMapper.xml"}) {
            try (InputStream input = Resources.getResourceAsStream(xml)) {
                new XMLMapperBuilder(input, config, xml, config.getSqlFragments()).parse();
            }
        }
        SqlSessionTemplate session = new SqlSessionTemplate(new SqlSessionFactoryBuilder().build(config));
        tokens = session.getMapper(UmsMemberAppleTokenMapper.class);
        deregistration = session.getMapper(AccountDeregistrationMapper.class);
    }

    @AfterAll
    static void dropDatabase() {
        if (db != null) {
            db.execute("drop database `" + MybatisItDatabase.databaseName(SUITE) + "`");
        }
    }

    @BeforeEach
    void fixtures() {
        db.update("delete from ums_member_apple_token");
        db.update("delete from ums_member");
        apple = mock(AppleSignInClient.class);
        AppleSignInClient.RevokeResult revoked = mock(AppleSignInClient.RevokeResult.class);
        when(revoked.getOutcome()).thenReturn(AppleSignInClient.RevokeOutcome.REVOKED);
        when(revoked.getDetail()).thenReturn("http_200");
        when(apple.revokeRefreshToken(anyString())).thenReturn(revoked);
        PiiCryptoService crypto = mock(PiiCryptoService.class);
        when(crypto.decrypt(anyString())).thenAnswer(call -> "plain-" + call.getArgument(0));
        service = new AppleTokenService(tokens, apple, crypto, mock(BusinessAuditEventMapper.class),
                mock(AlarmService.class));
    }

    @Test
    void normalDeletionIsRevoked() {
        member(2001L, SUB_PLAIN);
        token(2001L, SUB_PLAIN, "enc-plain");
        assertEquals(1, deregistration.anonymizeMember(2001L));

        assertEquals(1, service.revokeDue(new Date()));
        verify(apple, times(1)).revokeRefreshToken("plain-enc-plain");
        assertEquals("REVOKED", status(2001L));
    }

    @Test
    void joinedAccountIsNotRevokedWhileSurvivorLives() {
        joinEmptyIntoSurvivor();

        assertEquals(0, service.revokeDue(new Date()));
        assertEquals(0, service.revokeDue(new Date(System.currentTimeMillis() + 86_400_000L)));
        verify(apple, never()).revokeRefreshToken(anyString());
        assertEquals("NONE", status(3001L));
        assertEquals(0, db.queryForObject("select revoke_attempts from ums_member_apple_token where member_id = 3001",
                Integer.class));
    }

    @Test
    void joinedThenSurvivorDeletedIsRevokedOnce() {
        joinEmptyIntoSurvivor();
        assertEquals(0, service.revokeDue(new Date()));

        assertEquals(1, deregistration.anonymizeMember(3002L));
        assertEquals(1, service.revokeDue(new Date()));
        assertEquals(0, service.revokeDue(new Date(System.currentTimeMillis() + 86_400_000L)));
        verify(apple, times(1)).revokeRefreshToken(eq("plain-enc-joined"));
        assertEquals("REVOKED", status(3001L));
    }

    /**
     * 3001 = 只用 Apple 登录过的空账号(有令牌行),3002 = 存活账号。
     * 两条语句与 #455 的 retireJoinedMember / adoptSignInIdentifiers 写法一致(同一事务内执行)。
     */
    private void joinEmptyIntoSurvivor() {
        member(3001L, SUB_JOINED);
        member(3002L, null);
        token(3001L, SUB_JOINED, "enc-joined");
        db.update("update ums_member set phone = null, password = null, wx_open_id = null, app_open_id = null,"
                + " union_id = null, apple_id = null, del_flag = 2, update_time = now()"
                + " where id = 3001 and status = 1 and del_flag = 0");
        db.update("update ums_member set apple_id = ?, update_time = now() where id = 3002 and status = 1 and del_flag = 0",
                SUB_JOINED);
    }

    private void member(long id, String appleId) {
        db.update("insert into ums_member(id, user_type, role, nickname, status, del_flag, apple_id, create_time)"
                + " values (?, 0, 'player', 'fixture', 1, 0, ?, now())", id, appleId);
    }

    private void token(long memberId, String sub, String enc) {
        UmsMemberAppleToken row = new UmsMemberAppleToken();
        row.setMemberId(memberId);
        row.setAppleSub(sub);
        row.setRefreshTokenEnc(enc);
        row.setSource(AppleTokenService.SOURCE_LOGIN);
        row.setCreatedAt(new Date());
        assertEquals(1, tokens.upsertToken(row));
    }

    private String status(long memberId) {
        return db.queryForObject("select revoke_status from ums_member_apple_token where member_id = ?",
                String.class, memberId);
    }
}
