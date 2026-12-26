package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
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

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * 主题删除/重建闸的场次一侧(CmsTopicServiceImpl.assertTopicDeletable):真 mapper XML 跑一条查询,
 * 只数该主题未删除场次上的待支付(0)、支付中(1)、已支付(2,含 0 元免费已确认)报名。
 * 已取消/已关单(3)、已退款(4)、已删除场次、别的主题、主题自身报名(owner_type=1)都不算。
 */
class TopicEventSignupCountMyBatisTest {

    private SqlSession session;
    private Statement statement;
    private CmsRegistrationMapper mapper;

    @BeforeEach
    void setUp() throws Exception {
        Configuration config = new Configuration();
        config.getTypeAliasRegistry().registerAlias("CmsRegistration", CmsRegistration.class);
        config.setEnvironment(new Environment("test", new JdbcTransactionFactory(),
                new PooledDataSource("org.h2.Driver",
                        "jdbc:h2:mem:topic_event_signups_" + System.nanoTime() + ";MODE=MySQL", "sa", "")));
        String resource = "mapper/business/CmsRegistrationMapper.xml";
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, config, resource, config.getSqlFragments()).parse();
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        statement = session.getConnection().createStatement();
        statement.execute("create table cms_activity (id bigint primary key, topic_id bigint, del_flag int)");
        statement.execute("create table cms_registration (id bigint primary key, owner_type bigint, owner_id bigint, "
                + "payment_status int, registration_status int, payable_amount decimal(10,2))");
        mapper = session.getMapper(CmsRegistrationMapper.class);
    }

    @AfterEach
    void tearDown() throws Exception {
        statement.close();
        session.close();
    }

    private void event(long id, long topicId, Integer delFlag) throws Exception {
        statement.execute("insert into cms_activity values (" + id + "," + topicId + "," + delFlag + ")");
    }

    private void signup(long id, long ownerType, long ownerId, int payment, int registration, String payable)
            throws Exception {
        statement.execute("insert into cms_registration values (" + id + "," + ownerType + "," + ownerId + ","
                + payment + "," + registration + "," + payable + ")");
    }

    @Test
    void paidEventSignupCounts() throws Exception {
        event(10, 1, 0);
        signup(1, 2, 10, 2, 2, "68.00");
        assertEquals(1, mapper.countLiveTopicEventRegistrations(1L));
    }

    @Test
    void freeConfirmedEventSignupCounts() throws Exception {
        event(10, 1, 0);
        signup(1, 2, 10, 2, 2, "0.00");
        assertEquals(1, mapper.countLiveTopicEventRegistrations(1L));
    }

    @Test
    void pendingAndPayingEventSignupsCount() throws Exception {
        event(10, 1, 0);
        signup(1, 2, 10, 0, 1, "68.00");
        signup(2, 2, 10, 1, 1, "68.00");
        assertEquals(2, mapper.countLiveTopicEventRegistrations(1L));
    }

    @Test
    void cancelledEventSignupDoesNotCount() throws Exception {
        event(10, 1, 0);
        signup(1, 2, 10, 3, 3, "0.00");
        signup(2, 2, 10, 3, 4, "68.00");
        assertEquals(0, mapper.countLiveTopicEventRegistrations(1L));
    }

    @Test
    void refundedEventSignupDoesNotCount() throws Exception {
        event(10, 1, 0);
        signup(1, 2, 10, 4, 3, "68.00");
        assertEquals(0, mapper.countLiveTopicEventRegistrations(1L));
    }

    @Test
    void noEventSignupsCountsZero() throws Exception {
        event(10, 1, 0);
        assertEquals(0, mapper.countLiveTopicEventRegistrations(1L));
        assertEquals(0, mapper.countLiveTopicEventRegistrations(2L));
    }

    @Test
    void deletedEventDoesNotCount() throws Exception {
        event(10, 1, 2);
        signup(1, 2, 10, 2, 2, "68.00");
        assertEquals(0, mapper.countLiveTopicEventRegistrations(1L));
    }

    @Test
    void onlyThisTopicsEventsAndNeverTopicOwnedSignupsInOneCount() throws Exception {
        event(10, 1, 0);
        event(11, 1, null);
        event(20, 2, 0);
        signup(1, 2, 10, 2, 2, "68.00");
        signup(2, 2, 11, 0, 1, "68.00");
        signup(3, 2, 20, 2, 2, "68.00");   // 别的主题的场次
        signup(4, 1, 1, 2, 2, "68.00");    // 主题自身报名由原有判据管
        signup(5, 1, 10, 2, 2, "68.00");   // owner_type=1 恰好同 id,不能当成场次
        assertEquals(2, mapper.countLiveTopicEventRegistrations(1L));
        assertEquals(1, mapper.countLiveTopicEventRegistrations(2L));
    }
}
