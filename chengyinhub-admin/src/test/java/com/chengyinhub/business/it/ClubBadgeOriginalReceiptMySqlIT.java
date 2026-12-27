package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.mapper.ClubBadgeRequestReceiptMapper;
import com.chengyinhub.business.mapper.GrowthBadgeMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.service.ICapabilityGuard;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.ClubBadgeRequestReceiptService;
import com.chengyinhub.business.service.support.ClubBadgeSourceHash;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.web.controller.api.ApiClubController;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 俱乐部徽章原操作结果在真 MySQL 8(默认 REPEATABLE READ)上:真 ApiClubController 徽章方法 + 真凭证服务 +
 * 真 GrowthBadge/PlayerBadge/凭证 mapper SQL;只有俱乐部、成员、能力位、内容检测是替身。
 *
 * <p>growth_badge / player_badge 建表取自 sql/base_schema_20260818.sql,凭证表由本 PR 的
 * migration_20261226_club_badge_request_receipt.sql 建(真执行两遍)。并发用例各线程走自己的连接。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT", matches = "1")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ClubBadgeOriginalReceiptMySqlIT {
    private static final String SUITE = "club_badge_receipt";
    private static final String MIGRATION = "migration_20261226_club_badge_request_receipt.sql";
    private static final long OWNER = 42L, OTHER_OWNER = 43L, TARGET = 77L, CLUB = 7L, OTHER_CLUB = 8L;
    private static final String ID = "3f2c8a1e-5b7d-4c9e-8a21-0d6f4b3c2e10";
    private static final String ID2 = "9b1d6c2a-0e4f-4a7b-9c3d-5e6f7a8b9c0d";
    // 与 ClubBadgeSourceHashTest 同源:shell 下 sha256sum 现算,不由 Java 代码产出
    private static final String CREATE_HASH = "6e7ba818fffc3b1a4d7fc63fb6dcb47e5351675f2895290cf6dfb574257a852f"; // club 7, 到场勋章, 无说明

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;
    private ClubBadgeRequestReceiptMapper receiptMapper;
    private GrowthBadgeMapper badgeMapper;
    private PlayerBadgeMapper playerBadgeMapper;
    private DataSourceTransactionManager transactions;
    private IClubService clubs;
    private ICapabilityGuard capability;
    private IWxContentSecurityService textCheck;
    private IClubMemberService members;

    @BeforeAll
    void start() throws Exception {
        dataSource = new DriverManagerDataSource(MybatisItDatabase.url(SUITE), MybatisItDatabase.user(), MybatisItDatabase.password());
        jdbc = new JdbcTemplate(dataSource);
        assertTrue(jdbc.queryForObject("select version()", String.class).startsWith("8."), "必须是真 MySQL 8");
        assertEquals("REPEATABLE-READ", jdbc.queryForObject("select @@transaction_isolation", String.class));
        String base = Files.readString(root("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        for (String table : List.of("growth_badge", "player_badge")) {
            jdbc.execute("drop table if exists `" + table + "`");
            jdbc.execute(createStatement(base, table));
        }
        jdbc.execute("drop table if exists club_badge_request_receipt");
        migrate();
        migrate();
        transactions = new DataSourceTransactionManager(dataSource);
        Configuration config = new Configuration(new Environment(SUITE, new SpringManagedTransactionFactory(), dataSource));
        config.getTypeAliasRegistry().registerAliases("com.chengyinhub.business.domain");
        for (String name : List.of("GrowthBadgeMapper", "PlayerBadgeMapper", "ClubBadgeRequestReceiptMapper")) {
            String path = "mapper/business/" + name + ".xml";
            try (InputStream in = getClass().getClassLoader().getResourceAsStream(path)) {
                assertNotNull(in, path);
                new XMLMapperBuilder(in, config, path, config.getSqlFragments()).parse();
            }
        }
        SqlSessionTemplate sql = new SqlSessionTemplate(new SqlSessionFactoryBuilder().build(config));
        receiptMapper = sql.getMapper(ClubBadgeRequestReceiptMapper.class);
        badgeMapper = sql.getMapper(GrowthBadgeMapper.class);
        playerBadgeMapper = sql.getMapper(PlayerBadgeMapper.class);
    }

    @BeforeEach
    void reset() throws Exception {
        if (jdbc.queryForObject("select count(*) from information_schema.tables where table_schema=database()"
                + " and table_name='club_badge_request_receipt'", Integer.class) == 0) migrate();
        for (String table : List.of("club_badge_request_receipt", "player_badge", "growth_badge")) jdbc.update("delete from " + table);
        clubs = mock(IClubService.class);
        when(clubs.selectClubById(CLUB)).thenReturn(club(CLUB, OWNER));
        when(clubs.selectClubById(OTHER_CLUB)).thenReturn(club(OTHER_CLUB, OTHER_OWNER));
        capability = mock(ICapabilityGuard.class);
        textCheck = mock(IWxContentSecurityService.class);
        members = mock(IClubMemberService.class);
        when(members.selectByClubAndMember(CLUB, TARGET)).thenReturn(new ClubMember());
    }

    // ------------------------------------------------------------ 表结构

    @Test
    void migrationRunsTwiceAndStoresOnlyIdsHashStateAndTimes() throws Exception {
        migrate();
        List<String> columns = jdbc.queryForList("select column_name from information_schema.columns where table_schema=database()"
                + " and table_name='club_badge_request_receipt' order by ordinal_position", String.class);
        assertEquals(List.of("id", "actor_member_id", "request_id", "club_id", "operation", "source_sha256", "state", "badge_id",
                "badge_code", "receiver_member_id", "applied_at", "create_time", "update_time"), columns);
        assertEquals(List.of("actor_member_id", "request_id"), jdbc.queryForList("select column_name from information_schema.statistics"
                + " where table_schema=database() and table_name='club_badge_request_receipt' and index_name='uk_club_badge_request'"
                + " order by seq_in_index", String.class));
    }

    // ------------------------------------------------------------ 每个状态

    @Test
    void createdAnswerIsUnchangedRepeatReturnsTheFirstBadgeAndReceiptIsCreated() {
        AjaxResult first = controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH);
        assertEquals(200, first.get("code"), String.valueOf(first));
        assertEquals("已创建", first.get("msg"));
        Map<?, ?> data = (Map<?, ?>) first.get("data");
        assertEquals(Set.of("id", "badgeCode"), data.keySet());
        AjaxResult again = controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH);
        assertEquals(first.get("data"), again.get("data"), "同编号同摘要:原结果,不建第二枚");
        assertEquals(1, count("growth_badge"));
        verify(textCheck, times(1)).checkText(anyString(), any());

        Map<String, Object> receipt = receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH);
        assertEquals(List.of("protocolVersion", "clubId", "actorMemberId", "requestId", "operation", "sourceSHA256", "state",
                "badgeId", "badgeCode", "memberId", "appliedAt", "auditId"), new ArrayList<>(receipt.keySet()));
        assertEquals(1, receipt.get("protocolVersion"));
        assertEquals(CLUB, receipt.get("clubId"));
        assertEquals(OWNER, receipt.get("actorMemberId"));
        assertEquals("CREATED", receipt.get("state"));
        assertEquals(data.get("id"), receipt.get("badgeId"));
        assertEquals(data.get("badgeCode"), receipt.get("badgeCode"));
        assertNull(receipt.get("memberId"));
        assertTrue((Long) receipt.get("appliedAt") > 0);
        assertTrue((Long) receipt.get("auditId") > 0);
        assertEquals(receipt.get("auditId"), jdbc.queryForObject("select id from club_badge_request_receipt", Long.class));
        assertEquals("到场勋章", jdbc.queryForObject("select badge_name from growth_badge", String.class));
        assertNull(jdbc.queryForObject("select icon_url from growth_badge", String.class));
    }

    @Test
    void grantedThenAlreadyGrantedKeepTodaysMessagesAndPointAtTheClubBadge() {
        String code = createdCode();
        long badgeId = jdbc.queryForObject("select id from growth_badge", Long.class);
        String grantHash = grantHash(CLUB, TARGET, code);
        AjaxResult granted = controller(OWNER).badgeGrant(grantBody(CLUB, TARGET, code), ID, grantHash);
        assertEquals(200, granted.get("code"));
        assertEquals("已颁发", granted.get("msg"));
        assertNull(granted.get("data"));
        assertEquals("已颁发", controller(OWNER).badgeGrant(grantBody(CLUB, TARGET, code), ID, grantHash).get("msg"), "重放原结果");
        AjaxResult already = controller(OWNER).badgeGrant(grantBody(CLUB, TARGET, code), ID2, grantHash);
        assertEquals(200, already.get("code"));
        assertEquals("已颁发过", already.get("msg"));
        assertEquals(1, count("player_badge"));

        Map<String, Object> first = receipt(OWNER, CLUB, ID, "GRANT", grantHash);
        assertEquals("GRANTED", first.get("state"));
        assertEquals(badgeId, first.get("badgeId"));
        assertEquals(code, first.get("badgeCode"));
        assertEquals(TARGET, first.get("memberId"));
        Map<String, Object> second = receipt(OWNER, CLUB, ID2, "GRANT", grantHash);
        assertEquals("ALREADY_GRANTED", second.get("state"));
        assertEquals(badgeId, second.get("badgeId"));
        assertEquals(TARGET, second.get("memberId"));
        assertNotEquals(first.get("auditId"), second.get("auditId"));
    }

    @Test
    void lookupBeforeTheWriteArrivesClosesTheIdAndTheWriteIsThenRefused() {
        Map<String, Object> closed = receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH);
        assertEquals("NOT_APPLIED", closed.get("state"));
        for (String key : List.of("badgeId", "badgeCode", "memberId", "appliedAt", "auditId")) assertNull(closed.get(key), key);
        assertTrue(closed.containsKey("auditId"));
        AjaxResult late = controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH);
        assertEquals(409, late.get("code"), String.valueOf(late));
        assertEquals(0, count("growth_badge"));
        verifyNoInteractions(textCheck);
        assertEquals(closed, receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH), "再读仍是同一个承诺");
        assertEquals(1, count("club_badge_request_receipt"));
    }

    // ------------------------------------------------------------ 不带头 / 坏头 / 坏摘要

    @Test
    void withoutHeadersNothingChangesEvenWhenTheTableIsMissing() {
        Map<String, Object> legacy = createBody(CLUB);
        legacy.put("iconUrl", "");
        legacy.put("badgeName", " 到场勋章 ");
        assertEquals(200, controller(OWNER).badgeCreate(legacy).get("code"));
        String code = jdbc.queryForObject("select badge_code from growth_badge", String.class);
        assertEquals(" 到场勋章 ", jdbc.queryForObject("select badge_name from growth_badge", String.class), "旧路径不按新规则改写");
        Map<String, Object> grant = new HashMap<>();
        grant.put("clubId", String.valueOf(CLUB));
        grant.put("memberId", String.valueOf(TARGET));
        grant.put("badgeCode", code);
        assertEquals("已颁发", controller(OWNER).badgeGrant(grant).get("msg"));
        assertEquals(0, count("club_badge_request_receipt"));

        jdbc.execute("drop table club_badge_request_receipt");
        assertEquals(200, controller(OWNER).badgeCreate(createBody(CLUB)).get("code"), "先发代码后跑脚本:无头调用照常");
        assertEquals("已颁发过", controller(OWNER).badgeGrant(grant).get("msg"));
        assertNotEquals(200, codeOf(() -> controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH)), "带头调用不能假装成功");
        assertEquals(2, count("growth_badge"));
    }

    @Test
    void oneHeaderMalformedValueWrongHashAndUncoveredFieldsAreRefusedWithoutWrites() {
        ApiClubController owner = controller(OWNER);
        assertEquals(400, owner.badgeCreate(createBody(CLUB), ID, null).get("code"));
        assertEquals(400, owner.badgeCreate(createBody(CLUB), null, CREATE_HASH).get("code"));
        assertEquals(400, owner.badgeCreate(createBody(CLUB), ID.toUpperCase(), CREATE_HASH).get("code"));
        assertEquals(400, owner.badgeCreate(createBody(CLUB), ID, CREATE_HASH.toUpperCase()).get("code"));
        assertEquals(400, owner.badgeCreate(createBody(CLUB), ID, ClubBadgeSourceHash.digest("other")).get("code"));
        Map<String, Object> icon = createBody(CLUB);
        icon.put("iconUrl", "media-asset:9");
        assertEquals(400, owner.badgeCreate(icon, ID, CREATE_HASH).get("code"));
        assertEquals(400, owner.badgeGrant(grantBody(CLUB, TARGET, "CODE"), ID, CREATE_HASH).get("code"));
        assertEquals(0, count("growth_badge") + count("player_badge") + count("club_badge_request_receipt"));
        verifyNoInteractions(textCheck);
    }

    @Test
    void sameIdWithAnotherHashClubOrOperationIsRefused() {
        assertEquals(200, controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH).get("code"));
        Map<String, Object> renamed = createBody(CLUB);
        renamed.put("badgeName", "别的名字");
        assertEquals(409, controller(OWNER).badgeCreate(renamed, ID, hashOf("CREATE", renamed)).get("code"));
        String code = jdbc.queryForObject("select badge_code from growth_badge", String.class);
        assertEquals(409, controller(OWNER).badgeGrant(grantBody(CLUB, TARGET, code), ID, grantHash(CLUB, TARGET, code)).get("code"));
        assertEquals(409, lookup(OWNER, CLUB, ID, "CREATE", ClubBadgeSourceHash.digest("x")).get("code"));
        assertEquals(409, lookup(OWNER, CLUB, ID, "GRANT", CREATE_HASH).get("code"));
        assertEquals(409, lookup(OWNER, OTHER_CLUB, ID, "CREATE", CREATE_HASH).get("code"));
        assertEquals(1, count("growth_badge"));
        assertEquals(0, count("player_badge"));
        assertEquals(1, count("club_badge_request_receipt"));
    }

    @Test
    void anotherMembersUseOfTheSameIdIsNeitherSharedNorRevealed() {
        assertEquals(200, controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH).get("code"));
        // 另一位会员拿同一编号、同一俱乐部来问:与问一个从没用过的编号得到同一句拒绝,不建行
        AjaxResult used = lookup(OTHER_OWNER, CLUB, ID, "CREATE", CREATE_HASH);
        AjaxResult unused = lookup(OTHER_OWNER, CLUB, ID2, "CREATE", CREATE_HASH);
        assertNotEquals(200, used.get("code"));
        assertEquals(unused.get("code"), used.get("code"));
        assertEquals(unused.get("msg"), used.get("msg"));
        assertEquals(1, count("club_badge_request_receipt"));
        // 同编号用在自己的俱乐部:各算各的
        Map<String, Object> own = createBody(OTHER_CLUB);
        assertEquals(200, controller(OTHER_OWNER).badgeCreate(own, ID, hashOf("CREATE", own)).get("code"));
        assertEquals(2, count("growth_badge"));
        assertEquals("CREATED", receipt(OTHER_OWNER, OTHER_CLUB, ID, "CREATE", hashOf("CREATE", own)).get("state"));
        assertEquals("CREATED", receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH).get("state"));
    }

    // ------------------------------------------------------------ 拒绝之后再回读

    @Test
    void refusedTextCheckLeavesNoRowAndTheLookupClosesTheId() {
        when(textCheck.checkText(anyString(), any())).thenReturn("内容含违规信息");
        assertEquals("内容含违规信息", controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH).get("msg"));
        assertEquals(0, count("club_badge_request_receipt") + count("growth_badge"));
        assertEquals("NOT_APPLIED", receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH).get("state"));
        when(textCheck.checkText(anyString(), any())).thenReturn(null);
        assertEquals(409, controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH).get("code"));
        assertEquals(0, count("growth_badge"));
    }

    @Test
    void badgeLimitRollsBackTheReceiptAndTheLookupClosesTheId() {
        for (int i = 0; i < 50; i++) {
            jdbc.update("insert into growth_badge(badge_code, badge_name, status, sort_no, club_id) values(?, 'n', '0', 0, ?)", "FULL_" + i, CLUB);
        }
        AjaxResult full = controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH);
        assertEquals("本俱乐部勋章数量已达上限", full.get("msg"));
        assertEquals(0, count("club_badge_request_receipt"), "回滚的写不留结果行");
        assertEquals(50, count("growth_badge"));
        assertEquals("NOT_APPLIED", receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH).get("state"));
    }

    @Test
    void aMemberWhoLostTheRoleStillReadsTheirFinishedReceiptButCannotCloseNewIds() {
        assertEquals(200, controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH).get("code"));
        assertEquals("NOT_APPLIED", receipt(OWNER, CLUB, ID2, "CREATE", CREATE_HASH).get("state"));
        when(clubs.selectClubById(CLUB)).thenReturn(club(CLUB, OTHER_OWNER));
        assertEquals("CREATED", receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH).get("state"));
        assertEquals("NOT_APPLIED", receipt(OWNER, CLUB, ID2, "CREATE", CREATE_HASH).get("state"));
        String third = "0d6f4b3c-2e10-4c9e-8a21-3f2c8a1e5b7d";
        AjaxResult refused = lookup(OWNER, CLUB, third, "CREATE", CREATE_HASH);
        assertEquals("只有主理人可创建勋章", refused.get("msg"));
        assertEquals(0, jdbc.queryForObject("select count(*) from club_badge_request_receipt where request_id=?", Integer.class, third));
        when(clubs.selectClubById(CLUB)).thenReturn(club(CLUB, OWNER));
        when(capability.checkDesignMedal(OWNER)).thenReturn("当前身份未解锁勋章设计");
        assertEquals("CREATED", receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH).get("state"));
        assertEquals("当前身份未解锁勋章设计", lookup(OWNER, CLUB, third, "CREATE", CREATE_HASH).get("msg"));
        assertEquals(2, count("club_badge_request_receipt"));
    }

    @Test
    void closingIdsIsRateLimitedPerMemberAndOnlyAfterTheReadFindsNothing() throws Exception {
        com.chengyinhub.common.annotation.RateLimiter limit = ClubBadgeRequestReceiptService.class
                .getMethod("close", Long.class, ClubBadgeSourceHash.Request.class)
                .getAnnotation(com.chengyinhub.common.annotation.RateLimiter.class);
        assertNotNull(limit, "关号走项目的按会员限流");
        assertEquals(com.chengyinhub.common.enums.LimitType.MEMBER, limit.limitType());
        assertEquals(30, limit.count());
        assertEquals(3600, limit.time());
        // 已有结果的回读不走关号(不占限流额度)
        assertEquals(200, controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH).get("code"));
        ApiClubController reader = controller(OWNER);
        ClubBadgeRequestReceiptService service = spy((ClubBadgeRequestReceiptService) ReflectionTestUtils.getField(reader, "badgeReceipts"));
        ReflectionTestUtils.setField(reader, "badgeReceipts", service);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("clubId", CLUB);
        body.put("requestId", ID);
        body.put("operation", "CREATE");
        body.put("sourceSHA256", CREATE_HASH);
        assertEquals(200, reader.badgeOriginalReceipt(body).get("code"));
        verify(service, never()).close(anyLong(), any());
    }

    // ------------------------------------------------------------ 两个连接的竞态

    @Test
    void lookupDuringTheWriteWaitsOnTheKeyAndReturnsTheFinishedBadge() throws Exception {
        CountDownLatch claimed = new CountDownLatch(1), release = new CountDownLatch(1);
        GrowthBadgeMapper paused = pauseAfterClaim(claimed, release);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<AjaxResult> write = pool.submit(() -> controller(OWNER, paused).badgeCreate(createBody(CLUB), ID, CREATE_HASH));
            assertTrue(claimed.await(10, TimeUnit.SECONDS), "写事务已占唯一键");
            Future<AjaxResult> read = pool.submit(() -> lookup(OWNER, CLUB, ID, "CREATE", CREATE_HASH));
            awaitLockWait();
            assertFalse(read.isDone(), "回读必须等写事务结束,不能先关号");
            release.countDown();
            AjaxResult written = write.get(20, TimeUnit.SECONDS), looked = read.get(20, TimeUnit.SECONDS);
            assertEquals(200, written.get("code"), String.valueOf(written));
            assertEquals(200, looked.get("code"), String.valueOf(looked));
            Map<?, ?> data = (Map<?, ?>) written.get("data"), receipt = (Map<?, ?>) looked.get("data");
            assertEquals("CREATED", receipt.get("state"));
            assertEquals(data.get("id"), receipt.get("badgeId"));
        } finally {
            release.countDown();
            pool.shutdownNow();
        }
        assertEquals(1, count("growth_badge"));
        assertEquals(1, count("club_badge_request_receipt"));
    }

    @Test
    void lookupDuringAWriteThatRollsBackClosesTheIdAndNoBadgeExists() throws Exception {
        for (int i = 0; i < 50; i++) {
            jdbc.update("insert into growth_badge(badge_code, badge_name, status, sort_no, club_id) values(?, 'n', '0', 0, ?)", "FULL_" + i, CLUB);
        }
        CountDownLatch claimed = new CountDownLatch(1), release = new CountDownLatch(1);
        GrowthBadgeMapper paused = pauseAfterClaim(claimed, release);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<AjaxResult> write = pool.submit(() -> controller(OWNER, paused).badgeCreate(createBody(CLUB), ID, CREATE_HASH));
            assertTrue(claimed.await(10, TimeUnit.SECONDS));
            Future<AjaxResult> read = pool.submit(() -> lookup(OWNER, CLUB, ID, "CREATE", CREATE_HASH));
            awaitLockWait();
            release.countDown();
            assertEquals("本俱乐部勋章数量已达上限", write.get(20, TimeUnit.SECONDS).get("msg"));
            assertEquals("NOT_APPLIED", ((Map<?, ?>) read.get(20, TimeUnit.SECONDS).get("data")).get("state"));
        } finally {
            release.countDown();
            pool.shutdownNow();
        }
        assertEquals(50, count("growth_badge"));
        assertEquals("NOT_APPLIED", jdbc.queryForObject("select state from club_badge_request_receipt", String.class));
    }

    @Test
    void lookupThatClosesWhileTheWriteIsInTheTextCheckWinsAndTheWriteMakesNoBadge() throws Exception {
        CountDownLatch checking = new CountDownLatch(1), release = new CountDownLatch(1);
        when(textCheck.checkText(anyString(), any())).thenAnswer(call -> {
            checking.countDown();
            assertTrue(release.await(10, TimeUnit.SECONDS));
            return null;
        });
        ExecutorService pool = Executors.newFixedThreadPool(1);
        try {
            Future<AjaxResult> write = pool.submit(() -> controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH));
            assertTrue(checking.await(10, TimeUnit.SECONDS), "写已过前置读、正在事务外做内容检测");
            assertEquals("NOT_APPLIED", receipt(OWNER, CLUB, ID, "CREATE", CREATE_HASH).get("state"));
            release.countDown();
            assertEquals(409, write.get(20, TimeUnit.SECONDS).get("code"));
        } finally {
            release.countDown();
            pool.shutdownNow();
        }
        assertEquals(0, count("growth_badge"));
        assertEquals(1, count("club_badge_request_receipt"));
    }

    @Test
    void twoWritesWithTheSameIdMakeOneBadgeAndBothAnswerIt() throws Exception {
        CountDownLatch claimed = new CountDownLatch(1), release = new CountDownLatch(1);
        GrowthBadgeMapper paused = pauseAfterClaim(claimed, release);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<AjaxResult> first = pool.submit(() -> controller(OWNER, paused).badgeCreate(createBody(CLUB), ID, CREATE_HASH));
            assertTrue(claimed.await(10, TimeUnit.SECONDS));
            Future<AjaxResult> second = pool.submit(() -> controller(OWNER).badgeCreate(createBody(CLUB), ID, CREATE_HASH));
            awaitLockWait();
            release.countDown();
            AjaxResult a = first.get(20, TimeUnit.SECONDS), b = second.get(20, TimeUnit.SECONDS);
            assertEquals(200, a.get("code"), String.valueOf(a));
            assertEquals(a.get("data"), b.get("data"));
        } finally {
            release.countDown();
            pool.shutdownNow();
        }
        assertEquals(1, count("growth_badge"));
        assertEquals(1, count("club_badge_request_receipt"));
    }

    // ------------------------------------------------------------ helpers

    private ApiClubController controller(long member) {
        return controller(member, badgeMapper);
    }

    private ApiClubController controller(long member, GrowthBadgeMapper badges) {
        ApiClubController controller = spy(new ApiClubController());
        doReturn(member).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "clubService", clubs);
        ReflectionTestUtils.setField(controller, "capabilityGuard", capability);
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", textCheck);
        ReflectionTestUtils.setField(controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(controller, "clubMemberService", members);
        ReflectionTestUtils.setField(controller, "growthBadgeMapper", badges);
        ReflectionTestUtils.setField(controller, "playerBadgeMapper", playerBadgeMapper);
        ReflectionTestUtils.setField(controller, "badgeReceipts",
                new ClubBadgeRequestReceiptService(receiptMapper, badges, playerBadgeMapper, transactions));
        return controller;
    }

    /** 写事务占到唯一键之后、写徽章之前停住(额度查询是凭证 INSERT 之后的第一句)。 */
    private GrowthBadgeMapper pauseAfterClaim(CountDownLatch claimed, CountDownLatch release) {
        GrowthBadgeMapper paused = mock(GrowthBadgeMapper.class, delegatesTo(badgeMapper));
        doAnswer(call -> {
            claimed.countDown();
            assertTrue(release.await(15, TimeUnit.SECONDS));
            return badgeMapper.countByClub(call.getArgument(0));
        }).when(paused).countByClub(anyLong());
        return paused;
    }

    /** 另一个连接确实在唯一键上等锁。 */
    private void awaitLockWait() throws InterruptedException {
        for (int i = 0; i < 100; i++) {
            if (jdbc.queryForObject("select count(*) from information_schema.innodb_trx where trx_state='LOCK WAIT'", Integer.class) > 0) return;
            Thread.sleep(100);
        }
        fail("没有连接在唯一键上等锁");
    }

    private AjaxResult lookup(long member, long club, String requestId, String operation, String hash) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("clubId", club);
        body.put("requestId", requestId);
        body.put("operation", operation);
        body.put("sourceSHA256", hash);
        return controller(member).badgeOriginalReceipt(body);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> receipt(long member, long club, String requestId, String operation, String hash) {
        AjaxResult result = lookup(member, club, requestId, operation, hash);
        assertEquals(200, result.get("code"), String.valueOf(result));
        return (Map<String, Object>) result.get("data");
    }

    private String createdCode() {
        assertEquals(200, controller(OWNER).badgeCreate(createBody(CLUB), ID2.replace('9', '1'), CREATE_HASH).get("code"));
        return jdbc.queryForObject("select badge_code from growth_badge", String.class);
    }

    private static Map<String, Object> createBody(long club) {
        Map<String, Object> body = new HashMap<>();
        body.put("clubId", club);
        body.put("badgeName", "到场勋章");
        return body;
    }

    private static Map<String, Object> grantBody(long club, long member, String code) {
        Map<String, Object> body = new HashMap<>();
        body.put("clubId", club);
        body.put("memberId", member);
        body.put("badgeCode", code);
        return body;
    }

    private static String hashOf(String operation, Map<String, Object> body) {
        return ClubBadgeSourceHash.hash(new ClubBadgeSourceHash.Request(ID, null, operation, (Long) body.get("clubId"),
                (String) body.get("badgeName"), (String) body.get("badgeDesc"), null, null));
    }

    private static String grantHash(long club, long member, String code) {
        return ClubBadgeSourceHash.hash(new ClubBadgeSourceHash.Request(ID, null, "GRANT", club, null, null, member, code));
    }

    private static Club club(long id, long owner) {
        Club club = new Club();
        club.setId(id);
        club.setMemberId(owner);
        return club;
    }

    private static int codeOf(java.util.function.Supplier<AjaxResult> call) {
        try {
            return (Integer) call.get().get("code");
        } catch (RuntimeException failure) {
            return 500;
        }
    }

    private int count(String table) {
        return jdbc.queryForObject("select count(*) from " + table, Integer.class);
    }

    private void migrate() throws Exception {
        String script = Files.readString(root("chengyinhub-admin/sql/" + MIGRATION), StandardCharsets.UTF_8);
        StringBuilder body = new StringBuilder();
        for (String line : script.split("\n")) if (!line.trim().startsWith("--")) body.append(line).append('\n');
        for (String statement : body.toString().split(";")) if (!statement.isBlank()) jdbc.execute(statement);
    }

    private static Path root(String name) {
        Path here = Path.of(name);
        return Files.exists(here) ? here : Path.of("..").resolve(name);
    }

    private static String createStatement(String source, String table) {
        Matcher start = Pattern.compile("CREATE TABLE (?:IF NOT EXISTS )?`?" + table + "`? \\(").matcher(source);
        assertTrue(start.find(), "缺建表语句:" + table);
        Matcher end = Pattern.compile(";\\s*\\n").matcher(source);
        assertTrue(end.find(start.start()), "缺语句结束:" + table);
        return source.substring(start.start(), end.start());
    }
}
