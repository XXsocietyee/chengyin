package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** r17 L15 队友进度的两条查询:只取这些成员、这一场、各自最近一局。 */
class TeamProgressSqlTest {

    @Test
    void readsOnlyEachMembersCurrentRunOfThisActivity() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:team_progress_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        JdbcTemplate jdbc = new JdbcTemplate(source);
        jdbc.execute("CREATE TABLE topic_route_session (id BIGINT PRIMARY KEY, activity_id BIGINT, topic_id BIGINT, member_id BIGINT, play_instance_id VARCHAR(64), status INT, current_node_id BIGINT)");
        jdbc.execute("CREATE TABLE player_node_progress (id BIGINT AUTO_INCREMENT PRIMARY KEY, play_instance_id VARCHAR(64), member_id BIGINT, activity_id BIGINT, topic_id BIGINT, node_id BIGINT, status INT, checkin_time DATETIME, completion_mode VARCHAR(32), arrival_source VARCHAR(32), del_flag INT)");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/PlayerNodeProgressMapper.xml"),
                new ClassPathResource("mapper/business/TopicRouteSessionMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());

        String run = "INSERT INTO topic_route_session VALUES (?,?,?,?,?,?,?)";
        jdbc.update(run, 1L, 11L, 81L, 71L, "old", 1, 101L);
        jdbc.update(run, 2L, 11L, 81L, 71L, "new", 0, 102L);   // 重玩:只看最近一局
        jdbc.update(run, 3L, 12L, 81L, 71L, "other", 0, 109L); // 别的场
        jdbc.update(run, 4L, 11L, 81L, 99L, "x", 0, 101L);     // 不在队里
        String row = "INSERT INTO player_node_progress(play_instance_id,member_id,activity_id,topic_id,node_id,status,checkin_time,completion_mode,arrival_source,del_flag) VALUES (?,?,?,?,?,?,NOW(),?,?,?)";
        jdbc.update(row, "old", 71L, 11L, 81L, 101L, 1, null, null, 0);
        jdbc.update(row, "new", 71L, 11L, 81L, 102L, 0, null, "GPS", 0);
        jdbc.update(row, "new", 71L, 11L, 81L, 103L, 0, null, "GPS", 1);
        jdbc.update(row, "default", 72L, 11L, 81L, 101L, 1, "SKIPPED", null, 0);   // 老线性主题没有局
        jdbc.update(row, "default", 72L, 11L, 81L, 102L, 1, "SKIPPED", "GPS", 0);  // 真到过再跳
        jdbc.update(row, "x", 99L, 11L, 81L, 101L, 1, null, null, 0);

        List<Long> team = Arrays.asList(71L, 72L);
        List<TopicRouteSession> runs = sql.getMapper(TopicRouteSessionMapper.class).selectTeamRuns(11L, 81L, team);
        assertEquals(1, runs.size());
        assertEquals(71L, runs.get(0).getMemberId());
        assertEquals(102L, runs.get(0).getCurrentNodeId());
        assertEquals(0, runs.get(0).getStatus());

        List<String> seen = new ArrayList<>();
        for (PlayerNodeProgress p : sql.getMapper(PlayerNodeProgressMapper.class).selectTeamProgress(11L, 81L, team)) {
            seen.add(p.getMemberId() + ":" + p.getNodeId() + ":" + p.getStatus() + ":" + p.getCompletionMode());
        }
        seen.sort(null);
        assertEquals(Arrays.asList("71:102:0:null", "72:101:1:SKIPPED", "72:102:1:null"), seen);
    }
}
