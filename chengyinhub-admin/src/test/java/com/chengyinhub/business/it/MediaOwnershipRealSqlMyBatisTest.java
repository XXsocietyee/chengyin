package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTemplateLibrary;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsTemplateLibraryMapper;
import com.chengyinhub.business.mapper.MerchantOperatorMapper;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.support.AppMediaOwnerRule;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * #1000 / #1007 图片归属：AppMediaOwnerRule 接真 MyBatis + 真 MySQL 8，跑仓库里的 mapper XML 与迁移建表。
 * 现有 AppMediaOwnerRuleTest / MediaOwnershipCallersTest / AppMediaOwnershipCheckTest 的同事名单、素材上传者与模板候选
 * 都来自 mock；这里改由真 SQL 给出：在任管理员、已离开的管理员、撤销或过期的俱乐部角色、离职店员、
 * 非 APP 素材，以及模板候选预选（JSON 列上的 LIKE、编号带引号 7 不配 70、删除/下架/他人模板不入选、限量）。
 * 全部是合成数据。
 */
class MediaOwnershipRealSqlMyBatisTest {
    private static final String SUITE = "media_ownership_real_sql";
    private static DriverManagerDataSource source;
    private static JdbcTemplate db;
    private static AppMediaAssetMapper assets;
    private static ClubMemberMapper clubMembers;
    private static ClubRoleAssignmentMapper clubRoles;
    private static MerchantOperatorMapper merchantOperators;
    private static CmsMemberTemplateMapper memberTemplates;
    private static CmsTemplateLibraryMapper libraries;
    private static AppMediaOwnerRule rule;

    private static final long CLUB = 1L;
    private static final long CLUB_OWNER = 100L;
    private static final long ACTIVE_ADMIN = 101L;
    private static final long DELETED_ADMIN = 102L;
    private static final long PENDING_ADMIN = 103L;
    private static final long PLAIN_MEMBER = 104L;
    private static final long ACTIVE_OPERATOR = 105L;
    private static final long REVOKED_OPERATOR = 106L;
    private static final long EXPIRED_OPERATOR = 107L;
    private static final long EVENT_LEAD = 108L;
    private static final long OTHER_CLUB_ADMIN = 109L;
    private static final long SHOP = 50L;
    private static final long SHOP_OWNER = 200L;
    private static final long ACTIVE_STAFF = 201L;
    private static final long LEFT_STAFF = 202L;
    private static final long OTHER_SHOP_STAFF = 203L;
    private static final long STRANGER = 999L;

    @BeforeAll
    static void openDatabase() throws Exception {
        String url = MybatisItDatabase.url(SUITE);
        source = new DriverManagerDataSource(url, MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(db.queryForObject("select version()", String.class)));
        assertEquals(MybatisItDatabase.databaseName(SUITE), db.queryForObject("select database()", String.class));

        String base = read("../sql/base_schema_20260818.sql");
        for (String table : List.of("club_member", "ums_member")) {
            db.execute("DROP TABLE IF EXISTS `" + table + "`");
            db.execute(statement(base, "CREATE TABLE `" + table + "` ("));
        }
        db.execute("DROP TABLE IF EXISTS club_role_assignment");
        db.execute(statement(read("sql/migration_club_role_assignment_20260823.sql"),
                "CREATE TABLE IF NOT EXISTS club_role_assignment"));
        db.execute("DROP TABLE IF EXISTS merchant_operator");
        db.execute(statement(read("sql/migration_merchant_operator_20260823.sql"),
                "CREATE TABLE IF NOT EXISTS merchant_operator"));
        try (Connection connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_20261012_app_media_asset.sql",
                    "sql/migration_20261012_app_media_asset_namespaces.sql");
            // 角色表在建表之后加过的列(mapper 的列清单读它)。
            ItSchema.applyMigrations(connection, "sql/migration_20261102_club_checkin_phone_visible.sql");
        }
        // 模板候选只读这几列；advanced_config_json 与生产同为 JSON 列（migration_20260822_advanced_game_runtime.sql）。
        db.execute("DROP TABLE IF EXISTS cms_member_template");
        db.execute("CREATE TABLE cms_member_template (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, member_id BIGINT NOT NULL,"
                + " status INT DEFAULT 0, del_flag TINYINT DEFAULT 0, advanced_config_json JSON NULL)");
        db.execute("DROP TABLE IF EXISTS cms_template_library");
        db.execute("CREATE TABLE cms_template_library (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, member_id BIGINT NOT NULL,"
                + " status INT DEFAULT 0, del_flag TINYINT DEFAULT 0, advanced_config_json JSON NULL)");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain,com.chengyinhub.business.domain.vo");
        factory.setMapperLocations(new ClassPathResource("mapper/business/AppMediaAssetMapper.xml"),
                new ClassPathResource("mapper/business/ClubMemberMapper.xml"),
                new ClassPathResource("mapper/business/ClubRoleAssignmentMapper.xml"),
                new ClassPathResource("mapper/business/MerchantOperatorMapper.xml"),
                new ClassPathResource("mapper/business/CmsMemberTemplateMapper.xml"),
                new ClassPathResource("mapper/business/CmsTemplateLibraryMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        assets = sql.getMapper(AppMediaAssetMapper.class);
        clubMembers = sql.getMapper(ClubMemberMapper.class);
        clubRoles = sql.getMapper(ClubRoleAssignmentMapper.class);
        merchantOperators = sql.getMapper(MerchantOperatorMapper.class);
        memberTemplates = sql.getMapper(CmsMemberTemplateMapper.class);
        libraries = sql.getMapper(CmsTemplateLibraryMapper.class);

        rule = new AppMediaOwnerRule();
        ReflectionTestUtils.setField(rule, "assets", assets);
        ReflectionTestUtils.setField(rule, "clubMembers", clubMembers);
        ReflectionTestUtils.setField(rule, "clubRoles", clubRoles);
        ReflectionTestUtils.setField(rule, "merchantOperators", merchantOperators);
    }

    @AfterAll
    static void dropTables() {
        if (db == null) return;
        for (String table : List.of("club_member", "ums_member", "club_role_assignment", "merchant_operator",
                "app_media_asset", "cms_member_template", "cms_template_library")) {
            db.execute("DROP TABLE IF EXISTS `" + table + "`");
        }
    }

    @BeforeEach
    void seed() {
        for (String table : List.of("club_member", "ums_member", "club_role_assignment", "merchant_operator",
                "app_media_asset", "cms_member_template", "cms_template_library")) {
            db.update("delete from `" + table + "`");
        }
        // 俱乐部 1：主理人 100（只在 club.member_id，不在本表）。
        member(CLUB, ACTIVE_ADMIN, 1, 1, 0);
        member(CLUB, DELETED_ADMIN, 1, 1, 1);     // 已离开：软删
        member(CLUB, PENDING_ADMIN, 1, 0, 0);     // 不是正常态
        member(CLUB, PLAIN_MEMBER, 0, 1, 0);      // 普通成员不是管理员
        member(2L, OTHER_CLUB_ADMIN, 1, 1, 0);    // 别的俱乐部的管理员
        role(CLUB, ACTIVE_OPERATOR, "CLUB_OPERATOR", "CLUB", CLUB, "ACTIVE", null);
        role(CLUB, REVOKED_OPERATOR, "CLUB_OPERATOR", "CLUB", CLUB, "REVOKED", null);
        role(CLUB, EXPIRED_OPERATOR, "CLUB_CO_OWNER", "CLUB", CLUB, "ACTIVE", "date_sub(now(), interval 1 day)");
        role(CLUB, EVENT_LEAD, "EVENT_LEAD", "EVENT", 77L, "ACTIVE", null);
        // 店 50：店主 200，在职店员 201，离职店员 202；另一家店的在职店员 203。
        staff(SHOP, ACTIVE_STAFF, "ACTIVE");
        staff(SHOP, LEFT_STAFF, "REVOKED");
        staff(51L, OTHER_SHOP_STAFF, "ACTIVE");
        // 每人上传一张图：素材号 = 会员号。
        for (long uploader : new long[] {CLUB_OWNER, ACTIVE_ADMIN, DELETED_ADMIN, PENDING_ADMIN, PLAIN_MEMBER,
                ACTIVE_OPERATOR, REVOKED_OPERATOR, EXPIRED_OPERATOR, EVENT_LEAD, OTHER_CLUB_ADMIN,
                SHOP_OWNER, ACTIVE_STAFF, LEFT_STAFF, OTHER_SHOP_STAFF, STRANGER}) {
            asset(uploader, uploader, "APP");
        }
        asset(5000L, STRANGER, "SYSTEM");   // 官方/系统素材不按会员归属判
    }

    @Test
    void selectOwnersByIdsReturnsUploaderKeyAndTypeUnderTheAliasesTheRuleReads() {
        List<Map<String, Object>> rows = assets.selectOwnersByIds(List.of(ACTIVE_ADMIN, 5000L, 424242L));
        assertEquals(2, rows.size(), "不存在的编号不出行");
        for (Map<String, Object> row : rows) {
            long id = ((Number) row.get("id")).longValue();
            assertTrue(row.get("memberId") instanceof Number, "memberId 是数值：" + row);
            assertEquals(id == 5000L ? "SYSTEM" : "APP", row.get("ownerType"));
            assertEquals(key(id), row.get("objectKey"));
            assertEquals(id == 5000L ? STRANGER : ACTIVE_ADMIN, ((Number) row.get("memberId")).longValue());
        }
    }

    @Test
    void clubTeamComesFromRealSqlOnlyOwnerActiveAdminsAndActiveClubRoles() {
        Club club = new Club();
        club.setId(CLUB);
        club.setMemberId(CLUB_OWNER);
        Supplier<Set<Long>> team = rule.clubTeam(club);
        assertEquals(new TreeSet<>(List.of(CLUB_OWNER, ACTIVE_ADMIN, ACTIVE_OPERATOR)), new TreeSet<>(team.get()));

        for (long accepted : new long[] {CLUB_OWNER, ACTIVE_ADMIN, ACTIVE_OPERATOR}) {
            assertDoesNotThrow(() -> rule.require(CLUB_OWNER, ref(accepted), rule.clubTeam(club)), "uploader " + accepted);
            assertDoesNotThrow(() -> rule.require(ACTIVE_ADMIN, ref(accepted), rule.clubTeam(club)), "admin saves " + accepted);
        }
        for (long refused : new long[] {DELETED_ADMIN, PENDING_ADMIN, PLAIN_MEMBER, REVOKED_OPERATOR, EXPIRED_OPERATOR,
                EVENT_LEAD, OTHER_CLUB_ADMIN, STRANGER}) {
            ServiceException error = assertThrows(ServiceException.class,
                    () -> rule.require(CLUB_OWNER, ref(refused), rule.clubTeam(club)), "uploader " + refused);
            assertEquals(AppMediaOwnerRule.FOREIGN_MEDIA, error.getMessage());
            assertEquals(Integer.valueOf(403), error.getCode());
        }
    }

    @Test
    void roleRevokedAfterUploadNoLongerCountsButPictureAlreadyStoredOnTheRowStays() {
        Club club = new Club();
        club.setId(CLUB);
        club.setMemberId(CLUB_OWNER);
        assertDoesNotThrow(() -> rule.require(CLUB_OWNER, ref(ACTIVE_OPERATOR), rule.clubTeam(club)));
        assertEquals(1, db.update("update club_role_assignment set status='REVOKED', revoked_at=now(), revoked_by_member_id=?"
                + " where target_member_id=?", CLUB_OWNER, ACTIVE_OPERATOR));
        assertEquals(1, db.update("update club_member set del_flag=1 where member_id=?", ACTIVE_ADMIN));
        assertThrows(ServiceException.class, () -> rule.require(CLUB_OWNER, ref(ACTIVE_OPERATOR), rule.clubTeam(club)));
        assertThrows(ServiceException.class, () -> rule.require(CLUB_OWNER, ref(ACTIVE_ADMIN), rule.clubTeam(club)));
        // 同一行已经存着的图不因为对方离开而被拒（只比图片字段的原值）。
        String stored = ref(ACTIVE_OPERATOR) + ";" + ref(ACTIVE_ADMIN);
        assertDoesNotThrow(() -> rule.require(CLUB_OWNER, ref(ACTIVE_OPERATOR) + ";" + ref(CLUB_OWNER),
                rule.clubTeam(club), stored));
        assertThrows(ServiceException.class, () -> rule.require(CLUB_OWNER, ref(ACTIVE_OPERATOR) + ";" + ref(REVOKED_OPERATOR),
                rule.clubTeam(club), stored));
    }

    @Test
    void shopTeamFromRealSqlKeepsActiveStaffAndDropsStaffWhoLeft() {
        Supplier<Set<Long>> team = rule.shopTeam(SHOP, SHOP_OWNER);
        assertEquals(new TreeSet<>(List.of(SHOP_OWNER, ACTIVE_STAFF)), new TreeSet<>(team.get()));
        assertTrue(merchantOperators.selectTeamByMerchantId(SHOP).stream()
                .anyMatch(row -> row.getOperatorMemberId() == LEFT_STAFF), "离职店员仍在名单里，只靠状态排除");
        assertDoesNotThrow(() -> rule.require(SHOP_OWNER, ref(ACTIVE_STAFF), rule.shopTeam(SHOP, SHOP_OWNER)));
        assertDoesNotThrow(() -> rule.require(ACTIVE_STAFF, ref(SHOP_OWNER), rule.shopTeam(SHOP, SHOP_OWNER)));
        for (long refused : new long[] {LEFT_STAFF, OTHER_SHOP_STAFF, STRANGER}) {
            assertEquals(AppMediaOwnerRule.FOREIGN_MEDIA, assertThrows(ServiceException.class,
                    () -> rule.require(SHOP_OWNER, ref(refused), rule.shopTeam(SHOP, SHOP_OWNER)), "uploader " + refused)
                    .getMessage());
        }
        // 店员离职当下生效：同一请求里不缓存。
        assertEquals(1, db.update("update merchant_operator set status='REVOKED', revoked_at=now() where operator_member_id=?",
                ACTIVE_STAFF));
        assertThrows(ServiceException.class, () -> rule.require(SHOP_OWNER, ref(ACTIVE_STAFF), rule.shopTeam(SHOP, SHOP_OWNER)));
    }

    @Test
    void systemAssetAndUnregisteredNumberKeepTodayRules() {
        assertDoesNotThrow(() -> rule.require(CLUB_OWNER, ref(5000L), null));
        assertDoesNotThrow(() -> rule.require(CLUB_OWNER, ref(424242L), null));
        assertDoesNotThrow(() -> rule.require(CLUB_OWNER, "[\"" + ref(CLUB_OWNER) + "\",\"" + ref(5000L) + "\"]", null));
        assertThrows(ServiceException.class,
                () -> rule.require(CLUB_OWNER, "[\"" + ref(CLUB_OWNER) + "\",\"" + ref(STRANGER) + "\"]", null));
    }

    @Test
    void ownAlbumCandidatesMatchQuotedNumberOnJsonColumnOnlyForHoldersAndLiveRows() {
        long seven = template("cms_member_template", 300L, 0, 0, album("media-asset:7"));
        template("cms_member_template", 300L, 0, 0, album("media-asset:70"));          // 7 不配 70
        template("cms_member_template", 300L, 0, 0, album("media-asset:17"));          // 7 不配 17
        template("cms_member_template", 301L, 0, 0, album("media-asset:7"));           // 不在持有人里
        template("cms_member_template", 300L, 0, 2, album("media-asset:7"));           // 已删除
        template("cms_member_template", 300L, 0, 0, null);
        long byKey = template("cms_member_template", 302L, 0, 0, album("https://cdn.invalid/" + key(7)));
        long staffDraft = template("cms_member_template", ACTIVE_STAFF, 0, 0, album("media-asset:7"));

        assertEquals(List.of(seven), ids(memberTemplates.selectOwnAlbumCandidates(List.of(300L), "media-asset:7", null, 20)));
        assertEquals(List.of(seven), ids(memberTemplates.selectOwnAlbumCandidates(List.of(300L), "media-asset:7", "", 20)));
        assertEquals(List.of(), ids(memberTemplates.selectOwnAlbumCandidates(List.of(302L), "media-asset:7", null, 20)),
                "没有对象键时不按地址匹配");
        assertEquals(List.of(byKey), ids(memberTemplates.selectOwnAlbumCandidates(List.of(302L), "media-asset:7", key(7), 20)));
        assertEquals(List.of(staffDraft, seven),
                ids(memberTemplates.selectOwnAlbumCandidates(new TreeSet<>(List.of(300L, ACTIVE_STAFF)), "media-asset:7", null, 20)),
                "按编号倒序");
        assertEquals(List.of(staffDraft),
                ids(memberTemplates.selectOwnAlbumCandidates(new TreeSet<>(List.of(300L, ACTIVE_STAFF)), "media-asset:7", null, 1)),
                "限量");
        for (CmsMemberTemplate row : memberTemplates.selectOwnAlbumCandidates(List.of(300L), "media-asset:7", null, 20)) {
            assertEquals(Long.valueOf(300L), row.getMemberId());
            assertEquals(Integer.valueOf(0), row.getDelFlag());
            assertTrue(row.getAdvancedConfigJson().contains("\"media-asset:7\""), row.getAdvancedConfigJson());
        }
    }

    @Test
    void liveAlbumCandidatesOnlyLiveNotDeletedLibraryRows() {
        long live = template("cms_template_library", 400L, 1, 0, album("media-asset:7"));
        template("cms_template_library", 400L, 0, 0, album("media-asset:7"));          // 待审
        template("cms_template_library", 400L, 2, 0, album("media-asset:7"));          // 审核失败
        template("cms_template_library", 400L, 1, 2, album("media-asset:7"));          // 已删除
        template("cms_template_library", 400L, 1, 0, album("media-asset:70"));
        long byKey = template("cms_template_library", 401L, 1, 0, album("https://cdn.invalid/" + key(7)));

        assertEquals(List.of(live), ids(libraries.selectLiveAlbumCandidates("media-asset:7", null, 20)));
        assertEquals(List.of(byKey, live), ids(libraries.selectLiveAlbumCandidates("media-asset:7", key(7), 20)));
        for (CmsTemplateLibrary row : libraries.selectLiveAlbumCandidates("media-asset:7", key(7), 20)) {
            assertEquals(Long.valueOf(1L), row.getStatus());
            assertEquals(Integer.valueOf(0), row.getDelFlag());
        }
    }

    private static List<Long> ids(List<?> rows) {
        List<Long> ids = new ArrayList<>();
        for (Object row : rows) {
            ids.add(row instanceof CmsMemberTemplate t ? t.getId() : ((CmsTemplateLibrary) row).getId());
        }
        return ids;
    }

    private static String album(String url) {
        return "{\"schemaVersion\":1,\"album\":{\"images\":[{\"url\":\"" + url + "\",\"caption\":\"合成\"}]}}";
    }

    private static long template(String table, long memberId, int status, int delFlag, String advanced) {
        db.update("insert into " + table + "(member_id,status,del_flag,advanced_config_json) values(?,?,?,?)",
                memberId, status, delFlag, advanced);
        return db.queryForObject("select max(id) from " + table, Long.class);
    }

    private static String ref(long id) {
        return "media-asset:" + id;
    }

    private static String key(long id) {
        return "upload/" + String.format("%032x", id) + ".png";
    }

    private static void member(long club, long memberId, int role, int status, int delFlag) {
        db.update("insert into club_member(club_id,member_id,role,status,join_time,del_flag) values(?,?,?,?,now(),?)",
                club, memberId, role, status, delFlag);
    }

    private static void role(long club, long target, String code, String scopeType, long scopeId, String status, String expiresSql) {
        db.update("insert into club_role_assignment(club_id,target_member_id,role_code,scope_type,scope_id,status,expires_at,"
                + "assigned_by_member_id,assigned_at,create_time) values(?,?,?,?,?,?," + (expiresSql == null ? "null" : expiresSql)
                + ",?,now(),now())", club, target, code, scopeType, scopeId, status, CLUB_OWNER);
    }

    private static void staff(long merchant, long memberId, String status) {
        db.update("insert into merchant_operator(merchant_id,operator_member_id,role_code,status,accepted_at,create_time)"
                + " values(?,?,'MERCHANT_MANAGER',?,now(),now())", merchant, memberId, status);
    }

    private static void asset(long id, long uploader, String ownerType) {
        db.update("insert into app_media_asset(id,member_id,object_key,media_type,review_state,version,owner_type,create_time,update_time)"
                + " values(?,?,?,'IMAGE','APPROVED',0,?,now(),now())", id, uploader, key(id), ownerType);
    }

    private static String read(String path) throws Exception {
        return new String(Files.readAllBytes(Paths.get(path)), StandardCharsets.UTF_8);
    }

    /** 同 ClubJoinGovernanceMySqlIT#statement：CREATE TABLE 从表尾 ") ENGINE=" 后找行末分号。 */
    private static String statement(String script, String head) {
        int start = script.indexOf(head);
        assertTrue(start >= 0, "真 DDL 里找不到:" + head);
        int tail = head.startsWith("CREATE TABLE") ? script.indexOf("\n) ENGINE=", start) : start;
        return script.substring(start, script.indexOf(";\n", tail));
    }
}
