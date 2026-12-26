package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.support.ClubEventTimezoneResolver;
import com.chengyinhub.business.service.support.ClubEventZone;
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

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.sql.Connection;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * #979 / #1002 俱乐部活动订单的当地时区，从下单一路到答复（合成数据，真 MySQL 8，仓库 DDL 与 mapper XML）：
 * 下单时按「活动列，否则系列」复制时区（真 CmsActivityMapper 的活动时区查询）→ 真 insertCmsRegistration 写列 →
 * 系列之后改时区，旧单不变（真 selectRegistrationTimezones）→ noticeZone 先用订单、订单没有再用活动 →
 * 通知文字与 …Utc 在夏令时两侧都对。
 * 主题单的同一链路已由 UsRoutePassSaleMySqlIT 走真库；活动单此前只在 mock 上（RegistrationSignupIntentTest 等）。
 */
class RegistrationTimezoneRoundTripMyBatisTest {
    private static final String SUITE = "registration_timezone_round_trip";
    private static final String LA = "America/Los_Angeles";
    private static final String NY = "America/New_York";
    private static final String BERLIN = "Europe/Berlin";
    private static final long SERIES_ACTIVITY = 501L;   // 活动无列，系列是洛杉矶
    private static final long OWN_ZONE_ACTIVITY = 502L; // 活动自己写柏林，系列是洛杉矶
    private static final long PLAIN_ACTIVITY = 503L;    // 国内：都没有
    private static final long SUMMER_ACTIVITY = 504L;   // 洛杉矶 3/14 19:00 PDT
    private static final long WINTER_ACTIVITY = 505L;   // 洛杉矶 3/7 19:00 PST

    private static JdbcTemplate db;
    private static CmsRegistrationMapper registrations;
    private static CmsActivityMapper activities;
    private static CmsRegistrationServiceImpl service;

    @BeforeAll
    static void start() throws Exception {
        String url = MybatisItDatabase.url(SUITE);
        DriverManagerDataSource source = new DriverManagerDataSource(url, MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(db.queryForObject("select version()", String.class)));
        assertEquals(MybatisItDatabase.databaseName(SUITE), db.queryForObject("select database()", String.class));

        String base = Files.readString(Paths.get("../sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        for (String table : List.of("cms_activity", "cms_registration")) {
            db.execute("drop table if exists `" + table + "`");
            db.execute(createStatement(base, table));
        }
        String eventOps = Files.readString(Paths.get("sql/migration_club_role_event_ops_20260823.sql"), StandardCharsets.UTF_8);
        for (String table : List.of("club_event_occurrence", "club_event_series")) db.execute("drop table if exists `" + table + "`");
        for (String table : List.of("club_event_series", "club_event_occurrence")) db.execute(createStatement(eventOps, table));
        try (Connection c = source.getConnection()) {
            ItSchema.applyMigrations(c, "sql/migration_20261222_club_event_timezone.sql");
            ItSchema.applyMigrations(c, "sql/migration_20261226_registration_timezone.sql");
        }

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain,com.chengyinhub.business.domain.vo");
        factory.setMapperLocations(new ClassPathResource("mapper/business/CmsRegistrationMapper.xml"),
                new ClassPathResource("mapper/business/CmsActivityMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        registrations = sql.getMapper(CmsRegistrationMapper.class);
        activities = sql.getMapper(CmsActivityMapper.class);

        service = new CmsRegistrationServiceImpl();
        ReflectionTestUtils.setField(service, "cmsRegistrationMapper", registrations);
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        ReflectionTestUtils.setField(service, "clubEventTimezoneResolver", new ClubEventTimezoneResolver(activities));
    }

    @AfterAll
    static void stop() {
        if (db != null) db.execute("drop database if exists `" + MybatisItDatabase.databaseName(SUITE) + "`");
    }

    @BeforeEach
    void seed() {
        for (String table : List.of("club_event_occurrence", "club_event_series", "cms_activity", "cms_registration")) {
            db.update("delete from " + table);
        }
        long series = series(LA);
        activity(SERIES_ACTIVITY, null, Instant.parse("2027-06-01T02:00:00Z"));
        activity(OWN_ZONE_ACTIVITY, BERLIN, Instant.parse("2027-06-02T02:00:00Z"));
        activity(PLAIN_ACTIVITY, null, Instant.parse("2027-06-03T02:00:00Z"));
        // 中国时间存同一时刻：3/14 19:00 PDT = 3/15 02:00Z；3/7 19:00 PST = 3/8 03:00Z。
        activity(SUMMER_ACTIVITY, null, Instant.parse("2027-03-15T02:00:00Z"));
        activity(WINTER_ACTIVITY, null, Instant.parse("2027-03-08T03:00:00Z"));
        occurrence(series, SERIES_ACTIVITY, "2027-06-01 10:00:00");
        occurrence(series, OWN_ZONE_ACTIVITY, "2027-06-02 10:00:00");
        occurrence(series, SUMMER_ACTIVITY, "2027-03-15 10:00:00");
        occurrence(series, WINTER_ACTIVITY, "2027-03-08 11:00:00");
    }

    @Test
    void signUpCopiesActivityThenSeriesZoneAndTheOrderKeepsItAfterTheSeriesChanges() {
        assertEquals(LA, service.purchaseTimezone(2, SERIES_ACTIVITY), "活动无列 → 系列");
        assertEquals(BERLIN, service.purchaseTimezone(2, OWN_ZONE_ACTIVITY), "活动列优先于系列");
        assertNull(service.purchaseTimezone(2, PLAIN_ACTIVITY), "都没有就不猜");
        assertNull(service.purchaseTimezone(2, 999_999L));

        long laOrder = order(SERIES_ACTIVITY, service.purchaseTimezone(2, SERIES_ACTIVITY));
        long berlinOrder = order(OWN_ZONE_ACTIVITY, service.purchaseTimezone(2, OWN_ZONE_ACTIVITY));
        long plainOrder = order(PLAIN_ACTIVITY, service.purchaseTimezone(2, PLAIN_ACTIVITY));
        assertEquals(LA, db.queryForObject("select timezone from cms_registration where id=?", String.class, laOrder));
        assertNull(db.queryForObject("select timezone from cms_registration where id=?", String.class, plainOrder),
                "没有时区的单列为 NULL，不写空串");

        // 系列之后改成纽约：新单按纽约，已下的单仍是下单时的洛杉矶。
        assertEquals(1, db.update("update club_event_series set timezone=?", NY));
        assertEquals(NY, service.purchaseTimezone(2, SERIES_ACTIVITY));
        long laterOrder = order(SERIES_ACTIVITY, service.purchaseTimezone(2, SERIES_ACTIVITY));

        List<CmsRegistration> page = new ArrayList<>();
        for (long id : new long[] {laOrder, berlinOrder, plainOrder, laterOrder, laOrder}) page.add(idOnly(id));
        service.attachTimezones(page);
        assertEquals(java.util.Arrays.asList(LA, BERLIN, null, NY, LA),
                page.stream().map(CmsRegistration::getTimezone).collect(java.util.stream.Collectors.toList()),
                "同一页里同一单出现两次也都回填；没有时区的单留空");
    }

    @Test
    void noticeZoneUsesTheOrderFirstThenTheActivityAndNeverGuesses() {
        long laOrder = order(SERIES_ACTIVITY, LA);
        assertEquals(1, db.update("update club_event_series set timezone=?", NY));
        CmsRegistration stored = idOnly(laOrder);
        stored.setOwnerType(2L);
        stored.setOwnerId(SERIES_ACTIVITY);
        assertEquals(ZoneId.of(LA), service.noticeZone(stored), "订单自己的时区优先，不跟着系列变");

        long legacyOrder = order(OWN_ZONE_ACTIVITY, null);   // 加列前的旧单
        CmsRegistration legacy = idOnly(legacyOrder);
        legacy.setOwnerType(2L);
        legacy.setOwnerId(OWN_ZONE_ACTIVITY);
        assertEquals(ZoneId.of(BERLIN), service.noticeZone(legacy), "订单没有 → 活动的");

        long plainOrder = order(PLAIN_ACTIVITY, null);
        CmsRegistration plain = idOnly(plainOrder);
        plain.setOwnerType(2L);
        plain.setOwnerId(PLAIN_ACTIVITY);
        assertNull(service.noticeZone(plain), "都没有 = 北京时间");

        assertEquals(1, db.update("update cms_registration set timezone='Not/AZone' where id=?", plainOrder));
        CmsRegistration broken = idOnly(plainOrder);
        broken.setOwnerType(2L);
        broken.setOwnerId(PLAIN_ACTIVITY);
        assertNull(service.noticeZone(broken), "存量非法值按没有，不抛");
    }

    @Test
    void theAnswerShowsLocalTimeAndUtcOnBothSidesOfTheSummerTimeChange() {
        long summer = order(SUMMER_ACTIVITY, service.purchaseTimezone(2, SUMMER_ACTIVITY));
        long winter = order(WINTER_ACTIVITY, service.purchaseTimezone(2, WINTER_ACTIVITY));
        CmsRegistration summerOrder = answer(summer, SUMMER_ACTIVITY);
        CmsRegistration winterOrder = answer(winter, WINTER_ACTIVITY);

        assertEquals("2027-03-14 19:00 PDT", ClubEventZone.label(summerOrder.getCmsActivity().getStartDate(),
                service.noticeZone(summerOrder), "yyyy-MM-dd HH:mm"));
        assertEquals("2027-03-07 19:00 PST", ClubEventZone.label(winterOrder.getCmsActivity().getStartDate(),
                service.noticeZone(winterOrder), "yyyy-MM-dd HH:mm"));
        assertEquals("2027-03-15T02:00:00Z", summerOrder.getStartAtUtc());
        assertEquals("2027-03-08T03:00:00Z", winterOrder.getStartAtUtc());
        assertEquals(LA, summerOrder.getTimezone());

        // 国内单：文字与今天逐字相同（北京时间，无后缀）。
        long plain = order(PLAIN_ACTIVITY, service.purchaseTimezone(2, PLAIN_ACTIVITY));
        CmsRegistration plainOrder = answer(plain, PLAIN_ACTIVITY);
        assertNull(plainOrder.getTimezone());
        assertEquals("2027-06-03 10:00", ClubEventZone.label(plainOrder.getCmsActivity().getStartDate(),
                service.noticeZone(plainOrder), "yyyy-MM-dd HH:mm"));
    }

    /** 列表 / 详情回读：订单行 + 真库里的活动开始时刻 + 回填时区。 */
    private static CmsRegistration answer(long orderId, long activityId) {
        CmsRegistration row = idOnly(orderId);
        row.setOwnerType(2L);
        row.setOwnerId(activityId);
        service.attachTimezones(List.of(row));
        CmsActivity activity = new CmsActivity();
        activity.setId(activityId);
        java.sql.Timestamp start = db.queryForObject("select start_date from cms_activity where id=?", java.sql.Timestamp.class, activityId);
        assertNotNull(start);
        activity.setStartDate(new Date(start.getTime()));
        row.setCmsActivity(activity);
        return row;
    }

    private static CmsRegistration idOnly(long id) {
        CmsRegistration row = new CmsRegistration();
        row.setId(id);
        return row;
    }

    /** 走真 insertCmsRegistration，与下单写库同一句。 */
    private static long order(long activityId, String timezone) {
        CmsRegistration r = new CmsRegistration();
        r.setRegistrationNo("TZ-" + activityId + "-" + System.nanoTime());
        r.setOwnerType(2L);
        r.setOwnerId(activityId);
        r.setTicketId(1L);
        r.setTicketPrice(BigDecimal.ZERO);
        r.setMemberId(42L);
        r.setOriginalAmount(BigDecimal.ZERO);
        r.setTotalAmount(BigDecimal.ZERO);
        r.setPayableAmount(BigDecimal.ZERO);
        r.setPayExpireTime(Date.from(Instant.parse("2027-01-01T00:00:00Z")));
        r.setTimezone(timezone);
        assertEquals(1, registrations.insertCmsRegistration(r));
        assertNotNull(r.getId());
        return r.getId();
    }

    private static long series(String zone) {
        db.update("insert into club_event_series(club_id, topic_id, recurrence_type, timezone, default_lead_member_id,"
                + " created_by_member_id, request_id, request_fingerprint, create_time)"
                + " values (21, 31, 'WEEKLY', ?, 42, 42, 'tz-round-trip', repeat('a', 64), now())", zone);
        return db.queryForObject("select max(id) from club_event_series", Long.class);
    }

    private static void activity(long id, String zone, Instant start) {
        db.update("insert into cms_activity(id, member_id, name, del_flag, start_date, club_id, timezone)"
                + " values (?, 42, 'tz synthetic', 0, ?, 21, ?)", id, Date.from(start), zone);
    }

    private static void occurrence(long series, long activityId, String chinaTime) {
        db.update("insert into club_event_occurrence(series_id, activity_id, occurrence_at, default_lead_member_id, create_time)"
                + " values (?, ?, ?, 42, now())", series, activityId, chinaTime);
    }

    /** 同 ClubEventTimezoneMySqlIT#createStatement。 */
    private static String createStatement(String source, String table) {
        Matcher start = Pattern.compile("CREATE TABLE (?:IF NOT EXISTS )?`?" + table + "`? \\(").matcher(source);
        assertTrue(start.find(), "缺建表语句:" + table);
        Matcher end = Pattern.compile(";\\s*\\n").matcher(source);
        assertTrue(end.find(start.start()), "缺语句结束:" + table);
        return source.substring(start.start(), end.start());
    }
}
