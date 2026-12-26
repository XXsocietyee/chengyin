package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.mapper.MemberInterestProfileMapper;
import com.chengyinhub.business.mapper.RecommendationScoreDailyMapper;
import com.chengyinhub.business.service.impl.AnalyticsPreferenceServiceImpl;
import com.alibaba.druid.pool.DruidDataSource;
import com.alibaba.druid.wall.WallConfig;
import com.alibaba.druid.wall.WallFilter;
import com.chengyinhub.business.accountlink.AccountDataInspector;
import com.chengyinhub.business.accountlink.AccountLinkOutcome;
import com.chengyinhub.business.accountlink.AccountLinkResult;
import com.chengyinhub.business.accountlink.AccountLinkService;
import com.chengyinhub.business.accountlink.mapper.AccountLinkMapper;
import com.chengyinhub.business.appleauth.UmsMemberAppleToken;
import com.chengyinhub.business.appleauth.mapper.UmsMemberAppleTokenMapper;
import com.chengyinhub.business.domain.CmsPointsSetting;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.mapper.UmsMemberPointsDetailMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.ICmsPointsSettingService;
import com.chengyinhub.business.service.impl.UmsMemberPointsDetailServiceImpl;
import com.chengyinhub.business.service.impl.UmsMemberServiceImpl;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 账号关联：真 MySQL、真表结构、真 mapper，并经过与生产相同开关的 Druid wall。 */
class AccountLinkMySqlIT {
    private static final String PHONE = "13800000001";
    private static final Path REPO = Files.isDirectory(Path.of("sql/xmas-seed-parts-20261210"))
            ? Path.of("") : Path.of("..");
    /** 基线快照里的真实建表语句。 */
    private static final List<String> BASE_TABLES = List.of("ums_member", "ums_member_points_detail",
            "account_deregistration", "oms_order", "oms_ticket", "cms_registration", "sms_coupon_history",
            "ums_member_balance_detail", "ums_member_withdrawal", "member_cash_withdraw", "club", "club_member",
            "ums_creative_square", "ums_comment", "club_post_comment", "roam_session", "roam_stamp",
            "player_node_progress", "play_attempt_log", "mms_merchant", "member_capability", "consent_record",
            "tms_browse_record", "im_message", "audit_task", "coop_order", "product_role", "redemption",
            "member_interest_profile", "recommendation_score_daily", "biz_event_log");

    private static DriverManagerDataSource fixtures;
    private static DruidDataSource pool;
    private static JdbcTemplate jdbc;
    private static SqlSessionTemplate sessions;

    private final FakeSessions registry = new FakeSessions();
    private final Map<String, Object> redis = new ConcurrentHashMap<>();
    private UmsMemberServiceImpl memberService;
    private AccountLinkService service;
    private AnalyticsPreferenceServiceImpl analyticsPreferences;

    @BeforeAll
    static void createSchema() throws Exception {
        // 夹具只插被测的那一行，不补它引用的其它业务行；被测连接池不关外键检查。
        fixtures = new DriverManagerDataSource(
                MybatisItDatabase.url("account_link") + "&sessionVariables=FOREIGN_KEY_CHECKS=0",
                MybatisItDatabase.user(), MybatisItDatabase.password());
        jdbc = new JdbcTemplate(fixtures);
        String base = Files.readString(REPO.resolve("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        try (Connection connection = fixtures.getConnection(); Statement statement = connection.createStatement()) {
            for (String table : BASE_TABLES) {
                statement.execute(createTable(base, table));
            }
            for (String source : List.of("community_post:community_post", "community_post:community_post_comment",
                    "player_run_session:player_run_session", "cms_promo_code:cms_promo_code",
                    "game_runtime_session:game_runtime_session", "platform_pass:platform_pass_order",
                    "apple_pass:platform_pass_apple_account",
                    "apple_token:ums_member_apple_token")) {
                String[] parts = source.split(":");
                statement.execute(createTable(migrationCreating(parts[1]), parts[1]));
            }
            for (String migration : List.of("migration_app_open_id.sql", "migration_wechat_identity_unique_20261013.sql",
                    "migration_20261213_newcomer_promo_code.sql", "migration_20261222_account_link.sql",
                    "migration_20261222_account_link.sql", "migration_20261222_member_login_password.sql",
                    "migration_20261222_member_login_password.sql", "migration_20261222_analytics_opt_out.sql",
                    "migration_merchant_onsite_consent_scope_20260815.sql", "migration_20261222_usage_data_erase.sql")) {
                ScriptUtils.executeSqlScript(connection,
                        new FileSystemResource(REPO.resolve("chengyinhub-admin/sql/" + migration)));
            }
            // 备份表与视图都不能算作用户数据。
            statement.execute("CREATE TABLE _bak_20260705_oms_order(member_id BIGINT)");
            statement.execute("CREATE TABLE club_member_bak_20260809(member_id BIGINT)");
            statement.execute("CREATE VIEW view_order AS SELECT id, member_id FROM oms_order");
        }

        WallConfig wall = new WallConfig();
        wall.setMultiStatementAllow(false);
        WallFilter filter = new WallFilter();
        filter.setDbType("mysql");
        filter.setConfig(wall);
        filter.setThrowException(true);
        pool = new DruidDataSource();
        pool.setUrl(MybatisItDatabase.url("account_link"));
        pool.setUsername(MybatisItDatabase.user());
        pool.setPassword(MybatisItDatabase.password());
        pool.setMaxActive(8);
        pool.setProxyFilters(List.of(filter));

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(pool);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/UmsMemberMapper.xml"),
                new ClassPathResource("mapper/business/UmsMemberPointsDetailMapper.xml"),
                new ClassPathResource("mapper/appleauth/UmsMemberAppleTokenMapper.xml"),
                new ClassPathResource("mapper/accountlink/AccountLinkMapper.xml"),
                // 合并时带走使用数据开关;关掉的一方要清画像与推荐分(推荐分 mapper 引用后三份的 SQL 片段)
                new ClassPathResource("mapper/business/MemberAnalyticsPreferenceMapper.xml"),
                // 选择历史(consent_record)与关掉时删已存记录(chengyin.analytics.erase-events-on-opt-out.enabled)
                new ClassPathResource("mapper/business/ConsentRecordMapper.xml"),
                new ClassPathResource("mapper/business/BizEventLogMapper.xml"),
                new ClassPathResource("mapper/business/TmsBrowseRecordMapper.xml"),
                new ClassPathResource("mapper/business/MemberInterestProfileMapper.xml"),
                new ClassPathResource("mapper/business/RecommendationScoreDailyMapper.xml"),
                new ClassPathResource("mapper/business/ContentSearchMapper.xml"),
                new ClassPathResource("mapper/business/CmsTopicMapper.xml"),
                new ClassPathResource("mapper/business/CmsActivityMapper.xml"));
        sessions = new SqlSessionTemplate(factory.getObject());
    }

    @AfterAll
    static void dropSchema() {
        if (pool != null) pool.close();
        if (jdbc != null) jdbc.execute("DROP DATABASE `" + MybatisItDatabase.databaseName("account_link") + "`");
    }

    @BeforeEach
    void reset() {
        for (String table : jdbc.queryForList("SELECT table_name FROM information_schema.tables "
                + "WHERE table_schema=DATABASE() AND table_type='BASE TABLE'", String.class)) {
            jdbc.update("DELETE FROM `" + table + "`");
        }
        DataSourceTransactionManager transactions = new DataSourceTransactionManager(pool);
        UmsMemberPointsDetailServiceImpl points = new UmsMemberPointsDetailServiceImpl();
        ReflectionTestUtils.setField(points, "umsMemberPointsDetailMapper",
                sessions.getMapper(UmsMemberPointsDetailMapper.class));
        CmsPointsSetting welcome = new CmsPointsSetting();
        welcome.setId(1L);
        welcome.setStatus(1L);
        welcome.setDelFlag(0L);
        welcome.setValue(new java.math.BigDecimal("50"));
        ICmsPointsSettingService rules = mock(ICmsPointsSettingService.class);
        when(rules.selectCmsPointsSettingById(1L)).thenReturn(welcome);
        memberService = new UmsMemberServiceImpl();
        ReflectionTestUtils.setField(memberService, "umsMemberMapper", sessions.getMapper(UmsMemberMapper.class));
        ReflectionTestUtils.setField(memberService, "pointsDetailService", points);
        ReflectionTestUtils.setField(memberService, "cmsPointsSettingService", rules);
        ReflectionTestUtils.setField(memberService, "transactionManager", transactions);
        ReflectionTestUtils.setField(memberService, "appSessionRegistryService", registry);
        ReflectionTestUtils.setField(memberService, "defaultAvatarUrl", "");

        RedisCache cache = mock(RedisCache.class);
        doAnswer(call -> redis.put(call.getArgument(0), call.getArgument(1)))
                .when(cache).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
        when(cache.getCacheObject(anyString())).thenAnswer(call -> redis.get(call.<String>getArgument(0)));
        when(cache.compareAndDelete(anyString(), any()))
                .thenAnswer(call -> redis.remove(call.<String>getArgument(0), call.<Object>getArgument(1)));
        AccountLinkMapper mapper = sessions.getMapper(AccountLinkMapper.class);
        analyticsPreferences = new AnalyticsPreferenceServiceImpl(
                sessions.getMapper(MemberAnalyticsPreferenceMapper.class), false, true);
        ReflectionTestUtils.setField(analyticsPreferences, "interestProfileMapper",
                sessions.getMapper(MemberInterestProfileMapper.class));
        ReflectionTestUtils.setField(analyticsPreferences, "recommendationScoreDailyMapper",
                sessions.getMapper(RecommendationScoreDailyMapper.class));
        com.chengyinhub.business.service.impl.ConsentRecordServiceImpl consents =
                new com.chengyinhub.business.service.impl.ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(consents, "consentRecordMapper",
                sessions.getMapper(com.chengyinhub.business.mapper.ConsentRecordMapper.class));
        ReflectionTestUtils.setField(analyticsPreferences, "consentRecordService", consents);
        erasure(false, transactions);
        service = new AccountLinkService(mapper, sessions.getMapper(UmsMemberMapper.class), memberService,
                new AccountDataInspector(mapper), registry, cache, transactions, analyticsPreferences);
    }

    // ---- 绑定手机号 ----

    @Test
    void freeNumberIsLinkedAndOldSessionsEnd() {
        long app = member(Map.of("apple_id", "apple-1"));

        AccountLinkResult result = service.linkPhone(app, PHONE);

        assertEquals(AccountLinkOutcome.LINKED, result.outcome());
        assertEquals(app, result.memberId());
        assertEquals(PHONE, column(app, "phone"));
        assertEquals(List.of(app), registry.revoked);
        assertTrue(registry.latches.isEmpty());
        assertEquals(0, audits());
    }

    @Test
    void ownNumberAgainIsHarmless() {
        long app = member(Map.of("phone", PHONE));
        assertEquals(new AccountLinkResult(AccountLinkOutcome.ALREADY_LINKED, null, null), service.linkPhone(app, PHONE));
        assertTrue(registry.revoked.isEmpty());
    }

    @Test
    void freeNumberNeverReplacesADifferentNumber() {
        long app = member(Map.of("phone", "13800000002"));
        assertEquals(AccountLinkOutcome.IDENTIFIER_CONFLICT, service.linkPhone(app, PHONE).outcome());
        assertEquals("13800000002", column(app, "phone"));
    }

    // ---- 合并 ----

    @Test
    void emptySignedInAccountJoinsIntoTheAccountWithData() {
        long mini = member(Map.of("phone", PHONE, "wx_open_id", "mini-1", "union_id", "union-1"));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1", "app_open_id", "app-1"));

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, mini).outcome());

        assertRetired(app);
        assertEquals(List.of(PHONE, "mini-1", "union-1", "apple-1", "app-1"), identifiers(mini));
        assertEquals(1, active(mini));
        assertEquals("app_open_id,apple_id", audit().get("moved_identifiers"));
    }

    @Test
    void emptyPhoneAccountJoinsIntoTheSignedInAccountWithData() {
        long phoneOnly = member(Map.of("phone", PHONE));
        long app = member(Map.of("apple_id", "apple-1"));
        row("cms_registration", Map.of("member_id", app));

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, app).outcome());

        assertRetired(phoneOnly);
        assertEquals(PHONE, column(app, "phone"));
        assertEquals("apple-1", column(app, "apple_id"));
    }

    /** 登录密码是凭证，不算数据；停用账号的删掉，保留账号的不变，也不转移。 */
    @Test
    void loginPasswordOfTheRetiredAccountIsDeletedAndTheOtherStays() {
        long mini = member(Map.of("phone", PHONE, "wx_open_id", "mini-1"));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        row("member_login_password", Map.of("member_id", mini, "password_hash", "kept"));
        row("member_login_password", Map.of("member_id", app, "password_hash", "retired"));

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, mini).outcome());

        assertEquals(List.of("kept"), jdbc.queryForList("SELECT CAST(password_hash AS CHAR) FROM member_login_password", String.class));
        assertEquals(mini, jdbc.queryForObject("SELECT member_id FROM member_login_password", Long.class));
    }

    @Test
    void joiningStillWorksBeforeTheLoginPasswordTableExists() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        jdbc.execute("RENAME TABLE member_login_password TO member_login_password_away");
        try {
            assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, mini).outcome());
        } finally {
            jdbc.execute("RENAME TABLE member_login_password_away TO member_login_password");
        }
    }

    @Test
    void bothEmptyKeepsTheOlderAccount() {
        long older = member(Map.of("wx_open_id", "mini-1"));
        long newer = member(Map.of("phone", PHONE));
        assertEquals(AccountLinkOutcome.JOINED, joinFrom(older, older).outcome());
        assertRetired(newer);
        assertEquals(PHONE, column(older, "phone"));
    }

    @Test
    void joinEndsBothAccountsSessionsAndAuditHoldsNoIdentifiers() {
        long mini = member(Map.of("phone", PHONE, "wx_open_id", "mini-1"));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));

        joinFrom(app, mini);

        assertEquals(List.of(mini, app), registry.revoked, "固定按会员号升序");
        assertTrue(registry.latches.isEmpty());
        Map<String, Object> audit = audit();
        assertEquals(mini, ((Number) audit.get("survivor_member_id")).longValue());
        assertEquals(app, ((Number) audit.get("retired_member_id")).longValue());
        assertEquals(app, ((Number) audit.get("requested_by_member_id")).longValue());
        assertEquals("apple_id", audit.get("moved_identifiers"));
        for (String secret : List.of(PHONE, "mini-1", "apple-1")) {
            assertFalse(audit.toString().contains(secret));
        }
    }

    @Test
    void repeatingAJoinChangesNothing() {
        long mini = member(Map.of("phone", PHONE, "wx_open_id", "mini-1"));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();
        assertEquals(AccountLinkOutcome.JOINED, service.confirmJoin(app, ticket).outcome());

        assertEquals(AccountLinkOutcome.TICKET_INVALID, service.confirmJoin(app, ticket).outcome());
        assertEquals(AccountLinkOutcome.ACCOUNT_UNAVAILABLE, service.linkPhone(app, PHONE).outcome());
        assertEquals(AccountLinkOutcome.ALREADY_LINKED, service.linkPhone(mini, PHONE).outcome());
        assertEquals(1, audits());
        assertEquals("apple-1", column(mini, "apple_id"));
    }

    @Test
    void ticketBelongsToTheMemberWhoProvedTheNumber() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        long stranger = member(Map.of("apple_id", "apple-2"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();

        assertEquals(AccountLinkOutcome.TICKET_INVALID, service.confirmJoin(stranger, ticket).outcome());
        assertEquals(AccountLinkOutcome.TICKET_INVALID, service.confirmJoin(app, null).outcome());
        assertEquals(AccountLinkOutcome.TICKET_INVALID, service.confirmJoin(app, "unknown").outcome());
        assertEquals(AccountLinkOutcome.JOINED, service.confirmJoin(app, ticket).outcome(), "他人尝试不消耗票据");
        assertEquals(1, active(stranger));
    }

    @Test
    void bothWithDataChangeNothing() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        row("cms_registration", Map.of("member_id", app));
        List<Map<String, Object>> before = members();

        assertEquals(new AccountLinkResult(AccountLinkOutcome.REVIEW_REQUIRED, null, null), service.linkPhone(app, PHONE));
        assertEquals(AccountLinkOutcome.REVIEW_REQUIRED, service.check(app, PHONE).outcome());
        assertEquals(before, members());
        assertTrue(registry.revoked.isEmpty());
        assertEquals(0, audits());
    }

    @Test
    void numberHeldByTwoOldAccountsGoesToReview() {
        member(Map.of("phone", PHONE));
        member(Map.of("phone", PHONE));
        assertEquals(AccountLinkOutcome.REVIEW_REQUIRED, service.linkPhone(member(Map.of()), PHONE).outcome());
    }

    @ParameterizedTest
    @CsvSource({"wx_open_id", "app_open_id", "union_id", "apple_id"})
    void differentIdentifierOfTheSameTypeIsRefused(String column) {
        long mini = member(Map.of("phone", PHONE, column, "kept"));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of(column, "other"));
        assertEquals(AccountLinkOutcome.IDENTIFIER_CONFLICT, service.linkPhone(app, PHONE).outcome());
        assertEquals("kept", column(mini, column));
        assertEquals("other", column(app, column));
    }

    @Test
    void signedInAccountWithAnotherNumberIsRefused() {
        member(Map.of("phone", PHONE));
        long app = member(Map.of("phone", "13800000002"));
        assertEquals(AccountLinkOutcome.IDENTIFIER_CONFLICT, service.linkPhone(app, PHONE).outcome());
    }

    @ParameterizedTest
    @CsvSource({"status,2", "del_flag,2", "status,0"})
    void frozenOrDeletedAccountOnEitherSideIsRefused(String column, int value) {
        long mini = member(Map.of("phone", PHONE));
        long app = member(Map.of("apple_id", "apple-1"));
        jdbc.update("UPDATE ums_member SET " + column + "=? WHERE id=?", value, mini);
        assertEquals(AccountLinkOutcome.ACCOUNT_UNAVAILABLE, service.linkPhone(app, PHONE).outcome());

        jdbc.update("UPDATE ums_member SET status=1, del_flag=0 WHERE id=?", mini);
        jdbc.update("UPDATE ums_member SET " + column + "=? WHERE id=?", value, app);
        assertEquals(AccountLinkOutcome.ACCOUNT_UNAVAILABLE, service.linkPhone(app, PHONE).outcome());
        assertEquals(AccountLinkOutcome.ACCOUNT_UNAVAILABLE, service.linkPhone(app, "13800000009").outcome());
        assertEquals("apple-1", column(app, "apple_id"));
    }

    @Test
    void accountFrozenAfterTheTicketWasIssuedIsRefused() {
        long mini = member(Map.of("phone", PHONE));
        long app = member(Map.of("apple_id", "apple-1"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();
        jdbc.update("UPDATE ums_member SET status=2 WHERE id=?", mini);
        assertEquals(AccountLinkOutcome.ACCOUNT_UNAVAILABLE, service.confirmJoin(app, ticket).outcome());
        assertEquals(0, audits());
    }

    @Test
    void numberReleasedAfterTheTicketWasIssuedNeedsANewProof() {
        long mini = member(Map.of("phone", PHONE));
        long app = member(Map.of("apple_id", "apple-1"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();
        jdbc.update("UPDATE ums_member SET phone=NULL WHERE id=?", mini);
        assertEquals(AccountLinkOutcome.TICKET_INVALID, service.confirmJoin(app, ticket).outcome());
        assertNull(column(app, "phone"));
    }

    // ---- 「空账号」的判定：每一类数据都必须拦住自动合并 ----

    @ParameterizedTest(name = "{0} {1} {2}")
    @CsvSource({
            // 订单：任何状态，含已取消与软删除
            "oms_order,member_id,status=0", "oms_order,member_id,status=4", "oms_order,member_id,del_flag=2",
            // 报名
            "cms_registration,member_id,payment_status=0", "cms_registration,member_id,payment_status=2",
            // 票
            "oms_ticket,member_id,",
            // 券
            "sms_coupon_history,member_id,", "cms_promo_code,assigned_member_id,", "cms_promo_code,used_member_id,",
            // 积分、余额流水、提现
            "ums_member_points_detail,member_id,event_type=3",
            "ums_member_balance_detail,member_id,", "ums_member_withdrawal,member_id,", "member_cash_withdraw,member_id,",
            // 俱乐部成员与归属
            "club_member,member_id,", "club,member_id,",
            // 帖子与评论
            "community_post,author_id,audience=PUBLIC;comment_policy=EVERYONE;lifecycle=DELETED;post_type=MOMENT;safety_labels_json={}",
            "ums_creative_square,member_id,",
            "community_post_comment,author_id,lifecycle=DELETED", "ums_comment,member_id,", "club_post_comment,member_id,",
            // 漫游、印章、游玩
            "roam_session,member_id,", "roam_stamp,member_id,", "player_run_session,member_id,",
            "player_node_progress,member_id,", "play_attempt_log,member_id,",
            // 单人关卡进度：列名是 owner_id，owner_type=1 才是会员
            "game_runtime_session,owner_id,owner_type=1",
            // 列名不以 member_id 结尾的其它会员数据
            "coop_order,to_id,to_type=merchant", "redemption,merchant_id,", "audit_task,submitter_id,biz_type=SQUARE",
            "product_role,entity_id,entity_type=MEMBER;slot=CONTENT",
            // 商家与能力
            "mms_merchant,member_id,", "member_capability,member_id,",
            // 待注销申请、发出的私信
            "account_deregistration,member_id,status=PENDING", "im_message,sender_id,"})
    void anyRowOfUserDataBlocksTheAutomaticJoin(String table, String column, String extra) {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        assertEquals(AccountLinkOutcome.CONFIRM_REQUIRED, service.linkPhone(app, PHONE).outcome(), "对照：没有这行时可合并");

        Map<String, Object> values = new LinkedHashMap<>();
        values.put(column, app);
        if (extra != null) {
            for (String pair : extra.split(";")) {
                values.put(pair.split("=")[0], pair.split("=")[1]);
            }
        }
        row(table, values);

        assertBlocked(app);
    }

    @ParameterizedTest
    @ValueSource(strings = {"balance=0.01", "balance=-0.01", "point=51", "point=1", "role='club'", "role='merchant'",
            "user_type=2", "deregister_status='PENDING'"})
    void memberFieldsThatProveUseBlockTheAutomaticJoin(String assignment) {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        jdbc.update("UPDATE ums_member SET " + assignment + " WHERE id=?", app);
        assertBlocked(app);
    }

    @Test
    void invitingSomeoneBlocksTheAutomaticJoin() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        member(Map.of("invite_user_id", String.valueOf(app)));
        assertBlocked(app);
    }

    /** 同一列也存队伍、俱乐部的编号；号码恰好等于会员号时不能误判成有数据。 */
    @Test
    void rowsOwnedByATeamOrClubWithTheSameNumberDoNotCount() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        row("game_runtime_session", Map.of("owner_id", app, "owner_type", 2));
        row("coop_order", Map.of("to_id", app, "to_type", "club"));
        row("product_role", Map.of("entity_id", app, "entity_type", "CLUB", "slot", "CONTENT"));
        row("audit_task", Map.of("submitter_id", app, "biz_type", "MEDIA_ASSET"));

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, mini).outcome());
        assertRetired(app);
    }

    @Test
    void aBusinessTableAddedLaterIsCheckedWithoutRegistration() {
        jdbc.execute("CREATE TABLE brand_new_feature(id BIGINT PRIMARY KEY, creator_member_id BIGINT)");
        try {
            long mini = member(Map.of("phone", PHONE));
            row("oms_order", Map.of("member_id", mini));
            long app = member(Map.of("apple_id", "apple-1"));
            jdbc.update("INSERT INTO brand_new_feature VALUES(1,?)", app);
            assertBlocked(app);
        } finally {
            jdbc.execute("DROP TABLE brand_new_feature");
        }
    }

    @Test
    void welcomePointsAndAutomaticRecordsStillCountAsEmpty() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = memberService.getOrCreateWechatMember("mini-new").getId();
        assertEquals(50L, ((Number) column(app, "point")).longValue());
        row("consent_record", Map.of("member_id", app));
        row("tms_browse_record", Map.of("member_id", app));
        row("im_message", Map.of("sender_id", 0, "receiver_id", app));
        row("account_deregistration", Map.of("member_id", app, "status", "CANCELLED"));
        jdbc.update("INSERT INTO _bak_20260705_oms_order VALUES(?)", app);
        jdbc.update("INSERT INTO club_member_bak_20260809 VALUES(?)", app);

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, mini).outcome());
        assertEquals(0L, ((Number) column(mini, "point")).longValue(), "注册赠送不重复计入保留账号");
    }

    @Test
    void appleAccountCodeAloneCountsAsEmptyAndFollowsTheKeptAccount() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        long earlier = member(Map.of("del_flag", 2));
        long other = member(Map.of("apple_id", "apple-3"));
        appleCode("code-app", app, null);
        appleCode("code-earlier", earlier, app);
        appleCode("code-mini", mini, null);
        appleCode("code-other", other, null);

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, mini).outcome());

        assertEquals(mini, codeHolder("code-app"));
        assertEquals(mini, codeHolder("code-earlier"), "更早合并进来的码一起走");
        assertEquals(mini, codeHolder("code-mini"));
        assertEquals(other, codeHolder("code-other"));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM platform_pass_apple_account WHERE account_code='code-mini' "
                + "AND joined_member_id IS NOT NULL", Integer.class), "保留账号自己的码不动");
    }

    @Test
    void appleTokenAloneCountsAsEmptyAndIsRevokedOnlyAfterTheKeptAccountIsGone() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        row("ums_member_apple_token", Map.of("member_id", app, "apple_sub", "apple-1", "refresh_token_enc", "enc-1",
                "revoke_status", "NONE"));

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(app, mini).outcome());

        assertEquals("apple-1", column(mini, "apple_id"));
        assertEquals(List.of(), dueRevocations(), "保留账号还在用这个 Apple id，不能撤销");

        jdbc.update("UPDATE ums_member SET del_flag=2, apple_id=NULL WHERE id=?", mini);
        assertEquals(List.of(app), dueRevocations(), "保留账号注销后，合并前的令牌也要撤销");
    }

    private static List<Long> dueRevocations() {
        return sessions.getMapper(UmsMemberAppleTokenMapper.class).selectDueRevocations(new Date(), 10, 50).stream()
                .map(UmsMemberAppleToken::getMemberId).toList();
    }

    @Test
    void aBoughtPassStillBlocksTheAutomaticJoin() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        appleCode("code-app", app, null);
        row("platform_pass_order", Map.of("member_id", app, "channel", "JSAPI"));

        assertBlocked(app);
        assertEquals(app, codeHolder("code-app"));
    }

    // ---- 并发与原子性 ----

    @Test
    void sameTicketConfirmedTwiceAtOnceJoinsOnce() throws Exception {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();

        List<AccountLinkOutcome> outcomes = together(() -> service.confirmJoin(app, ticket).outcome(),
                () -> service.confirmJoin(app, ticket).outcome());

        assertEquals(1, outcomes.stream().filter(AccountLinkOutcome.JOINED::equals).count(), outcomes.toString());
        assertTrue(outcomes.contains(AccountLinkOutcome.TICKET_INVALID), outcomes.toString());
        assertEquals(1, audits());
    }

    @Test
    void twoAccountsClaimingOneFreeNumberAtOnceLeaveOneHolder() throws Exception {
        for (int round = 0; round < 10; round++) {
            String phone = "1390000000" + round;
            long one = member(Map.of());
            long two = member(Map.of());
            List<AccountLinkOutcome> outcomes = together(() -> service.linkPhone(one, phone).outcome(),
                    () -> service.linkPhone(two, phone).outcome());
            assertEquals(1, outcomes.stream().filter(AccountLinkOutcome.LINKED::equals).count(), outcomes.toString());
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM ums_member WHERE phone=?", Integer.class, phone));
        }
        assertTrue(registry.latches.isEmpty());
    }

    @Test
    void twoAccountsJoiningTheSameAccountAtOnceStayConsistent() throws Exception {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long one = member(Map.of("apple_id", "apple-1"));
        long two = member(Map.of("apple_id", "apple-2"));
        String first = service.linkPhone(one, PHONE).linkTicket();
        String second = service.linkPhone(two, PHONE).linkTicket();

        List<AccountLinkOutcome> outcomes = together(() -> service.confirmJoin(one, first).outcome(),
                () -> service.confirmJoin(two, second).outcome());

        assertEquals(1, outcomes.stream().filter(AccountLinkOutcome.JOINED::equals).count(), outcomes.toString());
        assertEquals(1, audits());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM ums_member WHERE phone=?", Integer.class, PHONE));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM ums_member WHERE id IN (?,?) AND del_flag=0",
                Integer.class, one, two));
    }

    @Test
    void dataCommittedWhileTheJoinWaitsForTheLockIsSeen() throws Exception {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();
        ExecutorService worker = Executors.newSingleThreadExecutor();
        try (Connection checkout = fixtures.getConnection(); Statement statement = checkout.createStatement()) {
            checkout.setAutoCommit(false);
            statement.execute("SELECT id FROM ums_member WHERE id=" + mini + " FOR UPDATE");
            Future<AccountLinkResult> join = worker.submit(() -> service.confirmJoin(app, ticket));
            awaitLockWait();
            statement.execute(insertSql("cms_registration", Map.of("member_id", app)));
            checkout.commit();
            assertEquals(AccountLinkOutcome.REVIEW_REQUIRED, join.get(20, TimeUnit.SECONDS).outcome());
        } finally {
            worker.shutdownNow();
        }
        assertEquals(1, active(app));
        assertEquals(0, audits());
    }

    @Test
    void failureAtTheLastStepRollsEverythingBack() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();
        jdbc.update("INSERT INTO account_link_audit(survivor_member_id,retired_member_id,requested_by_member_id,create_time) "
                + "VALUES(1,?,1,NOW())", app);
        List<Map<String, Object>> before = members();

        assertThrows(DuplicateKeyException.class, () -> service.confirmJoin(app, ticket));

        assertEquals(before, members());
        assertTrue(registry.latches.isEmpty());
    }

    @Test
    void busySessionLatchIsReportedAndReleased() {
        long mini = member(Map.of("phone", PHONE));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        String ticket = service.linkPhone(app, PHONE).linkTicket();
        registry.latches.put(app, "someone-else");
        assertEquals(AccountLinkOutcome.BUSY, service.confirmJoin(app, ticket).outcome());
        assertEquals(Map.of(app, "someone-else"), registry.latches);
        assertEquals(0, audits());
    }

    // ---- 小程序登录 ----

    @Test
    void miniProgramSignInStoresUnionIdOnce() {
        UmsMember created = service.resolveWechatMember("mini-1", "union-1");
        assertEquals("union-1", column(created.getId(), "union_id"));
        assertEquals(created.getId(), service.resolveWechatMember("mini-1", "union-changed").getId());
        assertEquals("union-1", column(created.getId(), "union_id"));
        assertTrue(registry.revoked.isEmpty());
    }

    @Test
    void miniProgramSignInWithoutUnionIdIsUnchanged() {
        UmsMember created = service.resolveWechatMember("mini-1", "");
        assertEquals(created.getId(), memberService.getOrCreateWechatMember("mini-1").getId());
        assertNull(column(created.getId(), "union_id"));
    }

    @Test
    void miniProgramSignInFindsTheAppAccountByUnionId() {
        long app = member(Map.of("app_open_id", "app-1", "union_id", "union-1"));
        assertEquals(app, service.resolveWechatMember("mini-1", "union-1").getId());
        assertEquals("mini-1", column(app, "wx_open_id"));
        assertEquals(1, members().size());
        assertEquals(app, service.resolveWechatMember("mini-1", "union-1").getId());
    }

    @Test
    void unionIdHeldElsewhereIsNeverDuplicated() {
        long existing = member(Map.of("wx_open_id", "mini-1"));
        long app = member(Map.of("union_id", "union-1"));
        assertEquals(existing, service.resolveWechatMember("mini-1", "union-1").getId());
        assertNull(column(existing, "union_id"));
        assertNull(column(app, "wx_open_id"));
    }

    @Test
    void unionIdHolderWithAnotherMiniProgramOpenIdIsLeftAlone() {
        long holder = member(Map.of("union_id", "union-1", "wx_open_id", "mini-other"));
        UmsMember created = service.resolveWechatMember("mini-1", "union-1");
        assertNotEquals(holder, created.getId());
        assertNull(column(created.getId(), "union_id"));
        assertEquals("mini-other", column(holder, "wx_open_id"));
    }

    @Test
    void frozenUnionIdHolderIsReturnedUnchangedForRefusal() {
        long app = member(Map.of("union_id", "union-1", "status", 2));
        UmsMember found = service.resolveWechatMember("mini-1", "union-1");
        assertEquals(app, found.getId());
        assertEquals(2L, found.getStatus());
        assertNull(column(app, "wx_open_id"));
    }

    @Test
    void simultaneousMiniProgramSignInsReachOneAccount() throws Exception {
        long app = member(Map.of("union_id", "union-1"));
        List<Long> ids = together(() -> service.resolveWechatMember("mini-1", "union-1").getId(),
                () -> service.resolveWechatMember("mini-1", "union-1").getId());
        assertEquals(List.of(app, app), ids);
        assertEquals(1, members().size());
    }

    // ---- 夹具 ----

    // ---- 使用数据开关随人走 ----

    private static void choice(long member, boolean enabled, String changedAt) {
        jdbc.update("INSERT INTO member_analytics_preference(member_id,enabled,changed_at) VALUES(?,?,?)",
                member, enabled ? 1 : 0, changedAt);
    }

    private static Map<String, Object> choiceOf(long member) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT enabled, changed_at FROM member_analytics_preference WHERE member_id=?", member);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private static void derivedData(long member) {
        row("member_interest_profile", Map.of("member_id", member));
        row("recommendation_score_daily", Map.of("member_id", member, "candidate_type", "topic", "candidate_id", 1));
    }

    private static int derivedRows(long member) {
        return jdbc.queryForObject("SELECT (SELECT COUNT(*) FROM member_interest_profile WHERE member_id=?)"
                + " + (SELECT COUNT(*) FROM recommendation_score_daily WHERE member_id=?)", Integer.class, member, member);
    }

    /** 关掉使用数据时删已存记录的开关(chengyin.analytics.erase-events-on-opt-out.enabled),接到被测的开关服务上。 */
    private void erasure(boolean enabled, DataSourceTransactionManager transactions) {
        ReflectionTestUtils.setField(analyticsPreferences, "usageDataErasure",
                new com.chengyinhub.business.service.impl.UsageDataErasureService(enabled,
                        sessions.getMapper(MemberAnalyticsPreferenceMapper.class),
                        sessions.getMapper(com.chengyinhub.business.mapper.BizEventLogMapper.class),
                        sessions.getMapper(com.chengyinhub.business.mapper.TmsBrowseRecordMapper.class), transactions));
    }

    private static void storedRecords(long member, String createdAt) {
        jdbc.update("INSERT INTO biz_event_log(event_name,member_id,idempotency_key,occurred_at,create_time)"
                + " VALUES('content_view',?,?,?,?)", member, "k-" + member + "-" + createdAt, createdAt, createdAt);
        jdbc.update("INSERT INTO tms_browse_record(member_id,browse_type,target_id,browse_time) VALUES(?,2,1,?)",
                member, createdAt);
    }

    private static int storedRows(long member) {
        return jdbc.queryForObject("SELECT (SELECT COUNT(*) FROM biz_event_log WHERE member_id=?)"
                + " + (SELECT COUNT(*) FROM tms_browse_record WHERE member_id=?)", Integer.class, member, member);
    }

    private static List<String> history(long member) {
        return jdbc.queryForList("SELECT CONCAT(event_type,'/',scene) FROM consent_record"
                + " WHERE member_id=? AND doc_type='usage_data' ORDER BY id", String.class, member);
    }

    /** 小程序账号有订单(有数据,保留);App 账号是空的,只动过使用数据开关。 */
    private long[] miniWithDataAndEmptyApp() {
        long mini = member(Map.of("phone", PHONE, "wx_open_id", "mini-1"));
        row("oms_order", Map.of("member_id", mini));
        long app = member(Map.of("apple_id", "apple-1"));
        return new long[] {mini, app};
    }

    @Test
    void anAppAccountThatOnlyTouchedTheSwitchCanStillBeJoined() {
        long[] ids = miniWithDataAndEmptyApp();
        choice(ids[1], true, "2026-12-01 10:00:00");
        long before = System.currentTimeMillis() - 1000;

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());

        assertRetired(ids[1]);
        assertNull(choiceOf(ids[1]), "停用账号的行删除");
        Map<String, Object> kept = choiceOf(ids[0]);
        assertEquals(1, ((Number) kept.get("enabled")).intValue());
        assertTrue(((java.time.LocalDateTime) kept.get("changed_at")).atZone(java.time.ZoneId.systemDefault())
                .toInstant().toEpochMilli() >= before, "「开」从合并时刻算,此前排队的事件不收:" + kept);
    }

    @Test
    void offOnTheRetiredAccountTurnsTheKeptAccountOffAndRemovesItsProfile() {
        long[] ids = miniWithDataAndEmptyApp();
        derivedData(ids[0]);
        choice(ids[1], false, "2026-12-20 10:00:00");

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());

        assertEquals(0, ((Number) choiceOf(ids[0]).get("enabled")).intValue());
        assertEquals(java.time.LocalDateTime.parse("2026-12-20T10:00:00"), choiceOf(ids[0]).get("changed_at"));
        assertEquals(0, derivedRows(ids[0]), "与 /set false 同一段清理:画像与推荐分删除");
        assertNull(choiceOf(ids[1]));
    }

    @Test
    void whenBothAccountsChoseOffWins() {
        long[] ids = miniWithDataAndEmptyApp();
        derivedData(ids[0]);
        choice(ids[0], true, "2026-12-01 10:00:00");
        choice(ids[1], false, "2026-12-20 10:00:00");
        assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());
        assertEquals(0, ((Number) choiceOf(ids[0]).get("enabled")).intValue(), "停用账号关、保留账号开 → 关");
        assertEquals(0, derivedRows(ids[0]));
        assertNull(choiceOf(ids[1]));
    }

    @Test
    void whenTheKeptAccountIsOffItStaysOffWhateverTheOtherChose() {
        long[] ids = miniWithDataAndEmptyApp();
        derivedData(ids[0]);
        choice(ids[0], false, "2026-12-05 10:00:00");
        choice(ids[1], true, "2026-12-20 10:00:00");
        assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());
        assertEquals(0, ((Number) choiceOf(ids[0]).get("enabled")).intValue(), "保留账号关、停用账号开 → 关");
        assertEquals(java.time.LocalDateTime.parse("2026-12-05T10:00:00"), choiceOf(ids[0]).get("changed_at"));
        assertEquals(0, derivedRows(ids[0]));
        assertNull(choiceOf(ids[1]));
    }

    @Test
    void whenOnlyTheKeptAccountChoseNothingChanges() {
        long[] ids = miniWithDataAndEmptyApp();
        derivedData(ids[0]);
        choice(ids[0], true, "2026-12-05 10:00:00");
        assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());
        assertEquals(java.time.LocalDateTime.parse("2026-12-05T10:00:00"), choiceOf(ids[0]).get("changed_at"));
        assertEquals(1, ((Number) choiceOf(ids[0]).get("enabled")).intValue());
        assertEquals(2, derivedRows(ids[0]), "停用账号没有行:什么都不动");
    }

    @Test
    void whenOffWinsWithErasureOnTheStoredRecordsOfBothAccountsGo() {
        erasure(true, new DataSourceTransactionManager(pool));
        try {
            long[] ids = miniWithDataAndEmptyApp();
            long other = member(Map.of("apple_id", "apple-other"));
            storedRecords(ids[0], "2026-12-01 10:00:00");
            storedRecords(ids[1], "2026-12-02 10:00:00");
            storedRecords(other, "2026-12-02 10:00:00");
            choice(ids[0], true, "2026-12-01 10:00:00");
            choice(ids[1], false, "2026-12-20 10:00:00");

            assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());

            assertEquals(0, ((Number) choiceOf(ids[0]).get("enabled")).intValue());
            assertEquals(0, storedRows(ids[0]), "保留账号合并前的已存记录删除");
            assertEquals(0, storedRows(ids[1]), "停用账号的已存记录删除");
            assertEquals(2, storedRows(other), "别人的不动");
            assertNull(jdbc.queryForObject("SELECT erase_events_before FROM member_analytics_preference WHERE member_id=?",
                    java.sql.Timestamp.class, ids[0]), "删完清掉待删");
            assertEquals(List.of("REVOKE/account_link"), history(ids[0]), "保留账号由开变关:一条选择历史");
        } finally {
            erasure(false, new DataSourceTransactionManager(pool));
        }
    }

    @Test
    void whenOffWinsWithErasureOffStoredRecordsStayAsToday() {
        long[] ids = miniWithDataAndEmptyApp();
        storedRecords(ids[0], "2026-12-01 10:00:00");
        storedRecords(ids[1], "2026-12-02 10:00:00");
        choice(ids[1], false, "2026-12-20 10:00:00");

        assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());

        assertEquals(2, storedRows(ids[0]));
        assertEquals(2, storedRows(ids[1]));
        assertNull(choiceOf(ids[1]), "开关关着:停用账号的行照旧删除");
        assertEquals(List.of("REVOKE/account_link"), history(ids[0]), "没选过 → 关:一条选择历史");
    }

    @Test
    void withoutTheSwitchTableJoiningWorksAsBefore() {
        long[] ids = miniWithDataAndEmptyApp();
        jdbc.execute("RENAME TABLE member_analytics_preference TO member_analytics_preference_later");
        try {
            assertEquals(AccountLinkOutcome.JOINED, joinFrom(ids[1], ids[0]).outcome());
            assertRetired(ids[1]);
        } finally {
            jdbc.execute("RENAME TABLE member_analytics_preference_later TO member_analytics_preference");
        }
    }

    @Test
    void ifCarryingTheChoiceFailsTheWholeJoinIsRolledBack() {
        long[] ids = miniWithDataAndEmptyApp();
        derivedData(ids[0]);
        choice(ids[1], false, "2026-12-20 10:00:00");
        AccountLinkResult asked = service.linkPhone(ids[1], PHONE);
        assertEquals(AccountLinkOutcome.CONFIRM_REQUIRED, asked.outcome());
        jdbc.execute("RENAME TABLE recommendation_score_daily TO recommendation_score_daily_gone");
        try {
            assertThrows(RuntimeException.class, () -> service.confirmJoin(ids[1], asked.linkTicket()));
        } finally {
            jdbc.execute("RENAME TABLE recommendation_score_daily_gone TO recommendation_score_daily");
        }
        assertEquals(1, active(ids[1]), "停用没有发生");
        assertEquals(0, audits());
        assertEquals(0, ((Number) choiceOf(ids[1]).get("enabled")).intValue(), "停用账号的选择还在");
        assertNull(choiceOf(ids[0]), "保留账号没有被写");
        assertEquals(2, derivedRows(ids[0]));
    }

    private AccountLinkResult joinFrom(long memberId, long expectedSurvivor) {
        AccountLinkResult asked = service.linkPhone(memberId, PHONE);
        assertEquals(AccountLinkOutcome.CONFIRM_REQUIRED, asked.outcome());
        assertNull(asked.memberId());
        assertTrue(registry.revoked.isEmpty(), "确认前不影响任何登录");
        AccountLinkResult joined = service.confirmJoin(memberId, asked.linkTicket());
        assertEquals(expectedSurvivor, joined.memberId());
        return joined;
    }

    private void assertBlocked(long memberId) {
        List<Map<String, Object>> before = members();
        AccountLinkResult result = service.linkPhone(memberId, PHONE);
        assertEquals(AccountLinkOutcome.REVIEW_REQUIRED, result.outcome());
        assertNull(result.linkTicket());
        assertEquals(before, members());
        assertEquals(0, audits());
    }

    private void assertRetired(long memberId) {
        assertEquals(2, ((Number) column(memberId, "del_flag")).intValue());
        for (Object value : identifiers(memberId)) {
            assertNull(value);
        }
        assertNull(column(memberId, "password"));
    }

    private static List<Object> identifiers(long memberId) {
        List<Object> values = new ArrayList<>();
        for (String name : List.of("phone", "wx_open_id", "union_id", "apple_id", "app_open_id")) {
            values.add(column(memberId, name));
        }
        return values;
    }

    private static int active(long memberId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM ums_member WHERE id=? AND status=1 AND del_flag=0",
                Integer.class, memberId);
    }

    private static Object column(long memberId, String name) {
        return jdbc.queryForMap("SELECT " + name + " AS v FROM ums_member WHERE id=?", memberId).get("v");
    }

    private static List<Map<String, Object>> members() {
        return jdbc.queryForList("SELECT * FROM ums_member ORDER BY id");
    }

    private static int audits() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM account_link_audit", Integer.class);
    }

    private static Map<String, Object> audit() {
        return jdbc.queryForMap("SELECT * FROM account_link_audit");
    }

    private static long member(Map<String, ?> values) {
        Map<String, Object> row = new LinkedHashMap<>(values);
        // 生产里未绑定手机号的账号存空串或 NULL，两种都要能处理；这里用 NULL，getOrCreate 走空串。
        row.putIfAbsent("phone", null);
        jdbc.update("INSERT INTO ums_member(" + String.join(",", row.keySet()) + ") VALUES("
                + String.join(",", java.util.Collections.nCopies(row.size(), "?")) + ")", row.values().toArray());
        return jdbc.queryForObject("SELECT MAX(id) FROM ums_member", Long.class);
    }

    private static void appleCode(String code, long memberId, Long joinedMemberId) {
        jdbc.update("INSERT INTO platform_pass_apple_account(account_code,member_id,joined_member_id) VALUES(?,?,?)",
                code, memberId, joinedMemberId);
    }

    /** 与 PlatformPassMapper.selectMemberIdByAppleAccountCode 同一口径。 */
    private static long codeHolder(String code) {
        return jdbc.queryForObject("SELECT COALESCE(joined_member_id, member_id) FROM platform_pass_apple_account "
                + "WHERE account_code=?", Long.class, code);
    }

    private static void row(String table, Map<String, ?> values) {
        jdbc.execute(insertSql(table, values));
    }

    /** 其余 NOT NULL 且无默认值的列按类型补占位值，让真实表结构接受这一行。 */
    private static String insertSql(String table, Map<String, ?> values) {
        Map<String, String> columns = new LinkedHashMap<>();
        for (Map<String, Object> column : jdbc.queryForList("SELECT column_name AS name, data_type AS type, "
                + "column_type AS full_type FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? "
                + "AND is_nullable='NO' AND column_default IS NULL AND extra NOT LIKE '%auto_increment%' "
                + "AND extra NOT LIKE '%GENERATED%'", table)) {
            String type = column.get("type").toString();
            columns.put(column.get("name").toString(), switch (type) {
                case "datetime", "timestamp" -> "NOW()";
                case "date" -> "CURDATE()";
                case "json" -> "'{}'";
                case "char", "varchar", "text", "mediumtext", "longtext" -> "'x'";
                default -> "1";
            });
        }
        values.forEach((name, value) -> columns.put(name, "'" + value + "'"));
        return "INSERT INTO " + table + "(" + String.join(",", columns.keySet()) + ") VALUES("
                + String.join(",", columns.values()) + ")";
    }

    private static String createTable(String sql, String table) {
        Matcher matcher = Pattern.compile("CREATE TABLE (?:IF NOT EXISTS )?`?" + table + "`?\\s*\\(.*?\\n\\)(?:'[^']*'|[^;'])*",
                Pattern.DOTALL | Pattern.CASE_INSENSITIVE).matcher(sql);
        assertTrue(matcher.find(), "仓库里没有建表语句：" + table);
        return matcher.group();
    }

    private static String migrationCreating(String table) throws Exception {
        Pattern create = Pattern.compile("CREATE TABLE (?:IF NOT EXISTS )?`?" + table + "`?\\s*\\(", Pattern.CASE_INSENSITIVE);
        try (var files = Files.list(REPO.resolve("chengyinhub-admin/sql"))) {
            for (Path file : files.filter(f -> f.getFileName().toString().startsWith("migration_")).sorted().toList()) {
                String sql = Files.readString(file, StandardCharsets.UTF_8);
                if (create.matcher(sql).find()) return sql;
            }
        }
        throw new IllegalStateException("仓库里没有建表迁移：" + table);
    }

    private static void awaitLockWait() throws InterruptedException {
        // innodb_trx 的内部缓存只在 100ms 内没人读时才刷新，轮询间隔必须更长。
        for (int i = 0; i < 50; i++) {
            if (jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.innodb_trx WHERE trx_state='LOCK WAIT'",
                    Integer.class) > 0) return;
            Thread.sleep(200);
        }
        fail("合并没有等待会员行锁");
    }

    private static <T> List<T> together(Callable<T> one, Callable<T> two) throws Exception {
        ExecutorService workers = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<T> first = workers.submit(() -> { start.await(); return one.call(); });
            Future<T> second = workers.submit(() -> { start.await(); return two.call(); });
            start.countDown();
            return List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS));
        } finally {
            workers.shutdownNow();
        }
    }

    /** 只保留门闩语义：同一会员同时只能有一个变更，开启即撤销旧会话。 */
    private static final class FakeSessions implements IAppSessionRegistryService {
        private final List<Long> revoked = java.util.Collections.synchronizedList(new ArrayList<>());
        private final Map<Long, String> latches = new ConcurrentHashMap<>();

        @Override public String beginMemberMutation(Long memberId) {
            String id = java.util.UUID.randomUUID().toString();
            if (latches.putIfAbsent(memberId, id) != null) throw new ServiceException("busy");
            revokeAll(memberId);
            return id;
        }
        @Override public void finishMemberMutation(Long memberId, String mutationId) {
            assertTrue(latches.remove(memberId, mutationId));
        }
        @Override public void revokeAll(Long memberId) { revoked.add(memberId); }
        @Override public boolean endOtherSessions(com.chengyinhub.common.core.domain.model.LoginAppUser session) { return true; }
        @Override public long currentOrCreateEpoch(Long memberId) { return 1L; }
        @Override public boolean isCurrentEpoch(Long memberId, Long epoch) { return true; }
        @Override public void registerToken(Long memberId, String token, long ttlMillis) { }
        @Override public void unregisterToken(Long memberId, String token) { }
        @Override public java.util.Set<String> listTokens(Long memberId) { return java.util.Set.of(); }
        @Override public void finishMemberMutationAfterTransaction(Long memberId, String mutationId) {
            finishMemberMutation(memberId, mutationId);
        }
    }
}
