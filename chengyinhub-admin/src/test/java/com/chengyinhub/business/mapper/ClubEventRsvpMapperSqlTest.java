package com.chengyinhub.business.mapper;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** be-clubs:回复 / 分享链接 / 照片墙 SQL 的归属条件与公开过滤不能被改丢。 */
class ClubEventRsvpMapperSqlTest {
    private static final String XML = "mapper/business/ClubEventRsvpMapper.xml";
    private static final String TOPIC_XML = "mapper/business/CmsTopicMapper.xml";
    private static final String NS = "com.chengyinhub.business.mapper.ClubEventRsvpMapper.";
    private Configuration configuration;

    @BeforeEach
    void parse() throws Exception {
        configuration = new Configuration();
        configuration.getTypeAliasRegistry().registerAlias("CmsTopic", com.chengyinhub.business.domain.CmsTopic.class);
        // countVisibleActivity 复用 CmsTopicMapper.clubMemberOnlyGate,必须先加载它。
        for (String resource : new String[]{TOPIC_XML, XML}) {
            try (InputStream input = Resources.getResourceAsStream(resource)) {
                new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
            }
        }
    }

    private String sql(String id, Map<String, Object> params) {
        return configuration.getMappedStatement(NS + id).getBoundSql(params)
                .getSql().replaceAll("\\s+", " ").trim().toLowerCase();
    }

    private static Map<String, Object> params() {
        Map<String, Object> p = new HashMap<>();
        p.put("id", 1L);
        p.put("activityId", 2L);
        p.put("memberId", 3L);
        p.put("actorId", 4L);
        p.put("token", "t");
        p.put("now", new java.util.Date());
        p.put("limit", 8);
        p.put("beforeId", null);
        p.put("response", "GOING");
        return p;
    }

    @Test
    void ownerWritesCarryTheOwnerInTheWhereClause() {
        assertTrue(sql("deleteOwnPhoto", params()).contains("where id = ? and member_id = ?"));
        assertTrue(sql("rotateShareLink", params()).contains("where id = ? and created_by_member_id = ?"));
        assertTrue(sql("hidePhoto", params()).contains("where id = ? and activity_id = ? and state = 'visible'"));
    }

    @Test
    void wallOnlyServesVisiblePhotosWhoseMediaIsApproved() {
        String wall = sql("selectWall", params());
        assertTrue(wall.contains("a.review_state = 'approved'"), wall);
        assertTrue(wall.contains("p.state = 'visible'"), wall);
        assertTrue(sql("countWall", params()).contains("a.review_state = 'approved'"));
    }

    @Test
    void memberUpsertOnlyBumpsVersionWhenTheAnswerChanges() {
        String upsert = configuration.getMappedStatement(NS + "upsertMemberRsvp").getBoundSql(
                new com.chengyinhub.business.domain.clubloop.ClubEventRsvp()).getSql()
                .replaceAll("\\s+", " ").toLowerCase();
        assertTrue(upsert.contains("on duplicate key update"), upsert);
        assertTrue(upsert.contains("version = if(response = values(response), version, version + 1)"), upsert);
        assertTrue(upsert.trim().endsWith("response = values(response)"), "response 必须最后赋值,前面的比较才读到旧值");
    }

    @Test
    void visibilityReusesTheClubMemberOnlyTopicGate() {
        Map<String, Object> p = params();
        p.put("viewerMemberId", null);
        String sql = sql("countVisibleActivity", p);
        assertTrue(sql.contains("cms_topic.status = 1 and cms_topic.user_status = 1"), sql);
        assertTrue(sql.contains("club_member_only"), sql);
    }

    @Test
    void facesAreLoggedInGoingMembersOnly() {
        String faces = sql("selectGoingFaces", params());
        assertTrue(faces.contains("r.response = 'going' and r.member_id is not null"), faces);
        assertTrue(faces.endsWith("limit ?"), faces);
    }
}
