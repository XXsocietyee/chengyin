package com.chengyinhub.business.it;

import com.chengyinhub.business.access.club.ClubAccessContext;
import com.chengyinhub.business.access.club.ClubPermission;
import com.chengyinhub.business.access.club.ClubRoleCode;
import com.chengyinhub.business.access.club.IClubAccessService;
import com.chengyinhub.business.domain.ClubEventSeries;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.dto.ClubEventSeriesRequest;
import com.chengyinhub.business.domain.dto.ClubSessionOpenRequest;
import com.chengyinhub.business.domain.vo.ClubEventSeriesView;
import com.chengyinhub.business.mapper.ClubCalendarMapper;
import com.chengyinhub.business.mapper.ClubEventOpsMapper;
import com.chengyinhub.business.mapper.ClubLeadMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.service.IClubRoleAssignmentService;
import com.chengyinhub.business.service.IClubSessionService;
import com.chengyinhub.business.service.impl.ClubCalendarServiceImpl;
import com.chengyinhub.business.service.impl.ClubEventOpsServiceImpl;
import com.chengyinhub.business.service.impl.ClubEventScheduleMaterializer;
import com.chengyinhub.business.service.support.ClubEventTimezoneResolver;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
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

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.DriverManager;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 俱乐部活动时区在真 MySQL 8 上:迁移只加一列且可重复执行;不传时区的行与今天逐字相同;
 * 洛杉矶系列经真 Mapper 落库后 start_date 仍是同一时刻的中国时间,读回按当地 19:00;
 * 「这场活动的时区」与月历的洛杉矶月界走真 SQL。
 *
 * <p>cms_activity / club 建表取自 sql/base_schema_20260818.sql,系列两表取自
 * migration_club_role_event_ops_20260823.sql + migration_club_waitlist_offer_window_20260911.sql
 * + migration_club_host_reservation_20261109.sql,
 * 时区列由本 PR 的 migration_20261222_club_event_timezone.sql 加上(真执行两遍)。
 */
class ClubEventTimezoneMySqlIT {
    private static final String SUITE = "club_event_timezone";
    private static final String MIGRATION = "sql/migration_20261222_club_event_timezone.sql";
    private static final String REGISTRATION_MIGRATION = "sql/migration_20261226_registration_timezone.sql";
    private static final ZoneId LA = ZoneId.of("America/Los_Angeles");
    private static final ZoneId CN = ZoneId.of("Asia/Shanghai");
    private static final long OWNER = 42L;
    private static final long CLUB = 21L;
    private static final long TOPIC = 31L;

    private static String url;
    private static PooledDataSource dataSource;
    private static SqlSessionTemplate sql;
    private static JdbcTemplate jdbc;
    private static CmsActivityMapper activities;
    private static ClubEventOpsMapper eventOps;

    @BeforeAll
    static void start() throws Exception {
        url = MybatisItDatabase.url(SUITE);
        dataSource = new PooledDataSource("com.mysql.cj.jdbc.Driver", url, MybatisItDatabase.user(), MybatisItDatabase.password());
        jdbc = new JdbcTemplate(new org.springframework.jdbc.datasource.DriverManagerDataSource(
                url, MybatisItDatabase.user(), MybatisItDatabase.password()));
        assertTrue(jdbc.queryForObject("select version()", String.class).startsWith("8."), "必须是真 MySQL 8");

        String base = Files.readString(Paths.get("../sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        for (String table : Arrays.asList("cms_activity", "club")) {
            jdbc.execute("drop table if exists `" + table + "`");
            jdbc.execute(createStatement(base, table));
        }
        String eventOpsDdl = Files.readString(Paths.get("sql/migration_club_role_event_ops_20260823.sql"), StandardCharsets.UTF_8);
        for (String table : Arrays.asList("club_event_waitlist", "club_event_occurrence", "club_event_series")) {
            jdbc.execute("drop table if exists `" + table + "`");
        }
        for (String table : Arrays.asList("club_event_series", "club_event_occurrence", "club_event_waitlist")) {
            jdbc.execute(createStatement(eventOpsDdl, table));
        }
        try (Connection c = open()) {
            ItSchema.applyMigrations(c, "sql/migration_club_waitlist_offer_window_20260911.sql",
                    "sql/migration_club_host_reservation_20261109.sql");
        }

        Configuration cfg = new Configuration();
        cfg.setEnvironment(new Environment(SUITE, new SpringManagedTransactionFactory(), dataSource));
        cfg.getTypeAliasRegistry().registerAliases("com.chengyinhub.business.domain");
        for (String name : Arrays.asList("CmsTopic", "ClubCalendar", "CmsActivity", "ClubEventOps")) {
            String path = "mapper/business/" + name + "Mapper.xml";
            try (InputStream in = ClubEventTimezoneMySqlIT.class.getClassLoader().getResourceAsStream(path)) {
                if (in == null) throw new IllegalStateException("mapper XML 不在 classpath:" + path);
                new XMLMapperBuilder(in, cfg, path, cfg.getSqlFragments()).parse();
            }
        }
        sql = new SqlSessionTemplate(new SqlSessionFactoryBuilder().build(cfg));
        activities = sql.getMapper(CmsActivityMapper.class);
        eventOps = sql.getMapper(ClubEventOpsMapper.class);
    }

    @AfterAll
    static void stop() {
        if (dataSource != null) dataSource.forceCloseAll();
    }

    private static Connection open() throws Exception {
        return DriverManager.getConnection(url, MybatisItDatabase.user(), MybatisItDatabase.password());
    }

    private static String createStatement(String source, String table) {
        Matcher start = Pattern.compile("CREATE TABLE (?:IF NOT EXISTS )?`?" + table + "`? \\(").matcher(source);
        assertTrue(start.find(), "缺建表语句:" + table);
        Matcher end = Pattern.compile(";\\s*\\n").matcher(source);
        assertTrue(end.find(start.start()), "缺语句结束:" + table);
        return source.substring(start.start(), end.start());
    }

    private static void applyTimezoneMigration() throws Exception {
        try (Connection c = open()) {
            ItSchema.applyMigrations(c, MIGRATION);
        }
    }

    private static int timezoneColumns() {
        return jdbc.queryForObject("select count(*) from information_schema.columns where table_schema = database()"
                + " and table_name = 'cms_activity' and column_name = 'timezone'", Integer.class);
    }

    @BeforeEach
    void reset() throws Exception {
        if (timezoneColumns() == 0) applyTimezoneMigration();
        for (String t : Arrays.asList("club_event_occurrence", "club_event_series", "cms_activity", "club")) {
            jdbc.execute("delete from " + t);
        }
        jdbc.update("insert into club(id, member_id, name, status, del_flag) values (?, ?, 'TZ synthetic', 1, 0)", CLUB, OWNER);
    }

    // ------------------------------------------------------------ 迁移

    @Test
    void migrationOnlyAddsOneNullableColumnLeavesOldRowsAloneAndCanRunTwice() throws Exception {
        jdbc.execute("alter table cms_activity drop column timezone");
        int before = jdbc.queryForObject("select count(*) from information_schema.columns where table_schema = database()"
                + " and table_name = 'cms_activity'", Integer.class);
        jdbc.update("insert into cms_activity(id, member_id, name, del_flag, start_date, club_id) values (1, 42, 'old', 0, ?, 21)",
                Date.from(Instant.parse("2027-01-15T11:00:00Z")));

        applyTimezoneMigration();
        applyTimezoneMigration(); // 可重复:已存在即跳过,不报错

        assertEquals(before + 1, jdbc.queryForObject("select count(*) from information_schema.columns"
                + " where table_schema = database() and table_name = 'cms_activity'", Integer.class));
        Map<String, Object> column = jdbc.queryForMap("select is_nullable, data_type, character_maximum_length, column_default"
                + " from information_schema.columns where table_schema = database() and table_name = 'cms_activity'"
                + " and column_name = 'timezone'");
        assertEquals("YES", column.get("IS_NULLABLE"));
        assertEquals("varchar", String.valueOf(column.get("DATA_TYPE")).toLowerCase());
        assertEquals(64L, ((Number) column.get("CHARACTER_MAXIMUM_LENGTH")).longValue());
        assertNull(column.get("COLUMN_DEFAULT"));
        assertNull(jdbc.queryForObject("select timezone from cms_activity where id = 1", String.class), "旧行不猜时区");

        // 订单列 cms_registration.timezone(migration_20261226_registration_timezone.sql):同一形状,同样可重复、不碰旧行
        String base = Files.readString(Paths.get("../sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        jdbc.execute("drop table if exists cms_registration");
        jdbc.execute(createStatement(base, "cms_registration"));
        int registrationColumns = jdbc.queryForObject("select count(*) from information_schema.columns"
                + " where table_schema = database() and table_name = 'cms_registration'", Integer.class);
        jdbc.update("insert into cms_registration(id, registration_no, owner_type, owner_id, ticket_id, ticket_price,"
                + " member_id, original_amount, total_amount, payable_amount, pay_expire_time)"
                + " values (1, 'R-old', 2, 1, 1, 0, 42, 0, 0, 0, '2027-01-01 08:00:00')");
        try (Connection c = open()) {
            ItSchema.applyMigrations(c, REGISTRATION_MIGRATION);
            ItSchema.applyMigrations(c, REGISTRATION_MIGRATION); // 可重复
        }
        assertEquals(registrationColumns + 1, jdbc.queryForObject("select count(*) from information_schema.columns"
                + " where table_schema = database() and table_name = 'cms_registration'", Integer.class));
        Map<String, Object> orderColumn = jdbc.queryForMap("select is_nullable, data_type, character_maximum_length,"
                + " column_default from information_schema.columns where table_schema = database()"
                + " and table_name = 'cms_registration' and column_name = 'timezone'");
        assertEquals(column.get("IS_NULLABLE"), orderColumn.get("IS_NULLABLE"), "与 cms_activity.timezone 同类型");
        assertEquals(column.get("DATA_TYPE"), orderColumn.get("DATA_TYPE"));
        assertEquals(column.get("CHARACTER_MAXIMUM_LENGTH"), orderColumn.get("CHARACTER_MAXIMUM_LENGTH"));
        assertNull(orderColumn.get("COLUMN_DEFAULT"), "没有默认值");
        assertNull(jdbc.queryForObject("select timezone from cms_registration where id = 1", String.class), "旧订单不猜时区");
        jdbc.execute("drop table cms_registration");
    }

    // ------------------------------------------------------------ 单场活动:只保存

    @Test
    void withoutATimezoneTheStoredRowIsTheSameAndWithOneOnlyTheNewColumnDiffers() {
        Date start = Date.from(Instant.parse("2027-03-20T02:00:00Z"));
        CmsActivity plain = activity("plain", start, null);
        CmsActivity local = activity("plain", start, "America/Los_Angeles");
        assertEquals(1, activities.insertCmsActivity(plain));
        assertEquals(1, activities.insertCmsActivity(local));

        Map<String, Object> a = jdbc.queryForMap("select * from cms_activity where id = ?", plain.getId());
        Map<String, Object> b = jdbc.queryForMap("select * from cms_activity where id = ?", local.getId());
        assertNull(a.get("timezone"));
        assertEquals("America/Los_Angeles", b.get("timezone"));
        for (Map<String, Object> row : Arrays.asList(a, b)) { row.remove("id"); row.remove("timezone"); }
        assertEquals(a, b, "除时区列外两行逐字相同");
        assertEquals("2027-03-20 10:00", jdbc.queryForObject(
                "select date_format(start_date, '%Y-%m-%d %H:%i') from cms_activity where id = ?", String.class, local.getId()),
                "start_date 仍按中国时间写同一时刻");

        // 编辑不传时区:列不动;传了才写
        CmsActivity rename = new CmsActivity();
        rename.setId(local.getId());
        rename.setName("renamed");
        assertEquals(1, activities.updateCmsActivity(rename));
        assertEquals("America/Los_Angeles", jdbc.queryForObject("select timezone from cms_activity where id = ?",
                String.class, local.getId()));
        CmsActivity zone = new CmsActivity();
        zone.setId(plain.getId());
        zone.setMemberId(OWNER);
        zone.setTimezone("Europe/Berlin");
        assertEquals(1, activities.updateCmsActivityByOwner(zone));
        assertEquals("Europe/Berlin", jdbc.queryForObject("select timezone from cms_activity where id = ?",
                String.class, plain.getId()));
        assertEquals("Europe/Berlin", new ClubEventTimezoneResolver(activities).zoneIdOf(plain.getId()),
                "单场活动没有系列:只看活动列");
        assertEquals(Map.of(plain.getId(), "Europe/Berlin", local.getId(), "America/Los_Angeles"),
                new ClubEventTimezoneResolver(activities).zoneIdsOf(Arrays.asList(plain.getId(), local.getId(), 999_999_999L)),
                "列表一次查询,口径与单场相同");
    }

    private static CmsActivity activity(String name, Date start, String zone) {
        CmsActivity a = new CmsActivity();
        a.setMemberId(OWNER);
        a.setClubId(CLUB);
        a.setName(name);
        a.setStatus(1L);
        a.setPublishStatus(1L);
        a.setDelFlag(0);
        a.setStartDate(start);
        a.setEndDate(new Date(start.getTime() + 2 * 3600_000L));
        a.setCreateTime(Date.from(Instant.parse("2027-03-01T00:00:00Z")));
        a.setUpdateTime(Date.from(Instant.parse("2027-03-01T00:00:00Z")));
        a.setTimezone(zone);
        return a;
    }

    // ------------------------------------------------------------ 系列:当地 19:00 跨夏令时

    @Test
    void losAngelesWeeklySeriesStoresChinaTimeOfTheSameMomentAndReadsBackAsLocalSevenPm() {
        ClubEventOpsServiceImpl service = seriesService(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries created = service.createSeries(OWNER, "tz", weekly("la", "America/Los_Angeles"));

        assertEquals("America/Los_Angeles", jdbc.queryForObject("select timezone from club_event_series where id = ?",
                String.class, created.getId()));
        List<Map<String, Object>> rows = jdbc.queryForList("select date_format(a.start_date, '%Y-%m-%d %H:%i') as cn,"
                + " a.timezone as tz, a.start_date = o.occurrence_at as same from cms_activity a"
                + " join club_event_occurrence o on o.activity_id = a.id order by a.start_date");
        assertEquals(2, rows.size());
        assertEquals("2027-03-08 11:00", rows.get(0).get("cn"), "3/7 19:00 PST");
        assertEquals("2027-03-15 10:00", rows.get(1).get("cn"), "3/14 19:00 PDT");
        for (Map<String, Object> r : rows) {
            assertEquals("America/Los_Angeles", r.get("tz"));
            assertEquals(1L, ((Number) r.get("same")).longValue(), "occurrence_at 与 start_date 是同一个值");
        }
        ClubEventSeriesView view = service.getSeries(OWNER, CLUB, created.getId());
        assertEquals("America/Los_Angeles", view.getTimezone());
        assertEquals("19:00", view.getStartTime());
        assertEquals(Arrays.asList("2027-03-07", "2027-03-14"), view.getFutureDates());

        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(activities);
        Long first = jdbc.queryForObject("select min(id) from cms_activity", Long.class);
        assertEquals("America/Los_Angeles", resolver.zoneIdOf(first));
    }

    @Test
    void chinaSeriesWithoutAZoneStoresTheSameRowsAsTodayAndTheResolverFallsBackToTheSeries() {
        ClubEventOpsServiceImpl service = seriesService(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries created = service.createSeries(OWNER, "tz", weekly("cn", null));
        assertEquals("Asia/Shanghai", jdbc.queryForObject("select timezone from club_event_series where id = ?",
                String.class, created.getId()));
        List<Map<String, Object>> rows = jdbc.queryForList("select date_format(start_date, '%Y-%m-%d %H:%i') as cn,"
                + " timezone as tz from cms_activity order by start_date");
        assertEquals("2027-03-07 19:00", rows.get(0).get("cn"));
        assertEquals("2027-03-14 19:00", rows.get(1).get("cn"));
        assertNull(rows.get(0).get("tz"), "中国系列的场次行不写时区列");
        Long first = jdbc.queryForObject("select min(id) from cms_activity", Long.class);
        assertEquals("Asia/Shanghai", new ClubEventTimezoneResolver(activities).zoneIdOf(first), "活动无列 → 系列");
        assertEquals(Map.of(first, "Asia/Shanghai"), new ClubEventTimezoneResolver(activities).zoneIdsOf(Arrays.asList(first)));

        // 月历:洛杉矶 11 月 30 日 19:00 = 中国 12 月 1 日 11:00
        jdbc.update("insert into cms_activity(id, member_id, name, status, publish_status, del_flag, start_date, end_date,"
                + " club_id, timezone) values (900, 42, 'LA Tue', 1, 1, 0, ?, ?, 21, 'America/Los_Angeles')",
                Date.from(Instant.parse("2027-12-01T03:00:00Z")), Date.from(Instant.parse("2027-12-01T05:00:00Z")));
        ClubCalendarServiceImpl calendar = new ClubCalendarServiceImpl(sql.getMapper(ClubCalendarMapper.class));
        Map<String, Object> la = only(calendar.monthSessions(CLUB, "2027-11", true, OWNER, LA), 900L);
        assertEquals("2027-11-30", la.get("date"));
        assertEquals("2027-12-01 11:00:00", la.get("startDate"));
        assertEquals("2027-12-01T03:00:00Z", la.get("startAt"));
        assertEquals("America/Los_Angeles", la.get("timezone"));
        Map<String, Object> cn = only(calendar.monthSessions(CLUB, "2027-12", true, OWNER), 900L);
        assertEquals("2027-12-01", cn.get("date"));
        assertEquals(la.get("startAt"), cn.get("startAt"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> march = (List<Map<String, Object>>) calendar.monthSessions(CLUB, "2027-03", true, OWNER).get("sessions");
        assertEquals(Arrays.asList("Asia/Shanghai", "Asia/Shanghai"),
                Arrays.asList(march.get(0).get("timezone"), march.get(1).get("timezone")), "系列场次带系列时区");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> only(Map<String, Object> out, long id) {
        for (Map<String, Object> s : (List<Map<String, Object>>) out.get("sessions")) {
            if (Long.valueOf(id).equals(s.get("activityId"))) return s;
        }
        throw new AssertionError("月历里没有 " + id + ":" + out);
    }

    private static ClubEventSeriesRequest weekly(String requestId, String zone) {
        ClubEventSeriesRequest r = new ClubEventSeriesRequest();
        r.setClubId(CLUB);
        r.setTopicId(TOPIC);
        r.setRecurrenceType("WEEKLY");
        r.setStartDate("2027-03-07");
        r.setOccurrenceCount(2);
        r.setStartTime("19:00");
        r.setRequestId(requestId);
        r.setTimezone(zone);
        return r;
    }

    /** 真系列 Mapper + 真活动 Mapper;开场替身按 ClubSessionServiceImpl.open 的口径(中国日期 + HH:mm)写 cms_activity。 */
    private static ClubEventOpsServiceImpl seriesService(Instant now) {
        IClubAccessService access = mock(IClubAccessService.class);
        when(access.require(OWNER, CLUB, null, ClubPermission.ACTIVITY_MANAGE))
                .thenReturn(new ClubAccessContext(OWNER, CLUB, OWNER, null, Collections.singleton(ClubRoleCode.CLUB_OWNER)));
        IClubSessionService sessions = mock(IClubSessionService.class);
        when(sessions.open(any(), any(), any())).thenAnswer(call -> {
            ClubSessionOpenRequest open = call.getArgument(0);
            LocalDate day = open.getSessionDate().toInstant().atZone(CN).toLocalDate();
            Date moment = Date.from(LocalDateTime.of(day, LocalTime.parse(open.getSessionTime())).atZone(CN).toInstant());
            CmsActivity row = activity("series", moment, open.getTimezone());
            row.setTopicId(open.getTopicId());
            activities.insertCmsActivity(row);
            return row.getId();
        });
        ClubLeadMapper leads = mock(ClubLeadMapper.class);
        when(leads.insertClubLeadState(any())).thenReturn(1);
        Date clock = Date.from(now);
        ClubEventOpsServiceImpl service = new ClubEventOpsServiceImpl(access, new ClubEventScheduleMaterializer(), sessions,
                eventOps, mock(ClubMemberMapper.class), leads, mock(IClubRoleAssignmentService.class)) {
            @Override protected Date now() { return clock; }
        };
        // 总闸 clubEventTimezone 开(闸关时带 timezone 的系列请求会被 TIMEZONE_NOT_AVAILABLE 拒绝,见单测)
        com.chengyinhub.system.service.ISysConfigService config = mock(com.chengyinhub.system.service.ISysConfigService.class);
        when(config.selectConfigByKey("feature.flag.clubEventTimezone")).thenReturn("true");
        com.chengyinhub.business.service.impl.ClubEventTimezoneFeatureGate gate =
                new com.chengyinhub.business.service.impl.ClubEventTimezoneFeatureGate();
        org.springframework.test.util.ReflectionTestUtils.setField(gate, "configService", config);
        service.setTimezoneGate(gate);
        return service;
    }
}
