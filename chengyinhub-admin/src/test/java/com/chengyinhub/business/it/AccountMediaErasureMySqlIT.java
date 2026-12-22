package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.service.CommunityTrustService;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.ICommunityMediaReceiptService;
import com.chengyinhub.business.service.IContentSafetyGate;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.AccountMediaErasureService.Source;
import com.chengyinhub.business.service.impl.CommunityPostServiceImpl;
import com.chengyinhub.business.service.support.CommunityPostLifecyclePolicy;
import com.chengyinhub.business.service.support.FileAddressColumns;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import java.util.function.Supplier;

import static com.chengyinhub.business.it.AccountFootprintErasureScenarios.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 同一套用例跑在真 MySQL 与仓库真实 DDL 上,另验证迁移可重跑、未登记的列会停住任务、存量脚本与在线排队一致。 */
class AccountMediaErasureMySqlIT extends AccountMediaErasureScenarios {
    private AccountFootprintErasureMySqlIT fixture;

    @Override
    AccountFootprintErasureScenarios open() throws Exception {
        fixture = new AccountFootprintErasureMySqlIT();
        fixture.open();
        return fixture;
    }

    @Override
    void close() {
        fixture.close();
    }

    /** 夹具之外,再把结构快照里有的登记表全部按原样建出来。 */
    @Override
    Map<String, List<String>> searchableTables() throws Exception {
        String snapshot = Files.readString(P0AcceptanceSchema.repoRoot().resolve("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        for (String table : FileAddressColumns.searched().keySet()) {
            if (columns(table).isEmpty() && snapshot.contains("CREATE TABLE `" + table + "` (")) {
                P0AcceptanceSchema.baseTables(f.db, table);
            }
        }
        for (String[] later : new String[][] {{"community_post_media", "migration_community_post_platform_20260909.sql"},
                {"merchant_claim_proof", "migration_20260828_merchant_claim_ops.sql"},
                {"community_report_case", "migration_community_trust_20260828.sql"}}) {
            f.db.execute(AccountFootprintErasureMySqlIT.createTable(later[0], later[1]));
        }
        return FileAddressColumns.searched();
    }

    @Override
    int minimumColumns() {
        return 150;
    }

    @Override
    Map<String, Object> row(String table, String column, Object value) {
        Map<String, Object> row = super.row(table, column, value);
        if ("community_post_media".equals(table)) { // 法律保全中的广场媒体
            row.putAll(values("media_type", "IMAGE", "upload_state", "ATTACHED", "review_state", "PASS", "retention_state", "LEGAL_HOLD"));
        }
        if ("community_report_case".equals(table)) {
            row.putAll(values("target_type", "MEMBER", "anonymity_policy", "SUBJECT_HIDDEN", "priority_snapshot", "STANDARD", "stage", "SUBMITTED"));
        }
        return row;
    }

    @Test
    void anUnregisteredColumnThatLooksLikeAFileAddressStopsTheWholeRun() throws Exception {
        f.member(A);
        String photo = upload(A);
        f.deregister(A);
        f.db.execute("create table fixture_new_feature(id bigint primary key, banner_url varchar(255))");
        run(3);
        assertEquals("PENDING", state(photo));
        assertTrue(f.storage.looked.isEmpty());
        verify(f.alarms, times(3)).alarm(eq("照片文件删除已暂停"), contains("fixture_new_feature.banner_url"));

        f.db.execute("drop table fixture_new_feature");
        run(2);
        assertEquals(List.of(photo), f.storage.deleted);
    }

    @Test
    void theMigrationsCanRunTwiceAndKeepTheOwnersSettings() throws Exception {
        DriverManagerDataSource mysql = (DriverManagerDataSource) f.source;
        assertEquals("false", f.db.queryForObject("select config_value from sys_config where config_key=?", String.class,
                AccountMediaErasureService.SWITCH), "入库的开关默认关");
        P0AcceptanceSchema.baseTables(f.db, "sys_job");
        P0AcceptanceSchema.migrations(mysql, "migration_20261222_account_media_erasure_job_post_deploy.sql");
        f.db.update("update sys_config set config_value='true' where config_key=?", AccountMediaErasureService.SWITCH);
        f.db.update("update sys_job set status='1' where invoke_target='accountMediaErasureTask.run()'");

        P0AcceptanceSchema.migrations(mysql, "migration_20261222_account_media_erasure.sql",
                "migration_20261222_account_media_erasure_job_post_deploy.sql");

        assertEquals(List.of("true"), f.db.queryForList("select config_value from sys_config where config_key=?", String.class,
                AccountMediaErasureService.SWITCH));
        assertEquals(List.of("1"), f.db.queryForList("select status from sys_job where invoke_target='accountMediaErasureTask.run()'",
                String.class));
    }

    @Test
    void theCleanupScriptQueuesTheSameFilesBeforeItClearsTheRows() throws Exception {
        oldDeletedAccount();
        f.media.collect(A);
        Set<String> online = queue(A).keySet();
        assertTrue(online.size() > AccountMediaErasureService.SOURCES.size());
        f.db.update("delete from account_media_erasure");

        fixture.runCleanup(false);
        assertEquals(Map.of(), queue(A), "未批准时只能计数");
        fixture.runCleanup(true);
        assertEquals(online, queue(A).keySet(), "脚本与在线排队必须找到同一批文件");
        assertEquals(Map.of(), queue(B));
        assertEquals(0, f.count("roam_stamp", "member_id", A));
        Map<String, String> first = queue(A);
        fixture.runCleanup(true);
        assertEquals(first, queue(A));
    }

    @Test
    void theCleanupScriptRefusesToClearAnythingWithoutTheQueueTable() throws Exception {
        oldDeletedAccount();
        f.db.execute("drop table account_media_erasure");
        Map<String, String> before = f.snapshot(A);
        fixture.runCleanup(true);
        assertEquals(before, f.snapshot(A), "没有队列就清行会永久丢地址,必须一行不改");
    }

    // ==================== 广场帖文媒体 ====================

    private static final long DAY = 24 * 3600_000L;
    private CommunityPostServiceImpl community;

    @Test
    void postMediaIsDueSevenDaysAfterTheDeletionAndEarlierDeletedPostsAreBroughtForward() throws Exception {
        withCommunity();
        f.member(A);
        f.member(B);
        long live = post(A, "PUBLISHED");
        long liveMedia = communityMedia(A, live, key("jpg"), null, "ACTIVE");
        long deleted = post(A, "DELETED");
        long late = orphaned(A, deleted, now + 28 * DAY);
        job(deleted, "POST_DELETE", 0, now + 28 * DAY);
        long almostDone = post(A, "DELETED");
        long early = orphaned(A, almostDone, now + 2 * DAY);
        job(almostDone, "POST_DELETE", 0, now + 2 * DAY);
        long legacy = post(A, "DELETED");                       // 老数据迁移来的:已删但没有到期时间
        long undated = orphaned(A, legacy, 0);
        long copyright = post(A, "DELETED");
        long disputed = orphaned(A, copyright, now + 29 * DAY);
        job(copyright, "COPYRIGHT_REMOVE", 0, now + 29 * DAY);
        long heldDeleted = post(A, "DELETED");
        long held = orphaned(A, heldDeleted, now + 25 * DAY);
        long heldJob = job(heldDeleted, "POST_DELETE", 1, now + 25 * DAY);
        long heldLive = post(A, "PUBLISHED");
        long heldActive = communityMedia(A, heldLive, key("jpg"), null, "ACTIVE");
        job(heldLive, "LOCATION_WITHDRAW", 1, now);
        long others = post(B, "DELETED");
        long theirs = orphaned(B, others, now + 28 * DAY);
        Map<Long, Map<String, Object>> untouched = new LinkedHashMap<>();
        for (long id : new long[] {disputed, held, heldActive, theirs}) untouched.put(id, communityRow(id));
        Map<String, Object> heldJobBefore = f.db.queryForMap("select * from community_erasure_job where id=?", heldJob);

        f.deregister(A, new Date(now));

        assertEquals(now + 7 * DAY, deleteAfter(liveMedia));
        assertEquals(now + 7 * DAY, deleteAfter(late), "早先删掉的帖提前到同一天");
        assertEquals(now + 2 * DAY, deleteAfter(early), "只提前,不推后");
        assertEquals(now + 7 * DAY, deleteAfter(undated));
        untouched.forEach((id, row) -> assertEquals(row, communityRow(id)));
        assertEquals(heldJobBefore, f.db.queryForMap("select * from community_erasure_job where id=?", heldJob));
        assertEquals(List.of(7), f.db.queryForList("select distinct json_extract(checklist_json,'$.mediaAfterDays')"
                + " from community_erasure_job where trigger_type='ACCOUNT_DEREGISTER'", Integer.class));
        assertEquals(new TreeSet<>(List.of(heldDeleted, heldLive)), new TreeSet<>(f.db.queryForList("select post_id from community_erasure_job"
                + " where trigger_type='ACCOUNT_DEREGISTER' and legal_hold=1", Long.class)), "保全中的帖,新任务也要按保全登记");

        maintenance();                                      // 第一轮:各任务按最早到期时间排期
        assertEquals("ORPHANED", retention(late));
        now += 7 * DAY - 60_000;
        maintenance();
        assertEquals("DELETED", retention(early));
        assertEquals("ORPHANED", retention(late), "差一分钟不删");
        now += 60_000;
        maintenance();
        for (long id : new long[] {liveMedia, late, undated}) assertAnonymised(id);
        now += 30 * DAY;
        maintenance();
        assertAnonymised(disputed);                             // 版权移除:按原来的 30 天
        for (long id : new long[] {held, heldActive, theirs}) assertEquals(untouched.get(id), communityRow(id));
        assertEquals(heldJobBefore, f.db.queryForMap("select * from community_erasure_job where id=?", heldJob), "保全任务始终不被领取");
    }

    @Test
    void copyrightRemovedMediaIsStillThereJustBeforeItsOwnThirtyDays() throws Exception {
        withCommunity();
        f.member(A);
        long copyright = post(A, "DELETED");
        long disputed = orphaned(A, copyright, now + 29 * DAY);
        job(copyright, "COPYRIGHT_REMOVE", 0, now + 29 * DAY);
        f.deregister(A, new Date(now));
        maintenance();
        now += 29 * DAY - 60_000;
        maintenance();
        assertEquals("ORPHANED", retention(disputed));
        assertTrue(f.storage.deleted.isEmpty());
    }

    // ==================== 广场任务只排队,不删文件 ====================

    @Test
    void theMaintenanceJobQueuesTheDueBacklogAndDeletesNothingWhileTheSwitchIsOff() throws Exception {
        withCommunity();
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("false");
        f.member(B);
        Map<String, Long> due = new TreeMap<>();
        for (String trigger : List.of("POST_DELETE", "COPYRIGHT_REMOVE")) {
            String photo = upload(B);
            due.put(photo, orphanedPost(photo, trigger, 0));
        }
        String held = upload(B);
        long heldRow = orphanedPost(held, "POST_DELETE", 1);
        Map<String, Object> heldBefore = communityRow(heldRow);

        maintenance();
        assertEquals(due.keySet(), queue(B).keySet());
        for (long row : due.values()) assertAnonymised(row);
        assertEquals(2, jobs("DONE"));
        run(3);
        assertTrue(f.storage.deleted.isEmpty() && f.storage.looked.isEmpty());

        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true");
        run(2);
        maintenance();
        assertEquals(due.keySet(), new TreeSet<>(f.storage.deleted));
        assertEquals(heldBefore, communityRow(heldRow), "法律保全不动");
        assertEquals(Set.of(held), f.storage.objects.keySet());
    }

    @Test
    void withoutTheQueueTableTheMediaRowsKeepTheirAddressAndTheRoundStillFinishes() throws Exception {
        withCommunity();
        f.member(B);
        String photo = upload(B);
        long row = orphanedPost(photo, "POST_DELETE", 0);
        Map<String, Object> before = communityRow(row);
        job(post(B, "PUBLISHED"), "LOCATION_WITHDRAW", 0, now); // 同一轮里排在后面的任务
        f.db.execute("alter table account_media_erasure rename to account_media_erasure_away");

        maintenance();
        assertEquals(before, communityRow(row));
        assertEquals("MEDIA_QUEUE_MISSING", f.db.queryForObject("select last_error_code from community_erasure_job"
                + " where trigger_type='POST_DELETE' and state='RETRY'", String.class));
        assertEquals(1, jobs("DONE"), "其余任务照常完成");

        f.db.execute("alter table account_media_erasure_away rename to account_media_erasure");
        now += 31 * 60_000;
        maintenance();
        assertAnonymised(row);
        assertEquals(Set.of(photo), queue(B).keySet());
    }

    @Test
    void oneBrokenJobDoesNotRollBackTheOthers() throws Exception {
        withCommunity();
        f.member(B);
        String first = upload(B);
        long firstRow = orphanedPost(first, "POST_DELETE", 0);
        long broken = orphanedPost(upload(B), "POST_DELETE", 0);
        String last = upload(B);
        long lastRow = orphanedPost(last, "POST_DELETE", 0);
        Map<String, Object> before = communityRow(broken);
        f.db.execute("create trigger fixture_broken before update on community_post_media for each row"
                + " begin if old.id=" + broken + " then signal sqlstate '45000' set message_text='fixture'; end if; end");

        maintenance();

        assertAnonymised(firstRow);
        assertAnonymised(lastRow);
        assertEquals(before, communityRow(broken));
        assertEquals(2, jobs("DONE"));
        assertEquals(1, jobs("RETRY"));
        assertTrue(queue(B).keySet().containsAll(List.of(first, last)));
    }

    private int jobs(String state) {
        return f.db.queryForObject("select count(*) from community_erasure_job where state=?", Integer.class, state);
    }

    /** B 的一个已删帖,带一张已到期的照片和它的擦除任务;返回媒体行。 */
    private long orphanedPost(String photo, String trigger, int legalHold) throws Exception {
        long post = post(B, "DELETED");
        long row = communityMedia(B, post, photo, photo, "ORPHANED");
        f.db.update("update community_post_media set delete_after=? where id=?", new Date(now), row);
        job(post, trigger, legalHold, now);
        return row;
    }

    /** 公示承诺的端到端证明:从注销完成起按正常时刻跑两个任务,第 10 天本人的文件全部消失,别人的一个不少。 */
    @Test
    void everyFileOfTheMemberIsGoneByDayTenWhenBothJobsRunAtTheirNormalTimes() throws Exception {
        withCommunity();
        now = shanghai("2027-01-15T02:10:00");
        long start = now;
        f.member(A);
        f.member(B);
        Set<String> theirs = new TreeSet<>();
        for (long member : new long[] {A, B}) {
            String avatar = upload(member);
            profile(member, "avatar", HOST_PREFIX + avatar + "?Signature=fixture");
            String stamp = upload(member);
            f.insert("roam_stamp", values("member_id", member, "pic_url", stamp));
            String unused = upload(member);
            String posted = upload(member);
            String unregistered = key("jpg");
            f.storage.objects.put(unregistered, String.valueOf(member));
            String shownTwice = upload(member);                 // 同一张照片既在帖里又在另一列
            f.insert("play_note", values("member_id", member, "content", shownTwice));
            long live = post(member, "PUBLISHED");
            for (String photo : List.of(posted, unregistered, shownTwice)) communityMedia(member, live, photo, photo, "ACTIVE");
            String removed = upload(member);                    // 注销前两天删掉的帖
            long deleted = post(member, "DELETED");
            f.db.update("update community_post_media set object_key=?,derived_object_key=? where id=?", removed, removed,
                    orphaned(member, deleted, now + 28 * DAY));
            job(deleted, "POST_DELETE", 0, now + 28 * DAY);
            String neverPosted = upload(member);
            communityMedia(member, null, neverPosted, neverPosted, "ACTIVE");
            if (member == B) theirs.addAll(List.of(avatar, stamp, unused, posted, unregistered, shownTwice, removed, neverPosted));
        }
        assertEquals(16, f.storage.objects.size());

        f.deregister(A, new Date(now));

        Map<Long, Integer> left = new TreeMap<>();
        for (long hour = shanghai("2027-01-15T03:00:00"); hour < start + 10 * DAY; hour += 3600_000L) {
            now = hour;                                     // 广场任务每分钟一轮,这里取整点那一轮
            maintenance();
            now = hour + (23 * 60 + 47) * 1000L;            // 照片任务每小时 23 分 47 秒
            f.media.runOnce();
            left.put((now - start) / DAY, f.storage.objects.size() - theirs.size());
        }

        assertEquals(theirs, new TreeSet<>(f.storage.objects.keySet()), "第 10 天本人的文件必须全部删掉,别人的一个不少;每天剩余=" + left);
        assertEquals(4, left.get(0L), "没挂在未到期帖上的文件当天就删");
        assertEquals(4, left.get(6L), "帖文媒体留满 7 天");
        assertEquals(0, left.get(7L), "第 7 天到期即删");
        assertEquals(0, f.count("community_post_media", "owner_member_id", A));
        verify(f.alarms, never()).alarm(anyString(), anyString());
    }

    /** A 并入 B、帖子已转给 B(文件上仍写着 A),再注销 B:两个账号的文件同样在第 7 天后删完。 */
    @Test
    void everyFileOfTheJoinedAccountIsGoneByDayTenAfterTheKeptAccountIsDeleted() throws Exception {
        withCommunity();
        linkTables();
        now = shanghai("2027-01-15T02:10:00");
        long start = now;
        f.member(A);
        f.member(B);
        for (long member : new long[] {A, B}) {
            profile(member, "avatar", upload(member));
            String posted = upload(member);
            communityMedia(member, post(member, "PUBLISHED"), posted, posted, "ACTIVE");
            String unregistered = key("jpg");
            f.storage.objects.put(unregistered, String.valueOf(member));
            communityMedia(member, post(member, "PUBLISHED"), unregistered, unregistered, "ACTIVE");
            String onlyReceipt = key("jpg");
            f.storage.objects.put(onlyReceipt, "");
            communityMedia(member, post(member, "PUBLISHED"), onlyReceipt, onlyReceipt, "ACTIVE");
        }
        String notMoved = upload(A);                            // 没转走、仍留在停用账号名下的帖
        long left = post(A, "PUBLISHED");
        f.db.update("update community_post set author_id=? where author_id=? and id<>?", B, A, left);
        f.db.update("update community_post_media set owner_member_id=? where owner_member_id=?", B, A);
        communityMedia(A, left, notMoved, notMoved, "ACTIVE");
        join(A, B);
        assertEquals(9, f.storage.objects.size());

        f.deregister(B, new Date(now));
        for (long hour = shanghai("2027-01-15T03:00:00"); hour < start + 10 * DAY; hour += 3 * 3600_000L) {
            now = hour;
            maintenance();
            now = hour + (23 * 60 + 47) * 1000L;
            f.media.runOnce();
        }

        assertEquals(Set.of(), f.storage.objects.keySet());
        assertEquals(0, f.db.queryForObject("select count(*) from community_post where author_id<>0", Integer.class));
        assertEquals(0, f.db.queryForObject("select count(*) from community_post_media where owner_member_id<>0", Integer.class));
        verifyNoInteractions(f.alarms);
    }

    // ==================== 存量脚本:广场媒体 ====================

    @Test
    void theCleanupScriptTreatsUnattachedPostMediaLikeTheOnlineCodeAndOnlyCountsPostMedia() throws Exception {
        oldDeletedAccount();
        String photo = key("jpg");
        String thumbnail = key("webp");
        long unattached = communityMedia(A, null, HOST_PREFIX + photo + "?Signature=x", thumbnail, "ACTIVE");
        String signed = key("jpg");
        communityMedia(A, null, signed, signed, "ACTIVE");
        String unsigned = key("jpg");
        f.db.update("update community_post_media set upload_receipt_hash=null where id=?", communityMedia(A, null, unsigned, unsigned, "ACTIVE"));
        long held = communityMedia(A, null, key("jpg"), null, "LEGAL_HOLD");
        long waiting = communityMedia(A, 77L, key("jpg"), null, "ORPHANED");
        long theirs = communityMedia(B, null, key("jpg"), null, "ACTIVE");
        Map<Long, Map<String, Object>> before = new LinkedHashMap<>();
        for (long id : new long[] {unattached, held, waiting, theirs}) before.put(id, communityRow(id));

        fixture.runCleanup(false);
        before.forEach((id, row) -> assertEquals(row, communityRow(id), "未批准时只能计数"));
        assertFalse(queue(A).containsKey(photo));

        fixture.runCleanup(true);
        assertEquals("community_post_media.object_key", queue(A).get(photo));
        assertEquals("community_post_media.derived_object_key", queue(A).get(thumbnail));
        assertAnonymised(unattached);
        assertEquals(Map.of(signed, true, unsigned, false), Map.of(signed, proven(signed), unsigned, proven(unsigned)),
                "回执哈希清掉之前要把证明记进队列");
        for (long id : new long[] {held, waiting, theirs}) assertEquals(before.get(id), communityRow(id));
        Map<String, Object> once = communityRow(unattached);
        fixture.runCleanup(true);
        assertEquals(once, communityRow(unattached));

        // 与在线匿名化逐列相同
        f.db.update("delete from community_post_media where id=?", unattached);
        f.insert("community_post_media", restored(before.get(unattached)));
        f.sql.getMapper(CommunityPostMapper.class).anonymizeUnattachedAccountMedia(A, List.of(unattached), new Date(now));
        Map<String, Object> online = communityRow(unattached);
        for (String time : List.of("create_time", "update_time")) { // 重插时受 JVM 时区影响,不比
            online.remove(time);
            once.remove(time);
        }
        assertEquals(online, once);
    }

    @Test
    void theCleanupScriptKeepsUnattachedPostMediaWithoutTheQueueTable() throws Exception {
        oldDeletedAccount();
        long unattached = communityMedia(A, null, key("jpg"), null, "ACTIVE");
        Map<String, Object> before = communityRow(unattached);
        f.db.execute("drop table account_media_erasure");
        fixture.runCleanup(true);
        assertEquals(before, communityRow(unattached));
    }

    @Test
    void theCleanupScriptStillRunsWhenThereIsNoPostMediaTable() throws Exception {
        oldDeletedAccount();
        f.db.execute("drop table community_post_media");
        fixture.runCleanup(false);
        fixture.runCleanup(true);
        assertEquals(0, f.count("roam_stamp", "member_id", A));
    }

    private boolean proven(String key) {
        return f.db.queryForObject("select upload_receipt_proven from account_media_erasure where object_key=?", Boolean.class, key);
    }

    private static Map<String, Object> restored(Map<String, Object> row) {
        Map<String, Object> copy = new HashMap<>(row);
        copy.replaceAll((column, value) -> value instanceof java.time.LocalDateTime
                ? java.sql.Timestamp.valueOf((java.time.LocalDateTime) value) : value);
        return copy;
    }

    // ==================== 广场夹具 ====================

    private static final String HOST_PREFIX = "https://bucket.oss-fixture.example.com/";
    private static final String COMMUNITY = "migration_community_post_platform_20260909.sql";

    /** 广场全部真实表 + 真 mapper + 真擦除任务;注销服务改用真广场 mapper。 */
    private void withCommunity() throws Exception {
        for (String table : new String[] {"community_guideline_version", "community_guideline_ack", "community_post",
                "community_post_reference", "community_post_revision", "community_post_member_action", "community_post_command_receipt",
                "community_post_comment", "community_post_comment_action", "community_post_topic", "community_post_mention",
                "community_member_mute", "community_featured_entry", "community_post_enforcement", "community_post_appeal",
                "community_post_outbox", "community_notification", "community_notification_preference", "community_notification_actor",
                "community_member_governance_state", "community_search_document", "community_erasure_job"}) {
            f.db.execute(AccountFootprintErasureMySqlIT.createTable(table, COMMUNITY));
        }
        CommunityPostMapper mapper = f.sql.getMapper(CommunityPostMapper.class);
        ReflectionTestUtils.setField(f.service, "communityPostMapper", mapper);
        community = new CommunityPostServiceImpl(mapper, new CommunityPostLifecyclePolicy(), mock(IContentSafetyGate.class),
                mock(IAuditTaskService.class), mock(CommunityTrustService.class), mock(ICommunityMediaReceiptService.class));
        ReflectionTestUtils.setField(community, "mediaErasure", f.media);
        community.setTransactionManager(new DataSourceTransactionManager(f.source)); // 每行一个保存点,与生产一样
        ReflectionTestUtils.setField(community, "maintenanceClock", (Supplier<Date>) () -> new Date(now));
    }

    /** 与生产一样整轮在一个事务里。 */
    private void maintenance() {
        new TransactionTemplate(new DataSourceTransactionManager(f.source)).executeWithoutResult(status -> community.runMaintenance(50));
    }

    private long post(long author, String lifecycle) throws Exception {
        return f.insert("community_post", values("author_id", author, "post_type", "MOMENT", "audience", "PUBLIC", "comment_policy", "EVERYONE",
                "lifecycle", lifecycle, "safety_labels_json", "[]"));
    }

    private long orphaned(long owner, long post, long deleteAfter) throws Exception {
        long id = communityMedia(owner, post, key("jpg"), null, "ORPHANED");
        if (deleteAfter > 0) f.db.update("update community_post_media set delete_after=? where id=?", new Date(deleteAfter), id);
        return id;
    }

    private long job(long post, String trigger, int legalHold, long nextAttemptAt) throws Exception {
        return f.insert("community_erasure_job", values("post_id", post, "trigger_type", trigger, "legal_hold", legalHold,
                "state", "RETRY", "next_attempt_at", new Date(nextAttemptAt)));
    }

    private long deleteAfter(long id) {
        return f.db.queryForObject("select delete_after from community_post_media where id=?", java.sql.Timestamp.class, id).getTime();
    }

    private String retention(long id) {
        return f.db.queryForObject("select retention_state from community_post_media where id=?", String.class, id);
    }

    private void oldDeletedAccount() throws Exception {
        f.member(A);
        f.member(B);
        for (Source source : AccountMediaErasureService.SOURCES) {
            seedSource(source, A);
            seedSource(source, B);
        }
        String[] k = {key("jpg"), key("png"), key("jpg"), key("jpg")};
        long asset = register(A, key("jpg"), "APPROVED");
        long other = register(B, key("jpg"), "APPROVED");
        f.insert("roam_stamp", values("member_id", A, "pic_url", "https:\\/\\/x.example.com\\/upload%2F" + k[0].substring(7) + "_160.jpg"));
        f.insert("game_task_submission", values("member_id", A, "status", "APPROVED", "evidence_json",
                "{\"a\":\"" + k[1] + ";" + k[2] + "?Signature=a\",\"b\":[\"media-asset:" + asset + "\",\"media-asset:" + other + "\",\""
                        + k[3] + "\",\"/profile/upload/2026/12/22/abc_1.png\",\"https://thirdwx.qlogo.cn/mmopen/132\"]}"));
        f.db.update("update ums_member set del_flag=2, deregister_status='COMPLETED' where id=?", A);
        f.db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,complete_time,create_time)"
                + " values(1,?,'COMPLETED',?,?,?,?)", A, new Date(0), new Date(1000), new Date(2000), new Date(0));
    }
}
