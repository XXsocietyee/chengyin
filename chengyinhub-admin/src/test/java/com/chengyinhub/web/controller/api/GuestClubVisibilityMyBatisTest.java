package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.vo.PublicClubVO;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.service.IClubLeaderService;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.domain.AjaxResult;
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
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * #990 游客看不到停业 / 待审 / 驳回 / 不对外可见 / 已删除的俱乐部（合成数据）。
 * GuestBrowseAnonymousReadTest 用 mock 的 Club 行；这里俱乐部行来自真 MySQL 8 + 仓库 ClubMapper.xml
 * （selectClubById 的 del_flag、selectClubList 的 status 过滤、public_visible / status 列映射），
 * 再交给同一个 ApiClubController 的 list / detail。
 */
class GuestClubVisibilityMyBatisTest {
    private static final String SUITE = "guest_club_visibility";
    private static final long LIVE = 11L;
    private static final long PENDING = 12L;
    private static final long REJECTED = 13L;
    private static final long HIDDEN = 14L;
    private static final long DELETED = 15L;
    private static final long OWNER = 900L;
    private static final String CLOSED = "这个俱乐部只对成员开放";

    private static JdbcTemplate db;
    private static ClubMapper clubs;

    @BeforeAll
    static void start() throws Exception {
        String url = MybatisItDatabase.url(SUITE);
        DriverManagerDataSource source = new DriverManagerDataSource(url, MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(db.queryForObject("select version()", String.class)));
        assertEquals(MybatisItDatabase.databaseName(SUITE), db.queryForObject("select database()", String.class));
        String base = new String(Files.readAllBytes(Paths.get("../sql/base_schema_20260818.sql")), StandardCharsets.UTF_8);
        for (String table : List.of("club", "club_member", "club_leader")) {   // 后面的 club 迁移也改 club_member
            db.execute("DROP TABLE IF EXISTS `" + table + "`");
            db.execute(statement(base, "CREATE TABLE `" + table + "` ("));
        }
        try (Connection connection = source.getConnection()) {
            // 基线之后对 club 的迁移，按日期顺序（同 ClubJoinGovernanceMySqlIT）。
            ItSchema.applyMigrations(connection, "sql/migration_club_open_settings_20260909.sql");
            ItSchema.applyMigrations(connection, "sql/migration_club_join_message_20260910.sql");
            ItSchema.applyMigrations(connection, "sql/migration_20261012_club_join_review.sql");
            ItSchema.applyMigrations(connection, "sql/migration_club_name_unique_20261020.sql");
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/ClubMapper.xml"));
        clubs = new SqlSessionTemplate(factory.getObject()).getMapper(ClubMapper.class);
    }

    @AfterAll
    static void stop() {
        if (db != null) db.execute("drop database if exists `" + MybatisItDatabase.databaseName(SUITE) + "`");
    }

    @BeforeEach
    void seed() {
        db.update("delete from club");
        club(LIVE, "live", 1, 1, 0);
        club(PENDING, "pending", 0, 1, 0);
        club(REJECTED, "rejected", 2, 1, 0);
        club(HIDDEN, "hidden", 1, 0, 0);
        club(DELETED, "deleted", 1, 1, 2);
    }

    @Test
    void realRowsCarryTheColumnsTheGuestGateReads() {
        Club live = clubs.selectClubById(LIVE);
        assertEquals(Long.valueOf(1L), live.getStatus());
        assertEquals(Integer.valueOf(1), live.getPublicVisible());
        assertEquals(Integer.valueOf(0), clubs.selectClubById(HIDDEN).getPublicVisible());
        assertEquals(Long.valueOf(0L), clubs.selectClubById(PENDING).getStatus());
        assertNull(clubs.selectClubById(DELETED), "已删除的俱乐部按 id 也读不到");
    }

    @Test
    void guestDirectoryListsOnlyTheLivePublicClubEvenWhenTheBodyAsksForOtherStates() {
        for (Long asked : new Long[] {null, 0L, 2L}) {
            Club body = null;
            if (asked != null) { body = new Club(); body.setStatus(asked); }
            AjaxResult result = guestController().list(body);
            assertEquals(200, result.get(AjaxResult.CODE_TAG), result.toString());
            @SuppressWarnings("unchecked")
            List<PublicClubVO> rows = (List<PublicClubVO>) result.get("data");
            List<Long> ids = new ArrayList<>();
            for (PublicClubVO row : rows) ids.add(row.getId());
            assertEquals(List.of(LIVE), ids, "asked status " + asked);
        }
    }

    @Test
    void guestDetailOpensOnlyTheLivePublicClub() {
        ApiClubController controller = guestController();
        AjaxResult live = controller.detail(id(LIVE));
        assertEquals(200, live.get(AjaxResult.CODE_TAG), live.toString());
        assertEquals(Long.valueOf(LIVE), ((PublicClubVO) live.get("data")).getId());

        for (long refused : new long[] {PENDING, REJECTED, HIDDEN}) {
            IClubService service = realClubService();
            ApiClubController fresh = guestController(service);
            AjaxResult result = fresh.detail(id(refused));
            assertNotEquals(200, result.get(AjaxResult.CODE_TAG), "club " + refused);
            assertEquals(CLOSED, result.get(AjaxResult.MSG_TAG), "club " + refused);
            verify(service, never()).selectWelcomeNote(anyLong());
        }
        AjaxResult deleted = guestController().detail(id(DELETED));
        assertNotEquals(200, deleted.get(AjaxResult.CODE_TAG));
        assertEquals("俱乐部不存在", deleted.get(AjaxResult.MSG_TAG));
    }

    @Test
    void clubThatStopsBusinessDisappearsForGuestsAtOnce() {
        assertEquals(200, guestController().detail(id(LIVE)).get(AjaxResult.CODE_TAG));
        assertEquals(1, db.update("update club set status = 0 where id = ?", LIVE));
        assertEquals(CLOSED, guestController().detail(id(LIVE)).get(AjaxResult.MSG_TAG));
        @SuppressWarnings("unchecked")
        List<PublicClubVO> rows = (List<PublicClubVO>) guestController().list(null).get("data");
        assertTrue(rows.isEmpty());
        assertEquals(1, db.update("update club set status = 1, public_visible = 0 where id = ?", LIVE));
        assertEquals(CLOSED, guestController().detail(id(LIVE)).get(AjaxResult.MSG_TAG));
        @SuppressWarnings("unchecked")
        List<PublicClubVO> hidden = (List<PublicClubVO>) guestController().list(null).get("data");
        assertTrue(hidden.isEmpty(), "关了公开可见：游客目录里也没有");
    }

    /** 俱乐部服务只把读俱乐部行的两句接到真 mapper；其余读面与 GuestBrowseAnonymousReadTest 一样是替身。 */
    private static IClubService realClubService() {
        IClubService service = mock(IClubService.class);
        when(service.selectClubById(anyLong())).thenAnswer(call -> clubs.selectClubById(call.getArgument(0)));
        when(service.selectClubList(any())).thenAnswer(call -> clubs.selectClubList(call.getArgument(0)));
        return service;
    }

    private static ApiClubController guestController() {
        return guestController(realClubService());
    }

    private static ApiClubController guestController(IClubService service) {
        ApiClubController controller = spy(new ApiClubController());
        doThrow(new ServiceException("获取APP用户信息异常", HttpStatus.UNAUTHORIZED)).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "clubService", service);
        ReflectionTestUtils.setField(controller, "clubMemberService", mock(IClubMemberService.class));
        ReflectionTestUtils.setField(controller, "clubLeaderService", mock(IClubLeaderService.class));
        ICmsTopicService topics = mock(ICmsTopicService.class);
        when(topics.selectCmsTopicList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(controller, "cmsTopicService", topics);
        return controller;
    }

    private static Club id(long id) {
        Club body = new Club();
        body.setId(id);
        return body;
    }

    private static void club(long id, String name, int status, int publicVisible, int delFlag) {
        db.update("insert into club(id, member_id, name, status, member_count, public_visible, del_flag, create_time)"
                + " values (?, ?, ?, ?, 0, ?, ?, now())", id, OWNER + id, "guest-" + name, status, publicVisible, delFlag);
    }

    /** 同 ClubJoinGovernanceMySqlIT#statement。 */
    private static String statement(String script, String head) {
        int start = script.indexOf(head);
        assertTrue(start >= 0, "真 DDL 里找不到:" + head);
        int tail = head.startsWith("CREATE TABLE") ? script.indexOf("\n) ENGINE=", start) : start;
        return script.substring(start, script.indexOf(";\n", tail));
    }
}
