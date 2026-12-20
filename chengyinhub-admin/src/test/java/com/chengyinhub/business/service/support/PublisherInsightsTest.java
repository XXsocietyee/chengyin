package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PublisherInsightsMapper;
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

    @BeforeEach void setUp() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:publisher_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var configuration = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        configuration.addMapper(PublisherInsightsMapper.class);
        String resource = "mapper/business/PublisherInsightsMapper.xml";
        try (var in = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(in, configuration, resource, configuration.getSqlFragments()).parse();
        }
        session = new SqlSessionFactoryBuilder().build(configuration).openSession(true);
        mapper = session.getMapper(PublisherInsightsMapper.class);
        service = new PublisherInsightsService(mapper);
        db = session.getConnection().createStatement();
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
        assertEquals(0, metrics.participantCount());
        assertEquals(0, metrics.runCount());
        assertEquals(0, metrics.ratingCount());
        assertNull(metrics.averageRating());
        assertTrue(metrics.nodes().isEmpty());
    }

    @Test void attendanceRunsReviewsAndNodeEventsKeepTheirOwnDenominators() throws Exception {
        db.execute("insert into player_node_progress values (1,11,0),(1,11,0),(1,12,1),(2,14,0)");
        db.execute("insert into cms_activity values (101,1,0),(102,1,1),(103,2,0)");
        db.execute("insert into cms_registration values (11,1,1,1,2,2),(12,2,101,1,2,2),(13,1,1,1,2,2),"
                + "(14,2,103,2,2,2),(15,1,1,1,0,2),(16,1,1,1,2,0)");
        db.execute("insert into topic_route_session values (1,11,1),(1,11,2),(1,12,0),(2,13,1)");
        db.execute("insert into ums_comment values (1,1,0,1,null,5,'PRIVATE'),(2,101,0,1,0,4,'PRIVATE'),"
                + "(1,1,0,1,0,0,''),(1,1,0,1,1,2,''),(1,1,1,1,null,1,''),(1,1,0,0,null,1,''),"
                + "(2,102,0,1,null,1,''),(2,103,0,1,null,1,'')");
        db.execute("insert into cms_topic_node values (10,1,1,'门',null,null,1),(11,1,1,'灯',null,null,1),"
                + "(12,1,0,'已下架',null,null,1),(13,1,1,'未审',9,0,2),(14,1,1,'已撤回',9,1,3)");
        db.execute("insert into merchant_chapter_offer values (3,9,0,'撤回')");
        db.execute("insert into play_attempt_log values (1,10,1,0,'PRIVATE'),(1,10,1,1,''),(1,10,1,2,''),"
                + "(1,10,5,2,''),(1,11,5,1,''),(1,11,2,0,''),(2,10,1,0,''),(1,12,1,0,''),"
                + "(1,13,1,0,''),(1,14,1,0,'')");
        var m = service.metrics(7L, 1L);
        assertEquals(3, m.participantCount());
        assertEquals(2, m.playerCount());
        assertEquals(3, m.runCount());
        assertEquals(1, m.completedRunCount());
        assertEquals(2, m.ratingCount());
        assertEquals(4.5, m.averageRating().doubleValue());
        assertEquals(List.of(new PublisherInsightsMapper.Node(10, "门", 2, 1, 1),
                new PublisherInsightsMapper.Node(11, "灯", 0, 0, 1)), m.nodes());
        assertTrue(mapper.nodes(8, 1).isEmpty());
        String wire = new ObjectMapper().writeValueAsString(m);
        for (String forbidden : List.of("PRIVATE", "memberId", "wrongAnswer", "contents", "nickname")) {
            assertFalse(wire.contains(forbidden));
        }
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
