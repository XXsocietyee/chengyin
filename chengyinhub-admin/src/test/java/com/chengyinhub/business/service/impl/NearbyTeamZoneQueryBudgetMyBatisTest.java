package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.vo.PlayTeamNearbyVO;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.support.ClubEventTimezoneResolver;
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

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.sql.Connection;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

/**
 * #1005 附近队伍一页的时区回填不按行查（合成数据）：时区来自真 MySQL 8 上的仓库 SQL
 * （CmsActivityMapper.selectClubEventZonesByIds、CmsTopicMapper.selectLatestContentRevisionManifestsByTopicIds），
 * 只有附近队伍那一句（地理检索）是替身。4 行与 80 行（含重复场次）的页，时区读都恰好是活动一句 + 路线一句，
 * 不随行数增长；每行的时区与逐场单查一致。PlayTeamAnswerTimezoneTest 只在 4 行 mock 页上数过次数。
 */
class NearbyTeamZoneQueryBudgetMyBatisTest {
    private static final String SUITE = "nearby_team_zone_budget";
    private static final String LA = "America/Los_Angeles";
    private static final String NY = "America/New_York";
    private static final String BERLIN = "Europe/Berlin";
    private static final int ACTIVITIES = 60;

    private static JdbcTemplate db;
    private static CmsActivityMapper realActivities;
    private static CmsTopicMapper realTopics;
    private final Map<String, AtomicInteger> calls = new ConcurrentHashMap<>();
    private List<PlayTeamNearbyVO> nearbyPage = new ArrayList<>();

    @BeforeAll
    static void start() throws Exception {
        String url = MybatisItDatabase.url(SUITE);
        DriverManagerDataSource source = new DriverManagerDataSource(url, MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(db.queryForObject("select version()", String.class)));
        assertEquals(MybatisItDatabase.databaseName(SUITE), db.queryForObject("select database()", String.class));
        String base = Files.readString(Paths.get("../sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        db.execute("drop table if exists cms_activity");
        db.execute(createStatement(base, "cms_activity"));
        String eventOps = Files.readString(Paths.get("sql/migration_club_role_event_ops_20260823.sql"), StandardCharsets.UTF_8);
        for (String table : List.of("club_event_occurrence", "club_event_series")) db.execute("drop table if exists `" + table + "`");
        for (String table : List.of("club_event_series", "club_event_occurrence")) db.execute(createStatement(eventOps, table));
        try (Connection c = source.getConnection()) {
            ItSchema.applyMigrations(c, "sql/migration_20261222_club_event_timezone.sql");
        }
        // 同 TopicRouteZoneBatchMyBatisTest 的修订表形状（读面只用 topic_id / revision_no / public_manifest_json）。
        db.execute("DROP TABLE IF EXISTS cms_topic_content_revision");
        db.execute("CREATE TABLE cms_topic_content_revision (id BIGINT AUTO_INCREMENT PRIMARY KEY,"
                + " topic_id BIGINT NOT NULL, revision_no BIGINT NOT NULL, schema_version INT, content_sha256 CHAR(64),"
                + " public_manifest_json LONGTEXT, source_content_revision_id BIGINT, origin VARCHAR(32), create_time DATETIME,"
                + " UNIQUE KEY uk_topic_revision_no (topic_id, revision_no))");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/CmsActivityMapper.xml"),
                new ClassPathResource("mapper/business/CmsTopicMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        realActivities = sql.getMapper(CmsActivityMapper.class);
        realTopics = sql.getMapper(CmsTopicMapper.class);
    }

    @AfterAll
    static void stop() {
        if (db != null) db.execute("drop database if exists `" + MybatisItDatabase.databaseName(SUITE) + "`");
    }

    @BeforeEach
    void seed() {
        for (String table : List.of("club_event_occurrence", "club_event_series", "cms_activity", "cms_topic_content_revision")) {
            db.update("delete from " + table);
        }
        db.update("insert into club_event_series(club_id, topic_id, recurrence_type, timezone, default_lead_member_id,"
                + " created_by_member_id, request_id, request_fingerprint, create_time)"
                + " values (21, 31, 'WEEKLY', ?, 42, 42, 'budget', repeat('b', 64), now())", NY);
        long series = db.queryForObject("select max(id) from club_event_series", Long.class);
        for (long i = 1; i <= ACTIVITIES; i++) {
            long kind = i % 4;
            db.update("insert into cms_activity(id, member_id, name, del_flag, start_date, club_id, timezone)"
                    + " values (?, 42, 'budget synthetic', 0, ?, 21, ?)", i,
                    Date.from(Instant.parse("2027-03-08T03:00:00Z").plusSeconds(i * 86_400L)), kind == 0 ? LA : null);
            if (kind == 1) {
                db.update("insert into club_event_occurrence(series_id, activity_id, occurrence_at, default_lead_member_id, create_time)"
                        + " values (?, ?, date_add('2027-03-08 11:00:00', interval ? day), 42, now())", series, i, i);
            }
            if (kind == 2) {
                // 路线最新发布修订冻结柏林；旧修订是洛杉矶，不得混进来。
                db.update("insert into cms_topic_content_revision(topic_id, revision_no, public_manifest_json) values (?, 1, ?), (?, 2, ?)",
                        topicOf(i), manifest(LA), topicOf(i), manifest(BERLIN));
            }
        }
    }

    @Test
    void zoneReadsPerPageStayAtOneActivityAndOneRouteStatementWhateverThePageSize() {
        Map<String, Integer> small = budgetFor(page(4, 0));
        Map<String, Integer> large = budgetFor(page(ACTIVITIES, 20));
        Map<String, Integer> expected = new TreeMap<>(Map.of(
                "CmsActivityMapper.selectClubEventZonesByIds", 1,
                "CmsTopicMapper.selectLatestContentRevisionManifestsByTopicIds", 1,
                "CmsTopicMapper.selectNearbyPublicTeams", 1));
        assertEquals(expected, small, "4 行");
        assertEquals(expected, large, "80 行");
    }

    @Test
    void everyRowGetsTheSameZoneAsTheSingleSessionReadAndUnknownStaysUnknown() {
        List<PlayTeamNearbyVO> rows = service().nearby(7L, 34.2, 108.9, 0);
        ClubEventTimezoneResolver single = new ClubEventTimezoneResolver(realActivities, realTopics);
        assertEquals(ACTIVITIES + 20, rows.size());
        for (PlayTeamNearbyVO row : rows) {
            long activity = row.getActivityId();
            String expected = switch ((int) (activity % 4)) {
                case 0 -> LA;            // 活动列
                case 1 -> NY;            // 系列
                case 2 -> BERLIN;        // 活动无 → 路线最新发布修订
                default -> null;         // 都没有
            };
            assertEquals(expected, row.getTimezone(), "activity " + activity);
            if (activity % 4 != 2) assertEquals(expected, single.zoneIdOf(activity), "单场口径 activity " + activity);
            if (expected == null) assertNull(row.getStartAtUtc());
            else assertEquals(Instant.ofEpochMilli(row.getStartDate().getTime()).toString(), row.getStartAtUtc());
        }
    }

    private Map<String, Integer> budgetFor(List<PlayTeamNearbyVO> page) {
        calls.clear();
        nearbyPage = page;
        List<PlayTeamNearbyVO> rows = service().nearby(7L, 34.2, 108.9, 0);
        assertEquals(page.size(), rows.size());
        Map<String, Integer> out = new TreeMap<>();
        calls.forEach((name, count) -> out.put(name, count.get()));
        return out;
    }

    private PlayTeamServiceImpl service() {
        if (nearbyPage.isEmpty()) nearbyPage = page(ACTIVITIES, 20);
        CmsActivityMapper activities = counting(CmsActivityMapper.class, realActivities, null);
        CmsTopicMapper topics = counting(CmsTopicMapper.class, realTopics, "selectNearbyPublicTeams");
        PlayTeamServiceImpl service = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(service, "teamMapper", mock(PlayTeamMapper.class));
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", topics);
        ReflectionTestUtils.setField(service, "blockMapper", mock(com.chengyinhub.business.mapper.ImBlockMapper.class));
        ReflectionTestUtils.setField(service, "imService", mock(com.chengyinhub.business.service.IImService.class));
        ReflectionTestUtils.setField(service, "notifyService", mock(com.chengyinhub.business.service.INotifyService.class));
        ReflectionTestUtils.setField(service, "umsMemberService", mock(com.chengyinhub.business.service.IUmsMemberService.class));
        ReflectionTestUtils.setField(service, "wxContentSecurityService",
                mock(com.chengyinhub.business.service.IWxContentSecurityService.class));
        ReflectionTestUtils.setField(service, "placeZoneResolver", new ClubEventTimezoneResolver(activities, topics));
        return service;
    }

    /** 数每个 mapper 方法被调了几次；附近队伍的地理检索回本页替身，其余都打到真库。 */
    @SuppressWarnings("unchecked")
    private <T> T counting(Class<T> type, T real, String stubbed) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, (proxy, method, args) -> {
            if (method.getDeclaringClass() == Object.class) return method.invoke(real, args);
            calls.computeIfAbsent(type.getSimpleName() + "." + method.getName(), k -> new AtomicInteger()).incrementAndGet();
            if (method.getName().equals(stubbed)) return new ArrayList<>(nearbyPage);
            try {
                return method.invoke(real, args);
            } catch (InvocationTargetException failure) {
                throw failure.getCause();
            }
        });
    }

    /** 前 n 场各一行，再把前 duplicates 场重复一遍（同一场多支队伍）。 */
    private static List<PlayTeamNearbyVO> page(int n, int duplicates) {
        List<PlayTeamNearbyVO> rows = new ArrayList<>();
        long team = 1;
        for (long i = 1; i <= n; i++) rows.add(row(team++, i));
        for (long i = 1; i <= duplicates; i++) rows.add(row(team++, i));
        return rows;
    }

    private static PlayTeamNearbyVO row(long teamId, long activityId) {
        PlayTeamNearbyVO row = new PlayTeamNearbyVO();
        row.setTeamId(teamId);
        row.setActivityId(activityId);
        row.setTopicId(topicOf(activityId));
        Date start = Date.from(Instant.parse("2027-03-08T03:00:00Z").plusSeconds(activityId * 86_400L));
        row.setStartDate(start);
        row.setEndDate(new Date(start.getTime() + 3_600_000L));
        return row;
    }

    private static long topicOf(long activityId) {
        return 1000L + activityId;
    }

    private static String manifest(String zone) {
        return "{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\",\"timezone\":\"" + zone + "\"}}";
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
