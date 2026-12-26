package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.UmsComment;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsCommentMapper;
import com.chengyinhub.business.service.CommentPublicationService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.UmsCommentServiceImpl;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.web.controller.api.ApiCommentController;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

/**
 * 1226:评论 request_id 落库后，同一会员同一 ID 的重发无论多晚都只落一条。
 *
 * <p>真 MySQL 8 + 真 UmsCommentMapper XML:ums_comment 取 base schema 原文，先放两条存量行，
 * 再原样执行 {@code migration_20261226_comment_request_id.sql} 两遍。入口是生产 ApiCommentController.addComment;
 * 发布只替身到「写一行」(与 CommentPublicationService 一样置 status=1/del_flag=0 后调 insertUmsComment),
 * 唯一键冲突由真库给出。没有 Redis:证明不靠短期记忆。</p>
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CommentRequestReplayMySqlIT {
    private static final String SUITE = "comment_request_replay";
    private static final String MIGRATION = "migration_20261226_comment_request_id.sql";
    private static final long MEMBER = 6101L;
    private static final long OTHER = 6102L;
    private static final String RID = "req_1766700000000_resend01";

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private UmsCommentMapper mapper;
    private UmsCommentServiceImpl comments;
    private volatile CyclicBarrier barrier;

    @BeforeAll
    void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8.0."), "必须使用 MySQL 8.0，实际 " + version);
        P0AcceptanceSchema.baseTables(db, "ums_comment");
        // 存量行:同一会员同一对象两条一样的旧评论，迁移不得改动也不得因它们失败。
        db.update("insert into ums_comment (member_id, owner_type, owner_id, rating, contents, reply_id, status, del_flag, create_time)"
                + " values (?, 1, 3, 5, 'legacy', 0, 1, 0, now() - interval 400 day),"
                + " (?, 1, 3, 5, 'legacy', 0, 1, 0, now() - interval 400 day)", MEMBER, MEMBER);
        P0AcceptanceSchema.migrations(dataSource, MIGRATION);
        P0AcceptanceSchema.migrations(dataSource, MIGRATION); // 可重复执行
        mapper = P0AcceptanceSchema.sql(dataSource, "UmsCommentMapper").getMapper(UmsCommentMapper.class);
        comments = new UmsCommentServiceImpl();
        ReflectionTestUtils.setField(comments, "umsCommentMapper", mapper);
    }

    @AfterAll
    void stop() {
        P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void wipe() {
        db.update("delete from ums_comment where contents <> 'legacy'");
        barrier = null;
    }

    /** 生产控制器;发布只做 CommentPublicationService 里那一次 insert，其余外部依赖替身。 */
    private ApiCommentController controller(long memberId) {
        ApiCommentController controller = spy(new ApiCommentController());
        doReturn(memberId).when(controller).getAppUserId();
        IUmsMemberService members = mock(IUmsMemberService.class);
        UmsMember member = new UmsMember();
        member.setWxOpenId("openid-" + memberId);
        when(members.selectUmsMemberById(memberId)).thenReturn(member);
        IWxContentSecurityService security = mock(IWxContentSecurityService.class);
        when(security.checkText(anyString(), any())).thenAnswer(call -> {
            CyclicBarrier gate = barrier;
            if (gate != null) gate.await(10, TimeUnit.SECONDS); // 两次重发都已查过原评论(都没有)才放行
            return null;
        });
        CommentPublicationService publication = mock(CommentPublicationService.class);
        when(publication.publish(any())).thenAnswer(call -> {
            UmsComment row = call.getArgument(0);
            row.setStatus(1);
            row.setDelFlag(0);
            comments.insertUmsComment(row);
            return null;
        });
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(controller, "commentPublicationService", publication);
        ReflectionTestUtils.setField(controller, "umsCommentService", comments);
        return controller;
    }

    private AjaxResult post(long memberId, String contents, String requestId) {
        return controller(memberId).addComment("1", "3", "5", contents, "0", null, requestId);
    }

    private int rows(long memberId, String requestId) {
        Integer n = db.queryForObject("select count(*) from ums_comment where member_id=? and request_id=?",
                Integer.class, memberId, requestId);
        return n == null ? 0 : n;
    }

    private static Long id(AjaxResult result) {
        return ((UmsComment) result.get(AjaxResult.DATA_TAG)).getId();
    }

    @Test
    void migrationAddsNullableColumnAndUniqueKeyAndLeavesLegacyRowsUntouched() {
        Map<String, Object> column = db.queryForMap("select is_nullable, character_maximum_length from information_schema.columns"
                + " where table_schema=database() and table_name='ums_comment' and column_name='request_id'");
        assertEquals("YES", column.get("is_nullable"));
        assertEquals(64L, ((Number) column.get("character_maximum_length")).longValue());
        assertEquals("member_id,request_id", db.queryForObject("select group_concat(column_name order by seq_in_index)"
                + " from information_schema.statistics where table_schema=database() and table_name='ums_comment'"
                + " and index_name='uk_ums_comment_member_request' and non_unique=0", String.class));
        Map<String, Object> legacy = db.queryForMap("select count(*) total, count(request_id) keyed from ums_comment where contents='legacy'");
        assertEquals(2L, ((Number) legacy.get("total")).longValue());
        assertEquals(0L, ((Number) legacy.get("keyed")).longValue(), "存量行不回填 request_id");
    }

    @Test
    void theDatabaseRefusesASecondRowForTheSameMemberAndRequestId() {
        db.update("insert into ums_comment (member_id, owner_type, owner_id, contents, request_id, status, del_flag) values (?, 1, 3, 'a', ?, 1, 0)", MEMBER, RID);
        assertThrows(DuplicateKeyException.class, () -> db.update(
                "insert into ums_comment (member_id, owner_type, owner_id, contents, request_id, status, del_flag) values (?, 1, 3, 'a', ?, 1, 0)", MEMBER, RID));
        // 另一会员用同一 ID 互不影响
        db.update("insert into ums_comment (member_id, owner_type, owner_id, contents, request_id, status, del_flag) values (?, 1, 3, 'a', ?, 1, 0)", OTHER, RID);
        assertEquals(1, rows(MEMBER, RID));
        assertEquals(1, rows(OTHER, RID));
    }

    @Test
    void twoResendsAtTheSameMomentStoreOneRowAndBothAnswerWithIt() throws Exception {
        barrier = new CyclicBarrier(2);
        CompletableFuture<AjaxResult> a = CompletableFuture.supplyAsync(() -> post(MEMBER, "好玩", RID));
        CompletableFuture<AjaxResult> b = CompletableFuture.supplyAsync(() -> post(MEMBER, "好玩", RID));
        AjaxResult first = a.get(30, TimeUnit.SECONDS);
        AjaxResult second = b.get(30, TimeUnit.SECONDS);

        assertEquals(200, first.get(AjaxResult.CODE_TAG));
        assertEquals(200, second.get(AjaxResult.CODE_TAG));
        assertEquals(id(first), id(second), "后到的一条回放先到的那条");
        assertEquals(1, rows(MEMBER, RID));
    }

    @Test
    void resendLongAfterAnyShortMemoryIsGoneReturnsTheOriginalRow() {
        // 原评论 30 天前落库(远超旧 Redis 7 天记忆);本测试没有任何 Redis。
        db.update("insert into ums_comment (member_id, owner_type, owner_id, rating, contents, reply_id, request_id, status, del_flag, create_time)"
                + " values (?, 1, 3, 5, '好玩', 0, ?, 1, 0, now() - interval 30 day)", MEMBER, RID);
        Long original = db.queryForObject("select id from ums_comment where member_id=? and request_id=?", Long.class, MEMBER, RID);

        AjaxResult resend = post(MEMBER, "好玩", RID);

        assertEquals(200, resend.get(AjaxResult.CODE_TAG));
        assertEquals(original, id(resend));
        assertEquals(1, rows(MEMBER, RID));
    }

    @Test
    void firstWriteThenResendFromAFreshControllerStoresOneRow() {
        AjaxResult first = post(MEMBER, "好玩", RID);
        AjaxResult resend = post(MEMBER, "好玩", RID);

        assertEquals(200, resend.get(AjaxResult.CODE_TAG));
        assertEquals(id(first), id(resend));
        assertEquals(1, rows(MEMBER, RID));
    }

    @Test
    void differentTextWithTheSameRequestIdIsRefusedAndWritesNothing() {
        post(MEMBER, "好玩", RID);

        AjaxResult changed = post(MEMBER, "改过的正文", RID);

        assertEquals(500, changed.get(AjaxResult.CODE_TAG));
        assertEquals(1, rows(MEMBER, RID));
        assertEquals("好玩", db.queryForObject("select contents from ums_comment where member_id=? and request_id=?", String.class, MEMBER, RID));
    }

    @Test
    void deletedOrHiddenOriginalIsNotRecreated() {
        Long original = id(post(MEMBER, "好玩", RID));
        db.update("update ums_comment set del_flag=2 where id=?", original);

        AjaxResult afterDelete = post(MEMBER, "好玩", RID);
        assertEquals(500, afterDelete.get(AjaxResult.CODE_TAG));
        assertEquals(1, rows(MEMBER, RID));

        db.update("update ums_comment set del_flag=0, status=2 where id=?", original);
        AjaxResult afterHide = post(MEMBER, "好玩", RID);
        assertEquals(500, afterHide.get(AjaxResult.CODE_TAG));
        assertEquals(1, rows(MEMBER, RID));
        Integer visible = db.queryForObject("select count(*) from ums_comment where member_id=? and contents='好玩' and del_flag=0 and status=1",
                Integer.class, MEMBER);
        assertEquals(0, visible);
    }

    @Test
    void withoutRequestIdEverySubmissionIsStoredAsToday() {
        post(MEMBER, "好玩", null);
        post(MEMBER, "好玩", null);

        List<Map<String, Object>> stored = db.queryForList(
                "select request_id from ums_comment where member_id=? and contents='好玩'", MEMBER);
        assertEquals(2, stored.size());
        stored.forEach(row -> assertNull(row.get("request_id")));
    }
}
