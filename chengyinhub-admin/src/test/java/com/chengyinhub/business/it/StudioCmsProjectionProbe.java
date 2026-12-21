package com.chengyinhub.business.it;

import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.support.CanonicalDigest;
import com.chengyinhub.business.service.support.StudioCmsProjectionService;
import com.chengyinhub.business.service.support.StudioCmsProjectionService.Projection;
import com.chengyinhub.business.service.support.StudioProjectionGuard;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.*;

/** Isolated CMS component probe only. No review, listing, publication or gameplay acceptance. */
final class StudioCmsProjectionProbe {
    private StudioCmsProjectionProbe() {}

    static void verify(ApplicationContext application, long owner, byte[] bytes) throws IOException {
        var db = application.getBean(JdbcTemplate.class);
        var projections = application.getBean(StudioCmsProjectionService.class);
        var guard = application.getBean(StudioProjectionGuard.class);
        var topics = application.getBean(ICmsTopicService.class);
        var activities = application.getBean(ICmsActivityService.class);
        var transaction = new TransactionTemplate(application.getBean(PlatformTransactionManager.class));
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);

        var submission = UUID.randomUUID();
        String id = submission.toString();
        String document = new String(bytes, StandardCharsets.UTF_8);
        String digest = CanonicalDigest.sha256Hex(document);
        JsonNode story = new ObjectMapper().readTree(bytes).path("story");
        assertTrue(owner > 0);
        assertEquals(14, story.path("scenes").size());

        Projection created = transaction.execute(status -> {
            try {
                String schema = db.queryForObject("select database()", String.class);
                assertNotNull(schema);
                assertTrue(schema.matches("cy_e2e_w1_http_[0-9_]+"));
                assertEquals(System.getenv("CHENGYIN_HTTP_E2E_DATABASE"), schema);
                // The component receives an approved input. Reviewer 0 is a non-account
                // sentinel in this uncommitted row, never an authenticated reviewer identity.
                assertEquals(1, db.update("""
                        insert into studio_submission
                            (submission_id,owner_id,vault_id,project_id,version,document,digest,status,
                             feedback,submit_request_id,submitted_at,updated_at,reviewer_id,reviewed_at)
                        values (?,?,?,?,1,?,?,'APPROVED','ROLLBACK ONLY - CMS COMPONENT FIXTURE',
                                ?,current_timestamp(3),current_timestamp(3),0,current_timestamp(3))
                        """, id, owner, UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                        document, digest, UUID.randomUUID().toString()));

                var catalog = application.getBean(com.chengyinhub.business.mapper.StudioSiteBindingMapper.class);
                // A local-to-this-transaction catalog row exercises MySQL name, tag and cursor semantics.
                String name = "目录校验%_" + id;
                assertEquals(1, db.update("""
                        insert into roam_poi(name,type,status,city_code,address,lat,lng,radius_m,tags)
                        values (?,1,1,'SH','仅作索引核对',31.2304,121.4737,80,'["roam:seed:v1:check"]')
                        """, name));
                var matches = catalog.search("SH", "%_" + id, null, 21);
                assertEquals(1, matches.size());
                assertEquals(name, matches.getFirst().getName());
                var place = matches.getFirst().getPoiId();
                assertTrue(place > 0 && catalog.search("SH", "%_" + id, place, 21).isEmpty());
                assertTrue(catalog.search("BJ", "%_" + id, null, 21).isEmpty());

                Projection result = projections.ensure(owner, submission, digest);
                assertTrue(result.topicId() > 0);
                assertNotNull(result.activityId());
                assertTrue(result.activityId() > 0);
                assertEquals(result, projections.ensure(owner, submission, digest));
                assertEquals(result, projections.read(owner, submission, digest));
                long chapter = verifyRows(db, owner, id, digest, story, result);
                assertFalse(status.isRollbackOnly(), "CMS creation marked the transaction for rollback");

                assertTrue(guard.blocksPlay(result.topicId(), null, null));
                assertTrue(guard.blocksPlay(null, result.activityId(), null));
                assertTrue(guard.blocksPlay(null, null, result.nodeIds().get(0)));
                assertEquals(403, assertThrows(ServiceException.class, () -> guard.rejectChapter(chapter)).getCode());
                assertEquals(403, assertThrows(ServiceException.class, () ->
                        activities.updatePublishStatusIfExpected(result.activityId(), owner, 0L, 1L)).getCode());
                assertEquals(403, assertThrows(ServiceException.class, () ->
                        topics.casUserStatus(result.topicId(), 0, 1)).getCode());
                assertEquals(403, assertThrows(ServiceException.class, () ->
                        topics.publishDraft(result.topicId(), owner)).getCode());
                assertEquals(404, assertThrows(ServiceException.class, () ->
                        projections.read(owner, submission, CanonicalDigest.sha256Hex(document + " "))).getCode());
                return result;
            } finally {
                status.setRollbackOnly();
            }
        });

        assertNotNull(created);
        assertEquals(0, count(db, "select count(*) from roam_poi where name=?", "目录校验%_" + id));
        assertEquals(0, count(db, "select count(*) from studio_submission where submission_id=?", id));
        assertEquals(0, count(db, "select count(*) from studio_cms_projection where submission_id=?", id));
        assertEquals(0, count(db, "select count(*) from studio_cms_projection_node where submission_id=?", id));
        assertEquals(0, count(db, "select count(*) from cms_topic where id=?", created.topicId()));
        assertEquals(0, count(db, "select count(*) from cms_activity where id=?", created.activityId()));
        assertEquals(0, count(db, "select count(*) from cms_topic_chapter where topic_id=?", created.topicId()));
        assertEquals(0, count(db, "select count(*) from cms_topic_node where topic_id=?", created.topicId()));
        assertEquals(0, count(db, "select count(*) from product_role where topic_id=?", created.topicId()));
    }

    private static long verifyRows(JdbcTemplate db, long owner, String id, String digest,
                                   JsonNode story, Projection created) {
        long topic = created.topicId();
        long activity = created.activityId();
        String title = story.path("title").asText();
        var scenes = story.path("scenes");
        assertEquals(1, count(db, "select count(*) from cms_topic where member_id=?", owner));
        assertEquals(1, count(db, """
                select count(*) from cms_topic where id=? and name=? and member_id=? and club_id is null
                and is_draft=1 and status=0 and user_status=0 and product_type=2 and self_play=0
                and open_club_pool=0 and merchant_status=0 and location_count=? and description is null
                """, topic, title, owner, scenes.size()));
        assertEquals(1, count(db, """
                select count(*) from product_role where topic_id=? and slot='CONTENT'
                and status=1 and entity_type='MEMBER' and entity_id=?
                """, topic, owner));
        assertEquals(1, count(db, "select count(*) from cms_activity where topic_id=?", topic));
        assertEquals(1, count(db, """
                select count(*) from cms_activity where id=? and topic_id=? and member_id=? and name=?
                and club_id is null and status=0 and publish_status=0 and description is null
                """, activity, topic, owner, title));
        assertEquals(0, count(db, """
                select count(*) from oms_ticket where (owner_type=1 and owner_id=?)
                or (owner_type=2 and owner_id=?)
                """, topic, activity));
        assertEquals(0, count(db, "select count(*) from marketing_product_item where topic_id=?", topic));
        Long chapter = db.queryForObject("select id from cms_topic_chapter where topic_id=?", Long.class, topic);
        assertNotNull(chapter);
        assertEquals(1, count(db, """
                select count(*) from studio_cms_projection where submission_id=? and owner_id=? and digest=?
                and topic_id=? and activity_id=? and chapter_id=? and scene_count=?
                """, id, owner, digest, topic, activity, chapter, scenes.size()));
        assertEquals(scenes.size(), created.nodeIds().size());
        assertEquals(scenes.size(), count(db, "select count(*) from cms_topic_node where topic_id=?", topic));
        var nodes = db.query("""
                select n.id, n.name, n.sort_id, m.scene_id from cms_topic_node n
                join studio_cms_projection_node m on m.node_id=n.id and m.scene_no=n.sort_id
                where n.topic_id=? and n.chapter_id=? and m.submission_id=?
                and n.description is null and n.hook_text is null and n.fragment_text is null
                and n.address is null and n.latitude is null and n.longitude is null
                order by n.sort_id
                """, (row, index) -> {
                    assertEquals(index + 1, row.getInt("sort_id"));
                    assertEquals("第" + (index + 1) + "场", row.getString("name"));
                    assertEquals(scenes.get(index).path("id").asText(), row.getString("scene_id"));
                    return row.getLong("id");
                }, topic, chapter, id);
        assertEquals(created.nodeIds(), nodes);
        return chapter;
    }

    private static int count(JdbcTemplate db, String sql, Object... args) {
        return db.queryForObject(sql, Integer.class, args);
    }
}
