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

/** be-clubs 来宾资料留存:活动结束 30 天后清称呼/联系方式/盲索引,行与回复保留,CHECK 仍成立。 */
class ClubEventRsvpRetentionH2Test {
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
                    + "update_time timestamp not null, "
                    + "constraint chk_identity check ((member_id is not null and guest_key is null) "
                    + "or (member_id is null and (guest_key is not null or guest_erased_at is not null))))");
            // 1 结束早于截止 · 2 结束晚于截止 · 3 无结束时间、开始+4h 早于截止 · 4 无结束、开始+4h 晚于截止
            st.execute("insert into cms_activity values "
                    + "(1, " + ts(CUTOFF - 30 * HOUR) + ", " + ts(CUTOFF - 26 * HOUR) + "), "
                    + "(2, " + ts(CUTOFF - 2 * HOUR) + ", " + ts(CUTOFF + HOUR) + "), "
                    + "(3, " + ts(CUTOFF - 5 * HOUR) + ", null), "
                    + "(4, " + ts(CUTOFF - 3 * HOUR) + ", null)");
            st.execute("insert into club_event_rsvp values "
                    + "(11, 1, null, 'GOING', '小鹿', 'PHONE', 'v1:x', 'k11', null, " + ts(CUTOFF) + "), "
                    + "(12, 1, 42, 'GOING', null, null, null, null, null, " + ts(CUTOFF) + "), "
                    + "(21, 2, null, 'GOING', '阿柚', 'EMAIL', 'v1:y', 'k21', null, " + ts(CUTOFF) + "), "
                    + "(31, 3, null, 'INTERESTED', '小羊', 'PHONE', 'v1:z', 'k31', null, " + ts(CUTOFF) + "), "
                    + "(41, 4, null, 'GOING', '小马', 'PHONE', 'v1:w', 'k41', null, " + ts(CUTOFF) + "), "
                    + "(51, 99, null, 'GOING', '已删活动', 'PHONE', 'v1:v', 'k51', null, " + ts(CUTOFF - HOUR) + ")");
        }
        mapper = session.getMapper(ClubEventRsvpMapper.class);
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
        assertEquals(6, count("select count(*) from club_event_rsvp"), "行与回复保留,人数不变");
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
