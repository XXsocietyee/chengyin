package com.chengyinhub.business.it;

import com.alibaba.druid.pool.DruidDataSource;
import com.alibaba.druid.wall.WallConfig;
import com.alibaba.druid.wall.WallFilter;
import com.chengyinhub.business.accountlink.AccountDataInspector;
import com.chengyinhub.business.accountlink.AccountLinkOutcome;
import com.chengyinhub.business.accountlink.AccountLinkResult;
import com.chengyinhub.business.accountlink.AccountLinkReviewService;
import com.chengyinhub.business.accountlink.AccountLinkReviewService.PhoneProof;
import com.chengyinhub.business.accountlink.AccountLinkService;
import com.chengyinhub.business.accountlink.AccountMergeService;
import com.chengyinhub.business.accountlink.MemberColumn;
import com.chengyinhub.business.accountlink.MergePreview;
import com.chengyinhub.business.accountlink.MergeRows;
import com.chengyinhub.business.accountlink.mapper.AccountLinkMapper;
import com.chengyinhub.business.accountlink.mapper.AccountLinkReviewMapper;
import com.chengyinhub.business.accountlink.mapper.AccountMergeMapper;
import com.chengyinhub.business.mapper.MemberGrowthMapper;
import com.chengyinhub.business.mapper.PlayerGrowthMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

/** 客服合并两个都有内容的账号：真 MySQL、清单里每张表的真实建表语句、真 mapper，经过与生产相同开关的 Druid wall。 */
class AccountMergeMySqlIT {
    private static final String PHONE = "13800000001";
    private static final String REQUESTER = "REQUESTER";
    private static final String HOLDER = "PHONE_HOLDER";
    private static final Path REPO = Files.isDirectory(Path.of("sql/xmas-seed-parts-20261210"))
            ? Path.of("") : Path.of("..");
    /** 建表之后才加上、且影响「同一项」判断或拦截条件的列与唯一键。 */
    private static final List<String> LATER_MIGRATIONS = List.of("migration_app_open_id.sql",
            "migration_wechat_identity_unique_20261013.sql", "migration_20261213_newcomer_promo_code.sql",
            "migration_20261012_topic_like_unique.sql", "migration_20261023_creative_square_like_unique.sql",
            "migration_20260821_commerce_order_idempotency.sql", "migration_roam_session_recovery_20260913.sql",
            "migration_20260913_creative_square_publish_request_id.sql", "migration_20260821_member_address_idempotency.sql",
            "migration_20260913_member_follow_unique_pair.sql",
            "migration_20261012_exp_reward_reversal.sql", "migration_20261113_platform_pass_hardening.sql",
            "migration_member_visited_poi_poi_key_20261022.sql", "migration_20261012_roam_claim_fingerprints.sql",
            "migration_20261222_account_link.sql", "migration_20261222_account_link_support.sql");

    /** 清单原文：表.列、处理、内容、规则、理由。 */
    private static final List<String[]> RULES = new ArrayList<>();
    private static JdbcTemplate jdbc;
    private static DruidDataSource pool;
    private static SqlSessionTemplate sessions;
    private static int sequence = 1000;
    private static final Set<String> TOUCHED = new TreeSet<>(List.of("account_link_review", "account_link_change", "account_link_audit",
            "ums_member_points_detail"));

    private final AccountLinkMySqlIT.FakeSessions registry = new AccountLinkMySqlIT.FakeSessions();
    private AccountLinkReviewService reviews;
    private AccountLinkService links;
    private AccountMergeService merges;
    /** 持有手机号的小程序账号；发起申请的 App 账号；无关的第三人。 */
    private long mini;
    private long app;
    private long stranger;

    @BeforeAll
    static void createSchema() throws Exception {
        for (String line : new ClassPathResource("accountlink/member-columns.tsv")
                .getContentAsString(StandardCharsets.UTF_8).split("\n")) {
            // 这张表的建表语句嵌在动态 SQL 字符串里，这里建不出来；规则与同类商家表相同
            if (!line.startsWith("#") && !line.startsWith("merchant_aftercare_response.")) RULES.add(line.split("\t"));
        }
        DriverManagerDataSource fixtures = new DriverManagerDataSource(
                MybatisItDatabase.url("account_merge") + "&sessionVariables=FOREIGN_KEY_CHECKS=0",
                MybatisItDatabase.user(), MybatisItDatabase.password());
        jdbc = new JdbcTemplate(fixtures);
        String base = Files.readString(REPO.resolve("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        Set<String> tables = RULES.stream().map(rule -> rule[0].split("\\.")[0]).filter(
                table -> !table.startsWith("account_link_")).collect(Collectors.toCollection(TreeSet::new));
        List<String> migrations = new ArrayList<>();
        try (var files = Files.list(REPO.resolve("chengyinhub-admin/sql"))) {
            for (Path file : files.filter(f -> f.getFileName().toString().startsWith("migration_")).sorted().toList()) {
                migrations.add(Files.readString(file, StandardCharsets.UTF_8));
            }
        }
        // 下面有一份迁移会顺带登记定时任务
        tables.add("sys_job");
        try (Connection connection = fixtures.getConnection(); Statement statement = connection.createStatement()) {
            for (String table : tables) {
                boolean inBase = java.util.regex.Pattern.compile("CREATE TABLE `?" + table + "`?\\s*\\(").matcher(base).find();
                // 指向清单以外的表的外键去掉；清单里要转移的列都没有外键
                statement.execute(AccountLinkMySqlIT.createTable(
                        inBase ? base : creating(migrations, table), table)
                        .replaceAll("(?is),\\s*(?:constraint\\s+\\S+\\s+)?foreign\\s+key\\s*\\([^)]*\\)\\s*references\\s+\\S+\\s*\\([^)]*\\)"
                                + "(?:\\s+on\\s+(?:delete|update)\\s+(?:restrict|cascade|no\\s+action|set\\s+null))*", "")
                        // CHECK 名在库内唯一，历史迁移里有重名
                        .replaceAll("(?i)constraint\\s+\\S+\\s+check", "check"));
            }
            for (String migration : LATER_MIGRATIONS) {
                ScriptUtils.executeSqlScript(connection,
                        new FileSystemResource(REPO.resolve("chengyinhub-admin/sql/" + migration)));
            }
            // 夹具只填被测的列；要转移的表里与会员列有关的 CHECK 照常生效
            String blockTables = RULES.stream().filter(rule -> rule[1].equals("BLOCK"))
                    .map(rule -> "'" + rule[0].split("\\.")[0] + "'").collect(Collectors.joining(","));
            for (Map<String, Object> check : jdbc.queryForList("SELECT t.table_name AS t, c.constraint_name AS n "
                    + "FROM information_schema.check_constraints c JOIN information_schema.table_constraints t "
                    + "ON t.constraint_schema=c.constraint_schema AND t.constraint_name=c.constraint_name "
                    + "WHERE c.constraint_schema=DATABASE() AND (c.check_clause NOT LIKE '%member_id%' "
                    + "OR t.table_name IN (" + blockTables + "))")) {
                statement.execute("ALTER TABLE `" + check.get("t") + "` ALTER CHECK `" + check.get("n") + "` NOT ENFORCED");
            }
        }
        // 少数后来才加的商家、结算列不在上面的建表语句里；要转移的列一个都不能少
        Set<String> live = new java.util.HashSet<>(jdbc.queryForList("SELECT CONCAT(table_name,'.',column_name) "
                + "FROM information_schema.columns WHERE table_schema=DATABASE()", String.class));
        assertEquals(List.of(), RULES.stream().filter(rule -> movable(rule) && !live.contains(rule[0])).map(rule -> rule[0]).toList());
        RULES.removeIf(rule -> !live.contains(rule[0]));
        assertTrue(RULES.size() > 390, "实际核对的列数：" + RULES.size());
        WallConfig wall = new WallConfig();
        wall.setMultiStatementAllow(false);
        WallFilter filter = new WallFilter();
        filter.setDbType("mysql");
        filter.setConfig(wall);
        filter.setThrowException(true);
        pool = new DruidDataSource();
        pool.setUrl(MybatisItDatabase.url("account_merge"));
        pool.setUsername(MybatisItDatabase.user());
        pool.setPassword(MybatisItDatabase.password());
        pool.setMaxActive(8);
        pool.setProxyFilters(List.of(filter));
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(pool);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/UmsMemberMapper.xml"),
                new ClassPathResource("mapper/business/MemberGrowthMapper.xml"),
                new ClassPathResource("mapper/business/PlayerGrowthMapper.xml"),
                new ClassPathResource("mapper/accountlink/AccountLinkMapper.xml"),
                new ClassPathResource("mapper/accountlink/AccountLinkReviewMapper.xml"),
                new ClassPathResource("mapper/accountlink/AccountMergeMapper.xml"));
        sessions = new SqlSessionTemplate(factory.getObject());
    }

    private static String creating(List<String> migrations, String table) {
        java.util.regex.Pattern create = java.util.regex.Pattern.compile("CREATE TABLE (?:IF NOT EXISTS )?`?" + table
                + "`?\\s*\\(", java.util.regex.Pattern.CASE_INSENSITIVE);
        return migrations.stream().filter(sql -> create.matcher(sql).find()).findFirst()
                .orElseThrow(() -> new IllegalStateException("仓库里没有建表迁移：" + table));
    }

    @AfterAll
    static void dropSchema() {
        if (pool != null) pool.close();
        if (jdbc != null) jdbc.execute("DROP DATABASE `" + MybatisItDatabase.databaseName("account_merge") + "`");
    }

    @BeforeEach
    void reset() {
        jdbc.execute((java.sql.Connection connection) -> {
            try (Statement statement = connection.createStatement()) {
                // 三百多张表逐张清太慢：只清上一个用例写过的，转移不会让数据出现在别的表里
                for (String name : TOUCHED) statement.addBatch("DELETE FROM `" + name + "`");
                statement.executeBatch();
            }
            return null;
        });
        wire(true);
        mini = member("phone", PHONE, "wx_open_id", "mini-1");
        app = member("apple_id", "apple-1");
        stranger = member("wx_open_id", "mini-9");
    }

    private void wire(boolean enabled) {
        AccountLinkMapper mapper = sessions.getMapper(AccountLinkMapper.class);
        AccountLinkReviewMapper reviewMapper = sessions.getMapper(AccountLinkReviewMapper.class);
        AccountDataInspector inspector = new AccountDataInspector(mapper);
        reviews = new AccountLinkReviewService(reviewMapper, AccountLinkMySqlIT.CRYPTO, enabled);
        links = new AccountLinkService(mapper, sessions.getMapper(UmsMemberMapper.class), mock(IUmsMemberService.class),
                inspector, registry, mock(RedisCache.class), new DataSourceTransactionManager(pool), reviews);
        merges = new AccountMergeService(links, reviews, reviewMapper, mapper, sessions.getMapper(AccountMergeMapper.class),
                sessions.getMapper(UmsMemberMapper.class), sessions.getMapper(MemberGrowthMapper.class),
                sessions.getMapper(PlayerGrowthMapper.class), inspector, AccountLinkMySqlIT.CRYPTO);
    }

    // ---- 转移 ----

    /** 清单里每个 MOVE / MERGE 列各放一行，三个账号都有；只有停用账号的变成保留账号的，第三人一行不动。 */
    @Test
    void everyMovableColumnMovesAndOtherPeopleStayUntouched() {
        Map<String, Object> rows = new LinkedHashMap<>();
        for (String[] rule : RULES) {
            if (!movable(rule) || special(rule[0])) continue;
            rows.put(rule[0], row(rule[0], app));
            row(rule[0], stranger);
        }
        long invited = member("invite_user_id", String.valueOf(app));
        Map<String, Integer> before = ownedRows(stranger);
        long review = open();

        MergePreview preview = merges.preview(review, HOLDER);
        assertEquals(List.of(), preview.blocks());
        approve(review, HOLDER);

        for (String key : rows.keySet()) {
            String[] name = key.split("\\.");
            assertEquals(0, count(name[0], name[1], app), key + " 没有转走");
            assertEquals(1, count(name[0], name[1], mini), key + " 没有到保留账号");
        }
        assertEquals(String.valueOf(mini), value("ums_member", "invite_user_id", invited));
        assertEquals(before, ownedRows(stranger));
        // 每一行都能找回：反向执行留痕就回到原归属
        assertEquals(rows.size() + 1, jdbc.queryForObject("SELECT COUNT(*) FROM account_link_change WHERE review_id=? "
                + "AND old_member_id=? AND old_value IS NULL", Integer.class, review, app));
        assertRetired(app);
        assertEquals("apple-1", value("ums_member", "apple_id", mini));
        assertEquals("mini-1", value("ums_member", "wx_open_id", mini));
    }

    @Test
    void theAccountWithoutThePhoneCanBeKeptToo() {
        row("cms_registration.member_id", mini);
        row("cms_registration.member_id", app);
        long review = open();
        approve(review, REQUESTER);
        assertEquals(2, count("cms_registration", "member_id", app));
        assertEquals(PHONE, value("ums_member", "phone", app));
        assertEquals("mini-1", value("ums_member", "wx_open_id", app));
        assertRetired(mini);
        Map<String, Object> audit = jdbc.queryForMap("SELECT * FROM account_link_audit");
        assertEquals(app, ((Number) audit.get("survivor_member_id")).longValue());
        assertEquals(mini, ((Number) audit.get("retired_member_id")).longValue());
    }

    /** Apple 每次付款都带发码时的账号码；停用账号的码以后也要送到保留账号。 */
    @Test
    void theAppleAccountCodeFollowsTheKeptAccount() {
        insert("platform_pass_apple_account", Map.of("account_code", "code-app", "member_id", app));
        insert("platform_pass_apple_account", Map.of("account_code", "code-mini", "member_id", mini));
        insert("platform_pass_apple_account", Map.of("account_code", "code-stranger", "member_id", stranger));

        approve(open(), HOLDER);

        for (Object[] expected : new Object[][] {{"code-app", mini}, {"code-mini", mini}, {"code-stranger", stranger}}) {
            assertEquals(expected[1], jdbc.queryForObject("SELECT COALESCE(joined_member_id, member_id) "
                    + "FROM platform_pass_apple_account WHERE account_code=?", Long.class, expected[0]), expected[0].toString());
        }
        assertEquals(1, count("platform_pass_apple_account", "member_id", app), "发码时的会员保留");
    }

    @Test
    void historyStaysAndIsShownWithAReason() {
        row("cms_registration.member_id", app);
        long consent = id(row("consent_record.member_id", app));
        long review = open();
        MergePreview preview = merges.preview(review, null);
        assertEquals(HOLDER, preview.keepSide(), "默认建议保留已有手机号的账号");
        assertTrue(preview.contents().stream().anyMatch(line -> line.kind().equals("同意记录") && line.stays() == 1
                && line.moves() == 0 && !line.reason().isBlank()), preview.contents().toString());
        approve(review, HOLDER);
        assertEquals(app, ((Number) value("consent_record", "member_id", consent)).longValue());
    }

    // ---- 两边都有同一项 ----

    @Test
    void theSameThingOnBothSidesIsKeptOnce() {
        for (long owner : List.of(mini, app)) {
            insert("player_badge", Map.of("member_id", owner, "badge_code", "FIRST_STEP", "source_id", 0));
            insert("roam_fog_tile", Map.of("member_id", owner, "geohash7", "wtw3sj1"));
            insert("cms_topic_like", Map.of("member_id", owner, "data_id", 7));
            insert("ums_comment_like", Map.of("member_id", owner, "comment_id", 8));
            insert("cms_registration", Map.of("member_id", owner, "registration_no", "R" + owner, "owner_type", 1,
                    "owner_id", 7, "registration_status", 2, "payment_status", 2));
        }
        insert("player_badge", Map.of("member_id", app, "badge_code", "TOPIC_CLEAR", "source_id", 7));
        insert("ums_member_follow", Map.of("member_id", app, "follow_member_id", mini));
        insert("ums_member_follow", Map.of("member_id", stranger, "follow_member_id", app));
        insert("ums_member_follow", Map.of("member_id", stranger, "follow_member_id", mini));

        approve(open(), HOLDER);

        assertEquals(2, count("player_badge", "member_id", mini));
        assertEquals(1, count("player_badge", "member_id", app), "重复的一枚留在停用账号");
        assertEquals(1, count("roam_fog_tile", "member_id", mini));
        assertEquals(1, count("cms_topic_like", "member_id", mini));
        assertEquals(1, count("ums_comment_like", "member_id", mini), "没有唯一键的点赞也不重复");
        assertEquals(2, count("cms_registration", "member_id", mini), "同一主题买过两次，两张票都保留");
        assertEquals(1, count("ums_member_follow", "member_id", app), "不会变成自己关注自己");
        assertEquals(1, count("ums_member_follow", "follow_member_id", app));
        assertEquals(1, count("ums_member_follow", "follow_member_id", mini) - count("ums_member_follow", "member_id", app));
    }

    /** 同一主题两边都玩过：两局不能拼接，成绩与名次保持各自原样；没重叠的主题整份转移。 */
    @Test
    void progressOnATopicPlayedOnBothSidesIsNotMixed() {
        play(mini, 7, 70);
        long overlapped = play(app, 7, 71);
        long moved = play(app, 8, 80);
        insert("play_bingo_card", Map.of("member_id", app, "topic_id", 7));

        approve(open(), HOLDER);

        for (String table : List.of("player_node_progress", "topic_route_session", "orient_task_completion")) {
            assertEquals(app, jdbc.queryForObject("SELECT member_id FROM " + table + " WHERE member_id=? AND topic_id=7",
                    Long.class, app), table);
            assertEquals(mini, jdbc.queryForObject("SELECT member_id FROM " + table + " WHERE topic_id=8", Long.class), table);
        }
        assertEquals(app, jdbc.queryForObject("SELECT member_id FROM orient_score_ledger WHERE session_id=?", Long.class, overlapped));
        assertEquals(mini, jdbc.queryForObject("SELECT member_id FROM orient_score_ledger WHERE session_id=?", Long.class, moved));
        assertEquals(mini, jdbc.queryForObject("SELECT member_id FROM orient_session_clock WHERE session_id=?", Long.class, moved));
        assertEquals(List.of(70L), jdbc.queryForList(
                "SELECT node_id FROM player_node_progress WHERE member_id=? AND topic_id=7", Long.class, mini));
    }

    @Test
    void pointsLedgerAndBalanceAgreeAndOneTimeRewardsCountOnce() {
        points(mini, 1, 0, 50, 1);
        points(mini, 3, 11, 30, 1);
        points(app, 1, 0, 50, 1);
        points(app, 3, 12, 20, 1);
        points(app, 99, 13, 15, 2);
        setPoint(mini, 80);
        setPoint(app, 55);
        long review = open();
        assertEquals(85, merges.preview(review, HOLDER).pointsAfter());

        approve(review, HOLDER);

        assertEquals(85L, number("ums_member", "point", mini), "80 + 20 - 15，注册赠送只算一次");
        assertEquals(50L, number("ums_member", "point", app));
        for (long owner : List.of(mini, app)) {
            assertEquals(number("ums_member", "point", owner), ledger(owner));
        }
        assertEquals(List.of("55", "80"), jdbc.queryForList("SELECT old_value FROM account_link_change "
                + "WHERE table_name='ums_member' AND column_name='point' ORDER BY id", String.class));
    }

    @Test
    void pointsThatDoNotMatchTheLedgerBlock() {
        setPoint(app, 5);
        assertBlocked(REQUESTER, "积分余额与流水不一致");
    }

    @Test
    void pointsThatWouldTurnNegativeBlock() {
        points(app, 1, 0, 50, 1);
        points(mini, 1, 0, 50, 1);
        points(mini, 99, 1, 50, 2);
        points(app, 99, 2, 50, 2);
        setPoint(mini, 0);
        setPoint(app, 0);
        assertBlocked("BOTH", "合并后积分为负");
    }

    @Test
    void experienceAndGrowthAddUp() {
        for (long owner : List.of(mini, app)) {
            insert("member_exp_earned", Map.of("member_id", owner, "exp_value", owner == mini ? 100 : 40));
            insert("member_growth", Map.of("member_id", owner, "exp_value", owner == mini ? 100 : 40));
        }
        insert("player_growth", Map.of("member_id", mini, "level", 1, "total_checkins", 3, "total_mileage", "1.50",
                "streak_days", 1, "last_checkin_date", "2026-12-01"));
        insert("player_growth", Map.of("member_id", app, "level", 1, "total_checkins", 4, "total_mileage", "2.25",
                "streak_days", 6, "last_checkin_date", "2026-12-20"));

        approve(open(), HOLDER);

        assertEquals(140, jdbc.queryForObject("SELECT exp_value FROM member_growth WHERE member_id=?", Integer.class, mini));
        assertEquals(0, jdbc.queryForObject("SELECT exp_value FROM member_growth WHERE member_id=?", Integer.class, app));
        assertEquals(140, jdbc.queryForObject("SELECT SUM(exp_value) FROM member_exp_earned WHERE member_id=?", Integer.class, mini));
        Map<String, Object> growth = jdbc.queryForMap("SELECT * FROM player_growth WHERE member_id=?", mini);
        assertEquals(7, growth.get("total_checkins"));
        assertEquals(2, growth.get("level"));
        assertEquals("3.75", growth.get("total_mileage").toString());
        assertEquals(6, growth.get("streak_days"));
        assertEquals("2026-12-20", growth.get("last_checkin_date").toString());
    }

    /** 微信退款按订单号和 transaction_id，虚拟支付退款按报名单会员的 openid：转移后两者都还指向原付款。 */
    @Test
    void refundsStillReachTheOriginalPayment() {
        insert("cms_registration", Map.of("member_id", mini, "registration_no", "PAID-1", "transaction_id", "TX-1",
                "registration_status", 2, "payment_status", 2));
        insert("cms_registration_xpay", Map.of("member_id", mini, "registration_id", 1, "registration_no", "PAID-1", "state", 1));

        approve(open(), REQUESTER);

        assertEquals(app, jdbc.queryForObject("SELECT member_id FROM cms_registration WHERE registration_no='PAID-1' "
                + "AND transaction_id='TX-1' AND payment_status=2", Long.class));
        assertEquals("mini-1", jdbc.queryForObject("SELECT m.wx_open_id FROM cms_registration_xpay x "
                + "JOIN ums_member m ON m.id=x.member_id WHERE x.registration_no='PAID-1'", String.class));
    }

    // ---- 拦截 ----

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "cms_registration,registration_status=1;payment_status=0,有未支付或支付中的报名",
            "cms_registration,registration_status=1;payment_status=1,有未支付或支付中的报名",
            "oms_order,status=0,有未支付的订单", "oms_order,status=4;aftersale_status=3,有订单正在售后或退款",
            "refund_application,status=0,有未完成的退款",
            "refund_application,status=1;refund_amount=10;payout_status=2,有未完成的退款",
            "cms_registration_xpay,state=2,有虚拟支付未完成或正在退款",
            "platform_pass_order,status=0,有通行证订单", "platform_pass_order,status=1;review_status=1,有通行证订单",
            "marketing_product_order,status=0,有未支付的商品订单", "host_tip_intent,status=1,有未完成的小费支付",
            "ums_member_withdrawal,status=1,有未完成的提现", "member_cash_withdraw,status=0,有未完成的提现",
            "user_invoice_application,status=SUBMITTED,有处理中的发票申请", "club_member,role=1,是俱乐部管理员"})
    void unfinishedMoneyOrAStaffRoleBlocksOnEitherSide(String table, String extra, String reason) {
        long review = open();
        for (long owner : List.of(app, mini)) {
            Map<String, Object> values = new LinkedHashMap<>();
            values.put(table.equals("host_tip_intent") ? "payer_member_id" : "member_id", owner);
            for (String pair : extra.split(";")) values.put(pair.split("=")[0], pair.split("=")[1]);
            insert(table, values);
            assertBlocked(review, owner == app ? REQUESTER : HOLDER, reason);
            jdbc.update("DELETE FROM " + table);
        }
    }

    /** 清单里每个 BLOCK 列都放一行：每列都要被数到，每一类理由都要出现在预览里，而且任一账号都算。 */
    @Test
    void everyBlockingColumnBlocks() {
        long review = open();
        Set<String> expected = new TreeSet<>();
        for (String[] rule : RULES) {
            if (!rule[1].equals("BLOCK") || generated(rule[0])) continue;
            row(rule[0], app);
            expected.add(rule[2] + "：" + rule[4]);
        }
        Set<String> blocking = RULES.stream().filter(rule -> rule[1].equals("BLOCK") && !generated(rule[0]))
                .map(rule -> rule[0]).collect(Collectors.toCollection(TreeSet::new));
        List<MemberColumn> columns = blocking.stream().map(key -> {
            MemberColumn column = new MemberColumn();
            column.setTableName(key.split("\\.")[0]);
            column.setColumnName(key.split("\\.")[1]);
            return column;
        }).toList();
        Set<String> counted = sessions.getMapper(AccountMergeMapper.class).countRows(columns, String.valueOf(app)).stream()
                .filter(row -> row.getTotal() > 0).map(MergeRows::getName).collect(Collectors.toCollection(TreeSet::new));
        assertEquals(blocking, counted);

        Set<String> shown = merges.preview(review, HOLDER).blocks().stream().filter(block -> block.account().equals(REQUESTER))
                .map(MergePreview.Block::reason).collect(Collectors.toCollection(TreeSet::new));
        assertTrue(shown.containsAll(expected), shown.toString());
        row("club.member_id", mini);
        assertTrue(merges.preview(review, HOLDER).blocks().stream().anyMatch(block -> block.account().equals(HOLDER)
                && block.reason().startsWith("俱乐部主理人")));
    }

    @ParameterizedTest
    @CsvSource({"status=2,已冻结或已删除", "del_flag=2,已冻结或已删除", "deregister_status='PENDING',正在申请注销",
            "role='merchant',商家或俱乐部身份", "role='club',商家或俱乐部身份", "user_type=2,商家或俱乐部身份",
            "balance=0.01,余额不为零"})
    void accountStateBlocksOnEitherSide(String assignment, String reason) {
        long review = open();
        for (long owner : List.of(app, mini)) {
            List<Map<String, Object>> saved = jdbc.queryForList("SELECT status,del_flag,deregister_status,role,user_type,balance "
                    + "FROM ums_member WHERE id=?", owner);
            jdbc.update("UPDATE ums_member SET " + assignment + " WHERE id=?", owner);
            assertBlocked(review, owner == app ? REQUESTER : HOLDER, reason);
            saved.get(0).forEach((name, value) -> jdbc.update("UPDATE ums_member SET " + name + "=? WHERE id=?", value, owner));
        }
    }

    @Test
    void differentSignInOfTheSameTypeBlocks() {
        long review = open();
        jdbc.update("UPDATE ums_member SET wx_open_id='mini-2' WHERE id=?", app);
        assertBlocked(review, "BOTH", "同类但不同的登录标识");
    }

    @Test
    void aThirdAccountOnTheNumberBlocksAndCannotBePrepared() {
        long review = open();
        jdbc.update("UPDATE ums_member SET phone=? WHERE id=?", PHONE, stranger);
        assertBlocked(review, HOLDER, "该手机号下还有其他账号");
        String fingerprint = merges.preview(review, HOLDER).fingerprint();
        refused("有拦截项", () -> merges.prepare(review, HOLDER, fingerprint, "alice"));
    }

    @Test
    void aNumberThatChangedAfterTheProofBlocks() {
        long review = open();
        jdbc.update("UPDATE ums_member SET phone='13800000002' WHERE id=?", mini);
        assertBlocked(review, HOLDER, "手机号在申请之后变过");
    }

    @Test
    void theSameTeamEventOrOrderBlocks() {
        long review = open();
        for (long owner : List.of(app, mini)) insert("play_team_member", Map.of("team_id", 5, "member_id", owner));
        assertBlocked(review, "BOTH", "队伍与同行");
        jdbc.update("DELETE FROM play_team_member");
        for (long owner : List.of(app, mini)) insert("event_signup", Map.of("event_id", 5, "member_id", owner));
        assertBlocked(review, "BOTH", "报名与票");
        jdbc.update("DELETE FROM event_signup");
        insert("gift_entitlement", Map.of("buyer_member_id", mini, "claimed_member_id", app, "claimed_at", "2026-12-01"));
        assertBlocked(review, "BOTH", "同一笔订单");
    }

    @Test
    void twoActivePassesBlock() {
        for (long owner : List.of(app, mini)) {
            insert("platform_pass_membership", Map.of("member_id", owner, "status", 1, "valid_to", "2099-01-01"));
        }
        assertBlocked("BOTH", "生效中的通行证");
    }

    @Test
    void aTableTheListDoesNotKnowBlocks() {
        jdbc.execute("CREATE TABLE brand_new_feature(id BIGINT PRIMARY KEY, creator_member_id BIGINT)");
        try {
            jdbc.update("INSERT INTO brand_new_feature VALUES(1,?)", app);
            assertBlocked(REQUESTER, "未分类");
        } finally {
            jdbc.execute("DROP TABLE brand_new_feature");
        }
    }

    // ---- 复核、变化、并发与回滚 ----

    @Test
    void thePersonWhoPreparedCannotApprove() {
        long review = open();
        String fingerprint = merges.preview(review, HOLDER).fingerprint();
        refused("申请还没有提交复核", () -> merges.approve(review, fingerprint, "bob"));
        merges.prepare(review, HOLDER, fingerprint, "alice");
        refused("复核人不能与提交人为同一人", () -> merges.approve(review, fingerprint, "alice"));
        assertEquals(1, active(app));
        merges.approve(review, fingerprint, "bob");
        Map<String, Object> done = jdbc.queryForMap("SELECT * FROM account_link_review");
        assertEquals(List.of("COMPLETED", "alice", "bob"),
                List.of(done.get("status"), done.get("prepared_by"), done.get("decided_by")));
        assertNotNull(done.get("prepared_at"));
        assertNotNull(done.get("decided_at"));
        refused("已关闭", () -> merges.approve(review, fingerprint, "bob"));
    }

    @Test
    void anythingChangedSinceThePreviewIsRefused() {
        long registration = id(row("cms_registration.member_id", app));
        long review = open();
        String old = merges.preview(review, HOLDER).fingerprint();
        jdbc.update("UPDATE cms_registration SET activity_title='changed' WHERE id=?", registration);
        refused("资料已变化", () -> merges.prepare(review, HOLDER, old, "alice"));

        String current = merges.preview(review, HOLDER).fingerprint();
        refused("资料已变化", () -> merges.prepare(review, REQUESTER, current, "alice"));
        merges.prepare(review, HOLDER, current, "alice");
        row("roam_stamp.member_id", app);
        List<Map<String, Object>> before = members();
        refused("资料已变化", () -> merges.approve(review, current, "bob"));
        assertEquals(before, members());
        assertEquals(0, count("cms_registration", "member_id", mini));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM account_link_change", Integer.class));
        assertTrue(registry.revoked.isEmpty(), "没有合并就不必让人退出登录");
        assertTrue(registry.latches.isEmpty());
    }

    /** 只读核对之后、拿到会员行锁之前才提交的新数据，也要被锁内的重新核对看到。 */
    @Test
    void dataCommittedWhileTheRunWaitsForTheLockIsSeen() throws Exception {
        row("cms_registration.member_id", app);
        long review = open();
        String fingerprint = merges.preview(review, HOLDER).fingerprint();
        merges.prepare(review, HOLDER, fingerprint, "alice");
        var worker = java.util.concurrent.Executors.newSingleThreadExecutor();
        try (Connection checkout = pool.getConnection(); Statement statement = checkout.createStatement()) {
            checkout.setAutoCommit(false);
            statement.execute("SELECT id FROM ums_member WHERE id=" + mini + " FOR UPDATE");
            var run = worker.submit(() -> attempt(review, fingerprint, "bob"));
            AccountLinkMySqlIT.awaitLockWait(jdbc);
            statement.executeUpdate("INSERT INTO ums_member_points_detail(member_id) VALUES(" + app + ")");
            checkout.commit();
            assertTrue(run.get(30, java.util.concurrent.TimeUnit.SECONDS).contains("资料已变化"));
        } finally {
            worker.shutdownNow();
        }
        assertEquals(1, active(app));
        assertEquals(0, count("cms_registration", "member_id", mini));
    }

    @Test
    void twoApprovalsAtOnceMergeOnce() throws Exception {
        row("cms_registration.member_id", app);
        long review = open();
        String fingerprint = merges.preview(review, HOLDER).fingerprint();
        merges.prepare(review, HOLDER, fingerprint, "alice");
        List<String> outcomes = AccountLinkMySqlIT.together(() -> attempt(review, fingerprint, "bob"),
                () -> attempt(review, fingerprint, "carol"));
        assertEquals(1, outcomes.stream().filter("ok"::equals).count(), outcomes.toString());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM account_link_audit", Integer.class));
        assertEquals(1, count("cms_registration", "member_id", mini));
        assertTrue(registry.latches.isEmpty());
    }

    @Test
    void failureAtTheLastStepRollsEverythingBack() {
        row("cms_registration.member_id", app);
        points(app, 3, 12, 20, 1);
        setPoint(app, 20);
        long review = open();
        String fingerprint = merges.preview(review, HOLDER).fingerprint();
        merges.prepare(review, HOLDER, fingerprint, "alice");
        // 审计行撞唯一键：此时内容、积分与登录标识都已在事务里写过
        jdbc.update("INSERT INTO account_link_audit(survivor_member_id,retired_member_id,requested_by_member_id,create_time) "
                + "VALUES(1,?,1,NOW())", app);
        List<Map<String, Object>> before = members();

        assertThrows(DataAccessException.class, () -> merges.approve(review, fingerprint, "bob"));

        assertEquals(before, members());
        assertEquals(1, count("cms_registration", "member_id", app));
        assertEquals(1, count("ums_member_points_detail", "member_id", app));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM account_link_change", Integer.class));
        assertEquals("PREPARED", jdbc.queryForObject("SELECT status FROM account_link_review", String.class));
        assertTrue(registry.latches.isEmpty());
    }

    @Test
    void bothAccountsAreSignedOutAndNoIdentifierIsRecorded() {
        row("cms_registration.member_id", app);
        approve(open(), HOLDER);
        assertEquals(List.of(mini, app), registry.revoked, "固定按会员号升序");
        for (String table : List.of("account_link_review", "account_link_change", "account_link_audit")) {
            String rows = jdbc.queryForList("SELECT * FROM " + table).toString();
            for (String secret : List.of(PHONE, "mini-1", "apple-1")) assertFalse(rows.contains(secret), table);
        }
    }

    /** 文档写的撤销办法：按留痕逐行改回原归属。这里证明留痕足够做到这一点。 */
    @Test
    void theRecordedRowsAreEnoughToPutEverythingBack() {
        long registration = id(row("cms_registration.member_id", app));
        insert("coupon_source_grant", Map.of("source_type", "TEST", "source_id", 9, "member_id", app));
        approve(open(), HOLDER);
        for (Map<String, Object> change : jdbc.queryForList("SELECT * FROM account_link_change WHERE old_value IS NULL ORDER BY id DESC")) {
            String table = change.get("table_name").toString();
            List<String> key = jdbc.queryForList("SELECT column_name FROM information_schema.statistics WHERE table_schema=DATABASE() "
                    + "AND table_name=? AND index_name='PRIMARY' ORDER BY seq_in_index", String.class, table);
            assertEquals(1, jdbc.update("UPDATE `" + table + "` SET `" + change.get("column_name") + "`=? WHERE JSON_ARRAY("
                    + String.join(",", key) + ")=CAST(? AS JSON)", change.get("old_member_id"), change.get("row_key")));
        }
        assertEquals(app, number("cms_registration", "member_id", registration));
        assertEquals(1, count("coupon_source_grant", "member_id", app));
    }

    // ---- 申请是唯一入口 ----

    @Test
    void twoAccountsWithoutAReviewCannotBeMerged() {
        row("cms_registration.member_id", app);
        row("cms_registration.member_id", mini);
        for (long id : List.of(1L, app, mini, stranger)) {
            refused("申请不存在", () -> merges.preview(id, HOLDER));
            refused("申请不存在", () -> merges.prepare(id, HOLDER, "x", "alice"));
            refused("申请不存在", () -> merges.approve(id, "x", "bob"));
        }
        // 保留哪一方只能二选一，传会员号不被接受
        long review = open();
        refused("请选择保留哪个账号", () -> merges.preview(review, String.valueOf(stranger)));
        refused("请选择保留哪个账号", () -> merges.prepare(review, String.valueOf(stranger), "x", "alice"));
        // 只读检查没有短信证明，不能产生申请
        jdbc.update("DELETE FROM account_link_review");
        assertEquals(AccountLinkResult.Review.NEEDS_SMS, links.check(app, PHONE).review());
        assertEquals(List.of(), reviews.list(null));
    }

    @Test
    void rejectingClosesTheReviewWithoutMovingAnything() {
        row("cms_registration.member_id", app);
        long review = open();
        refused("请填写驳回原因", () -> reviews.reject(review, "alice", " "));
        refused("不能包含手机号", () -> reviews.reject(review, "alice", "号码 " + PHONE));
        reviews.reject(review, "alice", "本人决定保留两个账号");
        refused("已关闭", () -> reviews.reject(review, "alice", "再次驳回"));
        refused("已关闭", () -> merges.preview(review, HOLDER));
        assertEquals(1, count("cms_registration", "member_id", app));
        assertEquals("REJECTED", reviews.list(null).get(0).getStatus());
        assertEquals(PhoneProof.NO_REVIEW, reviews.proofOf(app, PHONE));
        row("cms_registration.member_id", mini);
        assertNotEquals(review, openByProof(), "驳回后本人可以重新申请");
    }

    @Test
    void anExpiredReviewCannotBeUsedAndANewProofOpensANewOne() {
        row("cms_registration.member_id", app);
        row("cms_registration.member_id", mini);
        long review = openByProof();
        jdbc.update("UPDATE account_link_review SET expires_at=NOW() - INTERVAL 1 MINUTE");
        refused("已过期", () -> merges.preview(review, HOLDER));
        assertEquals(PhoneProof.NO_REVIEW, reviews.proofOf(app, PHONE));
        assertEquals(List.of("EXPIRED"), reviews.list("EXPIRED").stream().map(row -> row.getStatus()).toList());
        assertNotEquals(review, openByProof());
        assertEquals(List.of(1, 1), List.of(reviews.list("OPEN").size(), reviews.list("EXPIRED").size()));
    }

    @Test
    void onlyTheProvedNumberCountsAsProof() {
        assertEquals(PhoneProof.NO_REVIEW, reviews.proofOf(app, PHONE));
        open();
        assertEquals(PhoneProof.MATCH, reviews.proofOf(app, PHONE));
        for (String other : new String[] {"13800000002", "", null}) {
            assertEquals(PhoneProof.DIFFERENT, reviews.proofOf(app, other));
        }
        assertEquals(PhoneProof.NO_REVIEW, reviews.proofOf(stranger, PHONE), "申请只属于验证过号码的人");
        assertEquals(PhoneProof.NO_REVIEW, reviews.proofOf(null, PHONE));
    }

    @Test
    void everythingIsRefusedWhenTheFlagIsOff() {
        long review = open();
        wire(false);
        refused("功能暂未开放", () -> reviews.list(null));
        refused("功能暂未开放", () -> reviews.reject(review, "alice", "关闭"));
        refused("功能暂未开放", () -> merges.preview(review, HOLDER));
        refused("功能暂未开放", () -> merges.prepare(review, HOLDER, "x", "alice"));
        refused("功能暂未开放", () -> merges.approve(review, "x", "bob"));
        assertEquals(PhoneProof.NO_REVIEW, reviews.proofOf(app, PHONE));
    }

    // ---- 夹具 ----

    /** 直接放一张本人验证后的申请；真实入口由 openByProof 与 AccountLinkMySqlIT 覆盖。 */
    private long open() {
        jdbc.update("INSERT INTO account_link_review(requester_member_id,other_member_id,reason_type,phone_hash,status,"
                + "expires_at,create_time,update_time) VALUES(?,?,'BOTH_HAVE_DATA',?,'OPEN',NOW()+INTERVAL 1 DAY,NOW(),NOW())",
                app, mini, AccountLinkMySqlIT.CRYPTO.blindIndex(PHONE));
        return jdbc.queryForObject("SELECT MAX(id) FROM account_link_review", Long.class);
    }

    private long openByProof() {
        AccountLinkResult result = links.linkPhone(app, PHONE);
        assertEquals(AccountLinkOutcome.REVIEW_REQUIRED, result.outcome());
        assertEquals(AccountLinkResult.Review.OPEN, result.review());
        return jdbc.queryForObject("SELECT MAX(id) FROM account_link_review WHERE status='OPEN'", Long.class);
    }

    private void approve(long review, String keepSide) {
        MergePreview preview = merges.preview(review, keepSide);
        assertEquals(List.of(), preview.blocks());
        merges.prepare(review, keepSide, preview.fingerprint(), "alice");
        merges.approve(review, preview.fingerprint(), "bob");
    }

    private String attempt(long review, String fingerprint, String operator) {
        try {
            merges.approve(review, fingerprint, operator);
            return "ok";
        } catch (ServiceException refused) {
            return refused.getMessage();
        }
    }

    private void assertBlocked(String account, String reason) {
        assertBlocked(open(), account, reason);
    }

    private void assertBlocked(long review, String account, String reason) {
        List<Map<String, Object>> before = members();
        MergePreview preview = merges.preview(review, HOLDER);
        assertTrue(preview.blocks().stream().anyMatch(block -> block.account().equals(account)
                && block.reason().contains(reason)), preview.blocks().toString());
        assertEquals(before, members());
    }

    private static void refused(String message, org.junit.jupiter.api.function.Executable action) {
        ServiceException failure = assertThrows(ServiceException.class, action);
        assertTrue(failure.getMessage().contains(message), failure.getMessage());
    }

    private static void assertRetired(long memberId) {
        Map<String, Object> row = jdbc.queryForMap("SELECT del_flag,phone,wx_open_id,union_id,apple_id,app_open_id,password "
                + "FROM ums_member WHERE id=?", memberId);
        assertEquals(2, ((Number) row.remove("del_flag")).intValue());
        assertTrue(row.values().stream().allMatch(java.util.Objects::isNull), row.toString());
    }

    private static long play(long owner, long topic, long node) {
        insert("player_node_progress", Map.of("member_id", owner, "activity_id", 0, "topic_id", topic, "node_id", node));
        long session = id(insert("topic_route_session", Map.of("member_id", owner, "activity_id", 0, "topic_id", topic,
                "play_instance_id", "default")));
        insert("orient_task_completion", Map.of("member_id", owner, "activity_id", 0, "topic_id", topic, "task_id", node));
        insert("orient_score_ledger", Map.of("member_id", owner, "session_id", session, "topic_id", topic));
        insert("orient_session_clock", Map.of("member_id", owner, "session_id", session));
        return session;
    }

    private static void points(long owner, int type, int event, int change, int direction) {
        insert("ums_member_points_detail", Map.of("member_id", owner, "event_type", type, "event_id", event,
                "change_points", change, "change_type", direction, "change_reason", type == 1 ? "注册赠送" : "测试"));
    }

    private static void setPoint(long owner, int point) {
        jdbc.update("UPDATE ums_member SET point=? WHERE id=?", point, owner);
    }

    private static long ledger(long owner) {
        return jdbc.queryForObject("SELECT COALESCE(SUM(IF(change_type=2,-change_points,change_points)),0) "
                + "FROM ums_member_points_detail WHERE member_id=?", Long.class, owner);
    }

    private static boolean movable(String[] rule) {
        return rule[1].equals("MOVE") || rule[1].equals("MERGE");
    }

    /** 数值要与总账对上或存在会员表里的三项，有自己的用例。 */
    private static boolean special(String key) {
        return Set.of("ums_member.invite_user_id", "ums_member_points_detail.member_id").contains(key);
    }

    private static boolean generated(String key) {
        String[] name = key.split("\\.");
        return !jdbc.queryForObject("SELECT generation_expression FROM information_schema.columns "
                + "WHERE table_schema=DATABASE() AND table_name=? AND column_name=?", String.class, name[0], name[1]).isEmpty();
    }

    private static Map<String, Integer> ownedRows(long owner) {
        Map<String, Integer> rows = new LinkedHashMap<>();
        for (String[] rule : RULES) {
            if (movable(rule)) {
                String[] name = rule[0].split("\\.");
                rows.put(rule[0], count(name[0], name[1], owner));
            }
        }
        return rows;
    }

    /** 往清单里的某一列放一行；带类型条件的列补上「指向会员」的类型。 */
    private static Object row(String key, long owner) {
        String[] name = key.split("\\.");
        Map<String, Object> values = new LinkedHashMap<>();
        values.put(name[1], owner);
        values.putAll(switch (key) {
            case "game_runtime_session.owner_id", "coop_order.to_id", "coop_invite.to_id", "settlement_detail.receiver_id",
                 "official_event_party.party_id", "product_role.entity_id", "club_governance_case.filer_member_id",
                 "club_governance_case.subject_member_id" -> TYPES.get(key);
            default -> DONE.getOrDefault(key, Map.of());
        });
        return insert(name[0], values);
    }

    private static final Map<String, Map<String, Object>> TYPES = Map.of(
            "game_runtime_session.owner_id", Map.of("owner_type", 1),
            "coop_order.to_id", Map.of("to_type", "merchant"), "coop_invite.to_id", Map.of("to_type", "merchant"),
            "settlement_detail.receiver_id", Map.of("receiver_type", "merchant"),
            "official_event_party.party_id", Map.of("party_type", "OFFICIAL"),
            "product_role.entity_id", Map.of("entity_type", "MEMBER", "slot", "CONTENT"),
            "club_governance_case.filer_member_id", Map.of(), "club_governance_case.subject_member_id", Map.of());

    /** 已了结的状态，免得被「未了结」拦截。 */
    private static final Map<String, Map<String, Object>> DONE = Map.of(
            "cms_registration.member_id", Map.of("registration_status", 2, "payment_status", 2),
            "cms_registration_xpay.member_id", Map.of("state", 1), "oms_order.member_id", Map.of("status", 4),
            "refund_application.member_id", Map.of("status", 2), "platform_pass_order.member_id", Map.of("status", 1),
            "marketing_product_order.member_id", Map.of("status", 1), "marketing_product_order.gift_recipient_member_id", Map.of("status", 1),
            "host_tip_intent.payer_member_id", Map.of("status", 3, "host_member_id", 0),
            "user_invoice_application.member_id", Map.of("status", "ISSUED"), "club_member.member_id", Map.of("role", 0));

    private static long member(Object... pairs) {
        Map<String, Object> values = new LinkedHashMap<>(Map.of("role", "player", "user_type", 1, "status", 1, "del_flag", 0,
                "point", 0, "balance", 0, "deregister_status", "NORMAL"));
        for (int i = 0; i < pairs.length; i += 2) values.put(pairs[i].toString(), pairs[i + 1]);
        return id(insert("ums_member", values));
    }

    private static final Map<String, List<Map<String, Object>>> REQUIRED = new java.util.HashMap<>();

    /** 真实表结构里必填的列按类型补值；字符串与大整数每行不同，不会无意撞上别的唯一键。返回自增主键。 */
    private static Object insert(String table, Map<String, ?> values) {
        TOUCHED.add(table);
        int n = ++sequence;
        Map<String, Object> columns = new LinkedHashMap<>();
        for (Map<String, Object> column : REQUIRED.computeIfAbsent(table, name -> jdbc.queryForList(
                "SELECT column_name AS name, data_type AS type, character_maximum_length AS size FROM information_schema.columns "
                        + "WHERE table_schema=DATABASE() AND table_name=? AND is_nullable='NO' AND column_default IS NULL "
                        + "AND extra NOT LIKE '%auto_increment%' AND extra NOT LIKE '%GENERATED%'", name))) {
            String type = column.get("type").toString();
            Object value = switch (type) {
                case "datetime", "timestamp" -> "2026-12-01 10:00:00";
                case "date" -> "2026-12-01";
                case "json" -> "{}";
                case "char", "varchar", "text", "mediumtext", "longtext", "varbinary", "binary" -> {
                    int size = column.get("size") == null ? 32 : (int) Math.min(64, ((Number) column.get("size")).longValue());
                    String text = Integer.toHexString(n);
                    yield text.length() > size ? text.substring(text.length() - size)
                            : type.equals("char") ? "0".repeat(size - text.length()) + text : text;
                }
                case "tinyint", "smallint", "decimal", "double", "float" -> 1;
                default -> n;
            };
            columns.put(column.get("name").toString(), value);
        }
        columns.putAll(values);
        org.springframework.jdbc.support.GeneratedKeyHolder key = new org.springframework.jdbc.support.GeneratedKeyHolder();
        jdbc.update(connection -> {
            var statement = connection.prepareStatement("INSERT INTO `" + table + "`(`" + String.join("`,`", columns.keySet())
                    + "`) VALUES(" + String.join(",", Collections.nCopies(columns.size(), "?")) + ")", Statement.RETURN_GENERATED_KEYS);
            int index = 1;
            for (Object value : columns.values()) statement.setObject(index++, value);
            return statement;
        }, key);
        return key.getKeyList().isEmpty() ? Long.valueOf(n) : key.getKeyList().get(0).values().iterator().next();
    }

    private static long id(Object key) {
        return ((Number) key).longValue();
    }

    private static int count(String table, String column, long owner) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM `" + table + "` WHERE `" + column + "`=?", Integer.class,
                String.valueOf(owner));
    }

    private static Object value(String table, String column, long id) {
        return jdbc.queryForMap("SELECT `" + column + "` AS v FROM `" + table + "` WHERE id=?", id).get("v");
    }

    private static long number(String table, String column, long id) {
        return ((Number) value(table, column, id)).longValue();
    }

    private static int active(long memberId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM ums_member WHERE id=? AND status=1 AND del_flag=0", Integer.class, memberId);
    }

    private static List<Map<String, Object>> members() {
        return jdbc.queryForList("SELECT * FROM ums_member ORDER BY id");
    }
}
