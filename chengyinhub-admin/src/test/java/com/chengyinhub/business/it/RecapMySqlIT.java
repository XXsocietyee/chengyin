package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.RecapSnapshot;
import com.chengyinhub.business.mapper.RecapMapper;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 回顾真迁移 + 真 MyBatis XML + 真 MySQL 8:迁移跑两遍证幂等;快照 upsert 覆盖聚合但保留玩家选的照片;
 * 删除位置记录只清足迹列;任务候选排除已有快照;站点序列按首次到达排序且不串别人的推进;日记分组只认正常成员。
 * 由 ci/backend-test.sh 的 MYBATIS_ITS 点名执行。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class RecapMySqlIT {
    private JdbcTemplate db;
    private RecapMapper mapper;
    private static final LocalDateTime W_START = LocalDateTime.of(2026, 12, 7, 0, 0);
    private static final LocalDateTime W_END = LocalDateTime.of(2026, 12, 14, 0, 0);

    @BeforeAll
    void schema() throws Exception {
        DriverManagerDataSource source = new DriverManagerDataSource(MybatisItDatabase.url("recap"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        String[] ddl = {
            "CREATE TABLE sys_config (config_id BIGINT PRIMARY KEY AUTO_INCREMENT, config_name VARCHAR(100), config_key VARCHAR(100),"
                + " config_value VARCHAR(500), config_type CHAR(1), create_by VARCHAR(64), create_time DATETIME, update_by VARCHAR(64),"
                + " update_time DATETIME, remark VARCHAR(500))",
            "CREATE TABLE sys_job (job_id BIGINT NOT NULL AUTO_INCREMENT, job_name VARCHAR(64) NOT NULL DEFAULT '', job_group VARCHAR(64) NOT NULL DEFAULT 'DEFAULT',"
                + " invoke_target VARCHAR(500) NOT NULL, cron_expression VARCHAR(255) DEFAULT '', misfire_policy VARCHAR(20) DEFAULT '3',"
                + " concurrent CHAR(1) DEFAULT '1', status CHAR(1) DEFAULT '0', create_by VARCHAR(64) DEFAULT '', create_time DATETIME,"
                + " update_by VARCHAR(64) DEFAULT '', update_time DATETIME, remark VARCHAR(500) DEFAULT '', PRIMARY KEY (job_id, job_name, job_group))",
            "CREATE TABLE cms_topic (id BIGINT PRIMARY KEY, name VARCHAR(255))",
            "CREATE TABLE cms_topic_node (id BIGINT PRIMARY KEY, name VARCHAR(255), longitude VARCHAR(255), latitude VARCHAR(255))",
            "CREATE TABLE topic_route_session (id BIGINT PRIMARY KEY, topic_id BIGINT NOT NULL, member_id BIGINT NOT NULL,"
                + " status TINYINT NOT NULL DEFAULT 0, completed_at DATETIME(3) NULL, create_time DATETIME(3) NOT NULL)",
            "CREATE TABLE topic_route_action (id BIGINT PRIMARY KEY AUTO_INCREMENT, session_id BIGINT NOT NULL, member_id BIGINT NOT NULL,"
                + " node_id BIGINT NOT NULL, create_time DATETIME(3) NOT NULL)",
            "CREATE TABLE roam_session (id BIGINT PRIMARY KEY AUTO_INCREMENT, member_id BIGINT NOT NULL, finished_at DATETIME NULL,"
                + " distance_m INT DEFAULT 0, status TINYINT DEFAULT 0)",
            "CREATE TABLE roam_fog_tile (id BIGINT PRIMARY KEY AUTO_INCREMENT, member_id BIGINT NOT NULL, geohash7 VARCHAR(12) NOT NULL,"
                + " revealed_at DATETIME NOT NULL)",
            "CREATE TABLE roam_poi (id BIGINT PRIMARY KEY, name VARCHAR(80))",
            "CREATE TABLE roam_poi_found (id BIGINT PRIMARY KEY AUTO_INCREMENT, member_id BIGINT NOT NULL, poi_id BIGINT NOT NULL, found_at DATETIME NOT NULL)",
            "CREATE TABLE club (id BIGINT PRIMARY KEY, member_id BIGINT, name VARCHAR(64))",
            "CREATE TABLE club_member (id BIGINT PRIMARY KEY AUTO_INCREMENT, club_id BIGINT NOT NULL, member_id BIGINT NOT NULL,"
                + " status TINYINT NOT NULL DEFAULT 1, join_time DATETIME NULL, del_flag INT NOT NULL DEFAULT 0)",
            "CREATE TABLE play_team (id BIGINT PRIMARY KEY, title VARCHAR(60), status TINYINT NOT NULL DEFAULT 0)",
            "CREATE TABLE play_team_member (id BIGINT PRIMARY KEY AUTO_INCREMENT, team_id BIGINT NOT NULL, member_id BIGINT NOT NULL, status TINYINT NOT NULL DEFAULT 1)",
            "CREATE TABLE ums_member (id BIGINT PRIMARY KEY, nickname VARCHAR(50), avatar VARCHAR(255), phone VARCHAR(11), del_flag TINYINT DEFAULT 0)"
        };
        for (String s : ddl) db.execute(s);
        new ResourceDatabasePopulator(new FileSystemResource("sql/migration_p6_roam_stamp.sql")).execute(source);
        for (int pass = 0; pass < 2; pass++) {
            new ResourceDatabasePopulator(new FileSystemResource("sql/migration_20261219_recap.sql")).execute(source);
        }
        assertEquals("false", db.queryForObject(
                "SELECT config_value FROM sys_config WHERE config_key = 'feature.flag.recapStories'", String.class));
        assertEquals(Integer.valueOf(1), db.queryForObject(
                "SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'recapSnapshotTask.run()' AND status = '1'", Integer.class));
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/RecapMapper.xml"));
        mapper = new SqlSessionTemplate(factory.getObject()).getMapper(RecapMapper.class);
    }

    @BeforeEach
    void clean() {
        for (String t : new String[] {"recap_snapshot", "recap_member_setting", "topic_route_session", "topic_route_action",
                "roam_session", "roam_fog_tile", "roam_poi_found", "roam_stamp", "club_member", "play_team_member"}) {
            db.update("DELETE FROM " + t);
        }
        db.update("REPLACE INTO cms_topic (id, name) VALUES (52, '外滩夜行')");
        db.update("REPLACE INTO cms_topic_node (id, name, longitude, latitude) VALUES (901, '外白渡桥', '121.49', '31.23'),"
                + " (902, '外滩源', '121.49', '31.231')");
    }

    private RecapSnapshot snap(String kind, String key, String payload, String trace) {
        RecapSnapshot s = new RecapSnapshot();
        s.setMemberId(9L);
        s.setKind(kind);
        s.setPeriodKey(key);
        s.setTimeZone("Asia/Shanghai");
        s.setPeriodStartUtc(LocalDateTime.of(2026, 12, 6, 16, 0));
        s.setPeriodEndUtc(LocalDateTime.of(2026, 12, 13, 16, 0));
        s.setSchemaVersion(1);
        s.setPayloadJson(payload);
        s.setTraceJson(trace);
        s.setComputedAtUtc(LocalDateTime.of(2026, 12, 14, 0, 0));
        return s;
    }

    @Test
    void upsertKeepsPhotoChoiceAndPurgeClearsOnlyTraces() {
        mapper.upsertSnapshot(snap("WEEK", "2026-W50", "{\"stations\":1}", "{\"stations\":[]}"));
        assertEquals(1, mapper.updatePhotoChoice(9L, "2026-W50", "[3301]"));
        mapper.upsertSnapshot(snap("WEEK", "2026-W50", "{\"stations\":2}", "{\"stations\":[]}"));
        RecapSnapshot s = mapper.selectSnapshot(9L, "WEEK", "2026-W50");
        assertTrue(s.getPayloadJson().contains("2"), "重算覆盖聚合");
        assertEquals("[3301]", s.getPhotoChoiceJson().replace(" ", ""), "重算不覆盖玩家选的照片");
        assertEquals(Integer.valueOf(1), db.queryForObject("SELECT COUNT(*) FROM recap_snapshot", Integer.class));

        assertEquals(1, mapper.purgeTraces(9L));
        assertNull(mapper.selectSnapshot(9L, "WEEK", "2026-W50").getTraceJson());
        assertEquals(0, mapper.purgeTraces(9L), "重复删除是空操作");
        mapper.upsertPurgedAt(9L, LocalDateTime.of(2026, 12, 18, 12, 0));
        mapper.upsertPurgedAt(9L, LocalDateTime.of(2026, 12, 19, 12, 0));
        assertEquals(LocalDateTime.of(2026, 12, 19, 12, 0), mapper.selectPurgedAt(9L));
    }

    @Test
    void sessionStationsAreOrderedByFirstArrivalAndOwnerScoped() {
        db.update("INSERT INTO topic_route_session (id,topic_id,member_id,status,completed_at,create_time) VALUES (7001,52,9,1,'2026-12-08 20:00:00','2026-12-08 18:00:00')");
        db.update("INSERT INTO topic_route_action (session_id,member_id,node_id,create_time) VALUES"
                + " (7001,9,902,'2026-12-08 18:30:00'), (7001,9,901,'2026-12-08 18:10:00'), (7001,9,902,'2026-12-08 19:00:00'),"
                + " (7001,77,901,'2026-12-08 18:00:00')");
        List<Map<String, Object>> rows = mapper.selectSessionStations(9L, List.of(7001L));
        assertEquals(2, rows.size(), "同一站多次推进只算一次,别人的行不进来");
        assertEquals(902L, ((Number) rows.get(0).get("nodeId")).longValue(), "按首次推进(动作 id)排序");
        assertEquals("外滩源", rows.get(0).get("name"));
        Map<String, Object> session = mapper.selectRouteSession(7001L);
        assertEquals("外滩夜行", session.get("topicTitle"));
        assertEquals(1, mapper.selectCompletedSessions(9L, W_START, W_END).size());
    }

    @Test
    void jobCandidatesSkipExistingSnapshots() {
        db.update("INSERT INTO topic_route_session (id,topic_id,member_id,status,completed_at,create_time) VALUES"
                + " (7001,52,9,1,'2026-12-08 20:00:00','2026-12-08 18:00:00'), (7002,52,10,1,'2026-12-09 20:00:00','2026-12-09 18:00:00'),"
                + " (7003,52,11,0,NULL,'2026-12-09 18:00:00')");
        mapper.upsertSnapshot(snap("GAME", "route:7001", "{}", null));
        assertEquals(List.of(7002L), mapper.selectSessionsWithoutRecap(LocalDateTime.of(2026, 12, 1, 0, 0), 10));

        db.update("INSERT INTO roam_session (member_id, finished_at, distance_m, status) VALUES (12, '2026-12-10 08:00:00', 1500, 1)");
        db.update("INSERT INTO roam_stamp (member_id, pic_url, kind, check_state, del_flag, create_time) VALUES (13, 'x', 0, 1, 0, '2026-12-11 09:00:00')");
        mapper.upsertSnapshot(snap("WEEK", "2026-W50", "{}", null));
        assertEquals(List.of(10L, 12L, 13L), mapper.selectActiveMembersWithoutSnapshot("WEEK", "2026-W50", W_START, W_END, 10),
                "9 已有快照;11 没完成不算活动");
        assertEquals(Long.valueOf(1500), mapper.sumRoamDistance(12L, W_START, W_END));
        assertEquals(1, mapper.countRoamStamps(13L, W_START, W_END));
        assertEquals(1, mapper.selectApprovedPhotos(13L, W_START, W_END, 9).size());
        assertEquals(1, mapper.selectActivityTimes(13L, W_START, W_END, 100).size());
    }

    @Test
    void crewGroupsRequireActiveMembership() {
        db.update("REPLACE INTO club (id, member_id, name) VALUES (12, 1, '外滩夜行俱乐部')");
        db.update("INSERT INTO club_member (club_id, member_id, status, del_flag) VALUES (12, 9, 1, 0), (12, 10, 1, 0), (12, 11, 0, 0), (12, 12, 1, 2)");
        Map<String, Object> club = mapper.selectClubForMember(12L, 9L);
        assertEquals(2, ((Number) club.get("memberCount")).intValue(), "待审批与已删除不算");
        assertNull(mapper.selectClubForMember(12L, 11L), "待审批的人看不到日记");
        assertEquals(List.of(9L, 10L), mapper.selectClubMemberIds(12L, 50));

        db.update("REPLACE INTO play_team (id, title, status) VALUES (5, '周末小队', 2), (6, '已解散', 4)");
        db.update("INSERT INTO play_team_member (team_id, member_id, status) VALUES (5, 9, 1), (5, 10, 2), (6, 9, 1)");
        assertEquals(1, ((Number) mapper.selectTeamForMember(5L, 9L).get("memberCount")).intValue());
        assertNull(mapper.selectTeamForMember(6L, 9L), "解散的队不再有日记");
        db.update("REPLACE INTO ums_member (id, nickname, avatar, phone, del_flag) VALUES (10, '阿哲', 'a.png', '13800000000', 0)");
        Map<String, Object> card = mapper.selectMemberCards(List.of(10L)).get(0);
        assertEquals("阿哲", card.get("nickname"));
        assertNull(card.get("phone"));
    }
}
