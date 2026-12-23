package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.LeaderboardItemVO;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.ai.AiGatewayService;
import com.chengyinhub.business.service.ai.PhotoCheckIntentService;
import com.chengyinhub.business.service.ai.PhotoCheckVisionService;
import com.chengyinhub.business.service.impl.AccountDeregistrationServiceImpl;
import com.chengyinhub.business.service.impl.AccountFootprintEraser;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.CmsSupportTicketServiceImpl;
import com.chengyinhub.business.service.impl.NpcChatWriteService;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.framework.web.service.AppLoginService;
import com.chengyinhub.system.service.ISysConfigService;
import com.chengyinhub.web.controller.api.ApiLoginController;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;

import javax.sql.DataSource;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Types;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 注销后「人 ↔ 地点 / 坐标 / 时刻 / 设备」关联清理的用例。同一套用例跑两遍:
 * {@link AccountFootprintErasureTest} 用 H2(随普通单测跑),{@link AccountFootprintErasureMySqlIT} 用真 MySQL + 仓库真实 DDL。
 * 注销服务、清理器和全部 mapper SQL 都是生产实现;只有资金阻断项、会话注册表、社区擦除、告警是替身。
 */
abstract class AccountFootprintErasureScenarios {
    static final long A = 5101L;
    static final long B = 5102L;
    static final long MERCHANT = 5999L;
    static final long ACTIVITY = 900L;

    /** 整行删除的表 → 会员列。 */
    static final Map<String, String> DELETED = new LinkedHashMap<>();
    /** 保留行的表 → 清理后必须为空的列(空 = null / 空串 / 0 / 空 JSON)。 */
    static final Map<String, List<String>> SCRUBBED = new LinkedHashMap<>();
    /** CHECK 约束或业务含义要求的取值;其余非空列自动填。 */
    static final Map<String, Map<String, Object>> VALUES = new HashMap<>();

    static {
        for (String table : new String[] {"member_visited_poi", "roam_fog_tile", "roam_poi_found", "roam_shop_visit",
                "roam_session_record_archive", "roam_share_snapshot", "roam_session", "roam_badge_delivery",
                "roam_stamp_exchange", "roam_stamp", "track_draft", "tms_browse_record", "biz_event_log",
                "play_arrive_guard_log", "play_attempt_log", "player_run_session", "play_run_start_mode", "play_note",
                "xmas_tree_line", "play_run_feedback", "player_object_card", "player_topic_tag",
                "member_interest_profile", "recommendation_score_daily", "member_analytics_preference",
                "photo_check_intent", "member_collectible",
                "topic_route_action"}) {
            DELETED.put(table, "member_id");
        }
        DELETED.put("content_draft", "owner_member_id");
        DELETED.put("club_event_rsvp", "member_id");
        DELETED.put("club_event_share_link", "created_by_member_id");
        DELETED.put("club_event_photo", "member_id");
        DELETED.put("club_calendar_feed", "member_id");
        DELETED.put("play_presence_choice", "member_id"); // 一起玩:是否让别人看到我的回答
        DELETED.put("play_invite", "sender_member_id"); // 一起玩邀请:发出的;收到的见 seedEverything / assertCleared

        SCRUBBED.put("orient_task_attempt", List.of("pic_url", "report_coord_sys", "wgs84_lng", "wgs84_lat", "distance_m"));
        SCRUBBED.put("game_task_submission", List.of("evidence_json"));
        SCRUBBED.put("event_arrival_verification", List.of("distance_m", "accuracy_bucket"));
        SCRUBBED.put("circle_explore_record", List.of("note"));
        SCRUBBED.put("roam_hangout", List.of("latitude", "longitude", "address_name", "description", "cover_url", "start_at"));
        SCRUBBED.put("ums_creative_square", List.of("address", "longitude", "latitude", "route_preview_img"));
        SCRUBBED.put("merchant_customer_profile", List.of("member_phone", "city_code"));
        SCRUBBED.put("cms_support_ticket", List.of("source_ip", "contact"));
        SCRUBBED.put("fund_action_preflight", List.of("context_where", "context_device"));
        SCRUBBED.put("player_growth", List.of("last_checkin_date"));
        SCRUBBED.put("club_lead_checkin", List.of("distance_m"));
        SCRUBBED.put("merchant_lead", List.of("phone", "address", "longitude", "latitude"));

        VALUES.put("play_run_feedback", Map.of("category", "OTHER", "status", 0));
        VALUES.put("photo_check_intent", Map.of("state", "PREPARED"));
        VALUES.put("content_draft", Map.of("business_type", "ACTIVITY", "status", "DRAFT", "version", 1));
        VALUES.put("orient_task_attempt", Map.of("status", 0));
        VALUES.put("cms_support_ticket", Map.of("status", 2));
        VALUES.put("fund_action_preflight", Map.of("state", 0, "risk_level", "STATIC"));
        VALUES.put("game_task_submission", Map.of("evidence_json", "{\"text\":\"fixture\"}", "status", "APPROVED"));
        VALUES.put("roam_hangout", Map.of("status", 1));
        VALUES.put("npc_asr_intent", Map.of("state", "RECEIVED")); // ck_npc_asr_state
        VALUES.put("club_event_rsvp", Map.of("response", "GOING", "source", "APP")); // chk_club_event_rsvp_*
        VALUES.put("club_event_photo", Map.of("state", "VISIBLE"));
    }

    final AtomicLong sequence = new AtomicLong(10_000);
    JdbcTemplate db;
    SqlSessionTemplate sql;
    DataSource source;
    AccountDeregistrationServiceImpl service;
    AccountFootprintEraser eraser;
    AlarmService alarms;
    AccountMediaErasureService media;
    FakeAccountMediaStorage storage;
    ISysConfigService config;

    /** 子类建好空库后调用。 */
    void wire(DataSource dataSource) throws Exception {
        source = dataSource;
        db = new JdbcTemplate(dataSource);
        sql = mappers(dataSource);
        DataSourceTransactionManager tx = new DataSourceTransactionManager(dataSource);
        eraser = new AccountFootprintEraser();
        CmsSupportTicketServiceImpl tickets = new CmsSupportTicketServiceImpl();
        ReflectionTestUtils.setField(tickets, "ticketMapper", sql.getMapper(CmsSupportTicketMapper.class));
        NpcChatWriteService chats = new NpcChatWriteService(sql.getMapper(NpcChatRequestMapper.class),
                sql.getMapper(NpcChatLogMapper.class), tx);
        ReflectionTestUtils.setField(chats, "asrIntents", sql.getMapper(NpcAsrIntentMapper.class));
        ReflectionTestUtils.setField(chats, "aiLogs", sql.getMapper(AiGenerationLogMapper.class));
        for (Field field : AccountFootprintEraser.class.getDeclaredFields()) {
            if (field.isAnnotationPresent(org.springframework.beans.factory.annotation.Autowired.class)
                    && field.getType() != AccountMediaErasureService.class) { // 删除服务在下面建好后再放进去
                ReflectionTestUtils.setField(eraser, field.getName(), field.getType() == NpcChatWriteService.class
                        ? chats : field.getType() == ICmsSupportTicketService.class
                        ? tickets : field.getType() == PhotoCheckIntentService.class
                        ? new PhotoCheckIntentService(sql.getMapper(PhotoCheckIntentMapper.class), mock(AiGatewayService.class),
                                mock(PhotoCheckVisionService.class), mock(ConsentGuard.class),
                                mock(AppMediaReferenceGuard.class), tx)
                        : sql.getMapper(field.getType()));
            }
        }
        service = new AccountDeregistrationServiceImpl();
        ReflectionTestUtils.setField(service, "deregistrationMapper", sql.getMapper(AccountDeregistrationMapper.class));
        ReflectionTestUtils.setField(service, "joinedAccounts", new com.chengyinhub.business.service.impl.JoinedAccounts(sql.getMapper(AccountDeregistrationMapper.class)));
        ReflectionTestUtils.setField(service, "footprintEraser", eraser);
        ReflectionTestUtils.setField(service, "memberMapper", sql.getMapper(UmsMemberMapper.class));
        ReflectionTestUtils.setField(service, "transactionManager", tx);
        for (Object[] stub : new Object[][] {{"clubMapper", ClubMapper.class}, {"merchantMapper", MmsMerchantMapper.class},
                {"orderMapper", OmsOrderMapper.class}, {"registrationMapper", CmsRegistrationMapper.class},
                {"perkLedgerService", IPerkLedgerService.class}, {"cashWithdrawService", ICashWithdrawService.class},
                {"memberWithdrawalService", IUmsMemberWithdrawalService.class}, {"imService", IImService.class},
                {"communityPostMapper", CommunityPostMapper.class}, {"roamHangoutService", IRoamHangoutService.class}}) {
            ReflectionTestUtils.setField(service, (String) stub[0], mock((Class<?>) stub[1]));
        }
        // 社区擦除是替身,但未挂帖媒体的排队与匿名化走生产 SQL
        CommunityPostMapper community = sql.getMapper(CommunityPostMapper.class);
        CommunityPostMapper stubbed = (CommunityPostMapper) ReflectionTestUtils.getField(service, "communityPostMapper");
        when(stubbed.selectUnattachedAccountMedia(anyLong())).thenAnswer(call -> community.selectUnattachedAccountMedia(call.getArgument(0)));
        when(stubbed.anonymizeUnattachedAccountMedia(anyLong(), anyList(), any())).thenAnswer(call ->
                community.anonymizeUnattachedAccountMedia(call.getArgument(0), call.getArgument(1), call.getArgument(2)));
        IAppSessionRegistryService sessions = mock(IAppSessionRegistryService.class);
        when(sessions.beginMemberMutation(anyLong())).thenReturn("fixture-mutation");
        ReflectionTestUtils.setField(service, "appSessionRegistryService", sessions);
        alarms = mock(AlarmService.class);
        ReflectionTestUtils.setField(service, "alarmService", alarms);
        storage = new FakeAccountMediaStorage();
        config = mock(ISysConfigService.class);
        media = mediaErasure();
        ReflectionTestUtils.setField(service, "mediaErasure", media);
        ReflectionTestUtils.setField(eraser, "mediaErasure", media);
    }

    /** 真实现 + 真 mapper;只有对象存储、开关和告警是替身。每次新建一个,可当成另一台服务器上的进程。 */
    AccountMediaErasureService mediaErasure() {
        AccountMediaErasureService created = new AccountMediaErasureService();
        ReflectionTestUtils.setField(created, "mapper", sql.getMapper(AccountMediaErasureMapper.class));
        ReflectionTestUtils.setField(created, "assets", sql.getMapper(AppMediaAssetMapper.class));
        ReflectionTestUtils.setField(created, "storage", storage);
        ReflectionTestUtils.setField(created, "configService", config);
        ReflectionTestUtils.setField(created, "alarmService", alarms);
        ReflectionTestUtils.setField(created, "transactionManager", new DataSourceTransactionManager(source));
        ReflectionTestUtils.setField(created, "joinedAccounts", new com.chengyinhub.business.service.impl.JoinedAccounts(
                sql.getMapper(AccountDeregistrationMapper.class)));
        return created;
    }

    /** 清理器依赖的全部 mapper + 注销/登录用到的几份;CmsTopicMapper / ContentSearchMapper / CmsActivityMapper 提供被跨文件 include 的 SQL 片段。 */
    private static SqlSessionTemplate mappers(DataSource dataSource) throws Exception {
        Set<String> names = new TreeSet<>(List.of("AccountDeregistrationMapper", "UmsMemberMapper", "PhotoCheckIntentMapper",
                "CmsSupportTicketMapper", "CmsTopicMapper", "AccountMediaErasureMapper", "AppMediaAssetMapper", "CommunityPostMapper",
                "NpcChatRequestMapper", "NpcChatLogMapper", "NpcAsrIntentMapper",
                // RecommendationScoreDailyMapper 跨文件 include 这两份里的公开门槛片段
                "ContentSearchMapper", "CmsActivityMapper"));
        for (Field field : AccountFootprintEraser.class.getDeclaredFields()) {
            if (field.getType().getSimpleName().endsWith("Mapper")) names.add(field.getType().getSimpleName());
        }
        org.springframework.core.io.support.PathMatchingResourcePatternResolver files =
                new org.springframework.core.io.support.PathMatchingResourcePatternResolver();
        List<org.springframework.core.io.Resource> found = new ArrayList<>();
        for (String name : names) {
            org.springframework.core.io.Resource[] match = files.getResources("classpath*:mapper/**/" + name + ".xml");
            assertEquals(1, match.length, name);
            found.add(match[0]);
        }
        org.mybatis.spring.SqlSessionFactoryBean factory = new org.mybatis.spring.SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(found.toArray(new org.springframework.core.io.Resource[0]));
        return new SqlSessionTemplate(factory.getObject());
    }

    // ==================== 用例 ====================

    @Test
    void everyFootprintTableIsClearedOrAnonymisedAndTheOtherMemberIsUntouched() throws Exception {
        seedEverything(A);
        seedEverything(B);
        Map<String, String> before = snapshot(B);

        deregister(A);

        assertCleared(A);
        assertEquals(before, snapshot(B), "注销 A 不得改动 B 的任何一行");
        Map<String, Object> member = db.queryForMap("select app_open_id,wx_open_id,union_id,apple_id,login_ip,login_time,"
                + "area_id,birthday,hero_bg,sex,del_flag from ums_member where id=?", A);
        assertEquals(2, ((Number) member.remove("del_flag")).intValue());
        assertEquals(0, ((Number) member.remove("sex")).intValue(), "性别回到「未知」");
        assertTrue(member.values().stream().allMatch(Objects::isNull), "登录标识、登录痕迹、生日和主页背景必须全空:" + member);
    }

    @Test
    void theLoginPasswordIsDeletedWithTheAccount() throws Exception {
        member(A);
        member(B);
        for (long id : new long[] {A, B}) {
            db.update("insert into member_login_password(member_id,password_hash,create_time,update_time) values(?,?,now(),now())",
                    id, "fixture".getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        }

        deregister(A);

        assertEquals(0, count("member_login_password", "member_id", A));
        assertEquals(1, count("member_login_password", "member_id", B));
    }

    @Test
    void runningTwiceChangesNothingMore() throws Exception {
        seedEverything(A);
        seedEverything(B);
        deregister(A);
        Map<String, String> firstA = snapshot(A);
        Map<String, String> firstB = snapshot(B);

        // 已注销账号的第二张申请单走「已注销过」分支,清理会再跑一遍
        deregister(A);

        assertEquals(firstA, snapshot(A));
        assertEquals(firstB, snapshot(B));
        verifyNoInteractions(alarms);
    }

    @Test
    void teamResultsOfTheOtherMembersStayTheSame() throws Exception {
        member(A);
        member(B);
        long event = team(2, ACTIVITY, A, B);
        long selfPlay = team(1, 701L, A, B);
        assertNotEquals(event, selfPlay);
        progress(A, ACTIVITY, 700L, 11L);
        progress(B, ACTIVITY, 700L, 12L);
        progress(A, 0L, 701L, 21L);
        progress(B, 0L, 701L, 22L);
        insert("orient_task_completion", Map.of("member_id", A, "activity_id", ACTIVITY, "topic_id", 700L, "task_id", 13L));
        Object facts = teamFacts(ACTIVITY, 700L);
        Object selfPlayFacts = teamFacts(0L, 701L);
        List<Long> shared = visitedByTeammates(ACTIVITY, 700L);
        List<Long> selfPlayShared = visitedByTeammates(0L, 701L);
        List<String> board = board(ACTIVITY, null);
        assertEquals(List.of(11L), shared, "前提:B 能看到 A 走过的站");
        assertEquals(List.of(21L), selfPlayShared);

        deregister(A);

        assertEquals(facts, teamFacts(ACTIVITY, 700L), "队伍完成的任务与时间不变");
        assertEquals(selfPlayFacts, teamFacts(0L, 701L));
        assertEquals(shared, visitedByTeammates(ACTIVITY, 700L), "队友共享的到访不变");
        assertEquals(selfPlayShared, visitedByTeammates(0L, 701L));
        assertEquals(board, board(ACTIVITY, null), "排行榜名次与分数不变");
        assertEquals(0, db.queryForObject("select count(*) from player_node_progress where member_id=? and (longitude is not null"
                + " or latitude is not null or pic_url is not null or visit_method is not null or visit_time is not null)",
                Integer.class, A), "留下的行不得再带位置和照片");
        assertEquals(2, db.queryForObject("select count(*) from player_node_progress where member_id=? and longitude is not null",
                Integer.class, B), "队友自己的位置不归这次注销处理");
    }

    @Test
    void onlySelfPlayProgressNobodyElseNeedsIsDeleted() throws Exception {
        member(A);
        member(B);
        progress(A, 0L, 710L, 31L); // 免费自玩,没有同伴 → 删
        progress(A, 0L, 711L, 32L); // 买过票 → 留作退款取证
        insert("cms_registration", Map.of("member_id", A, "owner_type", 1, "owner_id", 711L));
        progress(A, 0L, 712L, 33L); // 同单席位 → 留给同伴
        insert("cms_registration_seat_invitation", values("invitee_member_id", A, "topic_id", 712L, "owner_member_id", B, "status", 1));
        progress(A, ACTIVITY, 713L, 34L); // 活动场次 → 到场统计
        progress(B, 0L, 710L, 31L);

        deregister(A);

        assertEquals(List.of(32L, 33L, 34L), db.queryForList(
                "select node_id from player_node_progress where member_id=? order by node_id", Long.class, A));
        assertEquals(1, count("player_node_progress", "member_id", B));
    }

    @Test
    void giftedTicketHolderKeepsProgressAsRefundEvidence() throws Exception {
        member(A);
        progress(A, 0L, 720L, 41L);
        insert("gift_entitlement", values("claimed_member_id", A, "buyer_member_id", B, "status", 0));

        deregister(A);

        assertEquals(1, count("player_node_progress", "member_id", A));
        assertNull(db.queryForObject("select longitude from player_node_progress where member_id=?", String.class, A));
    }

    @Test
    void clubPhotosTheMemberHidStayHiddenButNoLongerSayWhoHidThem() throws Exception {
        member(A);
        member(B);
        long photo = insert("club_event_photo", values("member_id", B, "state", "HIDDEN", "hidden_by_member_id", A));

        deregister(A);

        Map<String, Object> row = db.queryForMap("select member_id,state,hidden_by_member_id from club_event_photo where id=?", photo);
        assertEquals(B, ((Number) row.get("member_id")).longValue(), "B 的照片整行保留");
        assertEquals("HIDDEN", row.get("state"), "隐藏状态不变,注销不能让照片重新公开");
        assertNull(row.get("hidden_by_member_id"));
    }

    @Test
    void clubPhotoFilesAreQueuedForDeletionWithTheMembersUploads() throws Exception {
        member(A);
        long asset = insert("app_media_asset", values("member_id", A, "object_key", "app/club-photo-" + A + ".jpg",
                "media_type", "IMAGE", "review_state", "APPROVED", "owner_type", "APP", "storage_type", "OSS"));
        insert("club_event_photo", values("member_id", A, "media_asset_id", asset, "state", "VISIBLE"));

        deregister(A);

        assertEquals(0, count("club_event_photo", "member_id", A));
        assertEquals(1, db.queryForObject("select count(*) from account_media_erasure where member_id=? and object_key=?",
                Integer.class, A, "app/club-photo-" + A + ".jpg"), "照片墙引用删掉之前,文件已进删除队列");
    }

    @Test
    void anOlderDatabaseWithoutTheCheckinDistanceColumnStillDeletesAndKeepsAttendance() throws Exception {
        seedEverything(A);
        db.execute("alter table club_lead_checkin drop column distance_m");

        deregister(A);

        assertEquals(1, count("club_lead_checkin", "member_id", A), "到场行保留给领队与结算");
        assertEquals(0, count("member_visited_poi", "member_id", A), "其余足迹照常清理");
    }

    @Test
    void aTableThatDoesNotExistYetIsSkippedButAnyOtherSqlErrorFailsTheWholeDeletion() throws Exception {
        seedEverything(A);
        db.execute("alter table xmas_tree_line rename to xmas_tree_line_away");
        db.execute("alter table play_note rename column member_id to member_id_away");

        request(A);
        assertEquals(0, service.executeDue(new Date()), "列对不上不能当成已清理");
        assertEquals("FAILED", db.queryForObject("select status from account_deregistration where member_id=?", String.class, A));
        assertEquals(1, count("member_visited_poi", "member_id", A), "失败必须整笔回滚");
        assertEquals("app-" + A, db.queryForObject("select app_open_id from ums_member where id=?", String.class, A));
        verify(alarms).alarm(eq("注销执行异常"), anyString());

        db.execute("alter table play_note rename column member_id_away to member_id");
        db.update("delete from account_deregistration where member_id=?", A);
        deregister(A);
        assertEquals(0, count("member_visited_poi", "member_id", A), "缺一张表不影响其余表清理");
        assertEquals(0, count("play_note", "member_id", A));
    }

    @Test
    void signingInWithTheOldAppWechatIdentifierDoesNotReachTheDeletedAccount() throws Exception {
        member(A);
        ApiLoginController login = loginController("app-" + A);
        assertEquals(A, signedInMember(login), "前提:注销前这个标识就是 A");

        deregister(A);

        long next = signedInMember(login);
        assertNotEquals(A, next);
        assertEquals(List.of(next), db.queryForList("select id from ums_member where app_open_id=?", Long.class, "app-" + A));
        assertEquals(2, db.queryForObject("select del_flag from ums_member where id=?", Integer.class, A));
    }

    @Test
    void aiChatsAndTheAiExcerptsOfAllScenesAreErased() throws Exception {
        member(A);
        member(B);
        aiChats(A);
        aiChats(B);
        Map<String, String> before = aiChatRows(B);

        deregister(A);

        assertEquals(0, count("npc_chat_log", "user_id", A), "聊天原文整行删除");
        assertEquals(1, db.queryForObject("select count(*) from npc_chat_request where user_id=? and safe_text is null",
                Integer.class, A), "幂等回执留行,只清回答");
        assertEquals(1, db.queryForObject("select count(*) from npc_asr_intent where user_id=? and transcript is null"
                + " and body_erased=1", Integer.class, A), "语音识别留身份,只清转写");
        assertEquals(3, count("ai_generation_log", "member_id", A), "技术记录留到 180 天到期");
        assertEquals(List.of("npc_chat", "theme_draft"), db.queryForList("select biz_type from ai_generation_log"
                + " where member_id=? and input_brief is null and output_brief is null order by biz_type", String.class, A),
                "对话与非对话场景的摘录都清");
        assertEquals(1, db.queryForObject("select count(*) from ai_generation_log where member_id=? and safety_flag=1"
                + " and input_brief='private question'", Integer.class, A), "被安全检测拦下的行保留原文到期");
        assertEquals(before, aiChatRows(B), "注销 A 不得改动 B 的 AI 记录");

        Map<String, String> once = aiChatRows(A);
        deregister(A); // 第二张申请单走「已注销过」分支,清理再跑一遍
        assertEquals(once, aiChatRows(A));
        assertEquals(before, aiChatRows(B));
        verifyNoInteractions(alarms);
    }

    // ==================== 聊天记录(群置顶 / 群设置 / 消息修改记录 / 消息请求) ====================

    static final long C = 5103L;
    static final long JOINED = 5104L;
    static final long GROUP = 7001L;
    static final String FILE = "upload/0123456789abcdef0123456789abcdef.jpg";

    /** 各角色组合的聊天记录;返回名字 → 行 id。 */
    Map<String, Long> seedChat(long a, long b) throws Exception {
        Map<String, Long> ids = new LinkedHashMap<>();
        // A 自己改的消息
        ids.put("aEdited", message(GROUP, a, "new A text"));
        ids.put("rAEdited", revision(ids.get("aEdited"), a, "EDIT", "SENDER", "old A text", "new A text"));
        // A 的图片被管理员 B 撤回:原文和文件归 A
        ids.put("aPicture", message(GROUP, a, ""));
        ids.put("rAPicture", revision(ids.get("aPicture"), b, "RECALL", "ADMIN",
                "https://cdn.example.invalid/" + FILE, null));
        // A 的消息还有未结举报:原文先留着
        ids.put("aReported", message(GROUP, a, "edited again"));
        ids.put("rAReported", revision(ids.get("aReported"), a, "EDIT", "SENDER", "reported text", "edited again"));
        insert("audit_task", values("biz_type", "IM_MESSAGE", "biz_id", ids.get("aReported"), "status", 0));
        // A 以管理员身份撤回了 B 的消息:原文归 B,照常到期
        ids.put("bRecalledByA", message(GROUP, b, ""));
        ids.put("rBRecalledByA", revision(ids.get("bRecalledByA"), a, "RECALL", "ADMIN", "B text", null));
        // B 自己改的消息:不动
        ids.put("bEdited", message(GROUP, b, "B new"));
        ids.put("rBEdited", revision(ids.get("bEdited"), b, "EDIT", "SENDER", "B old", "B new"));
        ids.put("pinByA", insert("im_message_pin", values("conversation_id", GROUP, "message_id", ids.get("bEdited"), "pinned_by", a)));
        ids.put("pinByB", insert("im_message_pin", values("conversation_id", GROUP, "message_id", ids.get("aEdited"), "pinned_by", b)));
        insert("im_group_setting", values("conversation_id", GROUP, "slow_mode_seconds", 30, "update_by", a));
        insert("im_group_setting", values("conversation_id", GROUP + 1, "slow_mode_seconds", 60, "update_by", b));
        // 消息请求
        ids.put("dmAskedB", request(8001, a, b, "PENDING", "hi B, it is A"));
        ids.put("dmAcceptedByC", request(8002, a, C, "ACCEPTED", "hi C"));
        ids.put("dmFromC", request(8003, C, a, "PENDING", "hi A, it is C"));
        ids.put("dmFromBAccepted", request(8004, b, a, "ACCEPTED", "hi A"));
        ids.put("dmBToC", request(8005, b, C, "PENDING", "hi C, it is B"));
        return ids;
    }

    long message(long conversation, long sender, String content) throws Exception {
        return insert("im_message", values("conversation_id", conversation, "sender_id", sender, "msg_type", 1,
                "content", content, "status", 0));
    }

    long revision(long message, long actor, String action, String role, String previous, String next) throws Exception {
        return insert("im_message_revision", values("message_id", message, "conversation_id", GROUP, "actor_member_id", actor,
                "action", action, "actor_role", role, "previous_content", previous, "previous_extra_json",
                previous == null ? null : "{\"k\":1}", "new_content", next));
    }

    /** 单聊会话 + 双方成员行 + 请求那条消息 + 请求行。返回请求行 id。 */
    long request(long conversation, long requester, long recipient, String status, String text) throws Exception {
        insert("im_conversation_member", values("conversation_id", conversation, "member_id", requester, "deleted", 0));
        insert("im_conversation_member", values("conversation_id", conversation, "member_id", recipient, "deleted", 0));
        long first = message(conversation, requester, text);
        return insert("im_dm_request", values("conversation_id", conversation, "requester_id", requester,
                "recipient_id", recipient, "status", status, "first_message_id", first,
                "decided_by", "ACCEPTED".equals(status) ? recipient : null,
                "decision_source", "ACCEPTED".equals(status) ? "RECIPIENT" : null));
    }

    void chatSwitches(boolean enabled, boolean countOnly) {
        ReflectionTestUtils.setField(eraser, "chatRecordsEnabled", enabled);
        ReflectionTestUtils.setField(eraser, "chatRecordsCountOnly", countOnly);
    }

    String chatTables() {
        StringBuilder out = new StringBuilder();
        for (String q : List.of("select * from im_message_revision order by id", "select * from im_message_pin order by id",
                "select * from im_group_setting order by conversation_id", "select * from im_dm_request order by id",
                "select id, conversation_id, sender_id, content from im_message order by id",
                "select conversation_id, member_id, deleted from im_conversation_member order by id",
                "select member_id, object_key, source from account_media_erasure order by id")) {
            out.append(db.queryForList(q).toString().replaceAll("update_time=[^,}]*", "")).append('\n');
        }
        return out.toString();
    }

    Map<String, Object> revisionRow(long id) {
        return db.queryForMap("select actor_member_id, previous_content, previous_extra_json, new_content"
                + " from im_message_revision where id=?", id);
    }

    void assertTextGone(long revision, long actor) {
        Map<String, Object> row = revisionRow(revision);
        assertEquals(actor, ((Number) row.get("actor_member_id")).longValue());
        assertNull(row.get("previous_content"));
        assertNull(row.get("previous_extra_json"));
        assertNull(row.get("new_content"));
    }

    void assertTextKept(long revision, long actor, String previous) {
        Map<String, Object> row = revisionRow(revision);
        assertEquals(actor, ((Number) row.get("actor_member_id")).longValue());
        assertEquals(previous, row.get("previous_content"));
    }

    int hidden(long conversation, long member) {
        return db.queryForObject("select deleted from im_conversation_member where conversation_id=? and member_id=?",
                Integer.class, conversation, member);
    }

    @Test
    void chatRecordsOfEveryRoleAreErasedOnlyWhereTheyBelongToThePerson() throws Exception {
        member(A);
        member(B);
        member(C);
        Map<String, Long> ids = seedChat(A, B);
        chatSwitches(true, false);

        deregister(A);

        // 本人发出的消息:原文马上清,行留着;本人当操作人的变 0
        assertTextGone(ids.get("rAEdited"), 0);
        assertTextGone(ids.get("rAPicture"), B);
        assertEquals(5, count("im_message_revision", "conversation_id", GROUP), "修改记录行都留到 180 天");
        assertEquals(1, db.queryForObject("select count(*) from account_media_erasure where member_id=? and object_key=?"
                + " and source='im_message_revision.previous_content'", Integer.class, A, FILE),
                "被管理员撤回的图片文件归发送者,原文清掉之前已排进删除队列");
        // 有未结举报:原文留着,操作人照样去掉
        assertTextKept(ids.get("rAReported"), 0, "reported text");
        // A 以管理员身份撤回 B 的消息:只去掉操作人
        assertTextKept(ids.get("rBRecalledByA"), 0, "B text");
        assertTextKept(ids.get("rBEdited"), B, "B old");
        // 群置顶 / 群设置
        assertEquals(0L, db.queryForObject("select pinned_by from im_message_pin where id=?", Long.class, ids.get("pinByA")));
        assertEquals(B, db.queryForObject("select pinned_by from im_message_pin where id=?", Long.class, ids.get("pinByB")));
        assertNull(db.queryForObject("select update_by from im_group_setting where conversation_id=?", Long.class, GROUP));
        assertEquals(30, db.queryForObject("select slow_mode_seconds from im_group_setting where conversation_id=?",
                Integer.class, GROUP));
        assertEquals(B, db.queryForObject("select update_by from im_group_setting where conversation_id=?", Long.class, GROUP + 1));
        // A 发起、还没处理的请求:已拒绝、来源单列、B 的列表里收起、请求消息不留字
        Map<String, Object> asked = db.queryForMap("select status, decided_by, decision_source, decided_at, first_message_id"
                + " from im_dm_request where id=?", ids.get("dmAskedB"));
        assertEquals("DECLINED", asked.get("status"));
        assertEquals(0L, ((Number) asked.get("decided_by")).longValue());
        assertEquals("ACCOUNT_DELETED", asked.get("decision_source"));
        assertNotNull(asked.get("decided_at"));
        assertEquals("", db.queryForObject("select content from im_message where id=?", String.class,
                ((Number) asked.get("first_message_id")).longValue()));
        assertEquals(1, hidden(8001, B), "收件人的会话列表里不再出现");
        // A 发起、已被接受的请求不动
        assertEquals("ACCEPTED", db.queryForObject("select status from im_dm_request where id=?", String.class,
                ids.get("dmAcceptedByC")));
        assertEquals(0, hidden(8002, C));
        // A 收到的请求:删行;没被接受的,发起人的会话收起
        assertEquals(0, count("im_dm_request", "recipient_id", A));
        assertEquals(1, hidden(8003, C), "没被接受的请求不能变成普通会话");
        assertEquals(0, hidden(8004, B), "已接受的会话本来就是普通会话");
        assertEquals("hi A, it is C", db.queryForObject("select content from im_message where conversation_id=8003",
                String.class), "对方发来的请求消息是对方的字");
        // 不相干的请求不动
        assertEquals("PENDING", db.queryForObject("select status from im_dm_request where id=?", String.class, ids.get("dmBToC")));
        assertEquals(0, hidden(8005, C));
    }

    @Test
    void chatRecordsStayAsTheyAreWhileTheSwitchIsOffOrOnlyCounting() throws Exception {
        member(A);
        member(B);
        member(C);
        seedChat(A, B);
        String before = chatTables();

        chatSwitches(false, false);
        deregister(A);
        assertEquals(before, chatTables(), "开关关着不改任何一行");

        chatSwitches(true, true);
        deregister(A); // 已注销账号的第二张申请单:清理再跑一遍
        assertEquals(before, chatTables(), "只计数不改任何一行");
    }

    @Test
    void chatRecordsAreNotChangedAgainByARepeatedRun() throws Exception {
        member(A);
        member(B);
        member(C);
        seedChat(A, B);
        chatSwitches(true, false);
        deregister(A);
        String once = chatTables();

        deregister(A);

        assertEquals(once, chatTables());
        verifyNoInteractions(alarms);
    }

    @Test
    void chatRecordsOfAnAccountJoinedIntoThePersonAreErasedToo() throws Exception {
        member(A);
        member(B);
        insert("ums_member", values("id", JOINED, "role", "player", "status", 1, "del_flag", 2, "balance", BigDecimal.ZERO,
                "point", 0, "nickname", "joined", "deregister_status", "NORMAL"));
        db.update("update ums_member set phone=null, password=null where id=?", JOINED); // 合并停用:登录标识全空
        insert("account_link_audit", values("survivor_member_id", A, "retired_member_id", JOINED));
        long message = message(GROUP, JOINED, "joined new");
        long revision = revision(message, JOINED, "EDIT", "SENDER", "joined old", "joined new");
        long asked = request(8101, JOINED, B, "PENDING", "hi B, it is the joined account");
        chatSwitches(true, false);

        deregister(A);

        assertTextGone(revision, 0);
        assertEquals("ACCOUNT_DELETED", db.queryForObject("select decision_source from im_dm_request where id=?",
                String.class, asked));
        assertEquals(1, hidden(8101, B));
    }

    /** 早于本次改动就注销的账号:只有计数,不为它们写任何一行。 */
    @Test
    void accountsDeletedEarlierAreOnlyCounted() throws Exception {
        member(A);
        member(B);
        member(C);
        seedChat(A, B);
        db.update("update ums_member set del_flag=2 where id=?", A);
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,complete_time,create_time)"
                + " values(1,?,'COMPLETED',?,?,?,?)", A, new Date(0), new Date(1000), new Date(2000), new Date(0));
        String before = chatTables();
        com.chengyinhub.business.service.impl.ChatRevisionRetentionService counting =
                new com.chengyinhub.business.service.impl.ChatRevisionRetentionService();
        ReflectionTestUtils.setField(counting, "extrasMapper", sql.getMapper(ImGroupExtrasMapper.class));

        com.chengyinhub.business.service.impl.ChatRevisionRetentionService.StepReport report =
                counting.countDeletedAccountLeftovers();

        assertEquals(Map.of("pins", 1, "settings", 1, "sent_revision_text", 3, "actor_revisions", 3,
                "requests_sent_pending", 1, "requests_received", 2), report.detail);
        assertEquals(0, report.changed);
        assertEquals(before, chatTables());
    }

    // ==================== 造数 ====================

    void aiChats(long id) throws Exception {
        insert("npc_chat_log", values("user_id", id, "profile_id", 1, "activity_id", 99, "user_msg", "private question",
                "npc_reply", "private answer"));
        insert("npc_chat_request", values("user_id", id, "request_id", "req-" + id, "session_id", 99, "status", "SUCCEEDED",
                "safety_decision", "PASS", "retryable", 0, "safe_text", "private answer"));
        insert("npc_asr_intent", values("user_id", id, "request_id", "asr-" + id, "state", "RECEIVED",
                "transcript", "private question"));
        for (Object[] row : new Object[][] {{"npc_chat", 0}, {"theme_draft", 0}, {"npc_chat", 1}}) {
            insert("ai_generation_log", values("member_id", id, "biz_type", row[0], "safety_flag", row[1],
                    "input_brief", "private question", "output_brief", "private answer", "trace_id", "trace-" + id + "-" + row[1]));
        }
    }

    Map<String, String> aiChatRows(long member) {
        Map<String, String> rows = new TreeMap<>();
        for (String table : List.of("npc_chat_log", "npc_chat_request", "npc_asr_intent")) {
            rows.put(table, db.queryForList("select * from " + table + " where user_id=? order by id", member).toString()
                    .replaceAll("update_time=[^,}]*", ""));
        }
        rows.put("ai_generation_log", db.queryForList("select * from ai_generation_log where member_id=? order by id", member)
                .toString());
        return rows;
    }


    void member(long id) throws Exception {
        insert("ums_member", values("id", id, "role", "player", "status", 1, "del_flag", 0, "balance", BigDecimal.ZERO,
                "point", 0, "nickname", "nick-" + id, "phone", "phone-" + id, "wx_open_id", "wx-" + id,
                "app_open_id", "app-" + id, "union_id", "union-" + id, "apple_id", "apple-" + id,
                "login_ip", "fixture-ip", "login_time", new Date(), "area_id", 1, "birthday", new Date(0), "sex", 2, "hero_bg", "fixture-hero-" + id,
                "deregister_status", "NORMAL"));
    }

    void seedEverything(long id) throws Exception {
        member(id);
        for (Map.Entry<String, String> table : DELETED.entrySet()) {
            Map<String, Object> row = new HashMap<>(VALUES.getOrDefault(table.getKey(), Map.of()));
            row.put(table.getValue(), id);
            if ("topic_route_action".equals(table.getKey())) {
                row.put("session_id", insert("topic_route_session", values("member_id", id, "state_json", "{\"visited\":[1]}",
                        "current_node_id", 1, "recommended_node_id", 2, "status", 1)));
            }
            insert(table.getKey(), row);
        }
        for (Map.Entry<String, List<String>> table : SCRUBBED.entrySet()) {
            Map<String, Object> row = new HashMap<>();
            row.put("member_id", id);
            table.getValue().forEach(column -> row.put(column, FILL));
            row.putAll(VALUES.getOrDefault(table.getKey(), Map.of()));
            insert(table.getKey(), row);
        }
        insert("roam_poi_reward_log", values("member_id", id, "coupon_id", null, "trigger_lat", 1, "trigger_lng", 2));
        insert("roam_poi_reward_log", values("member_id", id, "coupon_id", 7, "trigger_lat", 1, "trigger_lng", 2,
                "photo_url", "fixture-photo", "submitted_answer", "fixture-answer"));
        insert("player_badge", values("member_id", id, "source_type", 2, "badge_code", "TOPIC_FINISH_1"));
        insert("player_badge", values("member_id", id, "source_type", 6, "badge_code", "PLACE_1"));
        long registration = insert("cms_registration", values("member_id", id, "owner_type", 2, "owner_id", ACTIVITY));
        insert("cms_registration_scan", values("registration_id", registration, "member_id", MERCHANT, "registration_type", 1,
                "question_answer", "fixture", "feedback_text", "fixture", "name", "fixture", "address", "fixture",
                "latitude", "1", "longitude", "2"));
        insert("cms_registration_seat_invitation", values("invitee_member_id", id, "status", 1, "recipient_name", "fixture",
                "recipient_phone_hash", "fixture-hash-" + id, "recipient_phone_masked", "masked"));
        progress(id, ACTIVITY, 700L, 11L);
        progress(id, 0L, 704L, 12L);
        insert("play_invite", values("receiver_member_id", id)); // 收到的一起玩邀请,发起人是别人
        if (hasTable("play_crew_open")) { // 本人当队长的免费队的公开行;H2 不支持清理用的多表 DELETE,只在真 MySQL 上建这张表
            long crew = insert("play_team", values("owner_type", 91, "owner_id", -id, "leader_member_id", id, "status", 1));
            insert("play_crew_open", values("team_id", crew, "is_open", 1));
        }
    }

    boolean hasTable(String table) {
        return db.queryForObject("select count(*) from information_schema.tables where table_schema=database()"
                + " and table_name=?", Integer.class, table) > 0;
    }

    int crewOpenRows(long leader) {
        return db.queryForObject("select count(*) from play_crew_open o join play_team t on t.id=o.team_id"
                + " where t.owner_type=91 and t.leader_member_id=?", Integer.class, leader);
    }

    void assertCleared(long id) {
        DELETED.forEach((table, column) -> assertEquals(0, count(table, column, id), table + " 应整行删除"));
        SCRUBBED.forEach((table, columns) -> assertScrubbed(table, "member_id=" + id, columns));
        assertEquals(2, db.queryForObject("select status from orient_task_attempt where member_id=?", Integer.class, id),
                "待审提交不得留在审核队列");
        assertEquals("APPROVED", db.queryForObject("select status from game_task_submission where member_id=?", String.class, id));
        assertEquals("已注销用户", db.queryForObject("select member_nickname from merchant_customer_profile where member_id=?",
                String.class, id));
        assertScrubbed("topic_route_session", "member_id=" + id, List.of("state_json", "current_node_id", "recommended_node_id"));
        assertScrubbed("roam_poi_reward_log", "member_id=" + id + " and coupon_id=7",
                List.of("trigger_lat", "trigger_lng", "photo_url", "submitted_answer"));
        assertEquals(1, count("roam_poi_reward_log", "member_id", id), "只留发过券的那条");
        assertEquals(0, count("play_invite", "receiver_member_id", id), "收到的一起玩邀请也整行删除");
        if (hasTable("play_crew_open")) {
            assertEquals(0, crewOpenRows(id), "本人当队长的免费队不再公开");
            assertEquals(1, db.queryForObject("select count(*) from play_team where owner_type=91 and leader_member_id=?",
                    Integer.class, id), "队伍行本身保留");
        }
        assertEquals(List.of("TOPIC_FINISH_1"), db.queryForList("select badge_code from player_badge where member_id=?", String.class, id));
        assertScrubbed("cms_registration_scan", "registration_id in (select id from cms_registration where member_id=" + id + ")",
                List.of("question_answer", "feedback_text", "name", "address", "latitude", "longitude"));
        assertScrubbed("cms_registration_seat_invitation", "invitee_member_id=" + id,
                List.of("recipient_name", "recipient_phone_hash", "recipient_phone_masked"));
        assertEquals(List.of(11L), db.queryForList("select node_id from player_node_progress where member_id=?", Long.class, id));
        assertScrubbed("player_node_progress", "member_id=" + id,
                List.of("longitude", "latitude", "pic_url", "visit_method", "visit_time"));
    }

    private void assertScrubbed(String table, String where, List<String> columns) {
        List<Map<String, Object>> rows = db.queryForList("select " + String.join(",", columns) + " from " + table + " where " + where);
        assertEquals(1, rows.size(), table + " 应保留这一行");
        rows.get(0).forEach((column, value) -> assertTrue(blank(value), table + "." + column + " 未清:" + value));
    }

    private static boolean blank(Object value) {
        return value == null || "".equals(value) || "{}".equals(value)
                || value instanceof Number && ((Number) value).doubleValue() == 0;
    }

    void progress(long member, long activity, long topic, long node) throws Exception {
        insert("player_node_progress", values("member_id", member, "activity_id", activity, "topic_id", topic, "node_id", node,
                "status", 1, "del_flag", 0, "review_status", 1, "checkin_time", new Date(1_700_000_000_000L + node * 1000),
                "longitude", "2", "latitude", "1", "pic_url", "fixture-pic", "visit_method", 1, "visit_time", new Date(),
                "play_instance_id", "default"));
    }

    private long team(int ownerType, long owner, long... members) throws Exception {
        long id = insert("play_team", values("owner_type", ownerType, "owner_id", owner, "leader_member_id", members[0], "status", 1));
        for (long member : members) {
            insert("play_team_member", values("team_id", id, "member_id", member, "status", 1));
        }
        return id;
    }

    private Object teamFacts(long activity, long topic) {
        return sql.getMapper(OrientMapper.class).selectCompletionFacts(activity, topic, List.of(A, B)).stream()
                .map(row -> row.get("member_id") + ":" + row.get("task_id") + "@" + row.get("done_time"))
                .sorted().collect(Collectors.toList());
    }

    private List<Long> visitedByTeammates(long activity, long topic) {
        return sql.getMapper(PlayerNodeProgressMapper.class).selectTeamVisitedNodeIds(B, activity, topic);
    }

    private List<String> board(Long activity, Long topic) {
        List<LeaderboardItemVO> rows = sql.getMapper(PlayerNodeProgressMapper.class).selectActivityLeaderboard(activity, topic, 10);
        return rows.stream().map(row -> row.getMemberId() + ":" + row.getScore()).collect(Collectors.toList());
    }

    void request(long member) {
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,create_time)"
                + " values(?,?,'PENDING',?,?,?)", sequence.incrementAndGet(), member, new Date(0), new Date(1000), new Date(0));
    }

    void deregister(long member) {
        deregister(member, new Date());
    }

    void deregister(long member, Date at) {
        request(member);
        assertEquals(1, service.executeDue(at), () -> "注销应完成:" + db.queryForList(
                "select status,failure_reason from account_deregistration") + mockingDetails(alarms).getInvocations());
    }

    private ApiLoginController loginController(String openid) {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(anyString())).thenReturn("fixture");
        UmsMemberMapper members = sql.getMapper(UmsMemberMapper.class);
        IUmsMemberService memberService = mock(IUmsMemberService.class);
        when(memberService.selectUmsMemberList(any())).thenAnswer(call -> members.selectUmsMemberList(call.getArgument(0)));
        when(memberService.insertUmsMember(any())).thenAnswer(call -> members.insertUmsMember(call.getArgument(0)));
        AppLoginService tokens = mock(AppLoginService.class);
        when(tokens.loginByMember(any(), any(), any(), any())).thenAnswer(call -> "member-" + ((UmsMember) call.getArgument(0)).getId());
        ApiLoginController controller = new ApiLoginController() {
            @Override
            protected String sendHttpGet(String url) {
                return "{\"openid\":\"" + openid + "\"}";
            }
        };
        ReflectionTestUtils.setField(controller, "configService", config);
        ReflectionTestUtils.setField(controller, "umsMemberService", memberService);
        ReflectionTestUtils.setField(controller, "appLoginService", tokens);
        ReflectionTestUtils.setField(controller, "cmsPointsSettingService", mock(ICmsPointsSettingService.class));
        ReflectionTestUtils.setField(controller, "umsMemberPointsDetailService", mock(IUmsMemberPointsDetailService.class));
        return controller;
    }

    private static long signedInMember(ApiLoginController login) {
        AjaxResult result = login.loginWechatApp("fixture-code");
        assertEquals(200, result.get(AjaxResult.CODE_TAG), String.valueOf(result));
        return Long.parseLong(String.valueOf(result.get("token")).substring("member-".length()));
    }

    /** 所有足迹表里与该会员有关的行,用来证明「没动」。 */
    Map<String, String> snapshot(long member) {
        Map<String, String> rows = new TreeMap<>();
        Map<String, String> tables = new LinkedHashMap<>(DELETED);
        SCRUBBED.keySet().forEach(table -> tables.put(table, "member_id"));
        for (String table : List.of("player_node_progress", "roam_poi_reward_log", "player_badge", "topic_route_session", "cms_registration")) {
            tables.put(table, "member_id");
        }
        tables.put("cms_registration_seat_invitation", "invitee_member_id");
        tables.put("ums_member", "id");
        tables.forEach((table, column) -> rows.put(table, db.queryForList(
                "select * from " + table + " where " + column + "=?", member).toString()));
        rows.replaceAll((table, value) -> value.replaceAll("update_time=[^,}]*", ""));
        if (hasTable("play_crew_open")) {
            rows.put("play_crew_open", db.queryForList("select o.* from play_crew_open o join play_team t on t.id=o.team_id"
                    + " where t.leader_member_id=?", member).toString());
        }
        rows.put("cms_registration_scan", db.queryForList("select * from cms_registration_scan where registration_id in"
                + " (select id from cms_registration where member_id=?)", member).toString());
        return rows;
    }

    int count(String table, String column, long member) {
        return db.queryForObject("select count(*) from " + table + " where " + column + "=?", Integer.class, member);
    }

    static final Object FILL = new Object();

    static Map<String, Object> values(Object... pairs) {
        Map<String, Object> row = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) row.put((String) pairs[i], pairs[i + 1]);
        return row;
    }

    /** 按真实表结构插一行:给定列照填,{@link #FILL} 与其余「非空且无默认值」的列按类型填互不相同的值。返回自增 id(没有则 0)。 */
    long insert(String table, Map<String, Object> given) throws Exception {
        Map<String, Object> row = new LinkedHashMap<>();
        boolean auto = false;
        try (Connection connection = source.getConnection();
             ResultSet columns = connection.getMetaData().getColumns(connection.getCatalog(), connection.getSchema(), table, null)) {
            while (columns.next()) {
                String name = columns.getString("COLUMN_NAME").toLowerCase(Locale.ROOT);
                boolean identity = "YES".equals(columns.getString("IS_AUTOINCREMENT"));
                auto |= identity;
                boolean required = "NO".equals(columns.getString("IS_NULLABLE")) && columns.getString("COLUMN_DEF") == null
                        && !identity && !"YES".equals(columns.getString("IS_GENERATEDCOLUMN"));
                Object value = given.containsKey(name) ? given.get(name) : required ? FILL : null;
                if (value == FILL) value = sample(columns.getInt("DATA_TYPE"), columns.getString("TYPE_NAME"), columns.getInt("COLUMN_SIZE"));
                if (value != null) row.put(name, value);
            }
        }
        assertFalse(row.isEmpty(), "夹具缺表:" + table);
        Set<String> unknown = new HashSet<>(given.keySet());
        given.forEach((key, value) -> { if (value == null || row.containsKey(key)) unknown.remove(key); });
        assertTrue(unknown.isEmpty(), table + " 没有这些列:" + unknown);
        String names = String.join(",", row.keySet());
        String marks = row.keySet().stream().map(key -> "?").collect(Collectors.joining(","));
        org.springframework.jdbc.support.GeneratedKeyHolder keys = new org.springframework.jdbc.support.GeneratedKeyHolder();
        boolean generated = auto && !row.containsKey("id");
        org.springframework.jdbc.core.PreparedStatementCreator creator = connection -> {
            String statement = "insert into " + table + "(" + names + ") values(" + marks + ")";
            java.sql.PreparedStatement insert = generated ? connection.prepareStatement(statement, new String[] {"id"})
                    : connection.prepareStatement(statement);
            int index = 1;
            for (Object value : row.values()) {
                insert.setObject(index++, value instanceof Date ? new java.sql.Timestamp(((Date) value).getTime()) : value);
            }
            return insert;
        };
        if (!generated) {
            db.update(creator); // MySQL 驱动不允许读取没申请过的自增主键
            return 0L;
        }
        db.update(creator, keys);
        return keys.getKey().longValue();
    }

    private Object sample(int type, String typeName, int size) {
        long next = sequence.incrementAndGet();
        if ("JSON".equalsIgnoreCase(typeName)) return "{}";
        switch (type) {
            case Types.BIT: case Types.BOOLEAN: case Types.TINYINT: case Types.SMALLINT: return 1;
            case Types.INTEGER: case Types.BIGINT: return next;
            case Types.DECIMAL: case Types.NUMERIC: case Types.DOUBLE: case Types.FLOAT: case Types.REAL: return 1;
            case Types.DATE: case Types.TIMESTAMP: case Types.TIME: return new java.sql.Timestamp(1_700_000_000_000L);
            default:
                String text = Long.toString(next, 36);
                return text.length() > size ? text.substring(text.length() - size) : text;
        }
    }
}
