package com.chengyinhub.business.service;

import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.CommunityPostServiceImpl;
import com.chengyinhub.business.service.support.CommunityPostLifecyclePolicy;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;

/**
 * 广场每分钟维护轮次：真实 mapper XML + 仓库里的真实 DDL + 默认 JDBC 参数(不带 tinyInt1isBit) + 真实事务。
 * 任何一行失败都不得让整轮(通知、搜索、处置、删除编排)一起回滚。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CommunityMaintenanceRoundMySqlIT {
    private static final long DAY = 24L * 3600_000L;
    private static final List<String> TABLES = List.of("community_guideline_version", "community_guideline_ack",
            "community_post", "community_post_media", "community_post_topic", "community_post_enforcement",
            "community_post_outbox", "community_notification", "community_notification_preference",
            "community_notification_actor", "community_member_mute", "community_search_document", "community_erasure_job");
    private JdbcTemplate jdbc;
    /** 默认答 false = 当前库还没有删除队列表。排队本身由 AccountMediaErasureMySqlIT 用真表验证。 */
    private final AccountMediaErasureService mediaErasure = mock(AccountMediaErasureService.class);
    private CommunityPostServiceImpl service;
    private String database;

    @BeforeAll
    void setup() throws Exception {
        assertTrue(List.of("127.0.0.1", "localhost").contains(MybatisItDatabase.host()));
        String suite = "cmround_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        DriverManagerDataSource source = new DriverManagerDataSource(MybatisItDatabase.url(suite),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        database = MybatisItDatabase.databaseName(suite);
        jdbc = new JdbcTemplate(source);
        assertEquals(database, jdbc.queryForObject("SELECT DATABASE()", String.class));
        String platform = Files.readString(Path.of("sql/migration_community_post_platform_20260909.sql"));
        for (String table : TABLES) {
            int start = platform.indexOf("CREATE TABLE IF NOT EXISTS " + table + " (");
            assertTrue(start >= 0, "missing canonical CREATE TABLE: " + table);
            jdbc.execute(platform.substring(start, platform.indexOf(";\n", start)));
        }
        jdbc.execute("CREATE TABLE ums_member(id BIGINT PRIMARY KEY) ENGINE=InnoDB");
        jdbc.execute("CREATE TABLE im_block(member_id BIGINT,blocked_member_id BIGINT) ENGINE=InnoDB");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/CommunityPostMapper.xml"));
        CommunityPostMapper mapper = new SqlSessionTemplate(factory.getObject()).getMapper(CommunityPostMapper.class);
        DataSourceTransactionManager transactions = new DataSourceTransactionManager(source);
        CommunityPostServiceImpl target = new CommunityPostServiceImpl(mapper, new CommunityPostLifecyclePolicy(),
                null, null, null, null);
        target.setTransactionManager(transactions);
        ReflectionTestUtils.setField(target, "mediaErasure", mediaErasure);
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(true);
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        service = (CommunityPostServiceImpl) proxy.getProxy();
    }

    @BeforeEach
    void clear() {
        reset(mediaErasure);
        for (int i = TABLES.size() - 1; i >= 0; i--) jdbc.update("DELETE FROM " + TABLES.get(i));
        jdbc.update("DELETE FROM ums_member");
        jdbc.update("INSERT INTO community_guideline_version(id,version_code,title,summary,content_json,status,create_time,update_time)"
                + " VALUES(1,'it','it','it','{}','RETIRED',?,?)", ago(9), ago(9));
    }

    @AfterAll
    void cleanup() {
        if (jdbc != null && database != null) {
            assertTrue(database.matches("chengyin_mybatis_cmround_[a-z0-9_]+"));
            jdbc.execute("DROP DATABASE `" + database + "`");
        }
    }

    @Test
    void locationWithdrawalAndPostDeletionNoLongerStopTheRound() {
        post(1, "PUBLISHED");
        job(11, 1, "LOCATION_WITHDRAW", 0);
        post(2, "DELETED");
        job(12, 2, "POST_DELETE", 0);
        media(21, 2, ago(1));
        searchDocument(2);
        notification(2);
        post(3, "HIDDEN");
        penalty(31, 3, "HIDE_PENDING_REVIEW", "PUBLISHED");
        governanceEvent(41, 9);
        assertInstanceOf(Boolean.class, jdbc.queryForMap("SELECT legal_hold FROM community_erasure_job WHERE id=11")
                .get("legal_hold"), "默认 JDBC 参数下 TINYINT(1) 读出来是 Boolean，这正是线上轮次失败的形状");

        Map<String, Integer> result = service.runMaintenance(20);

        assertEquals(Integer.valueOf(0), result.get("failures"));
        assertEquals(Integer.valueOf(1), result.get("enforcements"));
        assertEquals(Integer.valueOf(1), result.get("erasures"));
        // 位置撤回：只更新搜索文档，编排完成
        assertEquals("DONE", state("community_erasure_job", 11));
        assertEquals("VISIBLE", jdbc.queryForObject(
                "SELECT visibility_state FROM community_search_document WHERE document_id=1", String.class));
        // 删帖：搜索与通知清掉；没有删除队列时到期文件原样保留，半小时后再看
        assertEquals("RETRY", state("community_erasure_job", 12));
        Map<String, Object> waiting = jdbc.queryForMap(
                "SELECT last_error_code,next_attempt_at FROM community_erasure_job WHERE id=12");
        assertEquals("MEDIA_QUEUE_MISSING", waiting.get("last_error_code"));
        assertEquals(Integer.valueOf(1), jdbc.queryForObject(
                "SELECT COUNT(*) FROM community_erasure_job WHERE id=12 AND next_attempt_at>?", Integer.class,
                new Date(System.currentTimeMillis() + 25 * 60_000L)));
        assertEquals(Integer.valueOf(1), jdbc.queryForObject("SELECT COUNT(*) FROM community_post_media "
                + "WHERE id=21 AND object_key='upload/it-21.jpg' AND retention_state='ORPHANED'", Integer.class));
        assertEquals(Integer.valueOf(0), count("community_search_document WHERE document_id=2"));
        assertEquals(Integer.valueOf(0), count("community_notification WHERE post_id=2"));
        // 处置到期：帖子恢复
        assertEquals("EXPIRED", status(31));
        assertEquals("PUBLISHED", lifecycle(3));
        // 通知照常送达
        assertEquals("DONE", state("community_post_outbox", 41));
        assertEquals(Integer.valueOf(1), count("community_notification WHERE recipient_member_id=9"));

        // 队列到位后：文件交出去，行才匿名化，编排完成
        when(mediaErasure.collectPostMedia(anyList())).thenReturn(true);
        jdbc.update("UPDATE community_erasure_job SET next_attempt_at=? WHERE id=12", ago(1));
        assertEquals(Integer.valueOf(1), service.runMaintenance(20).get("erasures"));
        assertEquals("DONE", state("community_erasure_job", 12));
        assertEquals(Integer.valueOf(1), count("community_post_media WHERE id=21 AND retention_state='DELETED'"
                + " AND object_key='deleted://21' AND owner_member_id=0"));
    }

    @Test
    void filesStillInsideTheirRetentionWaitForTheirOwnDate() {
        post(2, "DELETED");
        job(12, 2, "ACCOUNT_DEREGISTER", 0);
        media(21, 2, new Date(System.currentTimeMillis() + 5 * DAY));

        assertEquals(Integer.valueOf(0), service.runMaintenance(20).get("erasures"));

        assertEquals("RETRY", state("community_erasure_job", 12));
        assertEquals("MEDIA_RETENTION_WINDOW", jdbc.queryForObject(
                "SELECT last_error_code FROM community_erasure_job WHERE id=12", String.class));
        assertEquals(Integer.valueOf(1), jdbc.queryForObject(
                "SELECT COUNT(*) FROM community_erasure_job WHERE id=12 AND next_attempt_at>?", Integer.class,
                new Date(System.currentTimeMillis() + 4 * DAY)));
    }

    @Test
    void penaltyOnADeletedPostEndsWithoutStoppingTheRound() {
        post(4, "DELETED");
        penalty(34, 4, "DOWNRANK", null);
        governanceEvent(41, 9);

        Map<String, Integer> result = service.runMaintenance(20);

        assertEquals(Integer.valueOf(0), result.get("failures"));
        assertEquals("EXPIRED", status(34));
        assertEquals("DELETED", lifecycle(4));
        assertEquals("DONE", state("community_post_outbox", 41));
    }

    @Test
    void aFailingRowUndoesOnlyItsOwnWork() {
        post(3, "HIDDEN");
        penalty(33, 3, "HIDE_PENDING_REVIEW", "PUBLISHED");
        post(99, "HIDDEN");
        penalty(39, 99, "HIDE_PENDING_REVIEW", "PUBLISHED");
        job(11, 3, "LOCATION_WITHDRAW", 0);
        governanceEvent(41, 9);
        jdbc.execute("ALTER TABLE community_post ADD CONSTRAINT chk_it_poison "
                + "CHECK (client_request_id<>'it-post-99' OR lifecycle='HIDDEN')");
        try {
            Map<String, Integer> result = service.runMaintenance(20);

            assertEquals(Integer.valueOf(1), result.get("failures"));
            assertEquals(Integer.valueOf(1), result.get("enforcements"));
            // 坏行：处置先被置为 EXPIRED，恢复帖子时失败 ⇒ 两步一起撤销，下一轮还能再试
            assertEquals("ACTIVE", status(39));
            assertEquals("HIDDEN", lifecycle(99));
            // 其余行照常提交
            assertEquals("EXPIRED", status(33));
            assertEquals("PUBLISHED", lifecycle(3));
            assertEquals("DONE", state("community_erasure_job", 11));
            assertEquals("DONE", state("community_post_outbox", 41));
        } finally {
            jdbc.execute("ALTER TABLE community_post DROP CHECK chk_it_poison");
        }

        assertEquals(Integer.valueOf(0), service.runMaintenance(20).get("failures"));
        assertEquals("PUBLISHED", lifecycle(99));
    }

    @Test
    void jobOnLegalHoldIsNotTouchedAndResumesWhenTheHoldEnds() {
        post(2, "DELETED");
        job(12, 2, "POST_DELETE", 1);
        searchDocument(2);
        post(1, "PUBLISHED");
        job(13, 1, "LOCATION_WITHDRAW", 0);

        assertEquals(Integer.valueOf(1), service.runMaintenance(20).get("erasures"));

        assertEquals("PENDING", state("community_erasure_job", 12));
        assertEquals(Integer.valueOf(1), count("community_erasure_job WHERE id=12 AND attempt_count=0"));
        assertEquals(Integer.valueOf(1), count("community_search_document WHERE document_id=2"));
        assertEquals("DONE", state("community_erasure_job", 13));

        jdbc.update("UPDATE community_erasure_job SET legal_hold=0 WHERE id=12");
        service.runMaintenance(20);

        assertEquals("DONE", state("community_erasure_job", 12));
        assertEquals(Integer.valueOf(0), count("community_search_document WHERE document_id=2"));
    }

    @Test
    void delayedNotificationKeepsTheTimeOfItsEvent() {
        governanceEvent(41, 9);
        jdbc.update("UPDATE community_post_outbox SET create_time=? WHERE id=41", ago(35));

        service.runMaintenance(20);

        assertEquals(Integer.valueOf(1), count("community_notification n JOIN community_post_outbox o ON o.event_id=n.event_id"
                + " WHERE o.id=41 AND n.create_time=o.create_time AND n.update_time=o.create_time"
                + " AND o.processed_at>o.create_time"));
    }

    @Test
    void olderEventDeliveredLaterDoesNotMoveTheNotificationBackInTime() {
        for (long member : new long[]{7, 8, 9}) jdbc.update("INSERT INTO ums_member(id) VALUES(?)", member);
        follow(51, 9, 7, ago(10));
        follow(52, 9, 8, ago(20));

        assertEquals(Integer.valueOf(2), service.runMaintenance(20).get("outbox"));

        assertEquals(Integer.valueOf(1), count("community_notification n JOIN community_post_outbox o ON o.id=51"
                + " WHERE n.recipient_member_id=9 AND n.actor_count=2 AND n.update_time=o.create_time"));
        assertEquals(Integer.valueOf(1), count("community_notification_actor a JOIN community_post_outbox o ON o.id=52"
                + " WHERE a.actor_member_id=8 AND a.update_time=o.create_time"));

        follow(53, 9, 8, ago(5));
        service.runMaintenance(20);

        assertEquals(Integer.valueOf(1), count("community_notification n JOIN community_post_outbox o ON o.id=53"
                + " WHERE n.recipient_member_id=9 AND n.actor_count=2 AND n.update_time=o.create_time"));
    }

    @Test
    void guidelineNoticeIsQueuedInTheSameRoundAsAWithdrawal() {
        post(1, "PUBLISHED");
        job(11, 1, "LOCATION_WITHDRAW", 0);
        jdbc.update("INSERT INTO ums_member(id) VALUES(9)");
        jdbc.update("UPDATE community_guideline_version SET status='ACTIVE',effective_at='2026-01-01 00:00:00' WHERE id=1");

        Map<String, Integer> result = service.runMaintenance(20);

        assertEquals(Integer.valueOf(1), result.get("guidelineNotices"));
        assertEquals("DONE", state("community_erasure_job", 11));
        assertEquals(Integer.valueOf(1), count("community_post_outbox WHERE aggregate_type='COMMUNITY_NOTIFICATION' AND aggregate_id=9"));
    }

    private static Date ago(int days) { return new Date(System.currentTimeMillis() - days * DAY); }

    private void post(long id, String lifecycle) {
        jdbc.update("INSERT INTO community_post(id,author_id,client_request_id,post_type,title,body,audience,comment_policy,"
                        + "lifecycle,safety_labels_json,guideline_version_id,version,create_time,update_time)"
                        + " VALUES(?,9,?,'MOMENT','it','it','PUBLIC','EVERYONE',?,'[]',1,3,?,?)",
                id, "it-post-" + id, lifecycle, ago(8), ago(8));
    }

    private void job(long id, long postId, String trigger, int legalHold) {
        jdbc.update("INSERT INTO community_erasure_job(id,post_id,trigger_type,request_id,legal_hold,checklist_json,state,"
                        + "next_attempt_at,create_time,update_time) VALUES(?,?,?,?,?,'{}','PENDING',?,?,?)",
                id, postId, trigger, "it-job-" + id, legalHold, ago(1), ago(1), ago(1));
    }

    private void media(long id, long postId, Date deleteAfter) {
        jdbc.update("INSERT INTO community_post_media(id,owner_member_id,upload_request_id,post_id,media_type,object_key,mime_type,"
                        + "byte_size,content_hash,upload_state,review_state,retention_state,delete_after,create_time,update_time)"
                        + " VALUES(?,9,?,?,'IMAGE',?,'image/jpeg',1,?,'ATTACHED','PASS','ORPHANED',?,?,?)",
                id, "it-media-" + id, postId, "upload/it-" + id + ".jpg", "0".repeat(64), deleteAfter, ago(8), ago(8));
    }

    private void penalty(long id, long postId, String type, String previousLifecycle) {
        jdbc.update("INSERT INTO community_post_enforcement(id,post_id,target_member_id,enforcement_type,rule_code,"
                        + "guideline_version_id,reason_code,previous_lifecycle,evidence_snapshot_json,operator_user_id,starts_at,"
                        + "ends_at,status,request_id,create_time,update_time)"
                        + " VALUES(?,?,9,?,'IT',1,'IT',?,'{}',1,?,?,'ACTIVE',?,?,?)",
                id, postId, type, previousLifecycle, ago(3), ago(1), "it-penalty-" + id, ago(3), ago(3));
    }

    /** 治理通知不查关系与屏蔽表，收件人必达，适合当「这一轮到底有没有提交」的探针。 */
    private void governanceEvent(long id, long recipientId) {
        String eventId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO community_post_outbox(id,event_id,aggregate_type,aggregate_id,event_type,payload_json,"
                        + "next_attempt_at,create_time,update_time)"
                        + " VALUES(?,?,'COMMUNITY_NOTIFICATION',?,'NOTIFICATION_REQUESTED',?,?,?,?)",
                id, eventId, recipientId, "{\"recipientId\":" + recipientId + ",\"actorId\":0,\"notificationType\":"
                        + "\"SYSTEM_GOVERNANCE\",\"aggregateKey\":\"null:IT:" + id + "\"}", ago(1), ago(1), ago(1));
    }

    private void follow(long id, long recipientId, long actorId, Date occurredAt) {
        jdbc.update("INSERT INTO community_post_outbox(id,event_id,aggregate_type,aggregate_id,event_type,payload_json,"
                        + "next_attempt_at,create_time,update_time)"
                        + " VALUES(?,?,'COMMUNITY_NOTIFICATION',?,'NOTIFICATION_REQUESTED',?,?,?,?)",
                id, UUID.randomUUID().toString(), recipientId, "{\"recipientId\":" + recipientId + ",\"actorId\":" + actorId
                        + ",\"postId\":null,\"notificationType\":\"SOCIAL\",\"aggregateKey\":\"null:FOLLOW:it\"}",
                occurredAt, occurredAt, occurredAt);
    }

    private void searchDocument(long postId) {
        jdbc.update("INSERT INTO community_search_document(document_type,document_id,search_text,topic_codes_json,"
                + "visibility_state,source_version,indexed_at) VALUES('POST',?,'it','[]','VISIBLE',1,?)", postId, ago(8));
    }

    private void notification(long postId) {
        jdbc.update("INSERT INTO community_notification(recipient_member_id,event_id,post_id,notification_type,aggregate_key,"
                        + "payload_json,create_time,update_time) VALUES(8,?,?,'INTERACTION',?,?,?,?)",
                UUID.randomUUID().toString(), postId, "it:" + postId, "{\"postId\":" + postId + "}", ago(8), ago(8));
    }

    private Integer count(String fromWhere) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + fromWhere, Integer.class);
    }

    private String state(String table, long id) {
        return jdbc.queryForObject("SELECT state FROM " + table + " WHERE id=?", String.class, id);
    }

    private String status(long penaltyId) {
        return jdbc.queryForObject("SELECT status FROM community_post_enforcement WHERE id=?", String.class, penaltyId);
    }

    private String lifecycle(long postId) {
        return jdbc.queryForObject("SELECT lifecycle FROM community_post WHERE id=?", String.class, postId);
    }
}
