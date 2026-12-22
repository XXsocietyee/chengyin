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
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** be-clubs 回复表 SQL 跑 H2(MySQL 模式):来宾资料 30 天留存;照片墙/来宾名单/头像与社区广场同一拉黑规则。 */
class ClubEventRsvpMapperH2Test {
    private static final String XML = "mapper/business/ClubEventRsvpMapper.xml";
    private static final String TOPIC_XML = "mapper/business/CmsTopicMapper.xml";
    private static final long HOUR = 60L * 60 * 1000;
    private static final long CUTOFF = 1_800_000_000_000L;

    private SqlSession session;
    private ClubEventRsvpMapper mapper;

    @BeforeEach
    void setUp() throws Exception {
        Configuration configuration = new Configuration();
        UnpooledDataSource dataSource = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:club_rsvp_retention;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE", "sa", "");
        configuration.setEnvironment(new Environment("test", new JdbcTransactionFactory(), dataSource));
        configuration.getTypeAliasRegistry().registerAlias("CmsTopic", CmsTopic.class);
        for (String resource : new String[]{TOPIC_XML, XML}) {
            try (InputStream input = Resources.getResourceAsStream(resource)) {
                new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
            }
        }
        session = new SqlSessionFactoryBuilder().build(configuration).openSession(true);
        try (Statement st = session.getConnection().createStatement()) {
            st.execute("drop all objects");
            st.execute("create table cms_activity(id bigint primary key, start_date timestamp, end_date timestamp)");
            st.execute("create table club_event_rsvp(id bigint primary key, activity_id bigint not null, member_id bigint, "
                    + "response varchar(16) not null, guest_name varchar(32), guest_contact_type varchar(8), "
                    + "guest_contact_enc varchar(512), guest_key char(64), guest_erased_at timestamp, "
                    + "update_time timestamp not null, club_id bigint, source varchar(8), create_time timestamp, "
                    + "constraint chk_identity check ((member_id is not null and guest_key is null) "
                    + "or (member_id is null and (guest_key is not null or guest_erased_at is not null))))");
            // 1 结束早于截止 · 2 结束晚于截止 · 3 无结束时间、开始+4h 早于截止 · 4 无结束、开始+4h 晚于截止
            st.execute("insert into cms_activity values "
                    + "(1, " + ts(CUTOFF - 30 * HOUR) + ", " + ts(CUTOFF - 26 * HOUR) + "), "
                    + "(2, " + ts(CUTOFF - 2 * HOUR) + ", " + ts(CUTOFF + HOUR) + "), "
                    + "(3, " + ts(CUTOFF - 5 * HOUR) + ", null), "
                    + "(4, " + ts(CUTOFF - 3 * HOUR) + ", null)");
            st.execute("insert into club_event_rsvp(id, activity_id, member_id, response, guest_name, guest_contact_type, guest_contact_enc, guest_key, guest_erased_at, update_time) values "
                    + "(11, 1, null, 'GOING', '小鹿', 'PHONE', 'v1:x', 'k11', null, " + ts(CUTOFF) + "), "
                    + "(12, 1, 42, 'GOING', null, null, null, null, null, " + ts(CUTOFF) + "), "
                    + "(21, 2, null, 'GOING', '阿柚', 'EMAIL', 'v1:y', 'k21', null, " + ts(CUTOFF) + "), "
                    + "(31, 3, null, 'INTERESTED', '小羊', 'PHONE', 'v1:z', 'k31', null, " + ts(CUTOFF) + "), "
                    + "(41, 4, null, 'GOING', '小马', 'PHONE', 'v1:w', 'k41', null, " + ts(CUTOFF) + "), "
                    + "(51, 99, null, 'GOING', '已删活动', 'PHONE', 'v1:v', 'k51', null, " + ts(CUTOFF - HOUR) + ")");
        }
        try (Statement st = session.getConnection().createStatement()) {
            st.execute("create table ums_member(id bigint primary key, nickname varchar(32), avatar varchar(64), del_flag int)");
            st.execute("insert into ums_member values (42, '我', null, 0), (43, '拉黑了我的人', null, 0), "
                    + "(44, '我拉黑的人', null, 0), (45, '路人', null, 0)");
            st.execute("create table im_block(id bigint auto_increment primary key, member_id bigint, blocked_member_id bigint)");
            st.execute("insert into im_block(member_id, blocked_member_id) values (43, 42), (42, 44)");
            st.execute("create table app_media_asset(id bigint primary key, review_state varchar(16))");
            st.execute("insert into app_media_asset values (1, 'APPROVED'), (2, 'APPROVED'), (3, 'APPROVED'), (4, 'APPROVED')");
            st.execute("create table club_event_photo(id bigint primary key, activity_id bigint, club_id bigint, member_id bigint, "
                    + "media_asset_id bigint, state varchar(12), create_time timestamp, update_time timestamp)");
            st.execute("insert into club_event_photo values (1, 7, 1, 42, 1, 'VISIBLE', null, null), "
                    + "(2, 7, 1, 43, 2, 'VISIBLE', null, null), (3, 7, 1, 44, 3, 'VISIBLE', null, null), "
                    + "(4, 7, 1, 45, 4, 'VISIBLE', null, null)");
            st.execute("insert into club_event_rsvp(id, activity_id, member_id, response, update_time) values "
                    + "(71, 7, 42, 'GOING', " + ts(CUTOFF) + "), (72, 7, 43, 'GOING', " + ts(CUTOFF) + "), "
                    + "(73, 7, 44, 'GOING', " + ts(CUTOFF) + "), (74, 7, 45, 'GOING', " + ts(CUTOFF) + ")");
            st.execute("insert into club_event_rsvp(id, activity_id, member_id, response, guest_name, guest_key, update_time) "
                    + "values (75, 7, null, 'GOING', '来宾', 'k75', " + ts(CUTOFF) + ")");
        }
        mapper = session.getMapper(ClubEventRsvpMapper.class);
    }

    @Test
    void wallGuestsAndFacesLeaveOutPeopleBlockedEitherWay() {
        assertEquals(List.of(4L, 1L), mapper.selectWall(7L, 42L, null, 30).stream().map(p -> p.getId()).toList());
        assertEquals(2, mapper.countWall(7L, 42L), "总数与列表同一过滤");
        assertEquals(4, mapper.countWall(7L, null), "不传 viewer(主理人)不过滤");
        assertEquals(List.of(75L, 74L, 71L), mapper.selectGuests(7L, "GOING", null, 30, 42L).stream()
                .map(r -> r.getId()).toList(), "免登录来宾不受拉黑影响");
        assertEquals(5, mapper.selectGuests(7L, "GOING", null, 30, null).size());
        assertEquals(List.of(71L, 74L), mapper.selectGoingFaces(7L, 42L, 8).stream().map(r -> r.getId()).toList());
        assertEquals(4, mapper.selectGoingFaces(7L, null, 8).size(), "落地页(免登录)不过滤");
    }

    @AfterEach
    void tearDown() {
        session.close();
    }

    private static String ts(long millis) {
        return "timestamp '" + new Timestamp(millis) + "'";
    }

    @Test
    void guestDetailsOfEventsThatEndedBeforeTheCutoffAreClearedAndTheRowsStay() throws Exception {
        Date cutoff = new Date(CUTOFF);
        Date startCutoff = new Date(CUTOFF - 4 * HOUR);
        assertEquals(3, mapper.eraseExpiredGuestDetails(cutoff, startCutoff, new Date(CUTOFF + HOUR), 100));
        assertEquals(List.of(11L, 31L, 51L), erased());
        assertEquals(11, count("select count(*) from club_event_rsvp"), "行与回复保留,人数不变");
        assertEquals(0, count("select count(*) from club_event_rsvp where guest_erased_at is not null and (guest_name is not null "
                + "or guest_contact_type is not null or guest_contact_enc is not null or guest_key is not null)"));
        assertEquals(0, mapper.eraseExpiredGuestDetails(cutoff, startCutoff, new Date(CUTOFF + HOUR), 100), "可重复执行");
    }

    @Test
    void batchesRespectTheLimitAndMembersAreNeverTouched() throws Exception {
        Date cutoff = new Date(CUTOFF);
        Date startCutoff = new Date(CUTOFF - 4 * HOUR);
        assertEquals(1, mapper.eraseExpiredGuestDetails(cutoff, startCutoff, new Date(), 1));
        assertEquals(List.of(11L), erased());
        assertEquals(2, mapper.eraseExpiredGuestDetails(cutoff, startCutoff, new Date(), 10));
        assertEquals(1, count("select count(*) from club_event_rsvp where id = 12 and member_id = 42 and guest_erased_at is null"));
    }

    @Test
    void theIdentityCheckStillRefusesAGuestRowWithoutKeyThatWasNotErased() throws Exception {
        try (Statement st = session.getConnection().createStatement()) {
            assertThrows(java.sql.SQLException.class, () -> st.execute("insert into club_event_rsvp(id, activity_id, member_id, "
                    + "response, guest_key, guest_erased_at, update_time) values (90, 1, null, 'GOING', null, null, "
                    + ts(CUTOFF) + ")"));
        }
    }

    private List<Long> erased() throws Exception {
        List<Long> ids = new ArrayList<>();
        try (Statement st = session.getConnection().createStatement();
             ResultSet rs = st.executeQuery("select id from club_event_rsvp where guest_erased_at is not null order by id")) {
            while (rs.next()) ids.add(rs.getLong(1));
        }
        return ids;
    }

    private int count(String sql) throws Exception {
        try (Statement st = session.getConnection().createStatement(); ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1);
        }
    }
}
