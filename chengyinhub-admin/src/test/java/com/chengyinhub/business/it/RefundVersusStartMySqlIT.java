package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.OmsTicketMapper;
import com.chengyinhub.business.mapper.RegistrationSeatInvitationMapper;
import com.chengyinhub.business.service.IRefundService;
import com.chengyinhub.business.service.impl.TeamGroupServiceImpl;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.io.InputStream;
import java.sql.Connection;
import java.sql.Statement;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 「开始路线」与「退款」同时发生:开局先拿到报名行锁并提交,退款随后才拿到锁。
 * 退款必须看见刚提交的开局;只读到自己事务开头的旧快照就会一边在玩一边全额退。
 */
class RefundVersusStartMySqlIT {

    @Test
    void refundWaitingBehindAStartSeesTheStartAndRefuses() throws Exception {
        DriverManagerDataSource source = new DriverManagerDataSource(MybatisItDatabase.url("refund_versus_start"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (Connection c = source.getConnection(); Statement st = c.createStatement()) {
            ItSchema.apply(c, "it-schema/complaint-it-schema.sql");
            for (String table : new String[]{"topic_route_session", "player_node_progress", "orient_task_attempt", "orient_task_completion"}) {
                st.execute("drop table if exists " + table);
                st.execute("create table " + table + " (id bigint primary key auto_increment, member_id bigint, topic_id bigint,"
                        + " create_time datetime default current_timestamp, update_time datetime default current_timestamp,"
                        + " checkin_time datetime, completed_time datetime default current_timestamp)");
            }
            st.execute("drop table if exists game_runtime_session");
            st.execute("create table game_runtime_session (id bigint primary key, owner_type int, owner_id bigint, topic_id bigint, update_time datetime)");
            st.execute("drop table if exists cms_registration_seat_invitation");
            st.execute("create table cms_registration_seat_invitation (id bigint primary key, registration_id bigint, invitee_member_id bigint, status int)");
            st.execute("insert into cms_registration (id,registration_no,owner_type,owner_id,topic_id,activity_title,member_id,ticket_id,"
                    + "ticket_price,pay_expire_time,order_num,original_amount,total_amount,payable_amount,wechat_payment_amount,"
                    + "payment_status,registration_status,purchase_kind,payment_time,create_time,expires_at,refund_policy_code,refund_deadline)"
                    + " values (31,'N31',1,41,41,'路线',51,0,29,now(),1,29,29,29,29,2,2,2,now(),now(),date_add(now(),interval 90 day),"
                    + "'PURCHASE_7D_UNSTARTED',date_add(now(),interval 7 day))");
        }
        SqlSessionTemplate sql = sql(source);
        CountDownLatch refundHasReadItsFirstRow = new CountDownLatch(1);
        CmsTopic topic = new CmsTopic();
        topic.setId(41L);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectCmsTopicByIdForUpdate(anyLong())).thenAnswer(call -> {
            refundHasReadItsFirstRow.countDown();
            return topic;
        });
        IRefundService refunds = mock(IRefundService.class);
        TeamGroupServiceImpl target = new TeamGroupServiceImpl();
        ReflectionTestUtils.setField(target, "cmsRegistrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(target, "seatInvitationMapper", sql.getMapper(RegistrationSeatInvitationMapper.class));
        ReflectionTestUtils.setField(target, "cmsTopicMapper", topics);
        ReflectionTestUtils.setField(target, "omsTicketMapper", mock(OmsTicketMapper.class));
        ReflectionTestUtils.setField(target, "refundService", refunds);
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(true);
        proxy.addAdvice(new TransactionInterceptor(new DataSourceTransactionManager(source), new AnnotationTransactionAttributeSource()));
        TeamGroupServiceImpl service = (TeamGroupServiceImpl) proxy.getProxy();

        ExecutorService worker = Executors.newSingleThreadExecutor();
        try (Connection start = source.getConnection(); Statement st = start.createStatement()) {
            start.setAutoCommit(false);
            st.executeQuery("select id from cms_registration where id=31 for update").close();
            st.execute("insert into topic_route_session (member_id,topic_id) values (51,41)");
            Future<Integer> refund = worker.submit(() -> service.cancelPaidRegistration(31L, 51L));
            assertTrue(refundHasReadItsFirstRow.await(10, TimeUnit.SECONDS));
            start.commit();

            ExecutionException refused = assertThrows(ExecutionException.class, () -> refund.get(20, TimeUnit.SECONDS));
            assertEquals("已开始游玩，不可退款", refused.getCause().getMessage());
            verifyNoInteractions(refunds);
            assertEquals(2, new JdbcTemplate(source).queryForObject("select payment_status from cms_registration where id=31", Integer.class));
        } finally {
            worker.shutdownNow();
        }
    }

    private static SqlSessionTemplate sql(DriverManagerDataSource source) throws Exception {
        Configuration cfg = new Configuration(new Environment("refund-versus-start", new SpringManagedTransactionFactory(), source));
        cfg.getTypeAliasRegistry().registerAlias("CmsRegistration", CmsRegistration.class);
        cfg.getTypeAliasRegistry().registerAlias("CmsActivity", CmsActivity.class);
        for (String r : new String[]{"mapper/business/CmsRegistrationMapper.xml", "mapper/business/RegistrationSeatInvitationMapper.xml"}) {
            try (InputStream in = Resources.getResourceAsStream(r)) {
                new XMLMapperBuilder(in, cfg, r, cfg.getSqlFragments()).parse();
            }
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setConfiguration(cfg);
        return new SqlSessionTemplate(factory.getObject());
    }
}
