package com.chengyinhub.business.it;

import com.chengyinhub.business.access.club.ClubEventLeadResolver;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.mapper.ClubLeadMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.support.ClubAttendanceMedals;
import com.chengyinhub.business.service.support.ClubMeetupCheckinFlow;
import com.chengyinhub.business.service.support.ClubMeetupCheckinPolicy;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.mapping.ParameterMapping;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSessionFactory;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.DefaultTransactionAttribute;
import org.springframework.transaction.interceptor.TransactionAttribute;
import org.springframework.transaction.interceptor.TransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.io.InputStream;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 俱乐部聚会到场签到在真 MySQL 8 上的两件事(#426 评审 1、2):
 *
 * <ol>
 *   <li>同一人两次签到并发:两个连接、两个真事务,交错成「A 先读到无记录 → B 插入并提交 → A 插入撞 uk_arrive」。
 *       READ_COMMITTED 下 A 回读看得见 B 那行,两次都成功、只有一行、只发一枚勋章;
 *       负控:同一交错改用 REPEATABLE READ,A 回读停在旧快照里读不到,DuplicateKeyException 抛出。</li>
 *   <li>领队勋章计数 countLedEvents 从「本人可能领队的场次」出发:结果与领队口径一致,
 *       执行计划里 club_lead_checkin 不再全表扫(打印整份 EXPLAIN 供评审)。</li>
 * </ol>
 */
class ClubMeetupCheckinConcurrencyMySqlIT {
    private static final String SUITE = "meetup_checkin_concurrency";
    private static final long CLUB = 71L;
    private static final long OWNER = 7L;
    private static final long LEADER = 9L;
    private static final long MEMBER = 42L;
    private static final long ACTIVITY = 501L;

    private static PooledDataSource dataSource;
    private static SqlSessionTemplate sql;
    private static SqlSessionFactory factory;
    private static DataSourceTransactionManager transactionManager;
    private static String jdbcUrl;

    @BeforeAll
    static void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        jdbcUrl = MybatisItDatabase.url(SUITE);
        try (Connection c = open(); Statement st = c.createStatement();
             ResultSet rs = st.executeQuery("select version()")) {
            assertTrue(rs.next());
            assertTrue(rs.getString(1).startsWith("8.0."), "必须是真 MySQL 8.0");
        }
        dataSource = new PooledDataSource("com.mysql.cj.jdbc.Driver", jdbcUrl,
                MybatisItDatabase.user(), MybatisItDatabase.password());
        Configuration cfg = new Configuration();
        cfg.setEnvironment(new Environment(SUITE, new SpringManagedTransactionFactory(), dataSource));
        cfg.getTypeAliasRegistry().registerAliases("com.chengyinhub.business.domain");
        for (String name : new String[]{"ClubLeadMapper", "PlayerBadgeMapper"}) {
            String path = "mapper/business/" + name + ".xml";
            try (InputStream in = ClubMeetupCheckinConcurrencyMySqlIT.class.getClassLoader().getResourceAsStream(path)) {
                if (in == null) throw new IllegalStateException("mapper XML 不在 classpath:" + path);
                new XMLMapperBuilder(in, cfg, path, cfg.getSqlFragments()).parse();
            }
        }
        factory = new SqlSessionFactoryBuilder().build(cfg);
        sql = new SqlSessionTemplate(factory);
        transactionManager = new DataSourceTransactionManager(dataSource);
        try (Connection c = open(); Statement st = c.createStatement()) {
            createSchema(st);
        }
    }

    @AfterAll
    static void stop() {
        if (dataSource != null) dataSource.forceCloseAll();
    }

    private static Connection open() throws Exception {
        return DriverManager.getConnection(jdbcUrl, MybatisItDatabase.user(), MybatisItDatabase.password());
    }

    /** 列与索引抄自 base_schema / migration_club_lead / migration_20261219_club_loop_checkin(含第 5 段索引)。 */
    private static void createSchema(Statement st) throws Exception {
        for (String t : new String[]{"club_lead_checkin", "club_lead_state", "cms_registration", "cms_activity", "club",
                "club_event_attendance_correction", "club_role_assignment", "player_badge"}) {
            st.execute("drop table if exists " + t);
        }
        st.execute("create table club_lead_checkin (id bigint not null auto_increment primary key,"
                + " activity_id bigint not null, member_id bigint not null, arrived_at datetime not null,"
                + " method varchar(16) null, distance_m int null,"
                + " unique key uk_arrive (activity_id, member_id),"
                + " key idx_club_lead_checkin_member (member_id, activity_id)) engine=InnoDB");
        st.execute("create table club_lead_state (id bigint not null auto_increment primary key,"
                + " activity_id bigint not null, leader_member_id bigint not null, current_chapter_id bigint null,"
                + " broadcast_text varchar(500) null, broadcast_at datetime null, status int not null default 1,"
                + " create_time datetime null, checkin_code_hash char(64) null, checkin_code_expires_at datetime null,"
                + " unique key uk_activity (activity_id), key idx_club_lead_state_leader (leader_member_id)) engine=InnoDB");
        st.execute("create table cms_registration (id bigint not null auto_increment primary key, owner_type int,"
                + " owner_id bigint, member_id bigint, topic_id bigint, payment_status int, registration_status int) engine=InnoDB");
        st.execute("create table cms_activity (id bigint not null primary key, member_id bigint null, name varchar(255),"
                + " club_id bigint null, del_flag tinyint default 0, cancel_time datetime null, start_date datetime null,"
                + " key idx_cms_activity_club (club_id), key idx_cms_activity_member (member_id)) engine=InnoDB");
        st.execute("create table club (id bigint not null primary key, member_id bigint not null, name varchar(64),"
                + " city varchar(64), del_flag int not null default 0, key idx_club_member (member_id)) engine=InnoDB");
        st.execute("create table club_event_attendance_correction (id bigint not null auto_increment primary key,"
                + " club_id bigint not null, activity_id bigint not null, member_id bigint not null,"
                + " new_arrived tinyint(1) not null, corrected_at datetime null,"
                + " key idx_club_event_attendance_target (club_id, activity_id, member_id, corrected_at)) engine=InnoDB");
        st.execute("create table club_role_assignment (id bigint not null auto_increment primary key, club_id bigint not null,"
                + " target_member_id bigint not null, role_code varchar(32) not null, scope_type varchar(16) not null,"
                + " scope_id bigint not null, status varchar(16) not null, expires_at datetime null,"
                + " key idx_club_role_assignment_member (club_id, target_member_id, status, expires_at),"
                + " key idx_club_role_assignment_scope (club_id, scope_type, scope_id, status, expires_at),"
                + " key idx_club_role_assignment_target (target_member_id, scope_type, role_code, status)) engine=InnoDB");
        st.execute("create table player_badge (id bigint not null auto_increment primary key, member_id bigint not null,"
                + " badge_code varchar(64) not null, badge_name varchar(128) null, icon_url varchar(255) null,"
                + " source_type int null, source_id bigint default 0, obtain_time datetime null, del_flag int default 0,"
                + " create_time datetime null, unique key uk_member_badge (member_id, badge_code, source_id)) engine=InnoDB");
    }

    @BeforeEach
    void seed() throws Exception {
        try (Connection c = open(); Statement st = c.createStatement()) {
            for (String t : new String[]{"club_lead_checkin", "club_lead_state", "cms_registration", "cms_activity", "club",
                    "club_event_attendance_correction", "club_role_assignment", "player_badge"}) {
                st.execute("delete from " + t);
            }
            st.execute("insert into club values (" + CLUB + "," + OWNER + ",'外滩夜行俱乐部','上海',0)");
            st.execute("insert into cms_activity (id, member_id, name, club_id, del_flag, start_date) values ("
                    + ACTIVITY + "," + OWNER + ",'外滩夜行'," + CLUB + ",0,now())");
            st.execute("insert into cms_registration (owner_type, owner_id, member_id, payment_status, registration_status)"
                    + " values (2," + ACTIVITY + "," + MEMBER + ",2,2)");
        }
    }

    // ------------------------------------------------------------------ 并发签到

    @Test
    void concurrentCheckinsOfTheSamePersonBothSucceedWithOneRowAndOneMedal() throws Exception {
        List<Object> results = raceSamePerson(new AnnotationTransactionAttributeSource());
        for (Object r : results) {
            assertInstanceOf(Map.class, r, "READ_COMMITTED 下两次都必须成功,实际: " + r);
            assertEquals(Boolean.TRUE, ((Map<?, ?>) r).get("checkedIn"));
        }
        assertNotEquals(((Map<?, ?>) results.get(0)).get("alreadyCheckedIn"),
                ((Map<?, ?>) results.get(1)).get("alreadyCheckedIn"), "一次新签到、一次返回已有印章");
        assertEquals(1, count("select count(*) from club_lead_checkin where activity_id = " + ACTIVITY
                + " and member_id = " + MEMBER));
        assertEquals(1, count("select count(*) from player_badge where member_id = " + MEMBER
                + " and badge_code = 'CLUB_INPERSON_BRONZE'"));
    }

    /** 负控:同一交错强制 REPEATABLE READ,A 回读读不到 B 已提交的行,撞键异常抛出 —— 证明上面那条真的测到了隔离级别。 */
    @Test
    void negativeControlRepeatableReadSurfacesTheDuplicateKey() throws Exception {
        AnnotationTransactionAttributeSource annotations = new AnnotationTransactionAttributeSource();
        TransactionAttributeSource repeatableRead = (method, targetClass) -> {
            TransactionAttribute declared = annotations.getTransactionAttribute(method, targetClass);
            if (declared == null) return null;
            DefaultTransactionAttribute forced = new DefaultTransactionAttribute(declared);
            forced.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            return forced;
        };
        List<Object> results = raceSamePerson(repeatableRead);
        assertInstanceOf(DuplicateKeyException.class, results.get(0),
                "REPEATABLE READ 下 A 应抛撞键(就是评审指出的那个错),实际: " + results.get(0));
        assertInstanceOf(Map.class, results.get(1));
        assertEquals(1, count("select count(*) from club_lead_checkin where activity_id = " + ACTIVITY
                + " and member_id = " + MEMBER));
    }

    /**
     * A 在自己事务里第一次读本人签到(读到无)后暂停;B 在另一个连接上完整签到并提交;A 继续插入。
     *
     * @return [A 的结果或异常, B 的结果或异常]
     */
    private List<Object> raceSamePerson(TransactionAttributeSource attributes) throws Exception {
        ClubLeadMapper real = sql.getMapper(ClubLeadMapper.class);
        ClubLeadMapper mapper = mock(ClubLeadMapper.class, delegatesTo(real));
        CountDownLatch bStart = new CountDownLatch(1);
        CountDownLatch bDone = new CountDownLatch(1);
        AtomicBoolean paused = new AtomicBoolean(false);
        AtomicReference<Thread> threadA = new AtomicReference<>();
        doAnswer(invocation -> {
            Object row = real.selectMemberCheckin(invocation.getArgument(0), invocation.getArgument(1));
            if (Thread.currentThread() == threadA.get() && paused.compareAndSet(false, true)) {
                assertNull(row, "A 第一次读必须是空,交错才成立");
                bStart.countDown();
                assertTrue(bDone.await(30, TimeUnit.SECONDS), "B 未在 30 秒内完成");
            }
            return row;
        }).when(mapper).selectMemberCheckin(anyLong(), anyLong());

        ClubMeetupCheckinFlow flow = proxied(mapper, attributes);
        AtomicReference<Object> resultA = new AtomicReference<>();
        AtomicReference<Object> resultB = new AtomicReference<>();
        Thread a = new Thread(() -> resultA.set(attempt(flow)), "checkin-A");
        Thread b = new Thread(() -> {
            try {
                if (!bStart.await(30, TimeUnit.SECONDS)) throw new IllegalStateException("A 未读到快照");
                resultB.set(attempt(flow));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                resultB.set(e);
            } finally {
                bDone.countDown();
            }
        }, "checkin-B");
        threadA.set(a);
        a.start();
        b.start();
        a.join(60_000);
        b.join(60_000);
        List<Object> results = new ArrayList<>();
        results.add(resultA.get());
        results.add(resultB.get());
        return results;
    }

    private static Object attempt(ClubMeetupCheckinFlow flow) {
        try {
            return flow.checkInByLocation(MEMBER, ACTIVITY, 121.49, 31.24, "WGS84", 10d, new Date());
        } catch (RuntimeException e) {
            return e;
        }
    }

    private ClubMeetupCheckinFlow proxied(ClubLeadMapper mapper, TransactionAttributeSource attributes) {
        CmsActivity activity = new CmsActivity();
        activity.setId(ACTIVITY);
        activity.setClubId(CLUB);
        activity.setMemberId(OWNER);
        activity.setName("外滩夜行");
        activity.setDelFlag(0);
        activity.setStartDate(new Date());
        ICmsActivityService activities = mock(ICmsActivityService.class);
        when(activities.selectCmsActivityById(ACTIVITY)).thenReturn(activity);
        ClubEventLeadResolver leads = mock(ClubEventLeadResolver.class);
        when(leads.resolveLeaderMemberId(any())).thenReturn(LEADER);
        Club club = new Club();
        club.setId(CLUB);
        club.setName("外滩夜行俱乐部");
        club.setCity("上海");
        IClubService clubs = mock(IClubService.class);
        when(clubs.selectClubById(CLUB)).thenReturn(club);
        ClubMeetupCheckinPolicy policy = mock(ClubMeetupCheckinPolicy.class);
        when(policy.distanceMeters(any(), any(), any(), any(), any())).thenReturn(12);
        ClubAttendanceMedals medals = new ClubAttendanceMedals(sql.getMapper(PlayerBadgeMapper.class));
        ClubMeetupCheckinFlow target = new ClubMeetupCheckinFlow(mapper, activities, leads, clubs,
                mock(IClubMemberService.class), policy, medals);
        ProxyFactory proxyFactory = new ProxyFactory(target);
        proxyFactory.setProxyTargetClass(true);
        proxyFactory.addAdvice(new TransactionInterceptor(transactionManager, attributes));
        return (ClubMeetupCheckinFlow) proxyFactory.getProxy();
    }

    // ------------------------------------------------------------------ 领队勋章计数

    @Test
    void ledEventsFollowTheLeaderRuleAndNeverScanTheWholeCheckinTable() throws Exception {
        try (Connection c = open(); Statement st = c.createStatement()) {
            // 背景数据:别人的 300 场、每场 5 人签到,让优化器在真实分布上选计划。
            StringBuilder acts = new StringBuilder();
            StringBuilder cks = new StringBuilder();
            for (int i = 0; i < 300; i++) {
                long id = 10_000 + i;
                acts.append(acts.length() == 0 ? "" : ",").append("(").append(id).append(",").append(800 + i % 40)
                        .append(",'背景场',").append(900 + i % 40).append(",0,null,now())");
                for (int m = 0; m < 5; m++) {
                    cks.append(cks.length() == 0 ? "" : ",").append("(").append(id).append(",").append(5000 + m)
                            .append(",now())");
                }
            }
            st.execute("insert into cms_activity (id, member_id, name, club_id, del_flag, cancel_time, start_date) values " + acts);
            st.execute("insert into club_lead_checkin (activity_id, member_id, arrived_at) values " + cks);
            StringBuilder states = new StringBuilder();
            StringBuilder roles = new StringBuilder();
            for (int i = 0; i < 300; i++) {
                long id = 10_000 + i;
                states.append(states.length() == 0 ? "" : ",").append("(").append(id).append(",").append(800 + i % 40)
                        .append(",1)");
                roles.append(roles.length() == 0 ? "" : ",").append("(").append(900 + i % 40).append(",")
                        .append(800 + i % 40).append(",'EVENT_LEAD','EVENT',").append(id).append(",'ACTIVE')");
            }
            st.execute("insert into club_lead_state (activity_id, leader_member_id, status) values " + states);
            st.execute("insert into club_role_assignment (club_id, target_member_id, role_code, scope_type, scope_id, status)"
                    + " values " + roles);
            StringBuilder clubs = new StringBuilder();
            for (int i = 0; i < 40; i++) {
                clubs.append(clubs.length() == 0 ? "" : ",").append("(").append(900 + i).append(",").append(700 + i)
                        .append(",'背景俱乐部','上海',0)");
            }
            st.execute("insert into club values " + clubs);
            // 领队 9 的候选场次(四个来源)与判定:
            //  601 state=9 ✓ / 602 EVENT_LEAD=9 ✓ / 603 俱乐部 owner=9 ✓
            //  604 创建者=9 但所在俱乐部 owner=7 ✗(口径:owner 先于创建者) / 605 owner=9 但 state=别人 ✗ / 606 只有 2 人 ✗
            st.execute("insert into club values (72, " + LEADER + ", '九号的俱乐部', '上海', 0)");
            st.execute("insert into cms_activity (id, member_id, name, club_id, del_flag, start_date) values "
                    + "(601, 1, 's', 71, 0, now()), (602, 1, 'r', 71, 0, now()), (603, 1, 'o', 72, 0, now()),"
                    + "(604, " + LEADER + ", 'c', 71, 0, now()), (605, 1, 'x', 72, 0, now()), (606, 1, 'few', 72, 0, now())");
            st.execute("insert into club_lead_state (activity_id, leader_member_id, status) values (601, " + LEADER
                    + ", 1), (605, 77, 1)");
            st.execute("insert into club_role_assignment (club_id, target_member_id, role_code, scope_type, scope_id, status)"
                    + " values (71, " + LEADER + ", 'EVENT_LEAD', 'EVENT', 602, 'ACTIVE')");
            for (long id : new long[]{601, 602, 603, 604, 605}) {
                st.execute("insert into club_lead_checkin (activity_id, member_id, arrived_at) values (" + id + ",61,now()),("
                        + id + ",62,now()),(" + id + ",63,now()),(" + id + "," + LEADER + ",now())");
            }
            st.execute("insert into club_lead_checkin (activity_id, member_id, arrived_at) values (606,61,now()),(606,62,now())");
            for (String t : new String[]{"cms_activity", "club_lead_checkin", "club_lead_state", "club_role_assignment", "club"}) {
                st.execute("analyze table " + t);
            }
        }

        assertEquals(3, sql.getMapper(ClubLeadMapper.class).countLedEvents(LEADER, ClubAttendanceMedals.LEADER_MIN_CHECKINS),
                "601 state / 602 委派 / 603 owner;604 创建者让位于 owner、605 state 指定别人、606 人数不够,领队本人不算人数");

        List<Map<String, String>> plan = explain("countLedEvents", LEADER, ClubAttendanceMedals.LEADER_MIN_CHECKINS);
        StringBuilder printed = new StringBuilder("EXPLAIN countLedEvents(memberId=9, minCheckins=3):\n");
        for (Map<String, String> row : plan) printed.append(row).append('\n');
        System.out.println(printed);
        for (Map<String, String> row : plan) {
            String table = row.get("table");
            if ("ck".equals(table) || "s".equals(table) || "r0".equals(table) || "a1".equals(table) || "c0".equals(table)) {
                assertNotEquals("ALL", row.get("type"), "不得全表扫 " + table + ":\n" + printed);
            }
        }
    }

    private List<Map<String, String>> explain(String statement, long memberId, int minCheckins) throws Exception {
        Map<String, Object> params = new HashMap<>();
        params.put("memberId", memberId);
        params.put("minCheckins", minCheckins);
        BoundSql bound = factory.getConfiguration()
                .getMappedStatement("com.chengyinhub.business.mapper.ClubLeadMapper." + statement).getBoundSql(params);
        List<Map<String, String>> rows = new ArrayList<>();
        try (Connection c = open(); PreparedStatement ps = c.prepareStatement("explain " + bound.getSql())) {
            int i = 1;
            for (ParameterMapping mapping : bound.getParameterMappings()) {
                ps.setObject(i++, params.get(mapping.getProperty()));
            }
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Map<String, String> row = new HashMap<>();
                    row.put("select_type", rs.getString("select_type"));
                    row.put("table", rs.getString("table"));
                    row.put("type", rs.getString("type"));
                    row.put("key", rs.getString("key"));
                    row.put("rows", rs.getString("rows"));
                    rows.add(row);
                }
            }
        }
        return rows;
    }

    private static int count(String query) throws Exception {
        try (Connection c = open(); Statement st = c.createStatement(); ResultSet rs = st.executeQuery(query)) {
            assertTrue(rs.next());
            return rs.getInt(1);
        }
    }
}
