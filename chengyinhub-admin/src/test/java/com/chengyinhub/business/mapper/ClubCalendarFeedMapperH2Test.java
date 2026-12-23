package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.CmsTopic;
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

import java.io.InputStream;
import java.sql.Statement;
import java.sql.Timestamp;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/** be-clubs 日历条目 SQL 跑真库(H2 MySQL 模式):我的俱乐部 + 我回复过的公开活动,同月历可见口径。 */
class ClubCalendarFeedMapperH2Test {
    private static final String XML = "mapper/business/ClubCalendarFeedMapper.xml";
    private static final String TOPIC_XML = "mapper/business/CmsTopicMapper.xml";
    private static final long ME = 42L;

    private SqlSession session;
    private ClubCalendarFeedMapper mapper;

    @BeforeEach
    void setUp() throws Exception {
        Configuration configuration = new Configuration();
        UnpooledDataSource dataSource = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:club_calendar_feed;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE", "sa", "");
        configuration.setEnvironment(new Environment("test", new JdbcTransactionFactory(), dataSource));
        configuration.getTypeAliasRegistry().registerAlias("CmsTopic", CmsTopic.class);
        for (String resource : new String[]{TOPIC_XML, XML}) {
            try (InputStream input = Resources.getResourceAsStream(resource)) {
                new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
            }
        }
        session = new SqlSessionFactoryBuilder().build(configuration).openSession(false);
        try (Statement st = session.getConnection().createStatement()) {
            st.execute("drop all objects");
            st.execute("create table cms_topic(id bigint primary key, del_flag int, status int, user_status int, "
                    + "club_id bigint, club_member_only int, member_id bigint)");
            st.execute("create table cms_activity(id bigint primary key, name varchar(100), topic_id bigint, club_id bigint, "
                    + "status bigint, publish_status bigint, del_flag int, cancel_time timestamp, start_date timestamp, "
                    + "end_date timestamp, address_name varchar(100), address varchar(100), create_time timestamp, "
                    + "update_time timestamp)");
            st.execute("create table club(id bigint primary key, member_id bigint, name varchar(64), del_flag int, "
                    + "public_visible int)");
            st.execute("create table club_member(id bigint primary key, club_id bigint, member_id bigint, status int, del_flag int)");
            st.execute("create table cms_registration(id bigint primary key, member_id bigint, owner_type int, owner_id bigint, "
                    + "topic_id bigint, payment_status int, registration_status int)");
            st.execute("create table club_event_rsvp(id bigint primary key, activity_id bigint, member_id bigint, "
                    + "response varchar(16))");
            st.execute("create table club_event_series(id bigint primary key, timezone varchar(64))");
            st.execute("create table club_event_occurrence(id bigint primary key, series_id bigint, activity_id bigint)");
            st.execute("create table club_event_photo(id bigint primary key, activity_id bigint, media_asset_id bigint, "
                    + "state varchar(12))");
            st.execute("create table app_media_asset(id bigint primary key, review_state varchar(16))");
            st.execute("create table club_calendar_feed(id bigint auto_increment primary key, member_id bigint, "
                    + "club_key bigint, token_hash char(64), create_time timestamp, revoked_at timestamp, "
                    + "last_fetched_at timestamp)");
            st.execute("insert into club_calendar_feed(member_id, club_key, token_hash, create_time) values "
                    + "(7, 0, 'h7', '2028-01-01 00:00:00'), (8, 0, 'h8', '2028-01-01 00:00:00'), "
                    + "(6, 0, 'h6', '2028-01-01 00:00:00')");
            st.execute("create table ums_member(id bigint primary key, del_flag int)");
            st.execute("insert into ums_member values (7, 0), (8, 2)"); // 6 = 会员行已不存在

            // 俱乐部:1 我是成员(成员专属) · 2 公开、我不是成员 · 3 成员专属、我不是成员 · 4 我是主理人
            st.execute("insert into club values (1, 9, '我在的', 0, 0), (2, 9, '公开的', 0, 1), (3, 9, '别人的私域', 0, 0), "
                    + "(4, 42, '我办的', 0, 1)");
            st.execute("insert into club_member values (1, 1, 42, 1, 0), (2, 3, 42, 0, 0)");
            // 主题:11 在架普通 · 12 仅成员可见(俱乐部 2) · 13 已下架
            st.execute("insert into cms_topic values (11, 0, 1, 1, null, 0, 9), (12, 0, 1, 1, 2, 1, 9), (13, 0, 2, 1, null, 0, 9)");
            st.execute("insert into cms_activity values "
                    + "(101, '成员场', 11, 1, 1, 1, 0, null, '2028-02-10 19:00:00', null, '集合点', '黄浦', '2028-01-01 00:00:00', null),"
                    + "(102, '公开回复场', 11, 2, 1, 1, 0, null, '2028-02-11 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(103, '公开未回复', 11, 2, 1, 1, 0, null, '2028-02-12 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(104, '私域回复场', 11, 3, 1, 1, 0, null, '2028-02-13 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(105, '主理场', null, 4, 1, 1, 0, null, '2028-02-14 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(106, '取消场', 11, 1, 1, 1, 0, '2028-02-01 00:00:00', '2028-02-15 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(107, '待审场', 11, 1, 0, 0, 0, null, '2028-02-16 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(108, '下架主题场', 13, 1, 1, 1, 0, null, '2028-02-17 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(109, '成员主题回复场', 12, 2, 1, 1, 0, null, '2028-02-18 19:00:00', null, null, null, '2028-01-01 00:00:00', null),"
                    + "(110, '窗口外', 11, 1, 1, 1, 0, null, '2029-02-10 19:00:00', null, null, null, '2028-01-01 00:00:00', null)");
            // migration_20261222_club_event_timezone:活动自己的时区列(旧行 NULL)
            st.execute("alter table cms_activity add column timezone varchar(64)");
            st.execute("update cms_activity set timezone = 'Europe/Berlin' where id = 105");
            st.execute("insert into club_event_rsvp values (1, 102, 42, 'GOING'), (2, 104, 42, 'GOING'), "
                    + "(3, 109, 42, 'INTERESTED'), (4, 103, 42, 'CANT')");
            st.execute("insert into club_event_series values (1, 'America/Los_Angeles')");
            st.execute("insert into club_event_occurrence values (1, 1, 101)");
            st.execute("insert into app_media_asset values (1, 'APPROVED'), (2, 'HOLD'), (3, 'APPROVED')");
            st.execute("insert into club_event_photo values (1, 101, 1, 'VISIBLE'), (2, 101, 2, 'VISIBLE'), "
                    + "(3, 101, 3, 'HIDDEN')");
        }
        mapper = session.getMapper(ClubCalendarFeedMapper.class);
    }

    @AfterEach
    void tearDown() {
        session.rollback();
        session.close();
    }

    private static Date at(String local) {
        return Timestamp.valueOf(local);
    }

    private static List<Long> ids(List<Map<String, Object>> rows) {
        return rows.stream().map(r -> ((Number) r.get("activity_id")).longValue()).collect(Collectors.toList());
    }

    @Test
    void allScopeIsMyClubsPlusPublicEventsIRepliedGoingOrInterested() {
        List<Map<String, Object>> rows = mapper.selectCalendarEvents(ME, ME, null,
                at("2028-02-01 00:00:00"), at("2028-03-01 00:00:00"), false, false, 50);
        // 103 只回复了 CANT;104 是我不在的私域;107 待审;108 主题下架;109 仅成员主题而我非成员;110 窗口外
        assertEquals(List.of(101L, 102L, 105L, 106L), ids(rows));
        Map<String, Object> first = rows.get(0);
        assertEquals("America/Los_Angeles", first.get("timezone"));
        assertNull(first.get("event_timezone"), "活动无列:只有系列时区");
        assertEquals("Europe/Berlin", rows.get(2).get("event_timezone"), "单场活动自己的时区");
        assertEquals("我在的", first.get("club_name"));
        assertEquals(1, ((Number) rows.get(3).get("cancelled")).intValue(), "取消的也返回并标记");
        assertEquals("GOING", rows.get(1).get("my_response"));
    }

    @Test
    void clubScopeAndPastOrderingWithApprovedVisiblePhotoCounts() {
        List<Map<String, Object>> rows = mapper.selectCalendarEvents(ME, ME, 1L,
                at("2028-02-01 00:00:00"), at("2028-03-01 00:00:00"), true, true, 50);
        assertEquals(List.of(106L, 101L), ids(rows));
        assertEquals(1L, ((Number) rows.get(1).get("photo_count")).longValue(), "只数已审核且可见的照片");
    }

    @Test
    void revokeAndTouchOnlyAffectTheirOwnRowAndAreIdempotent() {
        assertEquals(0, mapper.revokeFeed(ME, 0L, new Date()), "别人的订阅不受影响");
        assertEquals(1, mapper.revokeFeed(7L, 0L, new Date()));
        assertEquals(0, mapper.revokeFeed(7L, 0L, new Date()), "重复撤销不再改写时间");
        Long id = mapper.selectFeedByHash("h7").getId();
        assertEquals(1, mapper.touchFeed(id, at("2028-02-01 10:00:00"), at("2028-02-01 09:00:00")));
        assertEquals(0, mapper.touchFeed(id, at("2028-02-01 10:30:00"), at("2028-02-01 09:30:00")), "一小时内不重复回写");
    }

    @Test
    void tokenLookupTellsWhetherTheSubscriberIsGone() {
        assertEquals(Boolean.FALSE, mapper.selectFeedByHash("h7").getSubscriberGone());
        assertEquals(Boolean.TRUE, mapper.selectFeedByHash("h8").getSubscriberGone(), "已注销 del_flag=2");
        assertEquals(Boolean.TRUE, mapper.selectFeedByHash("h6").getSubscriberGone(), "会员行已不存在");
    }

    @Test
    void erasingAMemberDeletesOnlyTheirFeeds() {
        assertEquals(1, mapper.eraseFeedsByMember(8L));
        assertNull(mapper.selectFeedByHash("h8"));
        assertNotNull(mapper.selectFeedByHash("h7"));
        assertEquals(0, mapper.eraseFeedsByMember(8L), "可重复执行");
    }
}
