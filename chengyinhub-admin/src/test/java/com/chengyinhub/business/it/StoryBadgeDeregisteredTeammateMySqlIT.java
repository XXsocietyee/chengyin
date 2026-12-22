package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.service.impl.StoryGrantBadgeBridge;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * r17 发布演练复现:A 注销后,队伍成员行仍是有效成员;队友 B 再拿到剧情徽章时,不得给 A 写回 player_badge。
 * 真 DDL、真注销匿名化语句、真队伍名单查询、真徽章唯一键;只有主题名是 mock。
 */
class StoryBadgeDeregisteredTeammateMySqlIT {
    private static final String SUITE = "story_badge_deregistered";
    private static final long A = 4401L;
    private static final long B = 4402L;
    private static final long C = 4403L;
    /** 会员行已不存在的成员。 */
    private static final long MISSING = 4404L;
    private static final long ACTIVITY = 51L;
    private static final long TOPIC = 61L;

    private static DriverManagerDataSource ds;
    private static JdbcTemplate db;
    private static PlayTeamMapper teams;
    private static AccountDeregistrationMapper deregistration;
    private static StoryGrantBadgeBridge bridge;

    @BeforeAll
    static void schema() throws Exception {
        ds = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(ds);
        P0AcceptanceSchema.baseTables(db, "ums_member", "player_badge");
        P0AcceptanceSchema.migrations(ds, "migration_app_open_id.sql", "migration_20261217_member_hero_bg.sql",
                "migration_20260820_play_team_core.sql", "migration_20260822_play_team_invite_code.sql",
                "migration_20260915_play_team_public_apply.sql", "migration_20261112_dec_c_team_codes.sql");
        SqlSessionTemplate session = P0AcceptanceSchema.sql(ds, "PlayTeamMapper", "PlayerBadgeMapper",
                "AccountDeregistrationMapper");
        teams = session.getMapper(PlayTeamMapper.class);
        deregistration = session.getMapper(AccountDeregistrationMapper.class);
        CmsTopic topic = new CmsTopic();
        topic.setName("测试路线");
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectCmsTopicById(anyLong())).thenReturn(topic);
        bridge = new StoryGrantBadgeBridge(session.getMapper(PlayerBadgeMapper.class), topics);
        ReflectionTestUtils.setField(bridge, "teams", teams);
    }

    @AfterAll
    static void dropDatabase() {
        if (db != null) P0AcceptanceSchema.drop(db, SUITE);
    }

    @Test
    void teammatesNextStoryBadgeIsNotWrittenBackToTheDeregisteredAccount() {
        for (long id : new long[]{A, B, C}) {
            db.update("insert into ums_member(id, nickname, status, del_flag) values(?, ?, 1, 0)", id, "it" + id);
        }
        db.update("insert into play_team(id, owner_type, owner_id, leader_member_id, invite_code, max_members, joined_count, status, create_time)"
                + " values(1, 2, ?, ?, 'ITTEAM01', 6, 4, 2, now())", ACTIVITY, A);
        for (long id : new long[]{A, B, C, MISSING}) {
            db.update("insert into play_team_member(team_id, member_id, role, status, create_time) values(1, ?, ?, 1, now())",
                    id, id == A ? 1 : 0);
        }

        bridge.deliverBeforeWrite(B, ACTIVITY, TOPIC, grant("first_badge"), null);
        assertEquals(Arrays.asList(A, B, C), owners("STORY_first_badge"), "注销前 A 是正常队友,照发");

        db.update("delete from player_badge where member_id = ?", A);
        assertEquals(1, deregistration.anonymizeMember(A));
        List<Long> roster = teams.selectActiveMembers(1L).stream().map(PlayTeamMember::getMemberId).collect(Collectors.toList());
        assertTrue(roster.containsAll(Arrays.asList(A, B, C, MISSING)), "注销不动成员行,其他调用方的名单口径不变");

        String saved = bridge.deliverBeforeWrite(B, ACTIVITY, TOPIC, grant("second_badge"), null);
        assertEquals(Arrays.asList(B, C), owners("STORY_second_badge"));
        assertEquals(0, db.queryForObject("select count(*) from player_badge where member_id in (?, ?)", Integer.class, A, MISSING));
        assertTrue(saved.contains("\"saved\":true"), saved);
        assertSame(saved, bridge.deliverBeforeWrite(B, ACTIVITY, TOPIC, saved, null), "已标 saved,不再重试");
    }

    private static String grant(String code) {
        return "{\"status\":\"RUNNING\",\"storyGrants\":{\"BADGE:11:" + code + "\":{\"kind\":\"BADGE\",\"code\":\"" + code
                + "\",\"node\":\"11\"}}}";
    }

    private static List<Long> owners(String code) {
        return db.queryForList("select member_id from player_badge where badge_code = ? order by member_id", Long.class, code);
    }
}
