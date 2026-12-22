package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ClubLeadCheckin;
import com.chengyinhub.business.domain.ClubLeadState;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 到场签到新增 SQL 的口径守卫(BoundSql,不连库;范式同 {@link ConsoleReadonlySqlTest})。
 * 少一个条件就是错口径:资格必须 owner_type=2 配对、计数必须认到场更正、换发团码不得落到已结算场次、
 * 签到写入不得带坐标列。
 */
class ClubMeetupCheckinSqlTest {
    private static final String CLUB_LEAD = "mapper/business/ClubLeadMapper.xml";

    private String sql(String statementId, Object param) throws Exception {
        Configuration cfg = new Configuration();
        cfg.getTypeAliasRegistry().registerAlias("ClubLeadState", ClubLeadState.class);
        cfg.getTypeAliasRegistry().registerAlias("ClubLeadCheckin", ClubLeadCheckin.class);
        try (InputStream in = Resources.getResourceAsStream(CLUB_LEAD)) {
            new XMLMapperBuilder(in, cfg, CLUB_LEAD, cfg.getSqlFragments()).parse();
        }
        return cfg.getMappedStatement("com.chengyinhub.business.mapper.ClubLeadMapper." + statementId)
                .getBoundSql(param).getSql().replaceAll("\\s+", " ").toLowerCase();
    }

    private static Map<String, Object> params(Object... kv) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(String.valueOf(kv[i]), kv[i + 1]);
        return m;
    }

    @Test
    void insertRecordsMethodAndDistanceButNoCoordinates() throws Exception {
        String s = sql("insertMeetupCheckin", new ClubLeadCheckin());
        assertTrue(s.contains("insert into club_lead_checkin"), s);
        assertTrue(s.contains("method") && s.contains("distance_m"), s);
        assertFalse(s.contains("lat") || s.contains("lng") || s.contains("longitude"), "不得存成员坐标: " + s);
    }

    @Test
    void eligibilityPairsOwnerTypeAndRequiresPaidSuccessfulRegistration() throws Exception {
        String s = sql("countPaidRegistration", params("activityId", 1L, "memberId", 2L));
        assertTrue(s.contains("owner_type = 2") && s.contains("owner_id = ?") && s.contains("member_id = ?"), s);
        assertTrue(s.contains("payment_status = 2") && s.contains("registration_status = 2"), s);
    }

    @Test
    void countsRespectLatestAttendanceCorrectionAndClubEventsOnly() throws Exception {
        for (String id : new String[]{"countEffectiveCheckins", "selectMemberStamps", "countOtherEffectiveCheckins", "selectMeetupRoster"}) {
            String s = sql(id, params("memberId", 2L, "activityId", 1L, "excludeMemberId", 3L, "limit", 50));
            assertTrue(s.contains("club_event_attendance_correction"), id + " 缺到场更正: " + s);
            assertTrue(s.contains("max(corr2.id)"), id + " 必须取最新一条更正: " + s);
        }
        String count = sql("countEffectiveCheckins", params("memberId", 2L));
        assertTrue(count.contains("a.club_id is not null") && count.contains("a.del_flag = 0"), count);
    }

    @Test
    void ledEventsUseTheSingleLeaderRuleAndExcludeTheLeadersOwnCheckin() throws Exception {
        String s = sql("countLedEvents", params("memberId", 2L, "minCheckins", 3));
        assertTrue(s.contains("coalesce(cls.leader_member_id"), "已落 state 的领队优先: " + s);
        assertTrue(s.contains("r.role_code = 'event_lead'") && s.contains("r.scope_id = a.id"), "EVENT_LEAD 委派: " + s);
        assertTrue(s.contains("c.member_id, a.member_id"), "回落俱乐部 owner、活动创建者: " + s);
        assertTrue(s.contains("ck.member_id <> ?"), "领队本人签到不算人数: " + s);
        assertTrue(s.contains("a.cancel_time is null") && s.contains("a.del_flag = 0"), s);
    }

    @Test
    void ledEventsStartFromTheMembersOwnCandidateEventsNotTheWholeCheckinTable() throws Exception {
        String s = sql("countLedEvents", params("memberId", 2L, "minCheckins", 3));
        assertTrue(s.contains("s.leader_member_id = ?") && s.contains("r0.target_member_id = ?")
                && s.contains("c0.member_id = ?") && s.contains("a1.member_id = ?"), "四个领队来源各自按本人过滤: " + s);
        assertFalse(s.contains("group by"), "不得再对 club_lead_checkin 整表分组: " + s);
        assertTrue(s.contains("ck.activity_id = a.id"), "只按场次逐场计数: " + s);
    }

    @Test
    void codeRotationOnlyTouchesOneOpenRun() throws Exception {
        String s = sql("updateCheckinCode", params("activityId", 1L, "hash", "h", "expiresAt", null));
        assertTrue(s.contains("where activity_id = ?") && s.contains("status in (1, 2)"), s);
    }
}
