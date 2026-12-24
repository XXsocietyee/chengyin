package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.TopicRouteSession;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 取局的查询只排编号,不带着整份快照排:MySQL 排序内存默认 256KB,一行快照超过它就报 Out of sort memory。
 * H2 没有这条限制,所以这里查结果和顺序,再查 SQL 的写法;500KB 的真 MySQL 对比写在 PR 里。
 */
class TopicRouteSessionBigSnapshotTest {
    private static final String XML = "mapper/business/TopicRouteSessionMapper.xml";

    @Test
    void theSameRunsComeBackInTheSameOrder() throws Exception {
        TopicRouteSessionMapper mapper = mapper();
        assertEquals(10L, mapper.selectCurrentByOwner(1L, 7L, 5L).getId());
        assertEquals("{\"n\":10}", mapper.selectCurrentByOwner(1L, 7L, 5L).getConfigSnapshotJson());
        assertNull(mapper.selectCurrentByOwner(1L, 8L, 5L));
        assertEquals(Arrays.asList(8L, 7L, 6L, 5L), ids(mapper.selectHistoryPage(5L, 7L, 9L, 4)));
        assertEquals(Arrays.asList(10L, 9L), ids(mapper.selectHistoryPage(5L, 7L, null, 2)));
        assertEquals(Arrays.asList(10L, 9L, 8L, 7L, 6L, 5L, 4L, 3L, 2L, 1L), ids(mapper.selectHistory(5L, 7L)));
        assertEquals(Arrays.asList(3L, 8L), ids(mapper.selectMemberTopicSessions(5L, 7L)));
        assertEquals(Arrays.asList(7L, 9L, 1L, 3L, 5L), ids(mapper.selectCompletedByMember(5L)));
        assertEquals(Collections.emptyList(), ids(mapper.selectCompletedByMember(99L)));
    }

    @Test
    void noQuerySortsWholeSnapshots() throws Exception {
        String xml = new String(new ClassPathResource(XML).getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        Matcher select = Pattern.compile("<select id=\"(\\w+)\"[^>]*>(.*?)</select>", Pattern.DOTALL).matcher(xml);
        int sorted = 0;
        while (select.find()) {
            String sql = select.group(2);
            if (!sql.contains("sessionColumns") && !sql.contains("rowColumns")) continue;
            String outer = sql.substring(sql.lastIndexOf(')') + 1);
            int order = outer.indexOf("order by");
            if (order < 0) continue;
            sorted++;
            for (String key : outer.substring(order + "order by".length()).trim().split(",")) {
                assertTrue(key.trim().startsWith("picked."), select.group(1) + " 带着整份快照排序,先只排编号再按编号取行");
            }
        }
        assertEquals(4, sorted);
    }

    private static List<Long> ids(List<TopicRouteSession> runs) {
        return runs.stream().map(TopicRouteSession::getId).collect(Collectors.toList());
    }

    /** 1～10 是 5 号会员的,11、12 是别人的;单号走完了,3 和 8 是默认实例。 */
    private static TopicRouteSessionMapper mapper() throws Exception {
        org.h2.jdbcx.JdbcDataSource source = new org.h2.jdbcx.JdbcDataSource();
        source.setURL("jdbc:h2:mem:big_snapshot_" + System.nanoTime() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        JdbcTemplate jdbc = new JdbcTemplate(source);
        jdbc.execute("create table topic_route_session(id bigint primary key,activity_id bigint,topic_id bigint,member_id bigint,play_instance_id varchar(64),"
                + "config_version int,config_snapshot_json clob,state_json clob,status int,current_node_id bigint,recommended_node_id bigint,seed bigint,"
                + "version int,completed_at timestamp,create_time timestamp,update_time timestamp)");
        for (int id = 1; id <= 12; id++) {
            jdbc.update("insert into topic_route_session(id,activity_id,topic_id,member_id,play_instance_id,config_version,config_snapshot_json,state_json,"
                            + "status,seed,version,completed_at) values(?,?,7,?,?,1,?,'{}',?,1,0,?)",
                    id, id % 3, id < 11 ? 5 : 6, id == 3 || id == 8 ? "default" : "p" + id, "{\"n\":" + id + "}", id % 2,
                    id % 2 == 0 ? null : java.sql.Timestamp.valueOf("2026-12-" + (10 + id * 7 % 5) + " 08:00:00"));
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource(XML));
        return new SqlSessionTemplate(factory.getObject()).getMapper(TopicRouteSessionMapper.class);
    }
}
