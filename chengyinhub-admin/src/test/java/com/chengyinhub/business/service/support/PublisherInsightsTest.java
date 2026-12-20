package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PublisherInsightsMapper;
import com.chengyinhub.business.mapper.StudioMetricsSnapshotMapper;
import com.chengyinhub.business.service.support.StudioMetrics.Band;
import com.chengyinhub.business.service.support.StudioMetrics.Share;
import com.chengyinhub.business.service.support.StudioMetrics.Stars;
import com.chengyinhub.web.controller.api.ApiPublisherInsightsController;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;

/** SQL bindings and aggregate semantics only. No HTTP authentication or MySQL acceptance claim. */
class PublisherInsightsTest {
    private SqlSession session;
    private Statement db;
    private PublisherInsightsMapper mapper;
    private PublisherInsightsService service;
    private StudioMetricsSnapshotMapper snapshots;

    @BeforeEach void setUp() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:publisher_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var configuration = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        configuration.addMapper(PublisherInsightsMapper.class);
        String resource = "mapper/business/PublisherInsightsMapper.xml";
        try (var in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, configuration, resource, configuration.getSqlFragments()).parse();
        }
        String reports = "mapper/business/StudioMetricsSnapshotMapper.xml";
        try (var in = Resources.getResourceAsStream(reports)) {
            new XMLMapperBuilder(in, configuration, reports, configuration.getSqlFragments()).parse();
        }
        session = new SqlSessionFactoryBuilder().build(configuration).openSession(true);
        mapper = session.getMapper(PublisherInsightsMapper.class);
        snapshots = session.getMapper(StudioMetricsSnapshotMapper.class);
        service = new PublisherInsightsService(mapper, snapshots);
        db = session.getConnection().createStatement();
        db.execute("create table studio_metrics_snapshot(owner_id bigint, subject_key varchar(120), week_start date,"
                + "payload text, primary key(owner_id,subject_key,week_start))");
        db.execute("create table cms_topic(id bigint primary key, member_id bigint, name varchar(50),"
                + "del_flag int default 0, is_draft int default 0, is_template int default 0,"
                + "status int default 1, user_status int default 1, check_status int default 0, club_id bigint)");
        db.execute("create table club(id bigint, del_flag int)");
        db.execute("create table player_node_progress(topic_id bigint, member_id bigint, del_flag int)");
        db.execute("create table cms_activity(id bigint, topic_id bigint, del_flag int)");
        db.execute("create table cms_registration(member_id bigint, owner_type int, owner_id bigint, topic_id bigint,"
                + "payment_status int, registration_status int)");
        db.execute("create table topic_route_session(topic_id bigint, member_id bigint, status int)");
        db.execute("create table ums_comment(owner_type int, owner_id bigint, del_flag int, status int,"
                + "reply_id bigint, rating int, contents varchar(64))");
        db.execute("create table cms_topic_node(id bigint, topic_id bigint, status int, name varchar(50),"
                + "merchant_member_id bigint, node_audit_status int, chapter_id bigint)");
        db.execute("create table merchant_chapter_offer(chapter_id bigint, merchant_id bigint, status int,"
                + "withdraw_reason varchar(50))");
        db.execute("create table play_attempt_log(topic_id bigint, node_id bigint, attempt_type int, result int,"
                + "wrong_answer varchar(50))");
        db.execute("alter table player_node_progress add create_time timestamp default current_timestamp");
        db.execute("alter table cms_registration add create_time timestamp default current_timestamp");
        db.execute("alter table topic_route_session add create_time timestamp default current_timestamp");
        db.execute("alter table topic_route_session add completed_at timestamp");
        db.execute("alter table ums_comment add member_id bigint");
        db.execute("alter table ums_comment add create_time timestamp default current_timestamp");
        db.execute("alter table play_attempt_log add member_id bigint");
        db.execute("alter table play_attempt_log add created_at timestamp default current_timestamp");
        db.execute("insert into cms_topic(id,member_id,name) values (1,7,'车站'),(2,8,'他人的主题')");
    }

    @AfterEach void close() throws Exception {
        if (db != null) db.close();
        if (session != null) session.close();
    }

    @Test void listAndBothQueriesRequireTheSamePublishedOwner() throws Exception {
        String[] changes = {"del_flag=1", "is_draft=1", "is_template=1", "status=0", "user_status=0",
                "check_status=2", "club_id=9"};
        db.execute("insert into club values(9,1)");
        for (int i = 0; i < changes.length; i++) {
            int id = i + 3;
            db.execute("insert into cms_topic(id,member_id,name) values (" + id + ",7,'不可见')");
            db.execute("update cms_topic set " + changes[i] + " where id=" + id);
            assertNull(mapper.totals(7, id));
        }
        assertEquals(List.of(new PublisherInsightsMapper.Topic(1, "车站")), service.topics(7L, null).topics());
        assertNull(mapper.totals(8, 1));
        assertTrue(mapper.nodes(8, 1).isEmpty());
        assertEquals(404, controller(8L).metrics(1L, new MockHttpServletResponse()).get("code"));
        assertEquals(404, controller(7L).metrics(99L, new MockHttpServletResponse()).get("code"));
        assertEquals(401, controller(null).topics(null, new MockHttpServletResponse()).get("code"));
        assertEquals(401, controller(0L).metrics(1L, new MockHttpServletResponse()).get("code"));
        assertEquals(400, controller(7L).topics(0L, new MockHttpServletResponse()).get("code"));
        assertEquals(400, controller(7L).metrics(-1L, new MockHttpServletResponse()).get("code"));
    }

    @Test void pageUsesExclusiveCursorAndEmptyRatingIsUnknown() throws Exception {
        for (int i = 3; i <= 22; i++) {
            db.execute("insert into cms_topic(id,member_id,name) values (" + i + ",7,'已发布')");
        }
        var first = service.topics(7L, null);
        assertEquals(20, first.topics().size());
        assertTrue(first.hasMore());
        assertEquals(22, first.topics().getFirst().topicId());
        var second = service.topics(7L, first.topics().getLast().topicId());
        assertFalse(second.hasMore());
        assertEquals(List.of(new PublisherInsightsMapper.Topic(1, "车站")), second.topics());
        var response = new MockHttpServletResponse();
        var payload = controller(7L).metrics(1L, response);
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        assertEquals(200, payload.get("code"));
        var metrics = assertInstanceOf(PublisherInsightsService.Metrics.class, payload.get("data"));
        var exact = mapper.totals(7, 1);
        assertEquals(0, exact.participantCount());
        assertEquals(0, exact.runCount());
        assertEquals(0, exact.ratingCount());
        assertNull(exact.averageRating());
        assertEquals(4, metrics.weeks().size());
        assertTrue(metrics.weeks().stream().allMatch(w -> w.participants() == Band.NONE
                && w.players() == Band.NONE && w.completion() == Share.NONE && w.rating() == Stars.NONE));
        assertTrue(metrics.nodes().isEmpty());
    }

    @Test void attendanceRunsReviewsAndNodeEventsKeepTheirOwnDenominators() throws Exception {
        db.execute("insert into player_node_progress(topic_id,member_id,del_flag) values (1,11,0),(1,11,0),(1,12,1),(2,14,0)");
        db.execute("insert into cms_activity values (101,1,0),(102,1,1),(103,2,0)");
        db.execute("insert into cms_registration(member_id,owner_type,owner_id,topic_id,payment_status,registration_status) values (11,1,1,1,2,2),(12,2,101,1,2,2),(13,1,1,1,2,2),"
                + "(14,2,103,2,2,2),(15,1,1,1,0,2),(16,1,1,1,2,0)");
        db.execute("insert into topic_route_session(topic_id,member_id,status) values (1,11,1),(1,11,2),(1,12,0),(2,13,1)");
        db.execute("insert into ums_comment(owner_type,owner_id,del_flag,status,reply_id,rating,contents) values (1,1,0,1,null,5,'PRIVATE'),(2,101,0,1,0,4,'PRIVATE'),"
                + "(1,1,0,1,0,0,''),(1,1,0,1,1,2,''),(1,1,1,1,null,1,''),(1,1,0,0,null,1,''),"
                + "(2,102,0,1,null,1,''),(2,103,0,1,null,1,'')");
        db.execute("insert into cms_topic_node values (10,1,1,'门',null,null,1),(11,1,1,'灯',null,null,1),"
                + "(12,1,0,'已下架',null,null,1),(13,1,1,'未审',9,0,2),(14,1,1,'已撤回',9,1,3)");
        db.execute("insert into merchant_chapter_offer values (3,9,0,'撤回')");
        db.execute("insert into play_attempt_log(topic_id,node_id,attempt_type,result,wrong_answer) values (1,10,1,0,'PRIVATE'),(1,10,1,1,''),(1,10,1,2,''),"
                + "(1,10,5,2,''),(1,11,5,1,''),(1,11,2,0,''),(2,10,1,0,''),(1,12,1,0,''),"
                + "(1,13,1,0,''),(1,14,1,0,'')");
        var m = mapper.totals(7, 1);
        assertEquals(3, m.participantCount());
        assertEquals(2, m.playerCount());
        assertEquals(3, m.runCount());
        assertEquals(1, m.completedRunCount());
        assertEquals(2, m.ratingCount());
        assertEquals(4.5, m.averageRating().doubleValue());
        assertEquals(List.of(new PublisherInsightsMapper.Node(10, "门", 2, 1, 1),
                new PublisherInsightsMapper.Node(11, "灯", 0, 0, 1)), mapper.nodes(7, 1));
        assertTrue(mapper.nodes(8, 1).isEmpty());
        var report = service.metrics(7L, 1L);
        assertEquals(List.of(10L, 11L), report.nodes().stream().map(PublisherInsightsMapper.VisibleNode::nodeId).toList());
        String wire = new ObjectMapper().writeValueAsString(report);
        for (String forbidden : List.of("PRIVATE", "memberId", "wrongAnswer", "contents", "nickname",
                "participantCount", "completedRunCount", "ratingCount", "averageRating", "answerCount", "wrongCount",
                "hintCount", "runCount", "playerCount")) {
            assertFalse(wire.contains(forbidden));
        }
    }

    @Test void fourClosedUtcWeeksAreImmutableAndDoNotUseEventVolumeAsPeople() throws Exception {
        var monday = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        long end = monday.atStartOfDay().toEpochSecond(java.time.ZoneOffset.UTC);
        long week = 7L * 86400;
        db.execute("insert into cms_topic_node values (10,1,1,'门',null,null,1),(11,1,1,'灯',null,null,2)");
        for (int i = 0; i < 10; i++) {
            // Ten sessions from a single member cannot satisfy the five-person floor.
            long last = end - week + 3600;
            db.execute("insert into topic_route_session values (1,20,1,from_unixtime(" + last + "),from_unixtime(" + last + "))");
            db.execute("insert into play_attempt_log values (1,10,1,0,'',20,from_unixtime(" + last + "))");
            db.execute("insert into ums_comment values (1,1,0,1,null,5,'',20,from_unixtime(" + last + "))");
            long earlier = last - week;
            db.execute("insert into topic_route_session values(1," + (30 + i) + "," + (i < 5 ? 1 : 2)
                    + ",from_unixtime(" + earlier + "),from_unixtime(" + earlier + "))");
            db.execute("insert into play_attempt_log values(1,11,1," + (i < 5 ? 0 : 1) + ",'',"
                    + (30 + i) + ",from_unixtime(" + earlier + "))");
        }
        var report = service.metrics(7L, 1L);
        var last = report.weeks().getFirst();
        assertEquals(monday.minusWeeks(1).toString(), last.weekStart());
        assertEquals(Band.PENDING, last.players());
        assertEquals(Share.PENDING, last.completion());
        assertEquals(Stars.PENDING, last.rating());
        assertEquals(Share.PENDING, last.nodes().getFirst().wrong());
        var earlier = report.weeks().get(1);
        assertEquals(Band.TEN, earlier.players());
        assertEquals(Share.MEDIUM, earlier.completion());
        assertEquals(Share.MEDIUM, earlier.nodes().getLast().wrong());
        assertEquals(Share.ZERO, earlier.nodes().getLast().hints());
        db.execute("delete from topic_route_session");
        db.execute("delete from play_attempt_log");
        session.clearCache();
        assertEquals(report, service.metrics(7L, 1L));
        db.execute("update cms_topic_node set status=0 where id=11");
        session.clearCache();
        var after = service.metrics(7L, 1L);
        assertEquals(1, after.nodes().size());
        assertTrue(after.weeks().stream().allMatch(w -> w.nodes().size() == 1 && w.nodes().getFirst().nodeId() == 10));
        db.execute("update cms_topic set status=0 where id=1");
        session.clearCache();
        assertEquals(404, controller(7L).metrics(1L, new MockHttpServletResponse()).get("code"));
    }

    @Test void withdrawalRemovesOnlyTheMatchingMerchantChapterFromSealedWeeksAndFreshQueries() throws Exception {
        db.execute("insert into cms_topic_node values (10,1,1,'主办',null,null,3),"
                + "(11,1,1,'已审商家',9,1,3),(12,1,1,'另一章',9,1,4),(13,1,1,'另一商家',8,1,3)");
        db.execute("insert into merchant_chapter_offer values (3,9,0,'  '),(3,9,1,'仍在供给')");
        var monday = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        long end = monday.atStartOfDay().toEpochSecond(java.time.ZoneOffset.UTC);
        db.execute("insert into play_attempt_log values(1,11,1,0,'',42,from_unixtime(" + (end - 3600) + "))");
        var before = service.metrics(7L, 1L);
        assertTrue(before.weeks().stream().allMatch(w -> w.nodes().size() == 4));
        var frozen = snapshots.read(7, "topic:1", monday.minusWeeks(1));
        assertNotNull(frozen);
        db.execute("insert into merchant_chapter_offer values (3,9,0,'商家退出')");
        session.clearCache();
        var after = service.metrics(7L, 1L);
        var visible = List.of(10L, 12L, 13L);
        assertEquals(visible, after.nodes().stream().map(PublisherInsightsMapper.VisibleNode::nodeId).toList());
        for (var week : after.weeks())
            assertEquals(visible, week.nodes().stream().map(PublisherInsightsService.NodeReport::nodeId).toList());
        assertEquals(visible, mapper.samples(7, 1, end - 7 * 86400, end).stream()
                .map(PublisherInsightsMapper.NodeSample::nodeId).toList());
        assertTrue(mapper.nodes(7, 1).isEmpty());
        assertEquals(frozen, snapshots.read(7, "topic:1", monday.minusWeeks(1)));
    }

    @Test void allSupportedNodesSealTogetherWithoutReopeningEarlierTenNodeSnapshot() throws Exception {
        var monday = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        int limit = TopicSizeLimits.MAX_NODES;
        for (int id = 1; id <= limit; id++)
            db.execute("insert into cms_topic_node values(" + id + ",1,1,'门',null,null,1)");
        var old = new PublisherInsightsService.Week(monday.minusWeeks(2).toString(), Band.NONE, Band.NONE,
                Share.NONE, Band.NONE, Stars.NONE, java.util.stream.LongStream.rangeClosed(1, 10)
                    .mapToObj(n -> new PublisherInsightsService.NodeReport(n, Share.NONE, Share.NONE)).toList());
        String snapshot = new ObjectMapper().writeValueAsString(old);
        snapshots.seal(7, "topic:1", monday.minusWeeks(2), snapshot);
        long timestamp = monday.minusWeeks(1).atStartOfDay().toEpochSecond(java.time.ZoneOffset.UTC) + 3600;
        db.execute("insert into play_attempt_log values(1," + limit + ",1,0,'',42,from_unixtime(" + timestamp + "))");
        var report = service.metrics(7L, 1L);
        assertEquals(limit, report.nodes().size());
        var latest = report.weeks().getFirst();
        assertEquals(limit, latest.nodes().size());
        assertEquals(limit, latest.nodes().getLast().nodeId());
        assertEquals(Share.PENDING, latest.nodes().getLast().wrong());
        assertEquals(old, report.weeks().get(1));
        assertEquals(snapshot, snapshots.read(7, "topic:1", monday.minusWeeks(2)));
        db.execute("update cms_topic_node set status=0 where id=11");
        session.clearCache();
        var filtered = service.metrics(7L, 1L);
        assertEquals(limit - 1, filtered.nodes().size());
        assertTrue(filtered.weeks().stream().flatMap(w -> w.nodes().stream()).noneMatch(n -> n.nodeId() == 11));
        assertTrue(mapper.visibleNodes(8, 1).isEmpty());
    }

    @Test void suppressSmallBucketsAndTheirComplements() {
        assertEquals(Band.NONE, StudioMetrics.band(0));
        assertEquals(Band.PENDING, StudioMetrics.band(4));
        assertEquals(Band.FIVE, StudioMetrics.band(5));
        assertEquals(Share.NONE, StudioMetrics.share(0, 0));
        assertEquals(Share.PENDING, StudioMetrics.share(0, 4));
        assertEquals(Share.ZERO, StudioMetrics.share(0, 5));
        assertEquals(Share.PENDING, StudioMetrics.share(1, 20));
        assertEquals(Share.PENDING, StudioMetrics.share(19, 20));
        assertEquals(Share.PENDING, StudioMetrics.share(20, 20));
        assertEquals(Share.LOW, StudioMetrics.share(5, 20));
        assertEquals(Share.HIGH, StudioMetrics.share(15, 20));
    }

    @Test void mustOptIntoNonProductionStudioProfile() {
        assertFalse(mapped(false, "studio-test"));
        assertFalse(mapped(true, "druid"));
        assertFalse(mapped(true, "studio-test", "prod"));
        assertFalse(mapped(true, "studio-test", "production"));
        assertTrue(mapped(true, "studio-test", "druid"));
    }

    private boolean mapped(boolean enabled, String... profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource(
                    "test", Map.of("chengyin.studio.preview-enabled", String.valueOf(enabled))));
            context.registerBean(PublisherInsightsMapper.class, () -> mapper);
            context.registerBean(StudioMetricsSnapshotMapper.class, () -> snapshots);
            context.register(PublisherInsightsService.class, ApiPublisherInsightsController.class);
            context.refresh();
            boolean exposed = !context.getBeansOfType(ApiPublisherInsightsController.class).isEmpty();
            assertEquals(exposed, !context.getBeansOfType(PublisherInsightsService.class).isEmpty());
            return exposed;
        }
    }

    private ApiPublisherInsightsController controller(Long member) {
        return new ApiPublisherInsightsController(service) {
            @Override public Long getAppUserId() { return member; }
        };
    }
}
