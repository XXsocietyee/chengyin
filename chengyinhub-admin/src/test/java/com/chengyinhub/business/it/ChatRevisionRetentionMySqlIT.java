package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.mapper.AccountMediaErasureMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.ChatRevisionRetentionService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.business.task.ChatRevisionRetentionTask;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Method;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 群消息修改记录期限作业(chatRevisionRetentionTask)、客服查看与权限迁移,在真 MySQL 8 + 真 mapper XML 上。
 * 表结构取自仓库:base_schema 的 im_message / audit_task / account_deregistration / sys_menu / sys_role_menu,
 * 12-19 群聊扩展迁移、照片删除队列迁移,以及本 PR 的权限迁移(执行两次)。一类一库,结束 DROP 并回读确认。
 */
@Timeout(180)
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT", matches = "1")
class ChatRevisionRetentionMySqlIT {

    private static final String SUITE = "chat_revision_retention";
    private static final long DAY = 24L * 60 * 60 * 1000;
    private static final long GROUP = 7001L;
    private static final long SENDER = 5201L;
    private static final long ADMIN = 5202L;
    private static final String FILE = "upload/fedcba9876543210fedcba9876543210.jpg";

    private static DriverManagerDataSource dataSource;
    private static JdbcTemplate db;
    private static SqlSessionTemplate sql;

    @BeforeAll
    static void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8."), "必须使用 MySQL 8,实际 " + version);
        P0AcceptanceSchema.baseTables(db, "im_message", "audit_task", "account_deregistration", "sys_menu", "sys_role_menu",
                "sys_config");
        // 审核工作台菜单(权限迁移挂在它下面)
        db.update("insert into sys_menu(menu_name, parent_id, order_num, path, component, menu_type, perms)"
                + " values('审核工作台', 0, 2, 'audit', 'business/audit/index', 'C', 'business:audit:list')");
        P0AcceptanceSchema.migrations(dataSource, "migration_20261219_im_dm_gate_group_extras.sql",
                "migration_20261222_account_media_erasure.sql",
                "migration_20261222_im_revision_support_permission.sql",
                "migration_20261222_im_revision_support_permission.sql");
        sql = P0AcceptanceSchema.sql(dataSource, "ImGroupExtrasMapper", "AccountMediaErasureMapper");
    }

    @AfterAll
    static void cleanup() {
        if (db != null) P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void wipe() {
        for (String table : List.of("im_message_revision", "im_message", "audit_task", "account_media_erasure",
                "account_deregistration", "im_message_pin", "im_group_setting", "im_dm_request")) {
            db.execute("delete from " + table);
        }
    }

    // ==================== 迁移 ====================

    @Test
    void thePermissionMigrationAddsOneButtonForNoRoleAndCanRunTwice() {
        Map<String, Object> button = db.queryForMap("select m.menu_type, p.perms as parent from sys_menu m"
                + " join sys_menu p on p.menu_id = m.parent_id where m.perms = 'business:im:revision'");
        assertEquals("F", button.get("menu_type"));
        assertEquals("business:audit:list", button.get("parent"), "挂在审核工作台下");
        assertEquals(0, db.queryForObject("select count(*) from sys_role_menu rm join sys_menu m on m.menu_id = rm.menu_id"
                + " where m.perms = 'business:im:revision'", Integer.class), "不授给任何角色");
    }

    // ==================== 开关 ====================

    @Test
    void everythingOffChangesNothing() {
        seedEverything();
        String before = snapshot();
        task().run();
        assertEquals(before, snapshot());
    }

    @Test
    void countOnlyChangesNothingButCounts() {
        seedEverything();
        String before = snapshot();
        ChatRevisionRetentionTask task = task();
        enable(task, true);
        ReflectionTestUtils.setField(task, "deletedAccountCountEnabled", true);

        task.run();

        assertEquals(before, snapshot());
        ChatRevisionRetentionService.StepReport text = service().clearText(new Date(), cutoff(90), true, 500, 200);
        assertEquals(2, text.candidates);
        assertEquals(0, text.changed);
        assertEquals(2, text.skipped.get("count_only"));
        assertEquals(before, snapshot());
    }

    // ==================== 原文:90 天 ====================

    @Test
    void textIsClearedOnlyAfterItsPeriodAndTheRecalledPictureIsQueuedForTheSender() {
        long now = System.currentTimeMillis();
        long picture = message(SENDER, "");
        long dayAfter = revision(picture, ADMIN, "RECALL", "ADMIN", "https://cdn.example.invalid/" + FILE, null, now - 91 * DAY);
        long dayBefore = revision(message(SENDER, "new"), SENDER, "EDIT", "SENDER", "old", "new", now - 89 * DAY);
        ChatRevisionRetentionTask task = task();
        enable(task, false);

        task.run();

        assertTextGone(dayAfter);
        assertEquals("old", previous(dayBefore), "期满前一天不动");
        assertEquals(ADMIN, actor(dayAfter), "操作人照旧;原文归发送者");
        Map<String, Object> queued = db.queryForMap("select member_id, source, state from account_media_erasure where object_key=?", FILE);
        assertEquals(SENDER, ((Number) queued.get("member_id")).longValue(), "文件归消息发送者,不归撤回它的管理员");
        assertEquals("im_message_revision.previous_content", queued.get("source"));
        assertEquals("PENDING", queued.get("state"));
        assertEquals(2, count("select count(*) from im_message_revision"), "原文清空,行还在");
    }

    // ==================== 整行:180 天 ====================

    @Test
    void rowIsDeletedOnlyAfterItsPeriodAndOnlyOnceItsTextIsGone() {
        long now = System.currentTimeMillis();
        long dayAfter = revision(message(SENDER, ""), SENDER, "RECALL", "SENDER", null, null, now - 181 * DAY);
        long dayBefore = revision(message(SENDER, ""), SENDER, "RECALL", "SENDER", null, null, now - 179 * DAY);
        long withText = revision(message(SENDER, "b"), SENDER, "EDIT", "SENDER", "a", "b", now - 200 * DAY);
        ChatRevisionRetentionTask task = task();
        ReflectionTestUtils.setField(task, "rowEnabled", true);
        ReflectionTestUtils.setField(task, "rowCountOnly", false);

        task.run();

        assertFalse(exists(dayAfter));
        assertTrue(exists(dayBefore), "期满前一天不删");
        assertTrue(exists(withText), "原文一步没开:还带原文的行不删(文件地址不能随行丢掉)");
        ChatRevisionRetentionService.StepReport report = service().deleteRows(new Date(), cutoff(180), true, 500, 200);
        assertEquals(1, report.skipped.get("text_not_cleared_yet"));

        enable(task, false);
        task.run();
        assertFalse(exists(withText), "原文一步先清,同一轮整行一步再删");
    }

    @Test
    void periodsOutsideTheRulesRefuseAndAreNotRaisedSilently() {
        long now = System.currentTimeMillis();
        long oldRow = revision(message(SENDER, ""), SENDER, "RECALL", "SENDER", null, null, now - 250 * DAY);
        long oldText = revision(message(SENDER, "n"), SENDER, "EDIT", "SENDER", "o", "n", now - 100 * DAY);
        ChatRevisionRetentionTask rowTooShort = task();
        enable(rowTooShort, false);
        ReflectionTestUtils.setField(rowTooShort, "rowDays", 179);

        rowTooShort.run();

        assertTrue(exists(oldRow), "整行期限低于 180:整行一步拒绝,不改成 180 再跑");
        assertTextGone(oldText); // 原文一步照常(90 不长于 179)

        long newerText = revision(message(SENDER, "n2"), SENDER, "EDIT", "SENDER", "o2", "n2", now - 100 * DAY);
        ChatRevisionRetentionTask textTooLong = task();
        enable(textTooLong, false);
        ReflectionTestUtils.setField(textTooLong, "textDays", 200);

        textTooLong.run();

        assertEquals("o2", previous(newerText), "原文期限长于整行期限:原文一步拒绝");
        assertFalse(exists(oldRow), "整行一步照常");
    }

    // ==================== 举报 ====================

    @Test
    void anOpenReportKeepsTextAndRowUntilItIsClosedThenTheNextRunClearsThem() {
        long now = System.currentTimeMillis();
        long pending = message(SENDER, "x");
        long escalated = message(SENDER, "y");
        long justClosed = message(SENDER, "z");
        long rPending = revision(pending, SENDER, "EDIT", "SENDER", "p-old", "x", now - 300 * DAY);
        long rEscalated = revision(escalated, SENDER, "EDIT", "SENDER", "e-old", "y", now - 300 * DAY);
        long rJustClosed = revision(justClosed, SENDER, "EDIT", "SENDER", "j-old", "z", now - 300 * DAY);
        long report = report(pending, 0, now);
        report(escalated, 3, now);
        report(justClosed, 2, now - 2 * 60_000L); // 结案 2 分钟:裁决还能撤回
        ChatRevisionRetentionTask task = task();
        enable(task, false);

        task.run();

        for (long id : new long[] {rPending, rEscalated, rJustClosed}) {
            assertTrue(exists(id), "有未结举报:行不删");
            assertNotNull(previous(id), "有未结举报:原文不清");
        }

        db.update("update audit_task set status=1, update_time=? where id=?", new Timestamp(now - 60 * 60_000L), report);
        task.run();
        assertFalse(exists(rPending), "结案且期限已过:下一轮清原文、删行");
        assertTrue(exists(rEscalated));
    }

    // ==================== 重复、并发、批次 ====================

    @Test
    void aRepeatedRunChangesNothingMore() {
        seedEverything();
        ChatRevisionRetentionTask task = task();
        enable(task, false);
        task.run();
        String once = snapshot();
        task.run();
        assertEquals(once, snapshot());
    }

    @Test
    void twoRunsAtTheSameTimeChangeEveryRowOnce() throws Exception {
        long now = System.currentTimeMillis();
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < 40; i++) {
            ids.add(revision(message(SENDER, "n" + i), SENDER, "EDIT", "SENDER", "o" + i, "n" + i, now - 100 * DAY));
        }
        ChatRevisionRetentionService first = service();
        ChatRevisionRetentionService second = service();
        CountDownLatch go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<ChatRevisionRetentionService.StepReport> a = pool.submit(() -> {
                go.await();
                return first.clearText(new Date(), cutoff(90), false, 5, 100);
            });
            Future<ChatRevisionRetentionService.StepReport> b = pool.submit(() -> {
                go.await();
                return second.clearText(new Date(), cutoff(90), false, 5, 100);
            });
            go.countDown();
            int changed = a.get(60, TimeUnit.SECONDS).changed + b.get(60, TimeUnit.SECONDS).changed;
            assertEquals(40, changed, "每行只被一条语句改到");
        } finally {
            pool.shutdownNow();
        }
        ids.forEach(this::assertTextGone);
    }

    @Test
    void theBatchLimitLeavesTheRestForTheNextRun() {
        long now = System.currentTimeMillis();
        for (int i = 0; i < 5; i++) {
            revision(message(SENDER, "n" + i), SENDER, "EDIT", "SENDER", "o" + i, "n" + i, now - 100 * DAY);
        }
        ChatRevisionRetentionService.StepReport first = service().clearText(new Date(), cutoff(90), false, 2, 2);
        assertEquals(4, first.changed);
        assertEquals(1, first.skipped.get("batch_limit_next_run"));
        assertEquals(1, count("select count(*) from im_message_revision where previous_content is not null"));

        ChatRevisionRetentionService.StepReport second = service().clearText(new Date(), cutoff(90), false, 2, 2);
        assertEquals(1, second.changed);
        assertNull(second.skipped.get("batch_limit_next_run"));
    }

    // ==================== 变更流 ====================

    /** 客户端拿着旧位置来问:删掉的行不再出现,之后改过的消息一条不少,位置不倒退,新行的 id 也不会重用。 */
    @Test
    void aClientWithAnOldChangePositionGetsACorrectAnswerAfterRowsWereDeleted() throws Exception {
        long now = System.currentTimeMillis();
        long m1 = message(SENDER, "");
        long m2 = message(SENDER, "");
        long m3 = message(SENDER, "c");
        long m4 = message(SENDER, "d");
        long r1 = revision(m1, SENDER, "RECALL", "SENDER", null, null, now - 300 * DAY);
        long r2 = revision(m2, SENDER, "RECALL", "SENDER", null, null, now - 200 * DAY);
        long r3 = revision(m3, SENDER, "EDIT", "SENDER", "c0", "c", now - 2 * DAY);
        long r4 = revision(m4, SENDER, "EDIT", "SENDER", "d0", "d", now - DAY);
        ChatRevisionRetentionTask task = task();
        enable(task, false);
        task.run();
        assertFalse(exists(r1));
        assertFalse(exists(r2));

        for (long position : new long[] {0L, r1, r2}) {
            Map<String, Object> answer = changes(position, m1, m2, m3, m4);
            assertEquals(List.of(m3, m4), ids(answer), "位置 " + position + ":删掉的行不再出现,之后的变更一条不少");
            assertEquals(r4, answer.get("nextChangeId"));
            assertEquals(false, answer.get("changesHasMore"));
        }
        Map<String, Object> current = changes(r4, m1, m2, m3, m4);
        assertEquals(List.of(), ids(current));
        assertEquals(r4, current.get("nextChangeId"), "位置不倒退");

        long r5 = revision(m3, SENDER, "EDIT", "SENDER", "c", "c2", now);
        assertTrue(r5 > r4, "InnoDB 不重用删掉的 id");
        Map<String, Object> next = changes(r4, m1, m2, m3, m4);
        assertEquals(List.of(m3), ids(next), "删行之后新写的变更照样送到");
        assertEquals(r5, next.get("nextChangeId"));
    }

    // ==================== 客服查看 ====================

    @Test
    void supportSeesEveryChangeOfOneMessageWithItsPeriods() {
        long now = System.currentTimeMillis();
        long message = message(SENDER, "");
        long edit = revision(message, SENDER, "EDIT", "SENDER", "first", "second", now - 10 * DAY);
        long recall = revision(message, ADMIN, "RECALL", "ADMIN", "second", null, now - 9 * DAY);
        revision(message(SENDER, "other"), SENDER, "EDIT", "SENDER", "o", "other", now);
        report(message, 0, now);

        Map<String, Object> view = service().listForSupport(message, new Date());

        assertEquals(message, view.get("messageId"));
        assertEquals(true, view.get("openReport"));
        assertEquals(90, view.get("textDays"));
        assertEquals(180, view.get("rowDays"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = (List<Map<String, Object>>) view.get("revisions");
        assertEquals(2, rows.size(), "只有这一条消息的记录");
        assertEquals(edit, ((Number) rows.get(0).get("revisionId")).longValue());
        assertEquals("first", rows.get(0).get("previousContent"));
        assertEquals("second", rows.get(0).get("newContent"));
        assertEquals("EDIT", rows.get(0).get("action"));
        assertEquals(recall, ((Number) rows.get(1).get("revisionId")).longValue());
        assertEquals("ADMIN", rows.get(1).get("actorRole"));
        assertEquals(ADMIN, ((Number) rows.get(1).get("actorMemberId")).longValue());
        assertEquals(SENDER, ((Number) rows.get(1).get("senderId")).longValue());
        assertNotNull(rows.get(1).get("textUntil"));
        assertNotNull(rows.get(1).get("rowUntil"));
        assertEquals(List.of(), ((List<?>) service().listForSupport(999_999L, new Date()).get("revisions")));
    }

    // ==================== 工具 ====================

    private static ChatRevisionRetentionService service() {
        ChatRevisionRetentionService service = new ChatRevisionRetentionService();
        ReflectionTestUtils.setField(service, "extrasMapper", sql.getMapper(ImGroupExtrasMapper.class));
        AccountMediaErasureService media = new AccountMediaErasureService();
        ReflectionTestUtils.setField(media, "mapper", sql.getMapper(AccountMediaErasureMapper.class));
        ReflectionTestUtils.setField(service, "mediaErasure", media);
        return service;
    }

    private static ChatRevisionRetentionTask task() {
        ChatRevisionRetentionTask task = new ChatRevisionRetentionTask();
        ReflectionTestUtils.setField(task, "service", service());
        return task;
    }

    private static void enable(ChatRevisionRetentionTask task, boolean countOnly) {
        ReflectionTestUtils.setField(task, "textEnabled", true);
        ReflectionTestUtils.setField(task, "textCountOnly", countOnly);
        ReflectionTestUtils.setField(task, "rowEnabled", true);
        ReflectionTestUtils.setField(task, "rowCountOnly", countOnly);
    }

    /** 两行原文到期(其一被举报挡住但另一条消息),两行整行到期,一行新的。 */
    private void seedEverything() {
        long now = System.currentTimeMillis();
        revision(message(SENDER, "n"), SENDER, "EDIT", "SENDER", "o", "n", now - 100 * DAY);
        revision(message(SENDER, ""), ADMIN, "RECALL", "ADMIN", "https://cdn.example.invalid/" + FILE, null, now - 120 * DAY);
        revision(message(SENDER, ""), SENDER, "RECALL", "SENDER", null, null, now - 200 * DAY);
        revision(message(SENDER, ""), SENDER, "RECALL", "SENDER", null, null, now - 250 * DAY);
        revision(message(SENDER, "fresh"), SENDER, "EDIT", "SENDER", "f0", "fresh", now - DAY);
        db.update("insert into account_deregistration(member_id, status, apply_time, execute_after, complete_time, create_time)"
                + " values(?, 'COMPLETED', now(), now(), now(), now())", SENDER);
    }

    /** 第一行:修改记录(含原文);后面:删除队列。 */
    private static String snapshot() {
        return db.queryForList("select * from im_message_revision order by id") + "\n"
                + db.queryForList("select member_id, object_key, source from account_media_erasure order by id") + "\n"
                + db.queryForList("select id, sender_id, content from im_message order by id");
    }

    private Map<String, Object> changes(long position, long... messages) throws Exception {
        ImServiceImpl im = new ImServiceImpl();
        ReflectionTestUtils.setField(im, "groupExtrasMapper", sql.getMapper(ImGroupExtrasMapper.class));
        ImMessageMapper messageMapper = mock(ImMessageMapper.class);
        when(messageMapper.selectVisibleByIds(eq(GROUP), anyLong(), anyList())).thenAnswer(call -> {
            List<ImMessage> out = new ArrayList<>();
            for (Object id : (List<?>) call.getArgument(2)) {
                ImMessage m = new ImMessage();
                m.setId(((Number) id).longValue());
                m.setConversationId(GROUP);
                m.setSenderId(SENDER);
                m.setMsgType(ImMessage.MSG_TEXT);
                m.setStatus(ImMessage.STATUS_NORMAL);
                out.add(m);
            }
            return out;
        });
        ReflectionTestUtils.setField(im, "messageMapper", messageMapper);
        ReflectionTestUtils.setField(im, "umsMemberService", mock(IUmsMemberService.class));
        Method putChanges = ImServiceImpl.class.getDeclaredMethod("putChanges", Map.class, Long.class, Long.class, Long.class);
        putChanges.setAccessible(true);
        Map<String, Object> res = new HashMap<>();
        putChanges.invoke(im, res, GROUP, ADMIN, position);
        return res;
    }

    @SuppressWarnings("unchecked")
    private static List<Long> ids(Map<String, Object> answer) {
        List<Long> out = new ArrayList<>();
        for (ImMessage m : (List<ImMessage>) answer.get("changes")) out.add(m.getId());
        return out;
    }

    private static long message(long sender, String content) {
        return insert("insert into im_message(conversation_id, sender_id, receiver_id, msg_type, content, status, check_status,"
                + " create_time) values(?, ?, 0, 1, ?, 0, 1, now())", GROUP, sender, content);
    }

    private static long revision(long message, long actor, String action, String role, String previous, String next, long at) {
        return insert("insert into im_message_revision(message_id, conversation_id, actor_member_id, action, actor_role,"
                + " previous_content, previous_extra_json, new_content, create_time) values(?, ?, ?, ?, ?, ?, ?, ?, ?)",
                message, GROUP, actor, action, role, previous, previous == null ? null : "{\"k\":1}", next, ts(at));
    }

    private static long report(long message, int status, long updatedAt) {
        return insert("insert into audit_task(biz_type, biz_id, submitter_id, source_type, status, submitted_at, create_time,"
                + " update_time) values('IM_MESSAGE', ?, ?, 'REPORT', ?, now(), now(), ?)", message, ADMIN, status, ts(updatedAt));
    }

    private void assertTextGone(long id) {
        Map<String, Object> row = db.queryForMap("select previous_content, previous_extra_json, new_content"
                + " from im_message_revision where id=?", id);
        row.values().forEach(value -> assertNull(value, "原文未清:" + id));
    }

    private static String previous(long id) {
        return db.queryForObject("select previous_content from im_message_revision where id=?", String.class, id);
    }

    private static long actor(long id) {
        return db.queryForObject("select actor_member_id from im_message_revision where id=?", Long.class, id);
    }

    private static boolean exists(long id) {
        return count("select count(*) from im_message_revision where id=" + id) == 1;
    }

    private static int count(String query) {
        return db.queryForObject(query, Integer.class);
    }

    private static Date cutoff(int days) {
        return new Date(System.currentTimeMillis() - days * DAY);
    }

    private static Timestamp ts(long millis) {
        return new Timestamp(millis / 1000 * 1000);
    }

    private static long insert(String statement, Object... args) {
        org.springframework.jdbc.support.GeneratedKeyHolder keys = new org.springframework.jdbc.support.GeneratedKeyHolder();
        db.update(c -> {
            PreparedStatement ps = c.prepareStatement(statement, Statement.RETURN_GENERATED_KEYS);
            for (int i = 0; i < args.length; i++) ps.setObject(i + 1, args[i]);
            return ps;
        }, keys);
        return keys.getKey().longValue();
    }
}
