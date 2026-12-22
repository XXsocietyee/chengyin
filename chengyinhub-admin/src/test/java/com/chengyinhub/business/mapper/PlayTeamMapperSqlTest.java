package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.PlayTeam;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.Collections;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlayTeamMapperSqlTest {

    private static final String XML = "mapper/business/PlayTeamMapper.xml";
    private static final String NS = "com.chengyinhub.business.mapper.PlayTeamMapper.";

    @Test
    void reserveSlotIsOneConditionalUpdateInsteadOfReadThenWrite() throws Exception {
        String sql = sql("reserveSlot", Collections.singletonMap("teamId", 1L));
        assertTrue(sql.contains("joined_count = joined_count + 1"), sql);
        assertTrue(sql.contains("joined_count < max_members"), sql);
        assertTrue(sql.contains("status = 0"), sql);
        // 满员边界由 PlayTeamMybatisIntegrationTest 在真实 MySQL 上验证。
    }

    @Test
    void expirationIsPerTeamConditionalAndContainsNoRefundWrite() throws Exception {
        java.util.Map<String, Object> p = new java.util.HashMap<>();
        p.put("teamId", 1L);
        p.put("now", new Date());
        String sql = sql("endExpiredTeam", p);
        assertTrue(sql.contains("where t.id = ?"), sql);
        assertTrue(sql.contains("t.status in (0, 1)"), sql);
        assertTrue(sql.contains("t.expire_time <= ?"), sql);
        assertFalse(sql.contains("refund"), sql);
        assertFalse(sql.contains("cms_registration"), sql);
    }

    @Test
    void gameModuleTeamExpiresAfterActivityInsteadOfAtInviteDeadline() throws Exception {
        java.util.Map<String, Object> p = new java.util.HashMap<>();
        p.put("teamId", 1L);
        p.put("now", new Date());

        assertGameLifecycleDeadline(sql("selectExpiredTeamIds", p));
        assertGameLifecycleDeadline(sql("endExpiredTeam", p));
    }

    // 队伍页一期:「我的队伍」一次左连接带出路线与队长昵称;只连本人在队的队伍,场次 / 主题 / 队长缺失时行照常返回
    @Test
    void myTeamCardsLeftJoinRouteAndLeaderInOneQueryForOwnMembershipOnly() throws Exception {
        String sql = sql("selectMyTeamCards", Collections.singletonMap("memberId", 7L));
        assertTrue(sql.contains("join play_team_member m on m.team_id = t.id and m.member_id = ? and m.status = 1"), sql);
        assertTrue(sql.contains("left join cms_activity activity on t.owner_type = 2 and activity.id = t.owner_id"), sql);
        assertTrue(sql.contains("left join cms_topic topic on topic.id = activity.topic_id"), sql);
        assertTrue(sql.contains("left join ums_member leader on leader.id = t.leader_member_id"), sql);
        assertTrue(sql.contains("topic.name as topic_name"), sql);
        assertTrue(sql.contains("leader.nickname as leader_name"), sql);
        assertFalse(sql.matches(".*(?:phone|mobile|real_name|id_card|openid).*"), sql);
        assertTrue(sql.contains("order by t.status asc, t.create_time desc"), sql);
    }

    @Test
    void livingActiveMemberIdsExcludeDeregisteredAccountsInOneQuery() throws Exception {
        String sql = sql("selectLivingActiveMemberIds", Collections.singletonMap("teamId", 1L));
        assertTrue(sql.contains("join ums_member u on u.id = m.member_id and u.del_flag = 0"), sql);
        assertFalse(sql.contains("left join"), sql);
        assertTrue(sql.contains("m.team_id = ? and m.status = 1"), sql);
        // 其他调用方的名单口径不变。
        assertFalse(sql("selectActiveMembers", Collections.singletonMap("teamId", 1L)).contains("del_flag"));
    }

    @Test
    void memberRosterSelectsNicknameAndAvatarButNoPrivateProfileFields() throws Exception {
        String sql = sql("selectActiveMembers", Collections.singletonMap("teamId", 1L));
        assertTrue(sql.contains("u.nickname as member_name"), sql);
        assertTrue(sql.contains("u.avatar as member_avatar"), sql);
        assertFalse(sql.contains("u.name"), sql);
        assertFalse(sql.matches(".*(?:phone|mobile|real_name|id_card|latitude|longitude).*"), sql);
    }

    @Test
    void invitationCodeIsPersistedAndResolvedWithoutEnumerableId() throws Exception {
        String insert = sql("insertPlayTeam", new PlayTeam());
        String select = sql("selectPlayTeamByInviteCode", Collections.singletonMap("inviteCode", "safe"));

        assertTrue(insert.contains("invite_code"), insert);
        assertTrue(select.contains("where invite_code = ?"), select);
        assertFalse(select.contains("where id ="), select);
    }

    @Test
    void paidSeatCountReadsPaidActivityRegistrationInsteadOfTrustingTheSeatRow() throws Exception {
        String sql = sql("countPaidActiveMembers", Collections.singletonMap("teamId", 1L));

        // 票款身份:必须是本场次(owner_type=2)已支付且报名有效的报名,不能拿 self-play 通行证冒充。
        assertTrue(sql.contains("r.owner_type = 2"), sql);
        assertTrue(sql.contains("r.owner_id = t.owner_id"), sql);
        assertTrue(sql.contains("r.payment_status = 2"), sql);
        assertTrue(sql.contains("r.registration_status = 2"), sql);
        assertTrue(sql.contains("count(distinct m.member_id)"), sql);
        assertTrue(sql.contains("m.status = 1"), sql);
        // 只读:席位投影不得写订单、退款或权益。
        assertFalse(sql.matches(".*(?:insert|update|delete|refund|settlement).*"), sql);
    }

    @Test
    void pendingApplicationsAreCountedSeparatelyAndNeverOccupyASeat() throws Exception {
        java.util.Map<String, Object> p = new java.util.HashMap<>();
        p.put("teamId", 1L);
        p.put("now", new Date());
        String sql = sql("countOpenApplications", p);

        assertTrue(sql.contains("m.status = 0"), sql);
        assertTrue(sql.contains("m.apply_expire_time > ?"), sql);
        // 预留只是待审申请,不碰 play_team 的名额计数。
        assertFalse(sql.contains("joined_count"), sql);
        assertFalse(sql.contains("play_team "), sql);
    }

    private void assertGameLifecycleDeadline(String sql) {
        assertTrue(sql.contains("left join cms_activity activity"), sql);
        assertTrue(sql.contains("left join cms_topic topic"), sql);
        assertTrue(sql.contains("left join game_session game on t.owner_type = 2 and game.activity_id = t.owner_id"), sql);
        assertTrue(sql.contains("game.id is null and topic.game_module_config_json is null"), sql);
        assertTrue(sql.contains("activity.end_date <= ?"), sql);
    }

    private String sql(String statement, Object parameter) throws Exception {
        Configuration configuration = new Configuration();
        try (InputStream in = Resources.getResourceAsStream(XML)) {
            new XMLMapperBuilder(in, configuration, XML, configuration.getSqlFragments()).parse();
        }
        return configuration.getMappedStatement(NS + statement).getBoundSql(parameter).getSql()
                .replaceAll("\\s+", " ").trim().toLowerCase();
    }
}
