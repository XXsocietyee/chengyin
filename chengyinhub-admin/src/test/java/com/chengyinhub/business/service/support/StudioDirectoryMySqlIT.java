package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.StudioAdaptationMapper;
import com.chengyinhub.business.mapper.StudioCmsProjectionMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.impl.CmsActivityServiceImpl;
import com.chengyinhub.business.service.support.StudioDirectoryService.Listing;
import com.chengyinhub.business.service.support.StudioDirectoryService.Pointer;
import com.chengyinhub.common.exception.ServiceException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.function.Executable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Dedicated TEST schema. Uses Studio migrations and actual MyBatis writes/readbacks.
 * Identity and private CMS rows are synthetic fixtures. No live accounts, payments, signing or Redis.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StudioDirectoryMySqlIT {
    private JdbcTemplate db;
    private TransactionTemplate tx;
    private StudioDirectoryService directory;
    private StudioDirectoryService failedSave;
    private StudioPublisherService publisher;
    private StudioPublicReviewService publicReviews;
    private StudioSubmissionReviewService rehearsal;
    private StudioSubmissionMapper submissions;
    private StudioReleaseMapper releases;
    private StudioCmsProjectionMapper cms;
    private CmsActivityMapper activities;
    private StudioDirectoryMapper works;
    private static final long ADMIN = 901, SECOND_REVIEWER = 902;
    private long sequence = 41000;

    @BeforeAll void schema() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host), "仅允许隔离回环测试 MySQL");
        String suite = "studio_directory_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        var source = new DriverManagerDataSource(MybatisItDatabase.url(suite),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_submission.sql",
                    "sql/migration_studio_publisher.sql", "sql/migration_studio_public_review.sql",
                    "sql/migration_studio_cms_projection.sql", "sql/migration_studio_public_directory.sql",
                    "sql/migration_studio_public_rehearsal.sql", "sql/migration_studio_adaptation.sql");
        }
        db = new JdbcTemplate(source);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliases(CmsActivity.class);
        factory.setMapperLocations(new ClassPathResource("mapper/business/CmsActivityMapper.xml"),
                new ClassPathResource("mapper/business/StudioSubmissionMapper.xml"),
                new ClassPathResource("mapper/business/StudioSubmissionReviewMapper.xml"),
                new ClassPathResource("mapper/business/StudioPublisherMapper.xml"),
                new ClassPathResource("mapper/business/StudioPublicReviewMapper.xml"),
                new ClassPathResource("mapper/business/StudioReleaseMapper.xml"),
                new ClassPathResource("mapper/business/StudioCmsProjectionMapper.xml"),
                new ClassPathResource("mapper/business/StudioAdaptationMapper.xml"),
                new ClassPathResource("mapper/business/StudioDirectoryMapper.xml"));
        var session = new SqlSessionTemplate(factory.getObject());
        activities = session.getMapper(CmsActivityMapper.class);
        submissions = session.getMapper(StudioSubmissionMapper.class);
        var origins = new StudioAdaptationOrigin(session.getMapper(StudioAdaptationMapper.class));
        rehearsal = new StudioSubmissionReviewService(session.getMapper(StudioSubmissionReviewMapper.class), origins);
        var accounts = session.getMapper(StudioPublisherMapper.class);
        publisher = new StudioPublisherService(accounts);
        publicReviews = new StudioPublicReviewService(session.getMapper(StudioPublicReviewMapper.class), publisher, accounts, origins);
        releases = session.getMapper(StudioReleaseMapper.class);
        cms = session.getMapper(StudioCmsProjectionMapper.class);
        works = session.getMapper(StudioDirectoryMapper.class);
        var preview = new StudioPreviewService();
        var projection = transactional(new StudioCmsProjectionService(cms, mock(ICmsTopicService.class),
                mock(ICmsActivityService.class), preview, mock(SettlementDebtLedger.class)));
        var channel = mock(StudioChannelService.class);
        when(channel.signingEnabled()).thenReturn(true);
        directory = transactional(new StudioDirectoryService(works, releases, publisher, publicReviews,
                projection, preview, channel, mock(StudioClipBinding.class)));
        // Only this negative control drops the final write. All preceding SQL and the transaction are real.
        var missing = mock(StudioDirectoryMapper.class, org.mockito.AdditionalAnswers.delegatesTo(works));
        doReturn(0).when(missing).saveRehearsal(anyLong(), anyString(), anyString(), any());
        failedSave = transactional(new StudioDirectoryService(missing, releases, publisher, publicReviews,
                projection, preview, channel, mock(StudioClipBinding.class)));
        accountSchema();
        privateCmsSchema();
    }

    // Exercise the real REQUIRED boundary between the directory and CMS, including rollback-only propagation.
    private <T> T transactional(T target) {
        var proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(true);
        proxy.addAdvice(new TransactionInterceptor(tx.getTransactionManager(), new AnnotationTransactionAttributeSource()));
        @SuppressWarnings("unchecked") T bean = (T) proxy.getProxy();
        return bean;
    }

    private void accountSchema() {
        db.execute("create table ums_member(id bigint primary key, status int, del_flag int, phone varchar(20)) engine=InnoDB");
        db.execute("create table sys_user(user_id bigint primary key, status char(1), del_flag char(1), phonenumber varchar(20))");
        db.execute("create table official_event_operator_authorization(active_sys_user_id bigint, member_id bigint, status varchar(16))");
        db.execute("create table ums_member_identity(id bigint primary key, member_id bigint unique, source varchar(24),"
                + " consent_time datetime, update_time datetime, id_card_hash char(64))");
        db.execute("create table consent_record(id bigint primary key, member_id bigint, doc_type varchar(32),"
                + " doc_version varchar(32), scene varchar(32), event_type varchar(16))");
        db.update("insert into sys_user values(?,'0','0',?)", ADMIN, "13" + "0".repeat(8) + "1");
        db.update("insert into sys_user values(?,'0','0',?)", SECOND_REVIEWER, "13" + "0".repeat(8) + "2");
        for (long member = 101; member <= 106; member++) {
            db.update("insert into ums_member values(?,1,0,?)", member, "13" + "0".repeat(6) + member);
            db.update("insert into ums_member_identity values(?,?,'topic_publish',CURRENT_TIMESTAMP,null,?)",
                    member, member, CanonicalDigest.sha256Hex("fixture-" + member));
            db.update("insert into consent_record values(?,?,'publisher_identity','v1','topic_publish','AGREE')", member, member);
        }
    }

    private void privateCmsSchema() {
        db.execute("""
                create table cms_topic(id bigint primary key, member_id bigint, name varchar(96), club_id bigint,
                    topic_type int default 2, product_type int default 2, status int default 0, user_status int default 0,
                    del_flag int default 0, is_draft int default 1, lifecycle int default 0, self_play int default 0,
                    open_club_pool int default 0, merchant_status int default 0, config_version int default 1,
                    published_config_version int default 0, recruit_deadline datetime, complete_reward_coupon_id bigint,
                    start_date datetime, end_date datetime, description text, location_count int default 1)
                """);
        db.execute("""
                create table cms_activity(id bigint primary key, member_id bigint, topic_id bigint, club_id bigint,
                    name varchar(96), status int default 0, publish_status int default 0, del_flag int default 0,
                    cancel_time datetime, start_date datetime, end_date datetime, description text, template_id bigint,
                    longitude double, latitude double)
                """);
        db.execute("""
                create table cms_topic_chapter(id bigint primary key, topic_id bigint, name varchar(96),
                    sort_id int default 1, recruit_enabled int default 0, description text, blocks text)
                """);
        db.execute("""
                create table cms_topic_node(id bigint primary key, topic_id bigint, chapter_id bigint, name varchar(96),
                    sort_id int default 1, status int default 1, template_id bigint, merchant_member_id bigint,
                    description text, address text, latitude double, longitude double, img_url text, hook_text text,
                    card_hook_long text, fragment_text text)
                """);
        db.execute("create table oms_ticket(owner_type int, owner_id bigint)");
        db.execute("create table product_role(topic_id bigint, slot varchar(20), status int,"
                + " entity_type varchar(20), entity_id bigint)");
    }

    private record Draft(long owner, UUID id, String digest, long topicId) {}

    private <T> T write(Supplier<T> action) { return tx.execute(ignored -> action.get()); }
    private static void denied(int code, Executable call) {
        assertEquals(code, assertThrows(ServiceException.class, call).getCode());
    }

    private long grant(long member, long previous) {
        var pending = write(() -> publisher.apply(member, new StudioPublisherService.Apply(UUID.randomUUID(), true, previous)));
        write(() -> publisher.decide(ADMIN, new StudioPublisherService.Decision(
                pending.grantId(), "ACTIVE", "登记核对完成", UUID.randomUUID())));
        return pending.grantId();
    }

    private Draft draft(long owner, UUID project, int version) {
        UUID id = UUID.randomUUID();
        String title = "灯塔" + sequence;
        String text = """
                {"format":"chein.studio/1","story":{"title":"%s","style":"paper","scenes":[
                 {"id":"%s","game":"shake","items":"","route":"both","prompt":"摇动船灯",
                  "payoff":"航道重开","hint":"","clueA":"","clueB":""}]}}
                """.formatted(title, UUID.randomUUID());
        String digest = CanonicalDigest.sha256Hex(text);
        assertEquals(1, submissions.insert(owner, id.toString(), new UUID(7, owner).toString(), project.toString(),
                version, text, digest, UUID.randomUUID().toString()));
        write(() -> rehearsal.decide(ADMIN, new StudioSubmissionReviewService.Decision(
                id.toString(), digest, UUID.randomUUID().toString(), "APPROVED", null)));
        assertEquals(1, releases.change(owner, id.toString(), 0, true));
        long topic = sequence++, activity = sequence++, chapter = sequence++, node = sequence++;
        db.update("insert into cms_topic(id,member_id,name) values(?,?,?)", topic, owner, title);
        db.update("insert into product_role values(?,'CONTENT',1,'MEMBER',?)", topic, owner);
        db.update("insert into cms_activity(id,member_id,topic_id,name) values(?,?,?,?)", activity, owner, topic, title);
        db.update("insert into cms_topic_chapter(id,topic_id,name) values(?,?,?)", chapter, topic, title);
        db.update("insert into cms_topic_node(id,topic_id,chapter_id,name) values(?,?,?,?)",
                node, topic, chapter, StudioCmsMetadata.label(1));
        assertEquals(1, cms.bind(owner, id.toString(), digest, topic, activity, 1));
        assertEquals(1, cms.bindNodes(owner, id.toString(), digest));
        return new Draft(owner, id, digest, topic);
    }

    private long review(Draft draft, long grant, long previous) {
        var pending = write(() -> publicReviews.apply(draft.owner(), new StudioPublicReviewService.Apply(
                draft.id(), draft.digest(), grant, previous, true, true, UUID.randomUUID())));
        var decision = new StudioPublicReviewService.Decision(
                pending.reviewId(), draft.digest(), grant, "APPROVED", "公开原稿已复核", UUID.randomUUID());
        if (pending.appealOf() != null) {
            assertEquals(previous, pending.appealOf());
            denied(403, () -> write(() -> publicReviews.decide(ADMIN, decision)));
            write(() -> publicReviews.decide(SECOND_REVIEWER, decision));
        } else {
            write(() -> publicReviews.decide(ADMIN, decision));
        }
        return pending.reviewId();
    }

    private Listing listing(Draft draft, long review, int revision, int rollout, String region) {
        return new Listing(draft.id(), draft.digest(), revision, review, rollout, region, "本轮发布安排", UUID.randomUUID());
    }

    private Pointer change(Draft draft, long review, int revision, int rollout, String region) {
        return write(() -> directory.change(draft.owner(), listing(draft, review, revision, rollout, region)));
    }

    private static StudioDirectoryMapper.Rehearsal singleScene(int revision) {
        return new StudioDirectoryMapper.Rehearsal(revision, 1, 1, 1, 1, 0, 0);
    }

    private List<Integer> savedRevisions(String work) {
        return db.queryForList("select revision from studio_public_rehearsal where work_id=? order by revision",
                Integer.class, work);
    }

    @Test void rehearsalOnlyIsInsufficientAndNewReviewOrGrantNeverRevivesAnOldListing() {
        long owner = 101;
        String region = "CN-110000";
        Draft work = draft(owner, UUID.randomUUID(), 1);
        assertEquals(0, directory.status(owner, work.id()).revision());
        denied(403, () -> change(work, 1, 0, 100, region));
        long firstGrant = grant(owner, 0);
        denied(403, () -> change(work, 1, 0, 100, region));
        long prior = review(work, firstGrant, 0);
        var listed = change(work, prior, 0, 100, region);
        assertTrue(listed.visible());
        assertEquals(singleScene(1), listed.rehearsal());
        assertEquals(listed, directory.status(owner, work.id()));
        assertNotEquals(work.id().toString(), listed.workId());
        assertEquals(work.topicId(), listed.topicId());
        var current = works.current(listed.workId(), false);
        assertNotEquals(work.id().toString(), current.editionId());
        assertNotEquals(listed.workId(), current.editionId());
        write(() -> publicReviews.revoke(ADMIN, new StudioPublicReviewService.Revoke(
                prior, work.digest(), firstGrant, "重新核对素材", UUID.randomUUID())));
        assertFalse(directory.status(owner, work.id()).visible());
        long replacement = review(work, firstGrant, prior);
        assertFalse(directory.status(owner, work.id()).visible());
        denied(409, () -> change(work, prior, 1, 100, region));
        assertTrue(change(work, replacement, 1, 100, region).visible());
        write(() -> publisher.revoke(ADMIN, new StudioPublisherService.Revoke(
                firstGrant, "撤销个人申请", UUID.randomUUID())));
        assertFalse(directory.status(owner, work.id()).visible());
        long nextGrant = grant(owner, firstGrant);
        long newest = review(work, nextGrant, replacement);
        assertFalse(directory.status(owner, work.id()).visible());
        assertTrue(change(work, newest, 2, 100, region).visible());
        db.update("update studio_publisher_grant set expires_at=timestampadd(day,-1,current_timestamp) where id=?", nextGrant);
        assertFalse(directory.status(owner, work.id()).visible());
        denied(403, () -> change(work, newest, 3, 100, region));
        var stop = listing(work, newest, 3, 0, region);
        var off = write(() -> directory.change(owner, stop));
        assertNull(off.rehearsal());
        assertNull(directory.status(owner, work.id()).rehearsal());
        assertEquals(0, works.saveRehearsal(owner, off.workId(), stop.requestId().toString(), singleScene(4)));
        assertEquals(List.of(1, 2, 3), savedRevisions(off.workId()));
        assertEquals(4, off.revision());
        assertFalse(off.visible());
        assertEquals(4, directory.history(owner, work.id(), null).items().size());
        assertTrue(directory.history(owner, work.id(), null).items().stream().noneMatch(Pointer::visible));
    }

    @Test void immutableVersionSwitchRollbackAndPrivateRelistingRespectOwnershipAndReplay() {
        long owner = 102;
        String region = "CN-310000";
        UUID project = UUID.randomUUID();
        long grant = grant(owner, 0);
        Draft a = draft(owner, project, 1), b = draft(owner, project, 2);
        long reviewA = review(a, grant, 0), reviewB = review(b, grant, 0);
        var first = listing(a, reviewA, 0, 100, region);
        denied(404, () -> write(() -> directory.change(103, first)));
        denied(404, () -> directory.history(103, a.id(), null));
        denied(404, () -> directory.status(103, a.id()));
        denied(409, () -> change(a, reviewB, 0, 100, region));
        var original = write(() -> directory.change(owner, first));
        assertEquals(singleScene(1), original.rehearsal());
        assertEquals(original, write(() -> directory.change(owner, first)));
        assertEquals(List.of(1), savedRevisions(original.workId()));
        assertTrue(works.rehearsals(103, original.workId(), List.of(1)).isEmpty());
        assertEquals(0, works.saveRehearsal(103, original.workId(), first.requestId().toString(), singleScene(1)));
        assertEquals(0, works.saveRehearsal(owner, original.workId(), UUID.randomUUID().toString(), singleScene(1)));
        denied(409, () -> write(() -> directory.change(owner, new Listing(a.id(), a.digest(), 0, reviewA,
                10, region, first.reason(), first.requestId()))));
        assertEquals(1, releases.change(owner, a.id().toString(), 1, false));
        assertFalse(directory.status(owner, a.id()).visible());
        assertEquals(1, releases.change(owner, a.id().toString(), 2, true));
        assertFalse(directory.status(owner, a.id()).visible(), "Re-listing an invite must not reopen public distribution");
        var second = change(b, reviewB, 1, 100, region);
        assertEquals(original.workId(), second.workId());
        assertEquals(second, write(() -> directory.change(owner, first)));
        assertEquals(singleScene(2), second.rehearsal());
        assertEquals(0, works.saveRehearsal(owner, original.workId(), first.requestId().toString(), singleScene(1)));
        assertEquals(2, directory.status(owner, a.id()).version());
        var rollback = change(a, reviewA, 2, 100, region);
        assertTrue(rollback.visible());
        assertEquals(1, rollback.version());
        assertEquals(3, rollback.revision());
        assertEquals(0, change(a, reviewA, 3, 0, region).rollout());
        var history = directory.history(owner, b.id(), null);
        assertEquals(List.of(1,1,2,1), history.items().stream().map(Pointer::version).toList());
        assertEquals(List.of(4,3,2,1), history.items().stream().map(Pointer::revision).toList());
        assertNull(history.items().getFirst().rehearsal());
        assertEquals(List.of(singleScene(3), singleScene(2), singleScene(1)),
                history.items().stream().skip(1).map(Pointer::rehearsal).toList());
        assertEquals(List.of(singleScene(2)), works.rehearsals(owner, original.workId(), List.of(2, 4)));
        assertEquals(List.of(1, 2, 3), savedRevisions(original.workId()));
        assertTrue(history.items().stream().noneMatch(Pointer::visible));
        assertEquals(4, db.queryForObject("select count(distinct edition_id) from studio_public_change where work_id=?",
                Integer.class, original.workId()));
        assertTrue(works.history(103, original.workId(), null).isEmpty());
    }

    @Test void rollbackAndConcurrentCompareAndSetLeaveExactlyOneHistoryEntry() throws Exception {
        long owner = 103;
        String region = "CN-320000";
        Draft work = draft(owner, UUID.randomUUID(), 1);
        long grant = grant(owner, 0);
        long review = review(work, grant, 0);
        var input = listing(work, review, 0, 100, region);
        denied(409, () -> failedSave.change(owner, input));
        assertNull(works.owned(owner, work.id().toString(), false));
        assertNull(works.prior(owner, input.requestId().toString()));

        // Model the pre-migration write sequence with the same reviewed source and real SQL, then roll it back.
        tx.executeWithoutResult(transaction -> {
            String id = work.id().toString(), legacy = UUID.randomUUID().toString();
            works.prepare(owner, id, legacy);
            var action = new StudioDirectoryMapper.Change(id, work.digest(), 1, review, 100, region, input.reason());
            assertEquals(1, works.append(owner, legacy, UUID.randomUUID().toString(), grant,
                    input.requestId().toString(), action));
            assertEquals(1, works.advance(owner, legacy, 0));
            var replay = directory.change(owner, input);
            assertEquals(1, replay.revision());
            assertNull(replay.rehearsal());
            assertEquals(singleScene(2), change(work, review, 1, 100, region).rehearsal());
            var history = directory.history(owner, work.id(), null).items();
            assertEquals(2, history.size());
            assertNull(history.getLast().rehearsal());
            assertEquals(List.of(2), savedRevisions(legacy));
            transaction.setRollbackOnly();
        });
        var rolledBack = tx.execute(transaction -> {
            var inside = directory.change(owner, input);
            assertEquals(List.of(1), savedRevisions(inside.workId()));
            transaction.setRollbackOnly();
            return inside.workId();
        });
        assertNotNull(rolledBack);
        assertTrue(savedRevisions(rolledBack).isEmpty());
        assertEquals(0, directory.status(owner, work.id()).revision());
        assertNull(works.prior(owner, input.requestId().toString()));
        var ready = new CyclicBarrier(2);
        java.util.concurrent.Callable<Integer> attempt = () -> {
            ready.await(5, TimeUnit.SECONDS);
            try {
                change(work, review, 0, 100, region);
                return 200;
            } catch (ServiceException e) { return e.getCode(); }
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var one = pool.submit(attempt);
            var two = pool.submit(attempt);
            assertEquals(List.of(200,409), java.util.stream.Stream.of(
                    one.get(15, TimeUnit.SECONDS), two.get(15, TimeUnit.SECONDS)).sorted().toList());
        }
        assertEquals(1, directory.history(owner, work.id(), null).items().size());
        var winner = directory.status(owner, work.id());
        assertEquals(singleScene(1), winner.rehearsal());
        assertEquals(List.of(1), savedRevisions(winner.workId()));
        assertEquals(1, directory.status(owner, work.id()).revision());
        assertEquals(1, db.update("update product_role set entity_id=? where topic_id=?", owner + 1, work.topicId()));
        assertFalse(directory.status(owner, work.id()).visible());
        denied(404, () -> change(work, review, 1, 100, region));
        assertEquals(1, db.update("update product_role set entity_id=? where topic_id=?", owner, work.topicId()));
        assertTrue(directory.status(owner, work.id()).visible());
        db.update("update cms_topic set club_id=? where id=?", 9L, work.topicId());
        assertFalse(directory.status(owner, work.id()).visible());
        denied(404, () -> change(work, review, 1, 100, region));
        assertEquals(1, directory.status(owner, work.id()).revision());
        assertFalse(change(work, review, 1, 0, region).visible());
    }

    @Test void onlyBoundPrivateActivitiesAreExcludedFromOrdinaryQuotaWithStudioEnabled() {
        long owner = 105;
        UUID project = UUID.randomUUID();
        var first = draft(owner, project, 1);
        var second = draft(owner, project, 2);
        var third = draft(owner, project, 3);
        db.update("insert into cms_activity(id,member_id,status,publish_status) values (?,?,0,0),(?,?,1,1)",
                sequence++, owner, sequence++, owner);
        var service = new CmsActivityServiceImpl();
        ReflectionTestUtils.setField(service, "cmsActivityMapper", activities);
        assertEquals(5, service.selectActivityQuotaUsedByMemberId(owner));
        ReflectionTestUtils.setField(service, "studioProjectionGuard", new StudioProjectionGuard(cms));
        assertEquals(2, service.selectActivityQuotaUsedByMemberId(owner));
        assertEquals(5, service.selectCmsActivityNumByMemberId(owner));
        // No quota exemption for another owner, another topic, or a published ordinary activity.
        assertEquals(1, db.update("update cms_activity set member_id=106 where topic_id=?", first.topicId()));
        assertEquals(1, service.selectActivityQuotaUsedByMemberId(106L));
        assertEquals(1, db.update("update cms_activity set topic_id=? where topic_id=?", first.topicId(), second.topicId()));
        assertEquals(1, db.update("update cms_activity set status=1,publish_status=1 where topic_id=?", third.topicId()));
        assertEquals(4, service.selectActivityQuotaUsedByMemberId(owner));
    }

    @Test void catalogAndHistorySeekWithLookaheadHideCorruptionAndPreserveRegionIsolation() {
        long owner = 104;
        long grant = grant(owner, 0);
        String region = "CN-440000";
        List<String> order = new ArrayList<>();
        List<Draft> drafts = new ArrayList<>();
        write(() -> {
            for (int i = 0; i < 21; i++) {
                Draft work = draft(owner, UUID.randomUUID(), 1);
                drafts.add(work);
                long review = review(work, grant, 0);
                var first = change(work, review, 0, 100, region);
                order.addFirst(first.workId());
                if (i == 0) {
                    for (int revision = 1; revision <= 20; revision++)
                        change(work, review, revision, revision % 2 == 0 ? 100 : 50, region);
                }
            }
            return true;
        });
        var first = write(() -> directory.browse(305, null, region));
        assertEquals(order.subList(0, 20), first.items().stream().map(StudioDirectoryService.Card::workId).toList());
        assertNotNull(first.nextBeforeId());
        var next = write(() -> directory.browse(305, first.nextBeforeId(), region));
        assertEquals(order.getLast(), next.items().getFirst().workId());
        assertEquals(1, next.items().size());
        assertNull(next.nextBeforeId());
        assertTrue(directory.browse(305, null, "CN-999999").items().isEmpty());
        var history = directory.history(owner, drafts.getFirst().id(), null);
        assertEquals(20, history.items().size());
        assertEquals(2, history.nextBeforeRevision());
        history.items().forEach(item -> assertEquals(singleScene(item.revision()), item.rehearsal()));
        assertEquals(1, directory.history(owner, drafts.getFirst().id(), history.nextBeforeRevision()).items().getFirst().revision());
        // A row can still pass the SQL joins but fail the strict scene identity check. The other
        // nineteen cards, pagination and author views must commit normally through both Spring proxies.
        Draft stale = drafts.getLast();
        assertEquals(1, db.update("update cms_topic_node set name='changed' where topic_id=?", stale.topicId()));
        var withoutStale = directory.browse(305, null, region);
        assertEquals(first.items().subList(1, 20), withoutStale.items());
        assertEquals(first.nextBeforeId(), withoutStale.nextBeforeId());
        assertFalse(directory.status(owner, stale.id()).visible());
        assertFalse(directory.history(owner, stale.id(), null).items().getFirst().visible());
        assertEquals(1, db.update("update cms_topic_node set name=? where topic_id=?",
                StudioCmsMetadata.label(1), stale.topicId()));
        assertEquals(first, directory.browse(305, null, region));
        db.update("update studio_submission set document=? where submission_id=?", "{", drafts.getLast().id().toString());
        var filtered = write(() -> directory.browse(305, null, region));
        assertEquals(19, filtered.items().size());
        assertEquals(first.nextBeforeId(), filtered.nextBeforeId());
        assertTrue(filtered.items().stream().noneMatch(item -> item.workId().equals(order.getFirst())));
    }
}
