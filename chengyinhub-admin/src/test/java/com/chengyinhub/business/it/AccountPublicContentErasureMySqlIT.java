package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.ClubPost;
import com.chengyinhub.business.domain.ClubPostComment;
import com.chengyinhub.business.domain.ViewComment;
import com.chengyinhub.business.mapper.ClubPostCommentMapper;
import com.chengyinhub.business.mapper.ClubPostMapper;
import com.chengyinhub.business.mapper.CoopReviewMapper;
import com.chengyinhub.business.mapper.UmsCommentMapper;
import com.chengyinhub.business.mapper.ViewCommentMapper;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.AccountPublicContentEraser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Supplier;

import static com.chengyinhub.business.it.AccountFootprintErasureScenarios.values;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

/**
 * 注销时清除本人公开内容(docs/api/deregistration-public-content.md):真 MySQL、仓库真实 DDL、生产注销服务与生产 mapper SQL。
 * 注销流程与足迹表沿用 {@link AccountFootprintErasureMySqlIT#schema};本类另建五张内容表、审核单表、view_comment 视图和账号合并审计表。
 */
class AccountPublicContentErasureMySqlIT {
    private static final String SUITE = "account_public_content";
    private static final String HOST = "https://bucket.oss-fixture.example.com/";
    static final long A = AccountFootprintErasureScenarios.A;
    static final long B = AccountFootprintErasureScenarios.B;
    static final long JOINED = 5103L;
    static final long TOPIC = 700L;
    static final long OTHER_TOPIC = 701L;
    static final long CLUB = 31L;
    private static final String ERASED = "account-erased";

    /** 只借用造数与注销接线;类名不以 Test/IT 结尾,内部类也不会被 surefire 当成测试类。 */
    static final class Fixture extends AccountFootprintErasureScenarios {
    }

    private Fixture f;
    private JdbcTemplate db;
    private SqlSessionTemplate lists;
    private AccountPublicContentEraser content;
    private long now = 1_800_000_000_000L;

    @BeforeEach
    void open() throws Exception {
        DriverManagerDataSource mysql = AccountFootprintErasureMySqlIT.schema(SUITE);
        JdbcTemplate ddl = new JdbcTemplate(mysql);
        P0AcceptanceSchema.baseTables(ddl, "ums_comment", "ums_comment_like", "coop_review", "club_post", "club_post_comment",
                "audit_task", "cms_activity", "cms_topic", "cms_member_template", "cms_template_library", "creator_profile");
        ddl.execute(AccountFootprintErasureMySqlIT.createTable("club_post_revision", "migration_club_post_announcement_20260823.sql"));
        ddl.execute(AccountFootprintErasureMySqlIT.createTable("club_post_repost", "migration_20261029_club_post_repost.sql"));
        ddl.execute(AccountFootprintErasureMySqlIT.createTable("account_link_audit", "migration_20261222_account_link.sql"));
        // 快照之后新增的列;类型照抄对应 migration
        ddl.execute("ALTER TABLE ums_creative_square ADD COLUMN request_id VARCHAR(64) NULL, ADD COLUMN request_signature VARCHAR(64) NULL,"
                + " ADD UNIQUE KEY uk_creative_square_member_request (member_id, request_id)");
        ddl.execute("ALTER TABLE club_post ADD COLUMN hide_lane VARCHAR(16) NULL AFTER del_flag,"
                + " ADD COLUMN repost_count INT DEFAULT 0 AFTER comment_count, ADD COLUMN is_pinned TINYINT NOT NULL DEFAULT 0,"
                + " ADD COLUMN pinned_at DATETIME NULL, ADD COLUMN version INT NOT NULL DEFAULT 0, ADD COLUMN update_time DATETIME NULL,"
                + " ADD COLUMN ref_type TINYINT(1) NULL, ADD COLUMN ref_id BIGINT NULL");
        // 与 sql/base_schema_20260818.sql 中线上视图定义一致
        ddl.execute("CREATE VIEW view_comment AS select c.id AS id, c.member_id AS member_id, c.owner_type AS owner_type,"
                + " c.owner_id AS owner_id, c.rating AS rating, c.contents AS contents, c.reply_id AS reply_id, c.img_arr AS img_arr,"
                + " c.status AS status, c.del_flag AS del_flag, c.create_by AS create_by, c.create_time AS create_time,"
                + " c.update_by AS update_by, c.update_time AS update_time, m.nickname AS member_nickname, m.avatar AS member_avatar,"
                + " m.user_type AS member_user_type, m.level_id AS member_level_id,"
                + " (select count(0) from ums_comment_like where ums_comment_like.comment_id = c.id) AS like_count"
                + " from ums_comment c left join ums_member m on c.member_id = m.id and m.del_flag = 0"
                + " where c.del_flag = 0 and c.status = 1");
        ddl.execute("CREATE VIEW view_creative_square AS select c.id AS id, c.member_id AS member_id, c.contents AS contents,"
                + " c.pics AS pics, c.status AS status, c.del_flag AS del_flag, m.nickname AS member_nickname"
                + " from ums_creative_square c left join ums_member m on c.member_id = m.id and m.del_flag = 0"
                + " where c.del_flag = 0 and c.status = 1");
        f = new Fixture();
        f.wire(mysql);
        db = f.db;
        content = (AccountPublicContentEraser) ReflectionTestUtils.getField(f.eraser, "publicContentEraser");
        lists = listMappers(mysql);
        ReflectionTestUtils.setField(f.media, "clock", (Supplier<Date>) () -> new Date(now));
        f.member(A);
        f.member(B);
    }

    @AfterEach
    void close() {
        assertTrue(db.queryForObject("select database()", String.class).startsWith("chengyin_mybatis_" + SUITE));
    }

    private void switchOn() {
        ReflectionTestUtils.setField(content, "enabled", true);
        ReflectionTestUtils.setField(f.media, "publicContentEnabled", true);
    }

    // ==================== 用例 ====================

    @Test
    void withTheSwitchOffNothingChanges() throws Exception {
        Seed seed = seed(A);
        seed(B);
        Map<String, String> before = contentRows();

        f.deregister(A);

        assertEquals(before, contentRows(), "开关关着时,内容表一行不动");
        assertEquals("app_media_asset.object_key", db.queryForObject(
                "select source from account_media_erasure where object_key=?", String.class, seed.squarePicture),
                "关着时照片只按会员上传记录排队,与今天相同");
        assertEquals(0, content.releaseHeld(new Date()));
    }

    @Test
    void onlyThisPersonsRowsAreErasedAndRepliesOfOtherPeopleStay() throws Exception {
        switchOn();
        Seed a = seed(A);
        Seed b = seed(B);
        long replyOfB = comment(B, 1, TOPIC, null, a.review, "reply of B");
        long replyOfA = comment(A, 1, TOPIC, null, b.review, "reply of A");
        long commentOfBOnA = clubComment(B, a.clubPost, "comment of B");
        long commentOfAOnB = clubComment(A, b.clubPost, "comment of A");
        db.update("update club_post set comment_count=1 where id in (?,?)", a.clubPost, b.clubPost);
        db.update("insert into club_post_repost(post_id,member_id,del_flag,create_time) values(?,?,0,now())", b.clubPost, A);
        db.update("update club_post set repost_count=1 where id=?", b.clubPost);
        Map<String, String> otherBefore = rowsOf(B);

        f.deregister(A);

        assertEquals(0, mentions(A), "A 的会员号不再出现在任何内容行里");
        for (String text : List.of("square of " + A, "review of " + A, "club of " + A, "reply of A", "comment of A",
                "coop of " + A, "revision of " + A)) {
            assertEquals(0, textCount(text), "正文已清空:" + text);
        }
        assertEquals(otherBefore, rowsOf(B), "B 自己的行原样不动");
        assertEquals("reply of B", db.queryForObject("select contents from ums_comment where id=?", String.class, replyOfB));
        assertEquals(1, db.queryForObject("select count(*) from view_comment where id=?", Integer.class, replyOfB),
                "别人对已清除评价的回复照常公开");
        assertEquals("comment of B", db.queryForObject("select content from club_post_comment where id=?", String.class, commentOfBOnA));
        assertEquals(0, db.queryForObject("select count(*) from view_comment where id=?", Integer.class, replyOfA));
        assertEquals(2, db.queryForObject("select del_flag from club_post_comment where id=?", Integer.class, commentOfAOnB));
        assertEquals(0, db.queryForObject("select comment_count from club_post where id=?", Integer.class, b.clubPost),
                "B 帖子的评论数减掉 A 的那一条");
        assertEquals(0, db.queryForObject("select repost_count from club_post where id=?", Integer.class, b.clubPost));
        assertEquals(1, db.queryForObject("select comment_count from club_post where id=?", Integer.class, a.clubPost),
                "B 在 A 帖下的评论还在,计数不动");
        assertEquals(2, db.queryForObject("select del_flag from club_post where id=?", Integer.class, a.clubPost));
        assertEquals("ERASED", db.queryForObject("select hide_lane from club_post where id=?", String.class, a.clubPost));
        assertEquals(2, db.queryForObject("select del_flag from ums_creative_square where id=?", Integer.class, a.square));

        // 列表:A 的评价作为「已删除」占位出现一次(B 的回复指向它),没人回复的那条不再列出
        ViewComment probe = new ViewComment();
        probe.setOwnerType(1L);
        probe.setOwnerId(TOPIC);
        probe.setStatus(1);
        probe.setDelFlag(0);
        List<ViewComment> listed = lists.getMapper(ViewCommentMapper.class).selectViewCommentList(probe);
        ViewComment placeholder = listed.stream().filter(c -> c.getId() == a.review).findFirst().orElseThrow();
        assertEquals(1, placeholder.getDeletedPlaceholder());
        assertNull(placeholder.getMemberId());
        assertEquals("", placeholder.getContents());
        assertNull(placeholder.getImgArr());
        assertNull(placeholder.getMemberNickname());
        assertNull(listed.stream().filter(c -> c.getId() == b.review).findFirst().orElseThrow().getDeletedPlaceholder());
        probe.setOwnerId(OTHER_TOPIC);
        assertTrue(lists.getMapper(ViewCommentMapper.class).selectViewCommentList(probe).stream()
                .allMatch(c -> Long.valueOf(B).equals(c.getMemberId())), "没人回复的空壳不列出");
        assertEquals(1, lists.getMapper(ViewCommentMapper.class).selectTopicAggregatedComments(OTHER_TOPIC).size());

        // 举报无效/审核通过的恢复不会把清除过的俱乐部帖文、评论放回来
        ClubPost restore = new ClubPost();
        restore.setId(a.clubPost);
        restore.setDelFlag(0);
        assertEquals(0, f.sql.getMapper(ClubPostMapper.class).updateClubPost(restore));
        ClubPostComment restoreComment = new ClubPostComment();
        restoreComment.setId(commentOfAOnB);
        restoreComment.setDelFlag(0);
        assertEquals(0, f.sql.getMapper(ClubPostCommentMapper.class).updateClubPostComment(restoreComment));
        verifyNoAlarms();
    }

    /**
     * 规则:注销时仍公开的顶层评价留下评分(无人、无字),平均分与评价条数前后不变;本来不公开的行仍不计入。
     * 合作互评同理:被评人的平均分与条数不变,评价列表不再列出这一条。
     */
    @Test
    void theAverageAndTheCountFollowOneRule() throws Exception {
        switchOn();
        f.member(JOINED);
        comment(A, 1, TOPIC, 5, null, "review of A");
        comment(B, 1, TOPIC, 2, null, "review of B");
        long hidden = comment(A, 1, TOPIC, 1, null, "hidden review of A");
        db.update("update ums_comment set status=2 where id=?", hidden);
        comment(A, 1, TOPIC, null, null, "plain comment of A"); // 不打分的评价:不进平均分,条数里照算
        coop(A, B, TOPIC, 5, "coop of A");
        coop(JOINED, B, TOPIC, 1, "coop of joined");
        coop(B, A, TOPIC, 3, "coop of B");
        UmsCommentMapper comments = f.sql.getMapper(UmsCommentMapper.class);
        CoopReviewMapper coop = f.sql.getMapper(CoopReviewMapper.class);
        Map<String, Object> summary = comments.selectRatingSummaryByOwners(1L, List.of(TOPIC)).get(0);
        Double average = comments.selectTopicAggregatedAvgRating(TOPIC);
        Map<String, Object> coopSummary = coop.summaryByToId(B);
        assertEquals(3.5, average, 0.001, "前提:5 和 2 的平均");
        assertEquals(3, ((Number) summary.get("rating_total")).intValue(), "前提:三条公开评价");

        joined(JOINED, A);
        f.deregister(A);

        assertEquals(summary.toString(), comments.selectRatingSummaryByOwners(1L, List.of(TOPIC)).get(0).toString());
        assertEquals(average, comments.selectTopicAggregatedAvgRating(TOPIC));
        assertEquals(coopSummary.toString(), coop.summaryByToId(B).toString(), "互评平均分与条数不变");
        assertTrue(coop.selectByToId(B).isEmpty(), "B 收到的互评列表里不再列出两个已注销账号写的");
        assertEquals(0, db.queryForObject("select count(*) from coop_review where from_id in (?,?) or comment in (?,?)",
                Integer.class, A, JOINED, "coop of A", "coop of joined"));
        assertEquals(2, db.queryForObject("select count(*) from coop_review where from_id<0", Integer.class),
                "同一主题同一被评人的两条注销互评各自唯一,不撞 (topic_id,from_id,to_id)");
        assertEquals(1, db.queryForObject("select count(*) from coop_review where from_id=? and to_id=?", Integer.class, B, A),
                "别人写给 A 的互评归写的人,保留");
        assertEquals(2, db.queryForObject("select del_flag from ums_comment where id=?", Integer.class, hidden));
        assertTrue(lists.getMapper(ViewCommentMapper.class).selectTopicAggregatedComments(TOPIC).stream()
                .allMatch(c -> Long.valueOf(B).equals(c.getMemberId())), "列表只剩 B 的评价");
    }

    @Test
    void aPictureStillUsedByAnotherPostIsKeptAndTheOwnOneIsDeleted() throws Exception {
        switchOn();
        String shared = upload(A);
        String own = upload(A);
        long postOfA = clubPost(A, "club of " + A, HOST + shared);
        long square = square(A, "square of " + A, HOST + own + "?Expires=1&Signature=x");
        clubPost(B, "club of " + B, HOST + shared + "?Expires=2&Signature=y"); // B 转用了同一张图

        f.deregister(A);

        assertNull(db.queryForObject("select images from club_post where id=?", String.class, postOfA));
        assertNull(db.queryForObject("select pics from ums_creative_square where id=?", String.class, square));
        assertEquals("ums_creative_square.pics", db.queryForObject("select source from account_media_erasure where object_key=?",
                String.class, own), "清行之前,文件已按清除的列排队");
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true");
        for (int i = 0; i < 3; i++) {
            now += 16 * 60_000L;
            f.media.runOnce();
        }
        assertEquals(List.of(own), f.storage.deleted, "只删没人再用的那张");
        assertEquals("STILL_USED", db.queryForObject("select keep_reason from account_media_erasure where object_key=?",
                String.class, shared));
    }

    @Test
    void rowsWithAnOpenCaseAreHiddenAtOnceKeptForStaffAndErasedWhenTheCaseCloses() throws Exception {
        switchOn();
        long post = clubPost(A, "reported club of " + A, null);
        long review = comment(A, 1, TOPIC, 4, null, "reported review of A");
        long square = square(A, "reported square of " + A, null);
        long clubComment = clubComment(A, clubPost(B, "club of " + B, null), "reported comment of A");
        db.update("insert into club_post_revision(post_id,club_id,editor_member_id,snapshot_version,content,images,type,create_time)"
                + " values(?,?,?,0,'reported revision',null,0,now())", post, CLUB, A);
        long[] tasks = {audit("CLUB_POST", post, 0), audit("COMMENT", review, 3), audit("SQUARE", square, 0),
                audit("CLUB_POST_COMMENT", clubComment, 0)};

        f.deregister(A);

        assertEquals("reported club of " + A, db.queryForObject("select content from club_post where id=? and del_flag=3"
                + " and hide_lane='ERASURE_HOLD' and author_member_id=?", String.class, post, A), "留证:内容与作者给后台看");
        assertEquals("reported revision", db.queryForObject("select content from club_post_revision where post_id=?", String.class, post));
        assertEquals("reported review of A", db.queryForObject("select contents from ums_comment where id=? and del_flag=3 and status=2",
                String.class, review));
        assertEquals(0, db.queryForObject("select count(*) from view_comment where id=?", Integer.class, review), "立刻不公开");
        assertEquals(3, db.queryForObject("select del_flag from ums_creative_square where id=?", Integer.class, square));
        assertEquals(3, db.queryForObject("select del_flag from club_post_comment where id=?", Integer.class, clubComment));
        ClubPost restore = new ClubPost();
        restore.setId(post);
        restore.setDelFlag(0);
        assertEquals(0, f.sql.getMapper(ClubPostMapper.class).updateClubPost(restore), "审核通过的恢复不放回留证帖");

        assertEquals(0, content.releaseHeld(new Date()), "单子没结,不清");
        db.update("update audit_task set status=1 where id in (?,?)", tasks[0], tasks[1]);
        assertEquals(2, content.releaseHeld(new Date()), "结案的两条补清");
        assertEquals("", db.queryForObject("select content from club_post where id=? and del_flag=2 and author_member_id=0",
                String.class, post));
        assertEquals("", db.queryForObject("select content from club_post_revision where post_id=? and editor_member_id=0",
                String.class, post));
        assertEquals("", db.queryForObject("select contents from ums_comment where id=? and del_flag=2 and member_id is null",
                String.class, review));
        assertEquals(3, db.queryForObject("select del_flag from ums_creative_square where id=?", Integer.class, square), "仍未结案");
        db.update("update audit_task set status=2 where id in (?,?)", tasks[2], tasks[3]);
        assertEquals(2, content.releaseHeld(new Date()));
        assertEquals(0, content.releaseHeld(new Date()), "重跑无事可做");
        assertEquals(0, mentions(A));
        assertEquals(0, textCount("reported"));
    }

    /** 结案补清只认已注销账号的行:在用会员的 del_flag=3 行(例如后台手工改成 3)四张表都原样不动。 */
    @Test
    void theFollowUpStepOnlyTouchesRowsOfDeletedAccounts() throws Exception {
        switchOn();
        long square = square(B, "square of " + B, null);
        long review = comment(B, 1, TOPIC, 4, null, "review of " + B);
        long post = clubPost(B, "club of " + B, null);
        long clubComment = clubComment(B, post, "comment of " + B);
        db.update("update ums_creative_square set del_flag=3 where id=?", square);
        db.update("update ums_comment set del_flag=3 where id=?", review);
        db.update("update club_post set del_flag=3, hide_lane='ERASURE_HOLD' where id=?", post);
        db.update("update club_post_comment set del_flag=3 where id=?", clubComment);
        // 已注销账号的帖,但不是留证(hide_lane 不是 ERASURE_HOLD):也不动
        f.member(JOINED);
        long notHeld = clubPost(JOINED, "club of " + JOINED, null);
        db.update("update club_post set del_flag=3, hide_lane='REPORT' where id=?", notHeld);
        db.update("update ums_member set del_flag=2 where id=?", JOINED);
        Map<String, String> before = contentRows();

        assertEquals(0, content.releaseHeld(new Date()));

        assertEquals(before, contentRows(), "四张表里在用会员的行与非留证行一行不动");
    }

    /**
     * 版主对留证行作出「内容通过 / 举报不成立」的结论时(AuditTaskServiceImpl.applyModeration 对 COMMENT 写 status=1,
     * 对 SQUARE 写 status=1 + check_status=1),在补清作业跑之前也不得重新公开。
     */
    @Test
    void aModeratorDecisionDoesNotBringAHeldReviewOrSquarePostBack() throws Exception {
        switchOn();
        long review = comment(A, 1, TOPIC, 5, null, "reported review of A");
        long square = square(A, "reported square of " + A, null);
        comment(B, 1, TOPIC, 3, null, "review of " + B);
        audit("COMMENT", review, 0);
        audit("SQUARE", square, 0);
        f.deregister(A);

        com.chengyinhub.business.domain.UmsComment approve = new com.chengyinhub.business.domain.UmsComment();
        approve.setId(review);
        approve.setStatus(1);
        f.sql.getMapper(UmsCommentMapper.class).updateUmsComment(approve);
        com.chengyinhub.business.domain.UmsCreativeSquare approveSquare = new com.chengyinhub.business.domain.UmsCreativeSquare();
        approveSquare.setId(square);
        approveSquare.setStatus(1);
        approveSquare.setCheckStatus(1);
        f.sql.getMapper(com.chengyinhub.business.mapper.UmsCreativeSquareMapper.class).updateUmsCreativeSquare(approveSquare);
        db.update("update audit_task set status=1");

        assertEquals(0, db.queryForObject("select count(*) from view_comment where id=?", Integer.class, review));
        assertEquals(0, db.queryForObject("select count(*) from view_creative_square where id=?", Integer.class, square));
        assertEquals(3.0, f.sql.getMapper(UmsCommentMapper.class).selectTopicAggregatedAvgRating(TOPIC), 0.001,
                "留证评价的评分不计入");
        assertEquals(2, content.releaseHeld(new Date()), "结案后补清");
        assertEquals(0, db.queryForObject("select count(*) from view_comment where id=?", Integer.class, review));
        assertEquals(0, textCount("reported"));
    }

    @Test
    void runningTheErasureAgainChangesNothing() throws Exception {
        switchOn();
        seed(A);
        seed(B);
        f.deregister(A);
        Map<String, String> once = contentRows();

        f.deregister(A); // 第二张申请走「已注销过」分支,清理再跑一遍
        content.erase(A);
        content.releaseHeld(new Date());

        assertEquals(once, contentRows());
    }

    @Test
    void anyFailingStepRollsTheWholeDeletionBackAndItCanBeRetried() throws Exception {
        switchOn();
        seed(A);
        Map<String, String> before = contentRows();
        db.execute("alter table club_post_revision rename column content to content_away");

        f.request(A);
        assertEquals(0, f.service.executeDue(new Date()));
        assertEquals("FAILED", db.queryForObject("select status from account_deregistration where member_id=?", String.class, A));
        assertEquals("nick-" + A, db.queryForObject("select nickname from ums_member where id=?", String.class, A));
        db.execute("alter table club_post_revision rename column content_away to content");
        assertEquals(before, contentRows(), "失败整笔回滚,一行不动");

        f.deregister(A);
        assertEquals(0, mentions(A));
    }

    @Test
    void theAccountJoinedIntoTheDeletedOneIsErasedToo() throws Exception {
        switchOn();
        f.member(JOINED);
        seed(JOINED);
        joined(JOINED, A);
        seed(A);
        long held = comment(JOINED, 1, TOPIC, 2, null, "reported review of joined");
        long task = audit("COMMENT", held, 0);

        f.deregister(A);

        assertEquals(0, mentions(A));
        assertEquals(1, mentions(JOINED), "并入账号只剩留证中的那一条");
        assertEquals(0, textCount("of " + JOINED));
        db.update("update audit_task set status=1 where id=?", task);
        assertEquals(1, content.releaseHeld(new Date()), "并入账号的留证行结案后同样补清");
        assertEquals(0, mentions(JOINED), "并入的账号的内容同样清除");
        assertEquals(0, textCount("reported"));
    }

    /** 买过的主题与别人在用的模板留着;作者的登录名副本清掉,读出时没有作者的会员号、昵称、头像或登录名。 */
    @Test
    void aBoughtThemeStaysForTheBuyerAndNoAnswerNamesItsDeletedAuthor() throws Exception {
        switchOn();
        String phone = "phone-" + A;
        db.update("update ums_member set avatar='avatar-of-A' where id=?", A);
        long topic = f.insert("cms_topic", values("member_id", A, "name", "theme of A", "create_by", phone, "update_by", phone,
                "del_flag", 0, "create_time", new Date()));
        long registration = f.insert("cms_registration", values("member_id", B, "owner_type", 1, "owner_id", topic,
                "topic_id", topic, "payment_status", 2));
        long template = f.insert("cms_member_template", values("member_id", A, "title", "template of A", "create_by", phone,
                "update_by", "staff-login", "del_flag", 0));
        long library = f.insert("cms_template_library", values("member_id", A, "title", "library of A", "create_by", phone,
                "update_by", phone, "del_flag", 0));
        f.insert("creator_profile", values("member_id", A, "creator_name", "creator A", "bio", "bio of A", "avatar_url", "avatar-of-A",
                "apply_status", 1));
        String topicBefore = db.queryForMap("select * from cms_topic where id=?", topic).toString();
        String registrationBefore = db.queryForMap("select * from cms_registration where id=?", registration).toString();

        f.deregister(A);

        assertEquals(topicBefore.replace("create_by=" + phone, "create_by=").replace("update_by=" + phone, "update_by="),
                db.queryForMap("select * from cms_topic where id=?", topic).toString(),
                "主题整行保留,只清作者登录名");
        assertEquals(registrationBefore, db.queryForMap("select * from cms_registration where id=?", registration).toString(),
                "买家的报名原样,照常可玩");
        assertEquals("staff-login", db.queryForObject("select update_by from cms_member_template where id=?", String.class, template),
                "后台人员改过的记录不动");
        assertEquals("", db.queryForObject("select create_by from cms_template_library where id=?", String.class, library));
        assertEquals("", db.queryForObject("select creator_name from creator_profile where member_id=?", String.class, A));

        com.chengyinhub.business.service.support.DeletedAuthors authors = new com.chengyinhub.business.service.support.DeletedAuthors();
        ReflectionTestUtils.setField(authors, "memberMapper", f.sql.getMapper(com.chengyinhub.business.mapper.UmsMemberMapper.class));
        ReflectionTestUtils.setField(authors, "enabled", true);
        com.chengyinhub.business.domain.CmsTopic listed = new com.chengyinhub.business.domain.CmsTopic();
        listed.setId(topic);
        listed.setMemberId(A);
        listed.setCreateBy(phone);
        listed.setIsFollowTheUser(1);
        com.chengyinhub.business.domain.CmsTopic ofB = new com.chengyinhub.business.domain.CmsTopic();
        ofB.setMemberId(B);
        authors.maskTopics(List.of(listed, ofB));
        com.chengyinhub.business.domain.CmsTemplateLibrary shelf = new com.chengyinhub.business.domain.CmsTemplateLibrary();
        shelf.setMemberId(A);
        shelf.setCreateBy(phone);
        shelf.setPublisher("real name of A");
        authors.maskLibraryTemplates(List.of(shelf));
        com.chengyinhub.business.domain.CmsMemberTemplate used = new com.chengyinhub.business.domain.CmsMemberTemplate();
        used.setMemberId(A);
        used.setUpdateBy(phone);
        authors.maskMemberTemplates(List.of(used));
        com.chengyinhub.business.domain.vo.PublicMemberSummaryVO publisher = authors.mask(com.chengyinhub.business.domain.vo.PublicMemberSummaryVO
                .from(f.sql.getMapper(com.chengyinhub.business.mapper.UmsMemberMapper.class).selectUmsMemberById(A)));
        String answers = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(List.of(listed, shelf, used, publisher));
        for (String trace : List.of(String.valueOf(A), phone, "nick-" + A, "avatar-of-A", "real name of A")) {
            assertFalse(answers.contains(trace), "回答里不得出现作者的 " + trace + ":" + answers);
        }
        assertEquals(DeletedAuthorsNeutral.NAME, publisher.getNickname());
        assertEquals(0, listed.getIsFollowTheUser());
        assertEquals(B, ofB.getMemberId(), "在用账号的作品不动");
    }

    /** 与小程序和其余注销页面同一段中性文字。 */
    static final class DeletedAuthorsNeutral {
        static final String NAME = "已注销用户";
    }

    // ==================== 造数 ====================

    record Seed(long square, long review, long clubPost, String squarePicture) {
    }

    Seed seed(long member) throws Exception {
        String picture = upload(member);
        long square = square(member, "square of " + member, HOST + picture);
        long review = comment(member, 1, TOPIC, 4, null, "review of " + member);
        comment(member, 1, OTHER_TOPIC, 3, null, "review of " + member + " elsewhere");
        comment(member, 3, square, null, null, "square comment of " + member);
        long post = clubPost(member, "club of " + member, null);
        db.update("insert into club_post_revision(post_id,club_id,editor_member_id,snapshot_version,content,images,type,create_time)"
                + " values(?,?,?,0,?,null,0,now())", post, CLUB, member, "revision of " + member);
        return new Seed(square, review, post, picture);
    }

    long square(long member, String text, String pics) throws Exception {
        return f.insert("ums_creative_square", values("member_id", member, "contents", text, "pics", pics, "status", 1,
                "del_flag", 0, "check_status", 1, "request_id", "req-" + UUID.randomUUID(), "create_time", new Date()));
    }

    long comment(long member, int ownerType, long ownerId, Integer rating, Long replyTo, String text) throws Exception {
        return f.insert("ums_comment", values("member_id", member, "owner_type", ownerType, "owner_id", ownerId, "rating", rating,
                "contents", text, "reply_id", replyTo, "img_arr", null, "status", 1, "del_flag", 0, "create_time", new Date()));
    }

    long clubPost(long member, String text, String images) throws Exception {
        return f.insert("club_post", values("club_id", CLUB, "author_member_id", member, "content", text, "images", images,
                "type", 0, "like_count", 0, "comment_count", 0, "del_flag", 0, "create_time", new Date()));
    }

    long clubComment(long member, long post, String text) throws Exception {
        return f.insert("club_post_comment", values("post_id", post, "member_id", member, "content", text, "del_flag", 0,
                "create_time", new Date()));
    }

    void coop(long from, long to, long topic, int rating, String text) throws Exception {
        f.insert("coop_review", values("topic_id", topic, "from_id", from, "to_id", to, "rating", rating, "comment", text,
                "del_flag", 0, "create_time", new Date()));
    }

    long audit(String bizType, long bizId, int status) throws Exception {
        return f.insert("audit_task", values("biz_type", bizType, "biz_id", bizId, "submitter_id", B, "source_type", "report",
                "status", status, "submitted_at", new Date()));
    }

    /** 与 AccountLinkService 合并后的状态一致:停用账号的标识已移走、del_flag=2。 */
    void joined(long retired, long survivor) {
        db.update("update ums_member set del_flag=2, deregister_status='NORMAL', phone=null, password=null, wx_open_id=null,"
                + " app_open_id=null, union_id=null, apple_id=null where id=?", retired);
        db.update("insert into account_link_audit(survivor_member_id,retired_member_id,requested_by_member_id,create_time)"
                + " values(?,?,?,now())", survivor, retired, survivor);
    }

    String upload(long member) {
        String key = "upload/" + UUID.randomUUID().toString().replace("-", "") + ".jpg";
        db.update("insert into app_media_asset(member_id,object_key,media_type,review_state,version,create_time,update_time)"
                + " values(?,?,'IMAGE','APPROVED',0,?,?)", member, key, new Date(now), new Date(now));
        f.storage.objects.put(key, String.valueOf(member));
        return key;
    }

    // ==================== 断言 ====================

    private static final String[][] CONTENT = {{"ums_creative_square", "member_id"}, {"ums_comment", "member_id"},
            {"coop_review", "from_id"}, {"club_post", "author_member_id"}, {"club_post_comment", "member_id"},
            {"club_post_revision", "editor_member_id"}, {"club_post_repost", "member_id"}};

    /** 内容表的全部行,不含 update_time。 */
    Map<String, String> contentRows() {
        Map<String, String> rows = new TreeMap<>();
        for (String[] table : CONTENT) {
            rows.put(table[0], db.queryForList("select * from " + table[0] + " order by id").toString()
                    .replaceAll("update_time=[^,}]*", ""));
        }
        return rows;
    }

    Map<String, String> rowsOf(long member) {
        Map<String, String> rows = new TreeMap<>();
        for (String[] table : CONTENT) {
            // 计数列另有断言:别人在本人帖下的评论/转发被清除时,本人帖的计数会变
            rows.put(table[0], db.queryForList("select * from " + table[0] + " where " + table[1] + "=? order by id", member)
                    .toString().replaceAll("(comment_count|repost_count)=[^,}]*", ""));
        }
        return rows;
    }

    int mentions(long member) {
        int total = 0;
        for (String[] table : CONTENT) {
            if ("club_post_repost".equals(table[0])) {
                total += db.queryForObject("select count(*) from club_post_repost where member_id=? and del_flag=0", Integer.class, member);
            } else {
                total += db.queryForObject("select count(*) from " + table[0] + " where " + table[1] + "=?", Integer.class, member);
            }
        }
        return total;
    }

    int textCount(String needle) {
        String like = "%" + needle + "%";
        return db.queryForObject("select (select count(*) from ums_creative_square where contents like ?)"
                + " + (select count(*) from ums_comment where contents like ?) + (select count(*) from coop_review where comment like ?)"
                + " + (select count(*) from club_post where content like ?) + (select count(*) from club_post_comment where content like ?)"
                + " + (select count(*) from club_post_revision where content like ?)", Integer.class, like, like, like, like, like, like);
    }

    private void verifyNoAlarms() {
        org.mockito.Mockito.verifyNoInteractions(f.alarms);
    }

    private static SqlSessionTemplate listMappers(DriverManagerDataSource dataSource) throws Exception {
        PathMatchingResourcePatternResolver files = new PathMatchingResourcePatternResolver();
        List<org.springframework.core.io.Resource> found = new ArrayList<>();
        for (String name : List.of("ViewCommentMapper")) {
            org.springframework.core.io.Resource[] match = files.getResources("classpath*:mapper/**/" + name + ".xml");
            assertEquals(1, match.length, name);
            found.add(match[0]);
        }
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(found.toArray(new org.springframework.core.io.Resource[0]));
        return new SqlSessionTemplate(factory.getObject());
    }
}
