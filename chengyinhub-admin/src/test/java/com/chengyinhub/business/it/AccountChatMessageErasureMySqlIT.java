package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.RoamHangout;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.AccountMediaErasureMapper;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImDmRequestMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageErasureHoldMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.mapper.ImPollMapper;
import com.chengyinhub.business.mapper.RoamHangoutMapper;
import com.chengyinhub.business.service.AccountMediaStorage;
import com.chengyinhub.business.service.IImSendPolicyService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.impl.AccountChatMessageEraser;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.business.service.impl.JoinedAccounts;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 注销清空本人发出的聊天消息,跑在真 MySQL 与仓库真实 DDL 上:群聊、单聊、俱乐部群与队伍群、每种消息、
 * 编辑与撤回的留痕原文、每种未了结事项(含法律保全)结案前后、别人看到的列表 / 分页 / 增量 / 变更流 / 未读 / 已读位 /
 * 会话列表 / 私信请求预览 / 置顶 / 搜索、开关三态、大量消息与中途停下、一条坏行、撤销的注销、并入账号、两轮同时跑,
 * 以及别人的消息逐字节不变。全部是合成数据。
 */
class AccountChatMessageErasureMySqlIT {
    private static final String SUITE = "account_chat_erasure";
    private static final long A = 501;      // 注销的人
    private static final long B = 502;      // 别人(读者)
    private static final long C = 503;      // 别人(群成员)
    private static final long J = 504;      // 并入 A 的停用账号
    private static final long SHOP = 505;   // 商家账号
    private static final long DEREG = 9001;
    private static final long GROUP = 801;  // 局群
    private static final long DM = 802;     // A 与 B 单聊
    private static final long DM_SHOP = 803;// A 与商家单聊
    private static final long CS = 804;     // A 的客服会话
    private static final long DM_JB = 805;  // J 与 B 单聊
    private static final long CLUB = 806;   // 俱乐部群
    private static final long TEAM = 807;   // 队伍群
    private static final long K = 506;      // 另一位注销的人
    private static final long DEREG_K = 9002;
    private static final String KEY_A = "upload/" + "a".repeat(32) + ".jpg";
    private static final String KEY_HELD = "upload/" + "b".repeat(32) + ".jpg";
    private static final String KEY_B = "upload/" + "c".repeat(32) + ".jpg";
    private static final String KEY_R = "upload/" + "e".repeat(32) + ".jpg"; // A 撤回的图片,原文只在留痕里
    private static final String URL = "https://cdn.fixture.example.invalid/";

    private JdbcTemplate db;
    private DriverManagerDataSource source;
    private SqlSessionTemplate sql;
    private ImServiceImpl im;
    private final AtomicInteger ids = new AtomicInteger(1000);

    @BeforeEach
    void open() throws Exception {
        source = new DriverManagerDataSource(MybatisItDatabase.url(SUITE) + "&sessionVariables=FOREIGN_KEY_CHECKS=0",
                MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        for (Map<String, Object> table : db.queryForList("select table_name as name from information_schema.tables"
                + " where table_schema=database()")) {
            db.execute("drop table `" + table.get("name") + "`");
        }
        P0AcceptanceSchema.baseTables(db, "ums_member", "account_deregistration", "audit_task", "oms_order", "mms_merchant",
                "refund_application", "cms_activity", "cms_registration", "coop_complaint", "sys_config");
        P0AcceptanceSchema.migrations(source, "migration_app_open_id.sql", "migration_im.sql",
                "migration_im_send_idempotency_20260913.sql", "migration_20261012_im_media_visibility.sql",
                "migration_20261219_im_dm_gate_group_extras.sql",
                "migration_20261012_app_media_asset.sql", "migration_20261012_app_media_asset_namespaces.sql",
                "migration_20261109_app_media_provenance.sql", "migration_20261222_account_media_erasure.sql");
        db.execute(AccountFootprintErasureMySqlIT.createTable("im_poll", "migration_content_draft_im_poll_20260828.sql"));
        db.execute(AccountFootprintErasureMySqlIT.createTable("im_poll_option", "migration_content_draft_im_poll_20260828.sql"));
        db.execute(AccountFootprintErasureMySqlIT.createTable("im_poll_vote", "migration_content_draft_im_poll_20260828.sql"));
        db.execute(AccountFootprintErasureMySqlIT.createTable("cms_support_ticket", "migration_20261203_support_ticket.sql"));
        db.execute(AccountFootprintErasureMySqlIT.createTable("account_link_audit", "migration_20261222_account_link.sql"));
        migrate();
        migrate(); // 可重复执行
        sql = PersistenceMappers.of(source);
        im = imService();
        seed();
    }

    private void migrate() {
        P0AcceptanceSchema.migrations(source, "migration_20261222_deregister_chat_messages.sql");
    }

    // ==================== 开关 ====================

    @Test
    void offAndCountOnlyChangeNothing() {
        Map<String, String> before = snapshot();
        AccountChatMessageEraser off = eraser(false, true, media());
        off.markPending(DEREG);
        off.afterDeregistration(DEREG, A);
        assertEquals(0, off.followUp(new Date()));
        assertEquals(before, snapshot(), "关着:一行不动");

        AccountChatMessageEraser counting = eraser(true, true, media());
        assertFalse(counting.writes());
        counting.markPending(DEREG);
        counting.afterDeregistration(DEREG, A);
        assertEquals(0, counting.followUp(new Date()));
        assertEquals(before, snapshot(), "只计数:一行不动");
        assertNull(db.queryForObject("select chat_erasure from account_deregistration where id=?", String.class, DEREG));
    }

    @Test
    void accountsDeletedWithTheSwitchOffAreNeverTouchedByTheFollowUp() {
        Map<String, String> before = snapshot();
        assertEquals(0, eraser(true, false, media()).followUp(new Date()), "没有「待清」记号的旧注销不清");
        assertEquals(before, snapshot());
        assertEquals(10L, countingQuery(), "文档里的存量计数查询:A 的 10 条(不含撤回)");
    }

    // ==================== 开着 ====================

    @Test
    void everyKindIsEmptiedAndOthersSeeTheSameListPagingUnreadAndChangeFeed() {
        Map<String, Object> listBefore = im.listMessages(B, GROUP, null, 3, null, 0L);
        Map<String, Object> fullBefore = im.listMessages(B, GROUP, null, 50);
        Map<String, Object> afterBefore = im.listMessages(B, GROUP, null, 50, 0L);
        List<Map<String, Object>> unreadBefore = db.queryForList(
                "select conversation_id, member_id, unread_count, last_read_msg_id, last_read_visible_at from im_conversation_member order by id");
        Map<String, String> othersBefore = othersSnapshot();

        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG);
        complete();
        on.afterDeregistration(DEREG, A);

        // 每种消息:文本、通过审核的图片、违规屏蔽、位置卡片、投票都换成同一句;撤回的保持撤回;审核中的图片等结论
        for (long id : new long[]{1, 2, 4, 5, 6, 10, 11, 12, 21}) {
            assertErased(id);
        }
        Map<String, Object> recalled = db.queryForMap("select status+0 as status, content, extra_json from im_message where id=3");
        assertEquals(1, ((Number) recalled.get("status")).intValue());
        assertEquals("", recalled.get("content"));
        assertEquals(2, db.queryForObject("select status+0 from im_message where id=4", Integer.class), "屏蔽的仍屏蔽");
        Map<String, Object> pending = db.queryForMap("select msg_type+0 as msg_type, content from im_message where id=7");
        assertEquals(2, ((Number) pending.get("msg_type")).intValue());
        assertEquals(URL + KEY_A.replace("a", "d"), pending.get("content"), "审核中的图片先不动");
        assertEquals("PENDING", chatState());

        // 投票:别人的票、选项个数与顺序保留;题目与选项文字换成中性文字,投票关闭
        assertEquals("消息已删除", db.queryForObject("select question from im_poll where id=1", String.class));
        assertEquals("CLOSED", db.queryForObject("select status from im_poll where id=1", String.class));
        assertEquals(List.of("选项 1", "选项 2"), db.queryForList("select content from im_poll_option where poll_id=1 order by position", String.class));
        assertEquals(2, db.queryForObject("select count(*) from im_poll_vote where poll_id=1", Integer.class));
        assertEquals("消息已删除", db.queryForObject("select question from im_poll where id=2", String.class), "没发出去的投票也清");

        // 别人看到的:同样的条数、顺序、游标与 hasMore;清空的不带名字与头像
        assertSamePaging(listBefore, im.listMessages(B, GROUP, null, 3, null, 0L));
        assertSamePaging(fullBefore, im.listMessages(B, GROUP, null, 50));
        assertSamePaging(afterBefore, im.listMessages(B, GROUP, null, 50, 0L));
        for (Object row : (List<?>) im.listMessages(B, GROUP, null, 50).get("list")) {
            ImMessage m = (ImMessage) row;
            if (m.getSenderId() == A && m.getStatus() == 1) {
                assertEquals("", m.getContent(), "撤回的保持撤回");
            } else if (m.getSenderId() == A) {
                assertEquals("消息已删除", m.getContent());
                assertEquals(1, m.getMsgType());
                assertNull(m.getSenderName());
                assertNull(m.getSenderAvatar());
            } else {
                assertEquals("名字-" + m.getSenderId(), m.getSenderName());
            }
        }
        Map<String, Object> changes = im.listMessages(B, GROUP, null, 50, null, 0L);
        assertEquals(30L, ((Number) changes.get("nextChangeId")).longValue(), "变更流位置不变");
        assertEquals(1, ((List<?>) changes.get("changes")).size());
        assertEquals(unreadBefore, db.queryForList(
                "select conversation_id, member_id, unread_count, last_read_msg_id, last_read_visible_at from im_conversation_member order by id"),
                "未读数与已读位不变");
        im.markRead(B, GROUP, 6L); // 清空的消息仍可作已读截止点
        assertEquals(6L, db.queryForObject("select last_read_msg_id from im_conversation_member where conversation_id=? and member_id=?",
                Long.class, GROUP, B));

        // 会话列表(读者看到的最新可见消息)与后台读的会话摘要
        Map<Long, Map<String, Object>> rows = new LinkedHashMap<>();
        for (Map<String, Object> row : im.listConversations(B)) rows.put(((Number) row.get("conversationId")).longValue(), row);
        assertEquals("消息已删除", rows.get(DM).get("lastMsgText"));
        assertEquals(1, ((Number) rows.get(DM).get("lastMsgType")).intValue());
        assertEquals("消息已删除", db.queryForObject("select last_msg_text from im_conversation where id=?", String.class, DM));
        assertEquals("B 最后说的", db.queryForObject("select last_msg_text from im_conversation where id=?", String.class, GROUP),
                "最新一条是别人的，摘要不动");

        // 群内搜索:搜不到清空的消息,别人的照常
        ImMessageMapper messages = sql.getMapper(ImMessageMapper.class);
        assertTrue(messages.searchGroupMessages(GROUP, B, "消息已删除", null, null, null, null, 50).isEmpty());
        assertTrue(messages.searchGroupMessages(GROUP, B, "秘密", null, null, null, null, 50).isEmpty());
        assertEquals(1, messages.searchGroupMessages(GROUP, B, "B 说", null, null, null, null, 50).size());

        // 文件:A 的图片排队;别人的消息原样
        assertEquals(List.of(KEY_A, KEY_HELD), db.queryForList(
                "select object_key from account_media_erasure where member_id=? order by object_key", String.class, A));
        assertEquals(othersBefore, othersSnapshot(), "别人的消息逐字节不变");

        // 审核有结论后,补清把剩下的清完并结案
        db.update("update im_message set check_status=1, visible_at=now(6) where id=7");
        assertEquals(1, on.followUp(new Date()));
        assertErased(7);
        assertEquals("DONE", chatState());
        Map<String, String> settled = snapshot();
        assertEquals(0, on.followUp(new Date()));
        on.afterDeregistration(DEREG, A);
        assertEquals(settled, snapshot(), "重跑没有变化");
    }

    @Test
    void openMattersKeepTheOriginalOutOfSightUntilClosedThenTheFollowUpFinishesThem() {
        db.update("insert into audit_task(id,biz_type,biz_id,source_type,status,submitted_at,version) values(1,'IM_MESSAGE',1,'report',0,now(),1)");
        db.update("insert into cms_support_ticket(id,ticket_no,member_id,ticket_type,contact,content,status) values(1,'T1',?,'consult','x','y',1)", A);
        db.update("insert into mms_merchant(id,member_id,status,del_flag) values(1,?,1,0)", SHOP);
        db.update("insert into oms_order(id,order_sn,member_id,mms_merchant_id,status,aftersale_status,del_flag) values(1,'O1',?,1,5,2,0)", A);
        Map<String, String> othersBefore = othersSnapshot();

        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG);
        complete();
        on.afterDeregistration(DEREG, A);

        // 成员看到的与清空的一样;原文只在留证表
        for (long id : new long[]{1, 10, 11, 12}) assertErased(id);
        Map<Long, String> held = new LinkedHashMap<>();
        for (Map<String, Object> row : db.queryForList("select message_id, hold_reason from im_message_erasure_hold order by message_id")) {
            held.put(((Number) row.get("message_id")).longValue(), (String) row.get("hold_reason"));
        }
        assertEquals(Map.of(1L, "REPORT", 10L, "ORDER", 11L, "ORDER", 12L, "SUPPORT_TICKET"), held);
        assertEquals("A 的秘密", db.queryForObject("select content from im_message_erasure_hold where message_id=1", String.class));
        assertEquals(URL + KEY_HELD, db.queryForObject("select content from im_message_erasure_hold where message_id=11", String.class));
        assertEquals(List.of(), db.queryForList("select object_key from account_media_erasure where object_key=?", String.class, KEY_HELD),
                "留证的消息文件不排队");
        for (Object row : (List<?>) im.listMessages(B, GROUP, null, 50).get("list")) {
            ImMessage m = (ImMessage) row;
            if (m.getId() == 1) assertEquals("消息已删除", m.getContent());
        }

        // 都没结案:补清不动
        Map<String, String> waiting = snapshot();
        assertEquals(0, on.followUp(new Date()));
        assertEquals(waiting, snapshot());

        // 举报结案(驳回=违规成立):释放
        db.update("update audit_task set status=2 where id=1");
        assertEquals(1, on.followUp(new Date()));
        assertEquals(0, db.queryForObject("select count(*) from im_message_erasure_hold where message_id=1", Integer.class));
        // 客服工单完结
        db.update("update cms_support_ticket set status=2 where id=1");
        assertEquals(1, on.followUp(new Date()));
        // 订单售后结束:单聊里两条一起释放,图片这时才排队
        db.update("update oms_order set aftersale_status=4 where id=1");
        assertEquals(2, on.followUp(new Date()));
        assertEquals(0, db.queryForObject("select count(*) from im_message_erasure_hold", Integer.class));
        assertEquals(List.of(KEY_HELD), db.queryForList("select object_key from account_media_erasure where object_key=?", String.class, KEY_HELD));
        assertEquals(othersBefore, othersSnapshot());
    }

    @Test
    void complaintsRefundsAndRegistrationsWithAHostHoldTheDirectChat() {
        db.update("insert into cms_activity(id,member_id,status,del_flag) values(1,?,1,0)", SHOP);
        String[][] matters = {
                {"insert into coop_complaint(id,topic_id,reporter_member_id,respondent_member_id,status,del_flag) values(1,1," + A + "," + SHOP + ",1,0)",
                        "update coop_complaint set status=3 where id=1"},
                {"insert into refund_application(id,source_type,source_id,owner_type,owner_id,member_id,status,payout_status,del_flag) values(1,'registration',1,2,1," + A + ",1,2,0)",
                        "update refund_application set payout_status=4 where id=1"},
                {"insert into cms_registration(id,registration_no,owner_type,owner_id,ticket_id,ticket_price,member_id,original_amount,total_amount,payable_amount,pay_expire_time,payment_status)"
                        + " values(1,'R1',2,1,1,0," + A + ",0,0,0,now(),1)",
                        "update cms_registration set payment_status=4 where id=1"}};
        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG);
        complete();
        for (String[] matter : matters) {
            db.update("delete from im_message_erasure_hold");
            db.update("update im_message set msg_type=1, content='A 对商家说', extra_json=null where id=10");
            db.update(matter[0]);
            db.update("update account_deregistration set chat_erasure='PENDING' where id=?", DEREG);
            on.followUp(new Date());
            assertErased(10);
            assertEquals(1, db.queryForObject("select count(*) from im_message_erasure_hold where message_id=10 and hold_reason='ORDER'",
                    Integer.class), matter[0]);
            db.update(matter[1]);
            on.followUp(new Date());
            assertEquals(0, db.queryForObject("select count(*) from im_message_erasure_hold where message_id=10", Integer.class), matter[1]);
        }
    }

    @Test
    void aJoinedAccountsMessagesAreEmptiedWithTheAccount() {
        db.update("insert into account_link_audit(survivor_member_id,retired_member_id,requested_by_member_id,create_time) values(?,?,?,now())", A, J, A);
        Map<String, String> othersBefore = othersSnapshot();
        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG);
        complete();
        on.afterDeregistration(DEREG, A);
        assertErased(30);
        assertEquals(othersBefore, othersSnapshot());
    }

    @Test
    void manyMessagesGoInSmallBatchesAndAStopInTheMiddleIsFinishedByTheFollowUp() {
        List<Object[]> rows = new ArrayList<>();
        for (int i = 0; i < 1500; i++) {
            rows.add(new Object[]{10_000 + i, DM, A, B, 1, "很多-" + i, null, 0, 1});
        }
        db.batchUpdate("insert into im_message(id,conversation_id,sender_id,receiver_id,msg_type,content,extra_json,status,check_status,create_time,visible_at)"
                + " values(?,?,?,?,?,?,?,?,?,now(6),now(6))", rows);
        Map<String, String> othersBefore = othersSnapshot();
        AccountMediaErasureService media = spy(media());
        AtomicInteger calls = new AtomicInteger();
        doAnswer(call -> {
            if (calls.incrementAndGet() == 4) throw new Stop(); // 进程在半路停下;不是坏行,不逐条重试
            return call.callRealMethod();
        }).when(media).collectChatFiles(anyLong(), any());
        AccountChatMessageEraser on = eraser(true, false, media);
        on.markPending(DEREG);
        complete();
        assertThrows(Stop.class, () -> on.afterDeregistration(DEREG, A));
        int left = db.queryForObject("select count(*) from im_message where sender_id=? and (extra_json is null or extra_json != '{\"deletedMessage\":true}') and status != 1",
                Integer.class, A);
        assertTrue(left > 0 && left < 1500, "前三批已提交，第四批整批回滚:" + left);
        assertEquals("PENDING", chatState());
        db.update("update im_message set check_status=1 where id=7");
        on.followUp(new Date());
        assertEquals(0, db.queryForObject("select count(*) from im_message where sender_id=? and (extra_json is null or extra_json != '{\"deletedMessage\":true}') and status != 1",
                Integer.class, A));
        assertEquals("DONE", chatState());
        assertEquals(othersBefore, othersSnapshot());
    }

    @Test
    void twoRunsAtTheSameTimeEmptyEachMessageOnce() throws Exception {
        db.update("insert into audit_task(id,biz_type,biz_id,source_type,status,submitted_at,version) values(1,'IM_MESSAGE',1,'report',0,now(),1)");
        List<Object[]> rows = new ArrayList<>();
        for (int i = 0; i < 800; i++) rows.add(new Object[]{20_000 + i, GROUP, A, 0, 1, "并发-" + i, null, 0, 1});
        db.batchUpdate("insert into im_message(id,conversation_id,sender_id,receiver_id,msg_type,content,extra_json,status,check_status,create_time,visible_at)"
                + " values(?,?,?,?,?,?,?,?,?,now(6),now(6))", rows);
        db.update("update im_message set check_status=1 where id=7");
        eraser(true, false, media()).markPending(DEREG);
        complete();
        Map<String, String> othersBefore = othersSnapshot();
        CyclicBarrier start = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Future<Integer>> runs = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            AccountChatMessageEraser each = eraser(true, false, media());
            runs.add(pool.submit((Callable<Integer>) () -> { start.await(); return each.followUp(new Date()); }));
        }
        int total = 0;
        for (Future<Integer> run : runs) total += run.get(60, TimeUnit.SECONDS);
        pool.shutdown();
        assertEquals(0, db.queryForObject("select count(*) from im_message where sender_id=? and (extra_json is null or extra_json != '{\"deletedMessage\":true}') and status != 1",
                Integer.class, A));
        assertEquals(800 + 10, total, "每条只算一次");
        assertEquals(1, db.queryForObject("select count(*) from im_message_erasure_hold", Integer.class));
        assertEquals(1, db.queryForObject("select count(*) from account_media_erasure where object_key=?", Integer.class, KEY_A));
        assertEquals("DONE", chatState());
        assertEquals(othersBefore, othersSnapshot());
    }

    // ==================== 编辑与撤回的留痕 ====================

    @Test
    void editedAndRecalledOriginalsAreEmptiedInTheRevisionsAndTheChangeFeedStaysPut() {
        revisions();
        Map<String, Object> changesBefore = im.listMessages(B, GROUP, null, 50, null, 0L);
        List<Map<String, Object>> rowsBefore = db.queryForList(
                "select id, message_id, conversation_id, actor_member_id, action, actor_role, create_time from im_message_revision order by id");
        String othersRevision = String.valueOf(db.queryForMap("select * from im_message_revision where id=30"));

        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG);
        complete();
        on.afterDeregistration(DEREG, A);

        assertEquals(0, db.queryForObject("select count(*) from im_message_revision r join im_message m on m.id=r.message_id"
                + " where m.sender_id=? and (r.previous_content is not null or r.previous_extra_json is not null or r.new_content is not null)",
                Integer.class, A), "编辑前原文、撤回前原文、编辑后文字都置空，撤回的也清");
        assertEquals(rowsBefore, db.queryForList(
                "select id, message_id, conversation_id, actor_member_id, action, actor_role, create_time from im_message_revision order by id"),
                "留痕行、id、动作与时间不变");
        assertEquals(othersRevision, String.valueOf(db.queryForMap("select * from im_message_revision where id=30")), "别人的留痕不动");
        Map<String, Object> changesAfter = im.listMessages(B, GROUP, null, 50, null, 0L);
        assertEquals(changesBefore.get("nextChangeId"), changesAfter.get("nextChangeId"), "变更流位置不变");
        assertEquals(((List<?>) changesBefore.get("changes")).size(), ((List<?>) changesAfter.get("changes")).size());
        assertEquals(List.of(KEY_R), db.queryForList("select object_key from account_media_erasure where object_key=?", String.class, KEY_R),
                "撤回的图片只在留痕里有地址，也排队");
        assertEquals("", db.queryForObject("select content from im_message where id=3", String.class), "撤回的消息行保持撤回");

        Map<String, String> settled = snapshot();
        db.update("update im_message set check_status=1, visible_at=now(6) where id=7");
        on.followUp(new Date());
        assertEquals("DONE", chatState());
        Map<String, String> done = snapshot();
        on.followUp(new Date());
        assertEquals(done, snapshot(), "重跑没有变化");
        assertNotEquals(settled, done);
    }

    @Test
    void aRecalledMessageInAnOpenReportKeepsItsOriginalUntilTheReportIsClosed() {
        revisions();
        db.update("insert into audit_task(id,biz_type,biz_id,source_type,status,submitted_at,version) values(1,'IM_MESSAGE',3,'report',3,now(),1)");
        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG);
        complete();
        db.update("update im_message set check_status=1, visible_at=now(6) where id=7");
        on.afterDeregistration(DEREG, A);

        assertEquals(URL + KEY_R, db.queryForObject("select previous_content from im_message_revision where id=32", String.class),
                "举报升级中:撤回前原文留着");
        assertEquals("REPORT", db.queryForObject("select hold_reason from im_message_erasure_hold where message_id=3", String.class));
        assertEquals(List.of(), db.queryForList("select object_key from account_media_erasure where object_key=?", String.class, KEY_R));
        assertNull(db.queryForObject("select previous_content from im_message_revision where id=31", String.class), "没被举报的照常清");
        assertEquals("DONE", chatState(), "留证的算清完，由留证补清接手");

        Map<String, String> waiting = snapshot();
        assertEquals(0, on.followUp(new Date()));
        assertEquals(waiting, snapshot(), "没结案:不动");

        db.update("update audit_task set status=1 where id=1");
        assertEquals(1, on.followUp(new Date()));
        assertNull(db.queryForObject("select previous_content from im_message_revision where id=32", String.class));
        assertEquals(0, db.queryForObject("select count(*) from im_message_erasure_hold", Integer.class));
        assertEquals(List.of(KEY_R), db.queryForList("select object_key from account_media_erasure where object_key=?", String.class, KEY_R),
                "结案后文件才排队");
    }

    // ==================== 法律保全 ====================

    @Test
    void aLegalHoldKeepsEveryOriginalOutOfSightUntilItIsLifted() throws Exception {
        revisions();
        db.execute(AccountFootprintErasureMySqlIT.createTable("community_erasure_job", "migration_community_post_platform_20260909.sql"));
        db.update("insert into community_erasure_job(id,subject_member_id,post_id,trigger_type,request_id,legal_hold,checklist_json,state,"
                + "next_attempt_at,create_time,update_time) values(1,?,null,'ACCOUNT_DEREGISTER','fixture-legal-1',1,'{}','BLOCKED_LEGAL_HOLD',now(),now(),now())", A);
        db.update("update im_message set check_status=1, visible_at=now(6) where id=7");
        Map<String, String> othersBefore = othersSnapshot();
        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG);
        complete();
        on.afterDeregistration(DEREG, A);

        for (long id : new long[]{1, 2, 5, 6, 7, 10, 11, 12, 21}) assertErased(id);
        assertEquals(List.of("LEGAL_HOLD"), db.queryForList("select distinct hold_reason from im_message_erasure_hold", String.class));
        assertEquals("A 的秘密", db.queryForObject("select content from im_message_erasure_hold where message_id=1", String.class));
        assertEquals("A 的旧秘密", db.queryForObject("select previous_content from im_message_revision where id=31", String.class),
                "保全中:留痕原文也留着");
        assertEquals(List.of(), db.queryForList("select object_key from account_media_erasure where member_id=?", String.class, A),
                "保全中:一个文件都不排队");
        assertEquals(othersBefore, othersSnapshot());

        Map<String, String> waiting = snapshot();
        on.followUp(new Date());
        assertEquals(waiting, snapshot(), "没解除:不动");

        db.update("update community_erasure_job set legal_hold=0 where id=1");
        on.followUp(new Date());
        assertEquals(0, db.queryForObject("select count(*) from im_message_erasure_hold", Integer.class));
        assertEquals(0, db.queryForObject("select count(*) from im_message_revision r join im_message m on m.id=r.message_id"
                + " where m.sender_id=? and (r.previous_content is not null or r.new_content is not null)", Integer.class, A));
        assertTrue(db.queryForList("select object_key from account_media_erasure where member_id=?", String.class, A)
                .containsAll(List.of(KEY_A, KEY_HELD, KEY_R)), "解除后文件才排队，留痕里的也在内");
        assertEquals(othersBefore, othersSnapshot());
    }

    // ==================== 俱乐部群、队伍群、置顶与私信请求 ====================

    @Test
    void clubAndTeamChatsPinsAndMessageRequestPreviewsShowTheSameSentence() {
        // B 不在这两个群里:B 的会话列表不用去读俱乐部与队伍的资格
        conversation(CLUB, 4, "club_7", "A 在俱乐部说", A, C);
        conversation(TEAM, 4, "team_8", "C 在队里说", A, C);
        message(40, CLUB, A, 0, 1, "A 在俱乐部说", null, 0, 1);
        message(41, CLUB, A, 0, 2, URL + KEY_B, null, 0, 1); // 与 B 消息里写着的是同一个文件
        message(42, TEAM, A, 0, 1, "A 在队里说", null, 0, 1);
        message(43, TEAM, C, 0, 1, "C 在队里说", null, 0, 1);
        db.update("insert into im_message_pin(conversation_id,message_id,pinned_by) values(?,1,?),(?,40,?)", GROUP, B, CLUB, C);
        db.update("insert into im_dm_request(conversation_id,requester_id,recipient_id,status,first_message_id) values(?,?,?,'PENDING',21)", DM, A, B);
        db.update("update im_message set check_status=1, visible_at=now(6) where id=7");
        Map<String, String> othersBefore = othersSnapshot();

        AccountMediaStorage storage = mock(AccountMediaStorage.class);
        when(storage.ownerOf(any())).thenReturn(new AccountMediaStorage.Owner(true, String.valueOf(A)));
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true");
        AccountMediaErasureService media = media();
        ReflectionTestUtils.setField(media, "storage", storage);
        ReflectionTestUtils.setField(media, "configService", config);
        AccountChatMessageEraser on = eraser(true, false, media);
        on.markPending(DEREG);
        complete();
        on.afterDeregistration(DEREG, A);

        for (long id : new long[]{40, 41, 42}) assertErased(id);
        assertEquals("消息已删除", db.queryForObject("select last_msg_text from im_conversation where id=?", String.class, CLUB));
        assertEquals("C 在队里说", db.queryForObject("select last_msg_text from im_conversation where id=?", String.class, TEAM));
        assertEquals(2, db.queryForObject("select count(*) from im_message_pin", Integer.class), "置顶行保留，读的是清空后的消息行");
        assertEquals(List.of("消息已删除", "消息已删除"), db.queryForList(
                "select m.content from im_message_pin p join im_message m on m.id=p.message_id order by p.id", String.class));
        List<Map<String, Object>> inbox = sql.getMapper(ImDmRequestMapper.class).selectInbox(B, true, 10);
        assertEquals(1, inbox.size());
        assertEquals("消息已删除", inbox.get(0).get("preview"), "私信请求预览读的是消息行");
        Map<Long, Map<String, Object>> rows = new LinkedHashMap<>();
        for (Map<String, Object> row : im.listConversations(B)) rows.put(((Number) row.get("conversationId")).longValue(), row);
        assertNull(rows.get(DM).get("lastMsgSenderId"), "会话列表不带清空消息的发送者");
        assertEquals(B, ((Number) rows.get(GROUP).get("lastMsgSenderId")).longValue(), "别人的照常");
        // 共用的文件:A 发出的地址排队,删前查到 B 的消息里还写着它,保留;队列走现有的照片文件删除
        assertEquals(1, db.queryForObject("select count(*) from account_media_erasure where object_key=? and member_id=?",
                Integer.class, KEY_B, A));
        db.update("update account_media_erasure set next_attempt_at=date_sub(now(), interval 1 minute)"); // 到点;避开秒级列的四舍五入
        media.runOnce();
        assertEquals("STILL_USED", db.queryForObject("select keep_reason from account_media_erasure where object_key=?", String.class, KEY_B),
                "B 还在用:不删");
        verify(storage, never()).delete(KEY_B);
        assertEquals(othersBefore, othersSnapshot());
        assertEquals("DONE", chatState());
    }

    // ==================== 坏行与撤销 ====================

    @Test
    void aBadRowIsSkippedWithoutBlockingItsBatchOrAnotherAccount() {
        db.update("insert into ums_member(id,name,nickname,avatar,del_flag,deregister_status) values(?,?,?,?,2,'COMPLETED')", K, "名字-K", "名字-K", "a");
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,complete_time,create_time,chat_erasure)"
                + " values(?,?,'COMPLETED',now(),now(),now(),now(),'PENDING')", DEREG_K, K);
        db.update("insert into im_conversation_member(id,conversation_id,member_id,unread_count,muted,deleted) values(?,?,?,0,0,0)",
                ids.incrementAndGet(), GROUP, K);
        message(50, GROUP, K, 0, 1, "K 说", null, 0, 1);
        message(44, DM, A, B, 1, "坏的一条", null, 0, 1);
        db.update("update im_message set check_status=1, visible_at=now(6) where id=7");
        AccountMediaErasureService media = spy(media());
        boolean[] broken = {true};
        doAnswer(call -> {
            List<?> values = call.getArgument(1);
            if (broken[0] && values.contains("坏的一条")) throw new IllegalArgumentException("坏行");
            return call.callRealMethod();
        }).when(media).collectChatFiles(anyLong(), any());
        AccountChatMessageEraser on = eraser(true, false, media);
        on.markPending(DEREG);
        complete();
        db.update("update account_deregistration set update_time='2026-12-01' where id=?", DEREG);

        on.followUp(new Date());
        assertEquals("坏的一条", db.queryForObject("select content from im_message where id=44", String.class), "坏行原样，跳过");
        for (long id : new long[]{1, 2, 5, 6, 7, 10, 11, 12, 21}) assertErased(id);
        assertEquals("PENDING", chatState());
        assertErased(50);
        assertEquals("DONE", db.queryForObject("select chat_erasure from account_deregistration where id=?", String.class, DEREG_K),
                "别的账号照常清完");
        List<Long> order = db.queryForList("select id from account_deregistration where chat_erasure='PENDING' and status='COMPLETED'"
                + " order by update_time, id", Long.class);
        assertEquals(List.of(DEREG), order);

        broken[0] = false;
        on.followUp(new Date());
        assertErased(44);
        assertEquals("DONE", chatState());
    }

    @Test
    void aCancelledDeletionRequestEmptiesNothing() {
        AccountChatMessageEraser on = eraser(true, false, media());
        on.markPending(DEREG); // 冷静期内:记了「待清」
        db.update("update account_deregistration set status='CANCELLED', cancel_time=now() where id=?", DEREG);
        Map<String, String> before = snapshot();
        on.markPending(DEREG);
        assertEquals(0, on.followUp(new Date()));
        on.afterDeregistration(DEREG, A); // 即使被误调,本人不是已注销账号也一行不动
        assertEquals(before, snapshot(), "撤销的注销:一行不动");
        assertEquals("名字-" + A, db.queryForObject("select nickname from ums_member where id=?", String.class, A));
    }

    /** A 编辑过 1、撤回过图片 3、B 的 13 也编辑过(seed 里的 30)。 */
    private void revisions() {
        db.update("update im_message set msg_type=2 where id=3");
        db.update("insert into im_message_revision(id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,new_content,create_time)"
                + " values(31,1,?,?,'EDIT','SENDER','A 的旧秘密','A 的秘密',now())", GROUP, A);
        db.update("insert into im_message_revision(id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time)"
                + " values(32,3,?,?,'RECALL','SENDER',?,null,null,now())", GROUP, A, URL + KEY_R);
    }

    /** 测试里模拟进程停下:不是 RuntimeException,不会被当成坏行逐条重试。 */
    private static final class Stop extends Error {
        Stop() { super("进程在半路停下"); }
    }

    // ==================== 数据 ====================

    private void seed() {
        for (long id : new long[]{A, B, C, J, SHOP}) {
            db.update("insert into ums_member(id,name,nickname,avatar,del_flag,deregister_status) values(?,?,?,?,0,'NORMAL')",
                    id, "名字-" + id, "名字-" + id, "avatar-" + id);
        }
        // 并入 A 的停用账号:登录标识都已清空
        db.update("update ums_member set del_flag=2, phone=null, password=null, wx_open_id=null, app_open_id=null, union_id=null,"
                + " apple_id=null where id=?", J);
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,create_time) values(?,?,'PENDING',now(),now(),now())",
                DEREG, A);
        conversation(GROUP, 4, "hangout_1", "B 最后说的", A, B, C);
        conversation(DM, 1, "501_502", "A 最后说的", A, B);
        conversation(DM_SHOP, 1, "501_505", "A 对商家说", A, SHOP);
        conversation(CS, 3, "cs_501", "A 问客服", A);
        conversation(DM_JB, 1, "502_504", "J 说", J, B);
        // 群:A 的每种消息穿插在别人的消息之间
        message(1, GROUP, A, 0, 1, "A 的秘密", null, 0, 1);
        message(2, GROUP, A, 0, 2, URL + KEY_A, null, 0, 1);
        message(3, GROUP, A, 0, 1, "", "{\"recalled\":true,\"recalledBy\":\"SENDER\"}", 1, 1);
        message(4, GROUP, A, 0, 1, "A 被屏蔽的", null, 2, 1);
        message(5, GROUP, A, 0, 3, "[位置] A 的家", "{\"cardType\":\"location\",\"name\":\"A 的家\",\"lat\":31.2,\"lng\":121.4}", 0, 1);
        message(6, GROUP, A, 0, 4, "[投票] A 的问题", "{\"pollId\":1,\"cardType\":\"poll\"}", 0, 1);
        message(7, GROUP, A, 0, 2, URL + KEY_A.replace("a", "d"), null, 0, 0);
        message(8, GROUP, B, 0, 1, "B 说 " + URL + KEY_B, null, 0, 1);
        message(9, GROUP, C, 0, 2, URL + KEY_A, null, 0, 1); // C 转发了 A 的图片
        message(13, GROUP, B, 0, 1, "B 最后说的", null, 0, 1);
        // 单聊、商家单聊、客服会话
        message(20, DM, B, A, 1, "B 对 A 说", null, 0, 1);
        message(21, DM, A, B, 1, "A 最后说的", null, 0, 1);
        message(10, DM_SHOP, A, SHOP, 1, "A 对商家说", null, 0, 1);
        message(11, DM_SHOP, A, SHOP, 2, URL + KEY_HELD, null, 0, 1);
        message(12, CS, A, 0, 1, "A 问客服", null, 0, 1);
        message(30, DM_JB, J, B, 1, "J 说", null, 0, 1);
        db.update("insert into im_poll(id,conversation_id,creator_member_id,client_poll_key,request_hash,question,message_id) values"
                + "(1,?,?,'k1',?,'A 的问题',6),(2,?,?,'k2',?,'A 没发出的问题',null)", GROUP, A, "h".repeat(64), GROUP, A, "i".repeat(64));
        db.update("insert into im_poll_option(id,poll_id,position,content) values(1,1,1,'A 写的甲'),(2,1,2,'A 写的乙'),(3,2,1,'A 写的丙')");
        db.update("insert into im_poll_vote(poll_id,option_id,member_id) values(1,1,?),(1,2,?)", B, C);
        db.update("update im_conversation_member set unread_count=3, last_read_msg_id=2 where member_id=?", B);
        db.update("insert into im_message_revision(id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,new_content,create_time)"
                + " values(30,13,?,?,'EDIT','SENDER','B 之前','B 最后说的',now())", GROUP, B);
    }

    /** 注销事务已提交:会员已匿名化,申请已完成。 */
    private void complete() {
        db.update("update ums_member set del_flag=2, deregister_status='COMPLETED' where id=?", A);
        db.update("update account_deregistration set status='COMPLETED', complete_time=now() where id=?", DEREG);
    }

    private void conversation(long id, int type, String bizKey, String last, long... members) {
        db.update("insert into im_conversation(id,type,biz_key,last_msg_type,last_msg_text,last_msg_at,status,create_time) values(?,?,?,1,?,now(),0,now())",
                id, type, bizKey, last);
        for (long member : members) {
            db.update("insert into im_conversation_member(id,conversation_id,member_id,unread_count,muted,deleted) values(?,?,?,0,0,0)",
                    ids.incrementAndGet(), id, member);
        }
    }

    private void message(long id, long conversation, long sender, long receiver, int type, String content, String extra, int status, int check) {
        db.update("insert into im_message(id,conversation_id,sender_id,receiver_id,msg_type,content,extra_json,status,check_status,create_time,visible_at)"
                        + " values(?,?,?,?,?,?,?,?,?,date_add('2026-12-01', interval ? second),"
                        + " case when ?=1 then date_add('2026-12-01', interval ? second) else null end)",
                id, conversation, sender, receiver, type, content, extra, status, check, id, check, id);
    }

    private void assertErased(long id) {
        Map<String, Object> row = db.queryForMap("select msg_type+0 as msg_type, content, extra_json from im_message where id=?", id);
        assertEquals(1, ((Number) row.get("msg_type")).intValue(), "id=" + id);
        assertEquals("消息已删除", row.get("content"), "id=" + id);
        assertEquals("{\"deletedMessage\":true}", row.get("extra_json"), "id=" + id);
    }

    private static void assertSamePaging(Map<String, Object> before, Map<String, Object> after) {
        assertEquals(idsOf(before), idsOf(after));
        assertEquals(before.get("nextCursor"), after.get("nextCursor"));
        assertEquals(before.get("hasMore"), after.get("hasMore"));
        assertEquals(before.get("nextAfter"), after.get("nextAfter"));
    }

    private static List<Long> idsOf(Map<String, Object> page) {
        List<Long> out = new ArrayList<>();
        for (Object row : (List<?>) page.get("list")) out.add(((ImMessage) row).getId());
        return out;
    }

    private String chatState() {
        return db.queryForObject("select chat_erasure from account_deregistration where id=?", String.class, DEREG);
    }

    /** 文档 docs/api/deregistration-chat-messages.md 里给更早注销的账号用的只读计数,原样照抄(此处 A 临时视为旧注销)。 */
    private long countingQuery() {
        db.update("update ums_member set del_flag=2, deregister_status='COMPLETED' where id=?", A);
        Map<String, Object> count = db.queryForMap("SELECT COUNT(*) AS messages, COUNT(DISTINCT m.sender_id) AS accounts\n"
                + "FROM im_message m\n"
                + "JOIN ums_member u ON u.id = m.sender_id\n"
                + "WHERE u.del_flag = 2 AND u.deregister_status = 'COMPLETED'\n"
                + "  AND m.status <> 1\n"
                + "  AND (m.extra_json IS NULL OR m.extra_json <> '{\"deletedMessage\":true}')");
        db.update("update ums_member set del_flag=0, deregister_status='NORMAL' where id=?", A);
        assertEquals(1L, ((Number) count.get("accounts")).longValue(), "并入别人、自己没注销的停用账号不算");
        return ((Number) count.get("messages")).longValue();
    }

    private Map<String, String> snapshot() {
        Map<String, String> all = new LinkedHashMap<>();
        for (String table : List.of("im_message", "im_conversation", "im_conversation_member", "im_poll", "im_poll_option",
                "im_poll_vote", "im_message_revision", "im_message_pin", "im_dm_request", "im_message_erasure_hold",
                "account_media_erasure", "account_deregistration")) {
            all.put(table, String.valueOf(db.queryForList("select * from " + table + " order by 1")));
        }
        return all;
    }

    private Map<String, String> othersSnapshot() {
        Map<String, String> rows = new LinkedHashMap<>();
        for (Map<String, Object> row : db.queryForList("select id, hex(concat_ws('|', conversation_id, sender_id, receiver_id, msg_type,"
                + " coalesce(content,'∅'), coalesce(extra_json,'∅'), status, check_status, create_time, coalesce(visible_at,'∅'))) as bytes"
                + " from im_message where sender_id not in (?, ?) order by id", A, J)) {
            rows.put(String.valueOf(row.get("id")), String.valueOf(row.get("bytes")));
        }
        return rows;
    }

    // ==================== 装配 ====================

    private AccountChatMessageEraser eraser(boolean enabled, boolean countOnly, AccountMediaErasureService media) {
        AccountChatMessageEraser eraser = new AccountChatMessageEraser();
        ReflectionTestUtils.setField(eraser, "enabled", enabled);
        ReflectionTestUtils.setField(eraser, "countOnly", countOnly);
        ReflectionTestUtils.setField(eraser, "deregistrationMapper", sql.getMapper(AccountDeregistrationMapper.class));
        ReflectionTestUtils.setField(eraser, "messageMapper", sql.getMapper(ImMessageMapper.class));
        ReflectionTestUtils.setField(eraser, "conversationMapper", sql.getMapper(ImConversationMapper.class));
        ReflectionTestUtils.setField(eraser, "pollMapper", sql.getMapper(ImPollMapper.class));
        ReflectionTestUtils.setField(eraser, "groupExtrasMapper", sql.getMapper(ImGroupExtrasMapper.class));
        ReflectionTestUtils.setField(eraser, "holdMapper", sql.getMapper(ImMessageErasureHoldMapper.class));
        ReflectionTestUtils.setField(eraser, "mediaErasure", media);
        ReflectionTestUtils.setField(eraser, "joinedAccounts", new JoinedAccounts(sql.getMapper(AccountDeregistrationMapper.class)));
        ReflectionTestUtils.setField(eraser, "transactionManager", new DataSourceTransactionManager(source));
        return eraser;
    }

    private AccountMediaErasureService media() {
        AccountMediaErasureService created = new AccountMediaErasureService();
        ReflectionTestUtils.setField(created, "mapper", sql.getMapper(AccountMediaErasureMapper.class));
        ReflectionTestUtils.setField(created, "assets", sql.getMapper(AppMediaAssetMapper.class));
        ReflectionTestUtils.setField(created, "storage", mock(AccountMediaStorage.class));
        ReflectionTestUtils.setField(created, "configService", mock(ISysConfigService.class));
        ReflectionTestUtils.setField(created, "alarmService", mock(AlarmService.class));
        ReflectionTestUtils.setField(created, "transactionManager", new DataSourceTransactionManager(source));
        ReflectionTestUtils.setField(created, "joinedAccounts", new JoinedAccounts(sql.getMapper(AccountDeregistrationMapper.class)));
        return created;
    }

    /** 生产的会话列表、消息列表与变更流;只有会员资料、拉黑、私信闸与局状态是替身。 */
    private ImServiceImpl imService() {
        ImServiceImpl service = new ImServiceImpl();
        ReflectionTestUtils.setField(service, "conversationMapper", sql.getMapper(ImConversationMapper.class));
        ReflectionTestUtils.setField(service, "memberMapper", sql.getMapper(ImConversationMemberMapper.class));
        ReflectionTestUtils.setField(service, "messageMapper", sql.getMapper(ImMessageMapper.class));
        ReflectionTestUtils.setField(service, "groupExtrasMapper", sql.getMapper(ImGroupExtrasMapper.class));
        ReflectionTestUtils.setField(service, "sendPolicy", mock(IImSendPolicyService.class));
        ReflectionTestUtils.setField(service, "blockMapper", mock(ImBlockMapper.class));
        RoamHangoutMapper hangouts = mock(RoamHangoutMapper.class);
        when(hangouts.selectStatusById(anyLong())).thenReturn(RoamHangout.STATUS_OPEN);
        ReflectionTestUtils.setField(service, "roamHangoutMapper", hangouts);
        IUmsMemberService members = mock(IUmsMemberService.class);
        when(members.selectUmsMemberById(anyLong())).thenAnswer(call -> {
            Long id = call.getArgument(0);
            UmsMember member = new UmsMember();
            member.setId(id);
            member.setNickname("名字-" + id);
            member.setAvatar("avatar-" + id);
            return member;
        });
        ReflectionTestUtils.setField(service, "umsMemberService", members);
        return service;
    }

    /** 本类用到的 mapper XML(含被跨文件 include 的片段)。 */
    private static final class PersistenceMappers {
        static SqlSessionTemplate of(DriverManagerDataSource source) throws Exception {
            return P0AcceptanceSchema.sql(source, "AccountDeregistrationMapper", "AccountMediaErasureMapper", "AppMediaAssetMapper",
                    "ImConversationMapper", "ImConversationMemberMapper", "ImMessageMapper", "ImPollMapper",
                    "ImMessageErasureHoldMapper", "ImGroupExtrasMapper", "ImDmRequestMapper");
        }
    }
}
