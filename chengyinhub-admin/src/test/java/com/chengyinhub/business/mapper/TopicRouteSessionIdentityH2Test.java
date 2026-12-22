package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.service.impl.PlayerNodeProgressServiceImpl;
import org.apache.ibatis.session.SqlSessionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * L28: the identity-only current-run read must pick exactly the row selectCurrentByOwner picks
 * (same owner filter, latest id) while leaving the frozen config/state JSON out of the transfer.
 */
class TopicRouteSessionIdentityH2Test {

    private TopicRouteSessionMapper mapper;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() throws Exception {
        org.h2.jdbcx.JdbcDataSource ds = new org.h2.jdbcx.JdbcDataSource();
        ds.setURL("jdbc:h2:mem:route_identity_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        ds.setUser("sa");
        jdbc = new JdbcTemplate(ds);
        jdbc.execute("create table topic_route_session(id bigint primary key, activity_id bigint, topic_id bigint, member_id bigint,"
                + " play_instance_id varchar(64), config_version int, config_snapshot_json clob, state_json clob, status int,"
                + " current_node_id bigint, recommended_node_id bigint, seed bigint, version int, completed_at timestamp,"
                + " create_time timestamp, update_time timestamp)");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(ds);
        factory.setMapperLocations(new ClassPathResource("mapper/business/TopicRouteSessionMapper.xml"));
        SqlSessionFactory sessions = factory.getObject();
        mapper = new SqlSessionTemplate(sessions).getMapper(TopicRouteSessionMapper.class);
        String big = "{\"nodes\":\"" + "x".repeat(4096) + "\"}";
        insert(1L, 0L, 7L, 9L, "default", 1, 3, big);
        insert(2L, 0L, 7L, 9L, "replay:2", 2, 5, big);   // latest run of the same owner
        insert(3L, 0L, 8L, 9L, "other-topic", 1, 1, big);
        insert(4L, 11L, 7L, 9L, "other-activity", 1, 1, big);
        insert(5L, 0L, 7L, 10L, "other-member", 1, 1, big);
    }

    private void insert(long id, long activity, long topic, long member, String instance, int status, int version, String json) {
        jdbc.update("insert into topic_route_session(id,activity_id,topic_id,member_id,play_instance_id,config_version,"
                + "config_snapshot_json,state_json,status,version) values(?,?,?,?,?,1,?,?,?,?)",
                id, activity, topic, member, instance, json, json, status, version);
    }

    @Test
    void identityReadSelectsTheSameRunWithoutTheFrozenJson() {
        TopicRouteSession full = mapper.selectCurrentByOwner(0L, 7L, 9L);
        TopicRouteSession light = mapper.selectCurrentIdentityByOwner(0L, 7L, 9L);
        assertNotNull(full);
        assertNotNull(light);
        assertEquals(full.getId(), light.getId());
        assertEquals(2L, light.getId());
        assertEquals("replay:2", light.getPlayInstanceId());
        assertEquals(full.getStatus(), light.getStatus());
        assertEquals(full.getVersion(), light.getVersion());
        assertEquals(full.getMemberId(), light.getMemberId());
        assertEquals(full.getTopicId(), light.getTopicId());
        assertEquals(full.getActivityId(), light.getActivityId());
        assertNotNull(full.getConfigSnapshotJson());
        assertNull(light.getConfigSnapshotJson());
        assertNull(light.getStateJson());
    }

    @Test
    void identityReadIsNullWhenTheOwnerHasNoRun() {
        assertNull(mapper.selectCurrentIdentityByOwner(0L, 7L, 404L));
        assertNull(mapper.selectCurrentByOwner(0L, 7L, 404L));
    }

    @Test
    void progressListResolvesTheLatestInstanceThroughTheIdentityRead() {
        PlayerNodeProgressMapper progress = mock(PlayerNodeProgressMapper.class);
        when(progress.selectPlayerNodeProgressList(any())).thenReturn(Collections.emptyList());
        PlayerNodeProgressServiceImpl service = new PlayerNodeProgressServiceImpl();
        ReflectionTestUtils.setField(service, "playerNodeProgressMapper", progress);
        ReflectionTestUtils.setField(service, "routeSessions", mapper);
        PlayerNodeProgress probe = new PlayerNodeProgress();
        probe.setMemberId(9L); probe.setTopicId(7L); probe.setActivityId(0L);
        service.selectPlayerNodeProgressList(probe);
        assertEquals("replay:2", probe.getPlayInstanceId());
        verify(progress).selectPlayerNodeProgressList(probe);

        PlayerNodeProgress none = new PlayerNodeProgress();
        none.setMemberId(404L); none.setTopicId(7L); none.setActivityId(0L);
        service.selectPlayerNodeProgressList(none);
        assertEquals("default", none.getPlayInstanceId());
    }
}
