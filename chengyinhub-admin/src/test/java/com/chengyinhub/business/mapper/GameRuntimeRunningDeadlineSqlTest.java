package com.chengyinhub.business.mapper;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** r17 R3B 1:「本人那一站的服务端截止还在走」= 本场、本人(或本人在册的队)的进行中会话,截止在将来。 */
class GameRuntimeRunningDeadlineSqlTest {

    @Test
    void countsOnlyMyRunningTimedSessionsInThisActivity() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:running_deadline_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        JdbcTemplate jdbc = new JdbcTemplate(source);
        jdbc.execute("CREATE TABLE game_runtime_session (id BIGINT AUTO_INCREMENT PRIMARY KEY, activity_id BIGINT, owner_type INT, owner_id BIGINT, status INT, deadline_at DATETIME)");
        jdbc.execute("CREATE TABLE play_team_member (team_id BIGINT, member_id BIGINT, status INT)");
        Date now = new Date(1_800_000_000_000L), later = new Date(now.getTime() + 60_000L), gone = new Date(now.getTime() - 60_000L);
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/GameRuntimeSessionMapper.xml"));
        GameRuntimeSessionMapper mapper = new SqlSessionTemplate(factory.getObject()).getMapper(GameRuntimeSessionMapper.class);
        String insert = "INSERT INTO game_runtime_session(activity_id,owner_type,owner_id,status,deadline_at) VALUES (?,?,?,?,?)";
        jdbc.update(insert, 11L, 1, 72L, 0, null);    // 不限时
        jdbc.update(insert, 11L, 1, 72L, 0, gone);    // 已到点
        jdbc.update(insert, 11L, 1, 72L, 1, later);   // 已完成
        jdbc.update(insert, 12L, 1, 72L, 0, later);   // 别的场
        jdbc.update(insert, 11L, 1, 73L, 0, later);   // 队友的
        jdbc.update(insert, 11L, 2, 660L, 0, later);  // 队伍的
        assertEquals(0, mapper.countRunningDeadlines(11L, 72L, now));
        assertEquals(1, mapper.countRunningDeadlines(11L, 73L, now));
        jdbc.update("INSERT INTO play_team_member VALUES (660,72,2)");
        assertEquals(0, mapper.countRunningDeadlines(11L, 72L, now), "退队的不算");
        jdbc.update("UPDATE play_team_member SET status=1");
        assertEquals(1, mapper.countRunningDeadlines(11L, 72L, now), "队伍共用的限时站也算本人这一站");
        jdbc.update(insert, 11L, 1, 72L, 0, later);
        assertEquals(2, mapper.countRunningDeadlines(11L, 72L, now));
    }
}
