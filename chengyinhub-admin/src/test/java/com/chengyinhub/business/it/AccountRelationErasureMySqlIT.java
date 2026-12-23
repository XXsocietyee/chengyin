package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.impl.AccountDeregistrationServiceImpl;
import com.chengyinhub.business.service.impl.AccountFootprintEraser;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.AccountRelationEraser;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.JoinedAccounts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 注销关系清理(关注、俱乐部成员、积分流水、举报人、时光胶囊)跑在真 MySQL 8 + 仓库真实 DDL 上。
 * 注销服务、{@link AccountRelationEraser} 与全部 mapper SQL 都是生产实现;资金阻断、会话、社区擦除、足迹清理、告警是替身。
 */
class AccountRelationErasureMySqlIT {
    private static final String SUITE = "account_relation";
    static final long A = 6101L;   // 注销的人
    static final long B = 6102L;
    static final long C = 6103L;
    static final long D = 6104L;
    static final long J = 6105L;   // 并入 A 的停用账号
    static final long L = 6106L;   // 仍在使用的账号
    private static final String[] BASE = {"account_deregistration", "ums_member", "ums_member_address", "ums_member_withdrawal",
            "member_cash_withdraw", "oms_order", "refund_application", "merchant_lead", "cms_registration",
            "ums_member_follow", "club", "club_member", "ums_member_points_detail", "sys_config"};
    private static final String[][] LATER = {
            {"ums_member_identity", "migration_ums_member_identity_20260919.sql"},
            {"platform_pass_order", "migration_20261110_platform_pass.sql"},
            {"platform_pass_apple_account", "migration_20261222_apple_pass.sql"},
            {"account_link_audit", "migration_20261222_account_link.sql"},
            {"club_role_assignment", "migration_club_role_assignment_20260823.sql"},
            {"community_report_case", "migration_community_trust_20260828.sql"},
            {"community_report_appeal", "migration_community_trust_20260828.sql"},
            {"member_time_capsule", "migration_20261012_cloud_ten_capsule.sql"}};
    private static final String[] COLUMNS = {
            "platform_pass_order ADD COLUMN review_status TINYINT NOT NULL DEFAULT 0",
            // migration_club_open_settings_20260909.sql 的三列(selectClubVo 要读)
            "club ADD COLUMN public_visible TINYINT(1) NOT NULL DEFAULT 1, ADD COLUMN merchant_undertake_open TINYINT(1) NOT NULL DEFAULT 1,"
                    + " ADD COLUMN member_post_allowed TINYINT(1) NOT NULL DEFAULT 1",
            "club_member ADD COLUMN join_message VARCHAR(200) NULL"};
    /** 本次覆盖的表;快照比较「别人的行一模一样」用。 */
    private static final String[] COVERED = {"ums_member_follow", "club_member", "club_role_assignment", "ums_member_points_detail",
            "community_report_case", "community_report_appeal", "member_time_capsule"};

    final AtomicLong sequence = new AtomicLong(20_000);
    DriverManagerDataSource mysql;
    JdbcTemplate db;
    SqlSessionTemplate sql;
    DataSourceTransactionManager tx;
    AccountDeregistrationServiceImpl service;
    AccountRelationEraser eraser;
    AlarmService alarms;

    @BeforeEach
    void open() throws Exception {
        mysql = new DriverManagerDataSource(MybatisItDatabase.url(SUITE) + "&sessionVariables=FOREIGN_KEY_CHECKS=0",
                MybatisItDatabase.user(), MybatisItDatabase.password());
        JdbcTemplate ddl = new JdbcTemplate(mysql);
        for (Map<String, Object> table : ddl.queryForList("select table_name as name from information_schema.tables"
                + " where table_schema=database()")) {
            ddl.execute("drop table `" + table.get("name") + "`");
        }
        P0AcceptanceSchema.baseTables(ddl, BASE);
        for (String[] table : LATER) {
            ddl.execute(AccountFootprintErasureMySqlIT.createTable(table[0], table[1]));
        }
        P0AcceptanceSchema.migrations(mysql, "migration_app_open_id.sql", "migration_20261217_member_hero_bg.sql",
                "migration_20261012_app_media_asset.sql", "migration_20261012_app_media_asset_namespaces.sql",
                "migration_20261109_app_media_provenance.sql", "migration_20261222_account_media_erasure.sql",
                "migration_20261222_account_relation_followup.sql",
                // 迁移可重复执行
                "migration_20261222_account_relation_followup.sql");
        for (String columns : COLUMNS) {
            ddl.execute("ALTER TABLE " + columns);
        }
        db = ddl;
        sql = P0AcceptanceSchema.sql(mysql, "AccountDeregistrationMapper", "UmsMemberMapper", "UmsMemberFollowMapper",
                "ClubMemberMapper", "ClubMapper", "ClubRoleAssignmentMapper", "UmsMemberPointsDetailMapper",
                "CommunityTrustMapper", "CapsuleMapper", "AccountMediaErasureMapper", "AppMediaAssetMapper");
        tx = new DataSourceTransactionManager(mysql);
        alarms = mock(AlarmService.class);
        eraser = eraser(true, false);
        service = service(eraser);
    }

    /** 生产实现;开关由参数给,其余全是真 mapper。 */
    AccountRelationEraser eraser(boolean enabled, boolean countOnly) {
        AccountRelationEraser created = new AccountRelationEraser();
        ReflectionTestUtils.setField(created, "enabled", enabled);
        ReflectionTestUtils.setField(created, "countOnly", countOnly);
        ReflectionTestUtils.setField(created, "deregistrationMapper", sql.getMapper(AccountDeregistrationMapper.class));
        ReflectionTestUtils.setField(created, "followMapper", sql.getMapper(UmsMemberFollowMapper.class));
        ReflectionTestUtils.setField(created, "clubMemberMapper", sql.getMapper(ClubMemberMapper.class));
        ReflectionTestUtils.setField(created, "clubMapper", sql.getMapper(ClubMapper.class));
        ReflectionTestUtils.setField(created, "roleAssignmentMapper", sql.getMapper(ClubRoleAssignmentMapper.class));
        ReflectionTestUtils.setField(created, "pointsMapper", sql.getMapper(UmsMemberPointsDetailMapper.class));
        ReflectionTestUtils.setField(created, "trustMapper", sql.getMapper(CommunityTrustMapper.class));
        ReflectionTestUtils.setField(created, "capsuleMapper", sql.getMapper(CapsuleMapper.class));
        ReflectionTestUtils.setField(created, "alarmService", alarms);
        AccountMediaErasureService media = new AccountMediaErasureService();
        ReflectionTestUtils.setField(media, "mapper", sql.getMapper(AccountMediaErasureMapper.class));
        ReflectionTestUtils.setField(media, "assets", sql.getMapper(AppMediaAssetMapper.class));
        ReflectionTestUtils.setField(created, "mediaErasure", media);
        return created;
    }

    /** relations = null:没有装配清理器(等同开关关)。 */
    AccountDeregistrationServiceImpl service(AccountRelationEraser relations) {
        AccountDeregistrationServiceImpl created = new AccountDeregistrationServiceImpl();
        AccountDeregistrationMapper mapper = sql.getMapper(AccountDeregistrationMapper.class);
        ReflectionTestUtils.setField(created, "deregistrationMapper", mapper);
        ReflectionTestUtils.setField(created, "joinedAccounts", new JoinedAccounts(mapper));
        ReflectionTestUtils.setField(created, "memberMapper", sql.getMapper(UmsMemberMapper.class));
        ReflectionTestUtils.setField(created, "clubMapper", sql.getMapper(ClubMapper.class)); // 真阻断:持有俱乐部不许注销
        ReflectionTestUtils.setField(created, "transactionManager", tx);
        ReflectionTestUtils.setField(created, "relationEraser", relations);
        for (Object[] stub : new Object[][] {{"merchantMapper", MmsMerchantMapper.class},
                {"orderMapper", OmsOrderMapper.class}, {"registrationMapper", CmsRegistrationMapper.class},
                {"perkLedgerService", IPerkLedgerService.class}, {"cashWithdrawService", ICashWithdrawService.class},
                {"memberWithdrawalService", IUmsMemberWithdrawalService.class}, {"imService", IImService.class},
                {"communityPostMapper", CommunityPostMapper.class}, {"roamHangoutService", IRoamHangoutService.class},
                {"footprintEraser", AccountFootprintEraser.class}, {"mediaErasure", AccountMediaErasureService.class}}) {
            ReflectionTestUtils.setField(created, (String) stub[0], mock((Class<?>) stub[1]));
        }
        IAppSessionRegistryService sessions = mock(IAppSessionRegistryService.class);
        when(sessions.beginMemberMutation(anyLong())).thenReturn("fixture-mutation");
        ReflectionTestUtils.setField(created, "appSessionRegistryService", sessions);
        ReflectionTestUtils.setField(created, "alarmService", alarms);
        return created;
    }

    // ==================== 用例 ====================

    @Test
    void switchOffLeavesEveryRowAsToday() throws Exception {
        seedEverything();
        Map<String, List<Map<String, Object>>> before = tables();

        deregister(service(eraser(false, false)), A);
        deregister(service(null), B);

        assertEquals(before, tables(), "开关关着(或没有装配)时这几张表一行不变");
        assertEquals(0, service(eraser(false, false)).finishRelations(new Date()));
        assertEquals(0, count("account_relation_erasure_followup"));
    }

    @Test
    void countOnlyCountsButWritesNothing() throws Exception {
        seedEverything();
        Map<String, List<Map<String, Object>>> before = tables();
        AccountRelationEraser counting = eraser(true, true);

        deregister(service(counting), A);
        AccountRelationEraser.Result result = new TransactionTemplate(tx).execute(s -> counting.erase(A));

        assertEquals(before, tables(), "只报数时不改任何一行");
        assertEquals(0, count("account_relation_erasure_followup"));
        assertEquals(4, result.follows, "A 关注 B、C;B、D 关注 A");
        assertEquals(3, result.clubRows);
        assertEquals(Set.of(), result.ownerClubs);
        assertEquals(2, result.points);
        assertEquals(1, result.closedReports);
        assertEquals(1, result.openReports);
        assertEquals(2, result.capsules);
        assertEquals(List.of(), counting.followUpCandidates(), "只报数时不补完");
        verifyNoInteractions(alarms);
    }

    @Test
    void followsGoInBothDirectionsAndTheOtherPeoplesNumbersAreRight() throws Exception {
        seedEverything();
        UmsMemberFollowMapper follows = sql.getMapper(UmsMemberFollowMapper.class);
        assertEquals(List.of(2, 1, 2, 1), List.of(follows.selectUmsMemberFollowNumByMemberId(B),
                follows.selectUmsMemberFansNumByMemberId(B), follows.selectUmsMemberFansNumByMemberId(C),
                follows.selectUmsMemberFollowNumByMemberId(D)), "前提:B 关注 A、C;A 关注 B;C 被 A、B 关注;D 关注 A");
        Map<String, List<Map<String, Object>>> others = othersRows();

        deregister(service, A);

        assertEquals(0, db.queryForObject("select count(*) from ums_member_follow where member_id=? or follow_member_id=?",
                Integer.class, A, A));
        assertEquals(1, follows.selectUmsMemberFollowNumByMemberId(B), "B 只剩关注 C");
        assertEquals(0, follows.selectUmsMemberFansNumByMemberId(B), "A 不再是 B 的粉丝");
        assertEquals(1, follows.selectUmsMemberFansNumByMemberId(C), "C 只剩 B 一个粉丝");
        assertEquals(0, follows.selectUmsMemberFollowNumByMemberId(D), "D 关注的 A 已删");
        assertEquals(0, follows.selectMutualFollowCount(B));
        assertEquals(others, othersRows(), "别人之间的行不变");
    }

    @Test
    void clubMembershipLeaderAndPendingRowsGoAndCountsStayRight() throws Exception {
        seedEverything();
        Map<String, List<Map<String, Object>>> others = othersRows();

        deregister(service, A);

        assertEquals(0, count("club_member", "member_id", A));
        assertEquals(List.of(2, 0, 1), List.of(memberCount(801), memberCount(802), memberCount(803)),
                "801 正式成员 3→2;802 只是待审,计数不动;803 管理员 2→1");
        for (long club : new long[] {801, 802, 803}) {
            assertEquals(memberCount(club), db.queryForObject("select count(*) from club_member where club_id=? and status=1"
                    + " and del_flag=0", Integer.class, club),
                    "冗余成员数与成员列表一致 club=" + club);
        }
        assertEquals(List.of("REVOKED", "REVOKED"), db.queryForList(
                "select status from club_role_assignment where target_member_id=? order by id", String.class, A),
                "带队、运营委派撤销,行留作记录");
        assertEquals(List.of("ACTIVE"), db.queryForList(
                "select status from club_role_assignment where target_member_id=?", String.class, B));
        assertEquals(others, othersRows());
        assertEquals(1, count("account_relation_erasure_followup", "member_id", A), "未结案举报仍在待续表");
    }

    @Test
    void ownerOfAnOpenClubIsStillBlockedAsToday() throws Exception {
        member(A);
        club(810, A, 0);
        request(A);

        assertEquals(0, service.executeDue(new Date()));
        assertEquals("FAILED", db.queryForObject("select status from account_deregistration where member_id=?", String.class, A));
        assertEquals(0, db.queryForObject("select del_flag from ums_member where id=?", Integer.class, A));
    }

    @Test
    void ownerClubKeepsTheRowIsReportedAndAFollowUpFinishesItOnceThereIsANewOwner() throws Exception {
        member(A);
        member(B);
        member(C);
        deregister(service, A);
        // 已注销账号后来又成了主理人(历史数据或移交给了已注销账号):重复执行与补完都不能让俱乐部没有主理人
        club(820, A, 0);
        long ownRow = clubMember(820, A, 0, 1);
        clubMember(820, B, 0, 1);
        db.update("update club set member_count=2 where id=820");
        club(821, A, 2); // 已关闭(删除)的俱乐部:成员行照删
        clubMember(821, A, 0, 1);

        deregister(service, A); // 第二张申请单走「已注销过」分支
        assertEquals(List.of(ownRow), db.queryForList("select id from club_member where member_id=?", Long.class, A));
        assertEquals(2, memberCount(820));
        assertEquals(1, db.queryForObject("select owned_clubs from account_relation_erasure_followup where member_id=?",
                Integer.class, A));
        verify(alarms).alarm(eq("注销:俱乐部待指定新主理人"), contains("clubs=[820]"));

        assertEquals(0, service.finishRelations(new Date()), "仍是主理人:补完不动");
        assertEquals(1, count("club_member", "member_id", A));

        db.update("update club set member_id=? where id=820", C);
        assertEquals(1, service.finishRelations(new Date()));
        assertEquals(0, count("club_member", "member_id", A));
        assertEquals(1, memberCount(820));
        assertEquals(1, count("club_member", "member_id", B));
        assertEquals(0, count("account_relation_erasure_followup"));
        verify(alarms, times(1)).alarm(eq("注销:俱乐部待指定新主理人"), anyString());
    }

    @Test
    void reportsChangeOnlyOnceClosedAndAFollowUpFinishesCasesThatCloseLater() throws Exception {
        seedEverything();
        long open = reportId(A, "SUBMITTED");
        long closed = reportId(A, "CLOSED");
        Map<String, Object> openBefore = db.queryForMap("select * from community_report_case where id=?", open);
        Map<String, Object> closedBefore = db.queryForMap("select * from community_report_case where id=?", closed);
        Map<String, List<Map<String, Object>>> others = othersRows();

        deregister(service, A);

        assertEquals(openBefore, db.queryForMap("select * from community_report_case where id=?", open), "未结案:一列不动");
        Map<String, Object> after = db.queryForMap("select * from community_report_case where id=?", closed);
        assertEquals(0L, ((Number) after.get("reporter_member_id")).longValue());
        assertEquals("", after.get("description"));
        assertEquals("erased-report-" + closed, after.get("request_id"));
        for (String kept : new String[] {"target_type", "target_id", "reason_code", "stage", "decision_summary", "version",
                "anonymity_policy", "create_time"}) {
            assertEquals(closedBefore.get(kept), after.get(kept), "举报单与结论保留:" + kept);
        }
        Map<String, Object> appeal = db.queryForMap("select * from community_report_appeal where report_id=? and reason<>'subject'",
                closed);
        assertEquals(0L, ((Number) appeal.get("appellant_member_id")).longValue());
        assertEquals("", appeal.get("reason"));
        assertEquals(1, db.queryForObject("select open_reports from account_relation_erasure_followup where member_id=?",
                Integer.class, A));
        assertEquals(others, othersRows(), "A 被举报的单、别人的举报、被举报方的申诉都不动");

        db.update("update community_report_case set stage='CLOSED' where id=?", open);
        // 仍在使用的账号即使在待续表里也不碰
        db.update("insert into account_relation_erasure_followup values(?,0,1,now(),now())", L);
        long live = report(L, "CLOSED", "MEMBER", B);
        assertEquals(1, service.finishRelations(new Date()));
        assertEquals(0L, db.queryForObject("select reporter_member_id from community_report_case where id=?", Long.class, open));
        assertEquals(L, db.queryForObject("select reporter_member_id from community_report_case where id=?", Long.class, live));
        assertEquals(List.of(L), db.queryForList("select member_id from account_relation_erasure_followup", Long.class));
    }

    @Test
    void pointsAndCapsulesGoAndCapsulePhotosAreQueued() throws Exception {
        seedEverything();
        Map<String, List<Map<String, Object>>> others = othersRows();

        deregister(service, A);

        assertEquals(0, count("ums_member_points_detail", "member_id", A));
        assertEquals(0, count("member_time_capsule", "member_id", A));
        assertEquals(List.of("upload/" + "a".repeat(32) + ".jpg"), db.queryForList(
                "select object_key from account_media_erasure where member_id=? and source='member_time_capsule.photo_key'",
                String.class, A));
        assertEquals(others, othersRows(), "B 的积分流水(包括 event_id 指向 A 的邀请奖励)与胶囊不动");
    }

    @Test
    void joinedAccountIsClearedWithTheSurvivor() throws Exception {
        seedEverything();
        member(J);
        db.update("update ums_member set del_flag=2, phone=null, password=null, wx_open_id=null, app_open_id=null,"
                + " union_id=null, apple_id=null where id=?", J);
        db.update("insert into account_link_audit(survivor_member_id,retired_member_id,requested_by_member_id,moved_identifiers,"
                + "create_time) values(?,?,?,?,now())", A, J, A, "[]");
        follow(J, B);
        follow(C, J);
        points(J, 1);
        clubMember(801, J, 0, 1);
        db.update("update club set member_count=member_count+1 where id=801");
        capsule(J, null);
        report(J, "CLOSED", "MEMBER", C);
        Map<String, List<Map<String, Object>>> others = othersRows();

        deregister(service, A);

        for (String[] column : new String[][] {{"ums_member_follow", "member_id"}, {"ums_member_follow", "follow_member_id"},
                {"ums_member_points_detail", "member_id"}, {"club_member", "member_id"}, {"member_time_capsule", "member_id"},
                {"community_report_case", "reporter_member_id"}}) {
            assertEquals(0, count(column[0], column[1], J), column[0] + "." + column[1]);
        }
        assertEquals(2, memberCount(801), "A 与 J 两行都扣掉");
        assertEquals(others, othersRows());
    }

    @Test
    void repeatedRunChangesNothingMore() throws Exception {
        seedEverything();
        deregister(service, A);
        Map<String, List<Map<String, Object>>> first = tables();
        Map<String, Object> clubs = clubCounts();

        deregister(service, A);
        service.finishRelations(new Date());

        assertEquals(first, tables());
        assertEquals(clubs, clubCounts());
    }

    @Test
    void twoFollowUpsAtTheSameTimeTakeOneMembershipOnce() throws Exception {
        member(A);
        member(B);
        member(C);
        deregister(service, A);
        club(830, A, 0);
        clubMember(830, A, 0, 1);
        clubMember(830, B, 0, 1);
        db.update("update club set member_count=2 where id=830");
        deregister(service, A);
        db.update("update club set member_id=? where id=830", C);

        AccountDeregistrationServiceImpl other = service(eraser(true, false)); // 另一台服务器上的进程
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Integer>> runs = new ArrayList<>();
            for (AccountDeregistrationServiceImpl each : List.of(service, other)) {
                runs.add(pool.submit(() -> {
                    start.await();
                    return each.finishRelations(new Date());
                }));
            }
            start.countDown();
            int finished = 0;
            for (Future<Integer> run : runs) finished += run.get(60, TimeUnit.SECONDS);
            assertTrue(finished >= 1 && finished <= 2, "至少一边补完;另一边锁后重做也不会多减");
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, memberCount(830), "成员数只减一次");
        assertEquals(0, count("club_member", "member_id", A));
        assertEquals(0, count("account_relation_erasure_followup"));
        verify(alarms, never()).alarm(eq("注销关系补完失败"), anyString());
    }

    // ==================== 数据 ====================

    /** A 与 B 各有一整套;别人之间也有关系,用来证明不受影响。 */
    void seedEverything() throws Exception {
        for (long id : new long[] {A, B, C, D, L}) member(id);
        follow(A, B);
        follow(A, C);
        follow(B, A);
        follow(D, A);
        follow(B, C);
        club(801, C, 0);
        club(802, C, 0);
        club(803, D, 0);
        clubMember(801, A, 0, 1);
        clubMember(801, B, 0, 1);
        clubMember(801, D, 0, 1);
        clubMember(802, A, 0, 0); // 待审
        clubMember(803, A, 1, 1); // 管理员
        clubMember(803, B, 0, 1);
        db.update("update club set member_count=3 where id=801");
        db.update("update club set member_count=0 where id=802");
        db.update("update club set member_count=2 where id=803");
        role(801, A, "EVENT_LEAD", "EVENT", 9001);
        role(803, A, "CLUB_OPERATOR", "CLUB", 803);
        role(801, B, "EVENT_CHECKIN", "EVENT", 9001);
        points(A, 2);
        points(B, 2);
        db.update("insert into ums_member_points_detail(member_id,change_points,change_reason,event_type,event_id,change_type,"
                + "del_flag,create_time) values(?,5,'invite',5,?,1,0,now())", B, A); // B 因 A 得到的奖励,属于 B
        long open = report(A, "SUBMITTED", "MEMBER", B);
        long closed = report(A, "CLOSED", "CONTENT", 77);
        appeal(closed, A, "reporter appeal");
        appeal(closed, C, "subject");
        long aboutA = report(B, "CLOSED", "MEMBER", A);
        appeal(aboutA, A, "subject"); // A 作为被举报方的申诉:不在本次范围
        report(B, "SUBMITTED", "MEMBER", C);
        assertNotEquals(open, closed);
        capsule(A, "upload/" + "a".repeat(32) + ".jpg");
        capsule(A, null);
        capsule(B, "upload/" + "b".repeat(32) + ".jpg");
    }

    void member(long id) {
        db.update("insert into ums_member(id,role,user_type,status,del_flag,balance,point,nickname,phone,wx_open_id,deregister_status,"
                + "create_time) values(?,'player',1,1,0,?,0,?,?,?,'NORMAL',now())", id, BigDecimal.ZERO, "nick-" + id,
                "phone-" + id, "wx-" + id);
    }

    void follow(long from, long to) {
        db.update("insert into ums_member_follow(member_id,follow_member_id,create_time) values(?,?,now())", from, to);
    }

    void club(long id, long owner, int delFlag) {
        db.update("insert into club(id,member_id,name,status,del_flag,member_count,create_time) values(?,?,?,1,?,0,now())",
                id, owner, "club-" + id, delFlag);
    }

    long clubMember(long club, long member, int role, int status) {
        db.update("insert into club_member(club_id,member_id,role,status,join_time,del_flag) values(?,?,?,?,now(),0)",
                club, member, role, status);
        return db.queryForObject("select id from club_member where club_id=? and member_id=?", Long.class, club, member);
    }

    void role(long club, long member, String code, String scope, long scopeId) {
        db.update("insert into club_role_assignment(club_id,target_member_id,role_code,scope_type,scope_id,status,"
                + "assigned_by_member_id,assigned_at,create_time) values(?,?,?,?,?,'ACTIVE',?,now(),now())",
                club, member, code, scope, scopeId, C);
    }

    void points(long member, int rows) {
        for (int i = 0; i < rows; i++) {
            db.update("insert into ums_member_points_detail(member_id,current_points,after_points,change_points,change_reason,"
                    + "event_type,event_id,change_type,del_flag,create_time) values(?,0,10,10,'fixture',3,?,1,0,now())",
                    member, sequence.incrementAndGet());
        }
    }

    long report(long reporter, String stage, String targetType, long target) {
        long id = sequence.incrementAndGet();
        db.update("insert into community_report_case(id,reporter_member_id,target_type,target_id,reason_code,description,"
                + "evidence_asset_ids_json,anonymity_policy,stage,decision_summary,request_id,payload_hash,version,create_time,"
                + "update_time) values(?,?,?,?,'SPAM',?, '[]','SUBJECT_HIDDEN',?,?,?,?,3,now(),now())",
                id, reporter, targetType, target, "written by " + reporter, stage,
                "CLOSED".equals(stage) ? "decided" : null, "req-" + id, "0".repeat(64));
        return id;
    }

    void appeal(long report, long appellant, String reason) {
        db.update("insert into community_report_appeal(report_id,appellant_member_id,reason,request_id,payload_hash,create_time)"
                + " values(?,?,?,?,?,now())", report, appellant, reason, "appeal-" + sequence.incrementAndGet(), "0".repeat(64));
    }

    long reportId(long reporter, String stage) {
        return db.queryForObject("select id from community_report_case where reporter_member_id=? and stage=?", Long.class,
                reporter, stage);
    }

    void capsule(long member, String photo) {
        db.update("insert into member_time_capsule(member_id,request_id,payload_hash,body,photo_key,unlock_at_ms,created_at_ms,"
                + "deleted) values(?,?,?,?,?,?,?,0)", member, "req-" + sequence.incrementAndGet(), "0".repeat(64),
                "body " + member, photo, 4_000_000_000_000L, 1L);
    }

    void request(long member) {
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,create_time)"
                + " values(?,?,'PENDING',?,?,?)", sequence.incrementAndGet(), member, new Date(0), new Date(1000), new Date(0));
    }

    void deregister(AccountDeregistrationServiceImpl with, long member) {
        request(member);
        assertEquals(1, with.executeDue(new Date()), () -> "注销应完成:" + db.queryForList(
                "select status,failure_reason from account_deregistration") + mockingDetails(alarms).getInvocations());
    }

    // ==================== 读回 ====================

    Map<String, List<Map<String, Object>>> tables() {
        Map<String, List<Map<String, Object>>> rows = new LinkedHashMap<>();
        for (String table : COVERED) rows.put(table, db.queryForList("select * from " + table + " order by id"));
        rows.put("club", db.queryForList("select id,member_id,member_count,del_flag from club order by id"));
        return rows;
    }

    /** 与 A、J 无关的行(按每张表的会员列筛)。俱乐部计数单独断言。 */
    Map<String, List<Map<String, Object>>> othersRows() {
        Map<String, List<Map<String, Object>>> rows = new LinkedHashMap<>();
        String mine = "(" + A + "," + J + ")";
        rows.put("ums_member_follow", db.queryForList("select * from ums_member_follow where member_id not in " + mine
                + " and follow_member_id not in " + mine + " order by id"));
        rows.put("club_member", db.queryForList("select * from club_member where member_id not in " + mine + " order by id"));
        rows.put("club_role_assignment", db.queryForList("select * from club_role_assignment where target_member_id not in "
                + mine + " order by id"));
        rows.put("ums_member_points_detail", db.queryForList("select * from ums_member_points_detail where member_id not in "
                + mine + " order by id"));
        rows.put("community_report_case", db.queryForList("select * from community_report_case where reporter_member_id not in "
                + mine + " and reporter_member_id<>0 order by id"));
        rows.put("community_report_appeal", db.queryForList("select * from community_report_appeal where reason='subject'"
                + " or appellant_member_id not in " + mine + " and appellant_member_id<>0 order by id"));
        rows.put("member_time_capsule", db.queryForList("select * from member_time_capsule where member_id not in " + mine
                + " order by id"));
        return rows;
    }

    Map<String, Object> clubCounts() {
        Map<String, Object> counts = new LinkedHashMap<>();
        for (Map<String, Object> row : db.queryForList("select id,member_count from club order by id")) {
            counts.put(String.valueOf(row.get("id")), row.get("member_count"));
        }
        return counts;
    }

    int memberCount(long club) {
        return db.queryForObject("select member_count from club where id=?", Integer.class, club);
    }

    int count(String table) {
        return db.queryForObject("select count(*) from " + table, Integer.class);
    }

    int count(String table, String column, long member) {
        return db.queryForObject("select count(*) from " + table + " where " + column + "=?", Integer.class, member);
    }
}
