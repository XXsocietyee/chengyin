package com.chengyinhub.business.service.impl;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImMessagePin;
import com.chengyinhub.business.domain.ImSendClearance;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImDmRequestMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.service.IClubParticipationGuard;
import com.chengyinhub.business.service.IImGroupExtrasService;
import com.chengyinhub.business.service.IImSendPolicyService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IMinorProtectionService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.minor.AgeBand;
import com.chengyinhub.business.service.support.ImGroupAdminPolicy;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 12-19 #46/#47 真库集成：仓库 migration 建表（含本次新迁移），原 Mapper XML，真实 ImServiceImpl →
 * ImSendPolicyServiceImpl 事务链。验证私信规则端到端、关系 SQL、数据库时钟下的编辑/撤回窗口、
 * 慢速模式剩余秒数、群内搜索转义与可见性、置顶唯一键、群管理员 SQL。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ImDmGateGroupExtrasMyBatisIT {
    private static final String SUITE = "im_dm_group_extras";

    private JdbcTemplate db;
    private IImService im;
    private IImSendPolicyService policy;
    private IMinorProtectionService minors;
    private ImDmRequestMapper requests;
    private ImGroupExtrasMapper extras;
    private ImMessageMapper messages;
    private ImGroupAdminPolicy admins;
    private IWxContentSecurityService safety;
    private IWxContentCallbackInboxService inbox;
    private ISysConfigService config;
    private IImGroupExtrasService groupExtras;

    @BeforeAll
    void setup() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        DriverManagerDataSource source = new DriverManagerDataSource(MybatisItDatabase.url(SUITE),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(version), "需要 MySQL >= 8,实际 " + version);
        Path sql = Paths.get("chengyinhub-admin/sql");
        if (!sql.toFile().isDirectory()) sql = Paths.get("sql");
        new ResourceDatabasePopulator(
                new FileSystemResource(sql.resolve("migration_im.sql").toFile()),
                new FileSystemResource(sql.resolve("migration_im_send_idempotency_20260913.sql").toFile()),
                new FileSystemResource(sql.resolve("migration_20261012_im_media_visibility.sql").toFile()),
                new FileSystemResource(sql.resolve("migration_20261219_im_dm_gate_group_extras.sql").toFile()))
                .execute(source);
        // 迁移可重复执行（索引存在判定）
        new ResourceDatabasePopulator(
                new FileSystemResource(sql.resolve("migration_20261219_im_dm_gate_group_extras.sql").toFile()))
                .execute(source);
        // 关系真源的最小表：只含本次查询读到的列。
        db.execute("create table ums_member(id bigint primary key,name varchar(64),nickname varchar(64),avatar varchar(255),birthday date)");
        db.execute("create table ums_member_follow(id bigint auto_increment primary key,member_id bigint,follow_member_id bigint)");
        db.execute("create table club(id bigint primary key,member_id bigint,status int,del_flag int)");
        db.execute("create table club_member(id bigint auto_increment primary key,club_id bigint,member_id bigint,role int,status int,del_flag int)");
        db.execute("create table club_role_assignment(id bigint auto_increment primary key,club_id bigint,target_member_id bigint,role_code varchar(32),scope_type varchar(16),scope_id bigint,status varchar(16),expires_at datetime)");
        db.execute("create table play_team(id bigint primary key,status int)");
        db.execute("create table play_team_member(id bigint auto_increment primary key,team_id bigint,member_id bigint,role int,status int)");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/ImConversationMapper.xml"),
                new ClassPathResource("mapper/business/ImConversationMemberMapper.xml"),
                new ClassPathResource("mapper/business/ImMessageMapper.xml"),
                new ClassPathResource("mapper/business/ImBlockMapper.xml"),
                new ClassPathResource("mapper/business/ImDmRequestMapper.xml"),
                new ClassPathResource("mapper/business/ImGroupExtrasMapper.xml"));
        SqlSessionTemplate session = new SqlSessionTemplate(factory.getObject());
        requests = session.getMapper(ImDmRequestMapper.class);
        extras = session.getMapper(ImGroupExtrasMapper.class);
        messages = session.getMapper(ImMessageMapper.class);
        ImConversationMapper conversations = session.getMapper(ImConversationMapper.class);
        ImConversationMemberMapper members = session.getMapper(ImConversationMemberMapper.class);
        DataSourceTransactionManager tx = new DataSourceTransactionManager(source);

        admins = new ImGroupAdminPolicy();
        ReflectionTestUtils.setField(admins, "extrasMapper", extras);
        minors = mock(IMinorProtectionService.class);
        ImSendPolicyServiceImpl policyTarget = new ImSendPolicyServiceImpl();
        ReflectionTestUtils.setField(policyTarget, "requestMapper", requests);
        ReflectionTestUtils.setField(policyTarget, "extrasMapper", extras);
        ReflectionTestUtils.setField(policyTarget, "messageMapper", messages);
        ReflectionTestUtils.setField(policyTarget, "conversationMapper", conversations);
        ReflectionTestUtils.setField(policyTarget, "memberMapper", members);
        ReflectionTestUtils.setField(policyTarget, "blockMapper", session.getMapper(ImBlockMapper.class));
        ReflectionTestUtils.setField(policyTarget, "minorProtectionService", minors);
        ReflectionTestUtils.setField(policyTarget, "groupAdminPolicy", admins);
        config = mock(ISysConfigService.class);
        ImMessageRequestFeatureGate gate = new ImMessageRequestFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        ReflectionTestUtils.setField(policyTarget, "messageRequestGate", gate);
        ImGroupExtrasFeatureGate groupGate = new ImGroupExtrasFeatureGate();
        ReflectionTestUtils.setField(groupGate, "configService", config);
        ReflectionTestUtils.setField(policyTarget, "groupExtrasGate", groupGate);
        policy = (IImSendPolicyService) proxy(policyTarget, tx);

        ImServiceImpl imTarget = new ImServiceImpl();
        ReflectionTestUtils.setField(imTarget, "conversationMapper", conversations);
        ReflectionTestUtils.setField(imTarget, "memberMapper", members);
        ReflectionTestUtils.setField(imTarget, "messageMapper", messages);
        ReflectionTestUtils.setField(imTarget, "blockMapper", session.getMapper(ImBlockMapper.class));
        ReflectionTestUtils.setField(imTarget, "umsMemberService", mock(IUmsMemberService.class));
        safety = mock(IWxContentSecurityService.class);
        inbox = mock(IWxContentCallbackInboxService.class);
        ReflectionTestUtils.setField(imTarget, "wxContentSecurityService", safety);
        ReflectionTestUtils.setField(imTarget, "wxContentCallbackInboxService", inbox);
        ReflectionTestUtils.setField(imTarget, "sendPolicy", policy);
        ReflectionTestUtils.setField(imTarget, "groupExtrasMapper", extras);
        // 群 club_7 的俱乐部真源：有效俱乐部，在册成员。群扩展 SQL 自己的俱乐部表另见 seed。
        Club club = new Club();
        club.setId(7L); club.setStatus(1L); club.setDelFlag(0); club.setMemberId(9L);
        ClubMapper clubs = mock(ClubMapper.class);
        when(clubs.selectClubById(7L)).thenReturn(club);
        when(clubs.selectClubByIdForUpdate(7L)).thenReturn(club);
        ClubMemberMapper clubMembers = mock(ClubMemberMapper.class);
        when(clubMembers.selectByClubAndMember(anyLong(), anyLong())).thenReturn(new ClubMember());
        ReflectionTestUtils.setField(imTarget, "clubMapper", clubs);
        ReflectionTestUtils.setField(imTarget, "clubMemberMapper", clubMembers);
        ReflectionTestUtils.setField(imTarget, "clubParticipationGuard", mock(IClubParticipationGuard.class));
        im = (IImService) proxy(imTarget, tx);

        ImGroupExtrasServiceImpl extrasTarget = new ImGroupExtrasServiceImpl();
        ReflectionTestUtils.setField(extrasTarget, "imService", im);
        ReflectionTestUtils.setField(extrasTarget, "conversationMapper", conversations);
        ReflectionTestUtils.setField(extrasTarget, "messageMapper", messages);
        ReflectionTestUtils.setField(extrasTarget, "extrasMapper", extras);
        ReflectionTestUtils.setField(extrasTarget, "groupAdminPolicy", admins);
        ReflectionTestUtils.setField(extrasTarget, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(extrasTarget, "wxContentSecurityService", safety);
        ReflectionTestUtils.setField(extrasTarget, "featureGate", groupGate);
        groupExtras = (IImGroupExtrasService) proxy(extrasTarget, tx);
    }

    private static Object proxy(Object target, DataSourceTransactionManager tx) {
        ProxyFactory factory = new ProxyFactory(target);
        factory.addAdvice(new TransactionInterceptor(tx, new AnnotationTransactionAttributeSource()));
        return factory.getProxy();
    }

    @BeforeEach
    void seed() {
        for (String table : Arrays.asList("im_message", "im_conversation_member", "im_conversation", "im_block",
                "im_dm_request", "im_message_revision", "im_message_pin", "im_group_setting", "ums_member",
                "ums_member_follow", "club", "club_member", "club_role_assignment", "play_team", "play_team_member")) {
            db.update("delete from " + table);
        }
        db.update("insert into im_conversation(id,type,biz_key,status) values(100,1,'1_2',0),(101,1,'1_3',0),(200,4,'club_7',0)");
        db.update("insert into im_conversation_member(conversation_id,member_id) values(100,1),(100,2),(101,1),(101,3),(200,1),(200,4),(200,9)");
        db.update("insert into ums_member(id,name,nickname,avatar) values(1,'a','甲','a.png'),(2,'b','乙','b.png'),(3,'c',null,'c.png')");
        reset(minors, safety, inbox, config);
        // 默认开关打开：既有用例验证「开」时的规则；关的行为在「开关」一节单独验证。
        when(config.selectConfigByKey("feature.flag.imMessageRequests")).thenReturn("true");
        when(config.selectConfigByKey("feature.flag.imGroupExtras")).thenReturn("true");
        when(minors.ageBand(anyLong())).thenReturn(AgeBand.ADULT);
        when(safety.checkMediaAsync(anyString(), any())).thenReturn("fixture-trace");
        when(inbox.register(anyString(), org.mockito.ArgumentMatchers.anyInt(), anyLong(), anyString())).thenReturn(true);
    }

    @AfterAll
    void cleanup() {
        String database = MybatisItDatabase.databaseName(SUITE);
        assertTrue(database.startsWith("chengyin_mybatis_im_dm_group_extras"));
        // 删库后不能再经由指向该库的连接回读：用不带库名的服务器级连接删库并确认清理。
        JdbcTemplate server = new JdbcTemplate(new DriverManagerDataSource(
                "jdbc:mysql://" + MybatisItDatabase.host() + ":" + MybatisItDatabase.port()
                        + "/?useSSL=false&allowPublicKeyRetrieval=true",
                MybatisItDatabase.user(), MybatisItDatabase.password()));
        server.execute("drop database `" + database + "`");
        assertEquals(0, server.queryForObject("select count(*) from information_schema.schemata where schema_name=?",
                Integer.class, database));
    }

    // ===== #46 私信规则端到端 =====

    @Test
    void strangerSendsOneTextRequestThenWaitsForAcceptOrDecline() {
        ImMessage first = im.send(1L, 100L, null, ImMessage.MSG_TEXT, "你好，周末一起骑车吗？", null);
        Map<String, Object> row = db.queryForMap("select requester_id, recipient_id, status, first_message_id from im_dm_request where conversation_id=100");
        assertEquals("PENDING", row.get("status"));
        assertEquals(first.getId(), ((Number) row.get("first_message_id")).longValue());

        assertCode(IImSendPolicyService.ERR_REQUEST_NOT_ACCEPTED, () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "在吗", null));
        assertCode(IImSendPolicyService.ERR_REQUEST_NEEDS_ACCEPT, () -> im.send(2L, 100L, null, ImMessage.MSG_TEXT, "你是？", null));
        assertEquals(1, count("select count(*) from im_message where conversation_id=100"), "被拒绝的发送零写入");

        policy.decline(2L, 100L);
        assertEquals("DECLINED", db.queryForObject("select status from im_dm_request where conversation_id=100", String.class));
        assertEquals(1, count("select deleted from im_conversation_member where conversation_id=100 and member_id=2"));
        assertCode(IImSendPolicyService.ERR_REQUEST_NOT_ACCEPTED, () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "再问一次", null));
        assertEquals("PENDING", policy.describeConversation(1L, 100L).get("status"), "请求方看不到拒绝");

        policy.accept(2L, 100L);
        assertEquals("ACCEPTED", db.queryForObject("select status from im_dm_request where conversation_id=100", String.class));
        assertEquals(0, count("select deleted from im_conversation_member where conversation_id=100 and member_id=2"));
        im.send(2L, 100L, null, ImMessage.MSG_TEXT, "好呀", null);
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "周六见", null);
        assertEquals(3, count("select count(*) from im_message where conversation_id=100"));
        assertNull(policy.describeConversation(1L, 100L));
    }

    @Test
    void requestsCannotCarryMediaOrLinksAndRejectionsWriteNothing() {
        assertCode(IImSendPolicyService.ERR_REQUEST_TEXT_ONLY,
                () -> im.send(1L, 100L, null, ImMessage.MSG_IMAGE, "https://cdn.chengyinhub.com/x.jpg", null));
        assertCode(IImSendPolicyService.ERR_REQUEST_NO_LINKS,
                () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "加我 https://evil.example", null));
        assertEquals(0, count("select count(*) from im_message"));
        assertEquals(0, count("select count(*) from im_dm_request"));
    }

    @Test
    void relationsAndLegacyConversationsAreFree() {
        db.update("insert into ums_member_follow(member_id,follow_member_id) values(1,2)");
        assertEquals(0, requests.countMutualFollow(1L, 2L), "单向关注不算互关");
        db.update("insert into ums_member_follow(member_id,follow_member_id) values(2,1)");
        assertEquals(1, requests.countMutualFollow(1L, 2L));
        im.send(1L, 100L, null, ImMessage.MSG_IMAGE, "https://cdn.chengyinhub.com/ok.jpg", null);
        assertEquals(0, count("select count(*) from im_dm_request"), "互关直接自由发送，不产生请求");

        // 闸上线前的历史会话：已有会员消息、没有请求行 → 自由
        db.update("insert into im_message(conversation_id,sender_id,receiver_id,msg_type,content,status,check_status,create_time,visible_at) values(101,3,1,1,'old',0,1,now(),now())");
        im.send(1L, 101L, null, ImMessage.MSG_TEXT, "接着聊", null);
        assertEquals(0, count("select count(*) from im_dm_request"));
    }

    @Test
    void clubAndTeamRelationsFollowLiveMembership() {
        db.update("insert into club(id,member_id,status,del_flag) values(7,1,1,0),(8,5,1,1)");
        db.update("insert into club_member(club_id,member_id,role,status,del_flag) values(7,2,0,0,0),(8,1,0,1,0),(8,2,0,1,0)");
        assertEquals(0, requests.countSharedClub(1L, 2L), "待审成员、已删俱乐部都不算");
        db.update("update club_member set status=1 where club_id=7 and member_id=2");
        assertEquals(1, requests.countSharedClub(1L, 2L), "主理人与正常成员同俱乐部");
        assertEquals(1, requests.countSharedClub(2L, 1L));

        db.update("insert into play_team(id,status) values(30,3),(31,1)");
        db.update("insert into play_team_member(team_id,member_id,role,status) values(30,1,1,1),(30,3,0,1),(31,1,1,1),(31,3,0,2)");
        assertEquals(0, requests.countSharedTeam(1L, 3L), "已结束队伍、已退队成员都不算");
        db.update("update play_team_member set status=1 where team_id=31 and member_id=3");
        assertEquals(1, requests.countSharedTeam(1L, 3L));
    }

    @Test
    void minorsOnlyReceiveFromClubMatesAndBlockWinsFirst() {
        when(minors.ageBand(2L)).thenReturn(AgeBand.AGE_8_15);
        db.update("insert into ums_member_follow(member_id,follow_member_id) values(1,2),(2,1)");
        assertBlockedLike(() -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "hi", null));
        db.update("insert into club(id,member_id,status,del_flag) values(7,1,1,0)");
        db.update("insert into club_member(club_id,member_id,role,status,del_flag) values(7,2,0,1,0)");
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "社团活动见", null);

        db.update("insert into im_block(member_id,blocked_member_id) values(2,1)");
        ServiceException blocked = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "还在吗", null));
        assertEquals("对方暂不可联系", blocked.getMessage());
    }

    @Test
    void requestRateLimitCountsOnlyTheRollingWindow() {
        for (int i = 0; i < 10; i++) {
            db.update("insert into im_dm_request(conversation_id,requester_id,recipient_id,status,create_time) values(?,1,?,'PENDING',now(3))",
                    1000 + i, 50 + i);
        }
        db.update("insert into im_dm_request(conversation_id,requester_id,recipient_id,status,create_time) values(2000,1,99,'PENDING',now(3) - interval 25 hour)");
        assertEquals(10, requests.countRecentByRequester(1L, 24));
        assertCode(IImSendPolicyService.ERR_REQUEST_RATE_LIMITED, () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "你好", null));
        assertEquals(0, count("select count(*) from im_message"));
    }

    @Test
    void inboxListsIncomingPendingAndOutgoingWithProfiles() {
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "你好", null);
        List<Map<String, Object>> incoming = policy.listRequests(2L, "incoming");
        assertEquals(1, incoming.size());
        assertEquals("甲", incoming.get(0).get("nickname"));
        assertEquals("你好", incoming.get(0).get("preview"));
        policy.decline(2L, 100L);
        assertEquals(0, policy.listRequests(2L, "incoming").size());
        List<Map<String, Object>> outgoing = policy.listRequests(1L, "outgoing");
        assertEquals("PENDING", outgoing.get(0).get("status"));
        assertEquals("乙", outgoing.get(0).get("nickname"));
    }

    @Test
    void conversationRequestsIndexIsUnique() {
        db.update("insert into im_dm_request(conversation_id,requester_id,recipient_id,status) values(100,1,2,'PENDING')");
        assertThrows(org.springframework.dao.DataAccessException.class,
                () -> db.update("insert into im_dm_request(conversation_id,requester_id,recipient_id,status) values(100,2,1,'PENDING')"));
        assertThrows(org.springframework.dao.DataAccessException.class,
                () -> db.update("update im_dm_request set status='MAYBE' where conversation_id=100"));
    }

    // ===== #47 群聊扩展 SQL =====

    @Test
    void editAndRecallWindowsUseTheDatabaseClock() {
        long fresh = groupMessage(1L, "刚发的", "now()");
        long old = groupMessage(1L, "很久以前", "now() - interval 20 minute");
        assertEquals(0, messages.updateEditedText(old, 1L, "改", "{\"edited\":true}", 15 * 60));
        assertEquals(0, messages.updateEditedText(fresh, 4L, "改", "{\"edited\":true}", 15 * 60), "只有发送者能改");
        assertEquals(1, messages.updateEditedText(fresh, 1L, "改", "{\"edited\":true}", 15 * 60));
        assertEquals("改", db.queryForObject("select content from im_message where id=?", String.class, fresh));

        assertEquals(0, messages.recallBySender(old, 1L, "{\"recalled\":true}", 5 * 60));
        assertEquals(1, messages.recallByAdmin(old, 200L, "{\"recalled\":true}"));
        assertEquals(0, messages.recallByAdmin(old, 200L, "{\"recalled\":true}"), "重复撤回 0 行");
        Map<String, Object> recalled = db.queryForMap("select status + 0 as status, content from im_message where id=?", old);
        assertEquals(1, ((Number) recalled.get("status")).intValue());
        assertEquals("", recalled.get("content"));
        assertEquals(1, messages.recallBySender(fresh, 1L, "{\"recalled\":true}", 5 * 60));
    }

    @Test
    void slowModeRetryAfterAndSettingsUpsert() {
        groupMessage(1L, "hi", "now() - interval 10 second");
        Long wait = messages.selectSlowModeRetryAfter(200L, 1L, 30);
        assertTrue(wait >= 18 && wait <= 21, "剩余约 20 秒，实际 " + wait);
        assertEquals(Long.valueOf(0L), messages.selectSlowModeRetryAfter(200L, 1L, 5));
        assertNull(messages.selectSlowModeRetryAfter(200L, 4L, 30), "从未发言的成员不用等");

        assertNull(extras.selectSlowModeSeconds(200L));
        extras.upsertSlowMode(200L, 30, 9L);
        extras.upsertSlowMode(200L, 60, 9L);
        assertEquals(Integer.valueOf(60), extras.selectSlowModeSeconds(200L));
        assertEquals(9L, ((Number) db.queryForObject("select update_by from im_group_setting where conversation_id=200", Long.class)).longValue());
        assertThrows(org.springframework.dao.DataAccessException.class,
                () -> db.update("update im_group_setting set slow_mode_seconds=3601 where conversation_id=200"));

        ImConversation group = new ImConversation();
        group.setId(200L); group.setType(ImConversation.TYPE_GROUP); group.setBizKey("club_7"); group.setStatus(0);
        assertCode(IImSendPolicyService.ERR_SLOW_MODE, () -> policy.checkSend(group, 1L, 0L, ImMessage.MSG_TEXT, "again"));
        db.update("insert into club(id,member_id,status,del_flag) values(7,1,1,0)");
        assertEquals(ImSendClearance.GROUP, policy.checkSend(group, 1L, 0L, ImMessage.MSG_TEXT, "again"), "主理人豁免慢速模式");
    }

    @Test
    void searchEscapesWildcardsFiltersAndHidesInvisibleRows() {
        long exact = groupMessage(1L, "限时 50%off 活动", "now() - interval 2 day");
        groupMessage(1L, "限时 50 off 活动", "now() - interval 1 day");
        long recalled = groupMessage(1L, "50%off 撤回了", "now()");
        db.update("update im_message set status=1 where id=?", recalled);
        long blocked = groupMessage(4L, "50%off 违规", "now()");
        db.update("update im_message set status=2 where id=?", blocked);
        db.update("insert into im_message(conversation_id,sender_id,receiver_id,msg_type,content,status,check_status,create_time) values(200,4,0,2,'https://cdn/p.jpg',0,0,now())");

        List<ImMessage> hits = messages.searchGroupMessages(200L, 1L, ImGroupExtrasServiceImpl.escapeLike("50%off"), null, null, null, null, 10);
        assertEquals(1, hits.size());
        assertEquals(Long.valueOf(exact), hits.get(0).getId());

        assertEquals(0, messages.searchGroupMessages(200L, 1L, null, 4L, null, null, null, 10).size(),
                "别人的待审图片对我不可见");
        assertEquals(1, messages.searchGroupMessages(200L, 4L, null, 4L, null, null, null, 10).size(),
                "发送者能搜到自己的待审图片");

        String today = db.queryForObject("select date_format(now(), '%Y-%m-%d')", String.class);
        String yesterday = db.queryForObject("select date_format(now() - interval 1 day, '%Y-%m-%d')", String.class);
        String tomorrow = db.queryForObject("select date_format(now() + interval 1 day, '%Y-%m-%d')", String.class);
        assertEquals(1, messages.searchGroupMessages(200L, 1L, ImGroupExtrasServiceImpl.escapeLike("限时"), null,
                null, yesterday + " 00:00:00", null, 10).size(), "截止昨天 0 点之前只剩前天那条");
        assertTrue(messages.searchGroupMessages(200L, 1L, null, 1L, today + " 00:00:00", tomorrow + " 00:00:00", null, 10)
                .stream().noneMatch(m -> m.getId() == recalled), "撤回的消息不进搜索");
        assertEquals(1, messages.searchGroupMessages(200L, 1L, ImGroupExtrasServiceImpl.escapeLike("限时"), null,
                null, null, hits.get(0).getId() + 1000, 1).size(), "游标分页");
    }

    @Test
    void pinsAreUniquePerGroupAndListedNewestFirst() {
        long a = groupMessage(1L, "置顶一", "now()");
        long b = groupMessage(1L, "置顶二", "now()");
        extras.insertPin(pin(a));
        assertThrows(DuplicateKeyException.class, () -> extras.insertPin(pin(a)));
        extras.insertPin(pin(b));
        assertEquals(2, extras.countPins(200L));
        List<ImMessagePin> pins = extras.selectPins(200L, 20);
        assertEquals(Long.valueOf(b), pins.get(0).getMessageId());
        assertEquals(1, extras.deletePin(200L, a));
        assertEquals(Long.valueOf(9L), extras.selectPin(200L, b).getPinnedBy());

        extras.insertRevision(a, 200L, 1L, "EDIT", "SENDER", "旧", null, "新");
        assertThrows(org.springframework.dao.DataAccessException.class,
                () -> extras.insertRevision(a, 200L, 1L, "DELETE", "SENDER", "旧", null, null));
    }

    @Test
    void groupAdminSqlFollowsClubRolesTeamLeadersAndHangoutOwners() {
        db.update("insert into club(id,member_id,status,del_flag) values(7,9,1,0)");
        db.update("insert into club_member(club_id,member_id,role,status,del_flag) values(7,4,0,1,0),(7,5,0,1,0),(7,6,0,1,0),(7,8,0,0,0)");
        db.update("insert into club_role_assignment(club_id,target_member_id,role_code,scope_type,scope_id,status,expires_at) values"
                + "(7,4,'CLUB_CO_OWNER','CLUB',7,'ACTIVE',null),"
                + "(7,5,'CLUB_OPERATOR','CLUB',7,'ACTIVE',now() - interval 1 day),"
                + "(7,6,'EVENT_LEAD','CLUB',7,'ACTIVE',null),"
                + "(7,8,'CLUB_OPERATOR','CLUB',7,'ACTIVE',null)");
        assertEquals(1, extras.countClubAdmin(7L, 9L), "主理人");
        assertEquals(1, extras.countClubAdmin(7L, 4L), "联合主理人");
        assertEquals(0, extras.countClubAdmin(7L, 5L), "运营授权已过期");
        assertEquals(0, extras.countClubAdmin(7L, 6L), "活动负责人不是群管理员");
        assertEquals(0, extras.countClubAdmin(7L, 8L), "不再是正常成员");

        db.update("insert into play_team(id,status) values(30,1),(31,4)");
        db.update("insert into play_team_member(team_id,member_id,role,status) values(30,1,1,1),(30,3,0,1),(31,3,1,1)");
        assertEquals(1, extras.countTeamLeader(30L, 1L));
        assertEquals(0, extras.countTeamLeader(30L, 3L));
        assertEquals(0, extras.countTeamLeader(31L, 3L), "解散队伍的队长不再是管理员");

        db.update("update im_conversation_member set role=1 where conversation_id=200 and member_id=9");
        assertEquals(1, extras.countHangoutOwner(200L, 9L));
        db.update("update im_conversation_member set deleted=1 where conversation_id=200 and member_id=9");
        assertEquals(0, extras.countHangoutOwner(200L, 9L));
    }


    // ===== 开关 feature.flag.imMessageRequests（默认关）=====

    @Test
    void switchOffStrangersSendLikeMasterAndNoRequestRowIsWritten() {
        when(config.selectConfigByKey("feature.flag.imMessageRequests")).thenReturn(null);
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "你好", null);
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "看这个 https://example.com", null);
        im.send(1L, 100L, null, ImMessage.MSG_IMAGE, "https://cdn.example/x.jpg", null);
        im.send(2L, 100L, null, ImMessage.MSG_TEXT, "你是？", null);
        assertEquals(4, count("select count(*) from im_message where conversation_id=100"));
        assertEquals(0, count("select count(*) from im_dm_request"));
        assertEquals("FREE", policy.permission(1L, 2L).get("mode"));
        assertTrue(policy.listRequests(2L, "incoming").isEmpty());
        assertNull(im.listMessages(2L, 100L, 0L, 20).get("dmRequest"));
    }

    @Test
    void switchOffMinorsReceiveLikeMaster() {
        when(config.selectConfigByKey("feature.flag.imMessageRequests")).thenReturn("false");
        when(minors.ageBand(2L)).thenReturn(AgeBand.AGE_8_15);
        assertEquals(Long.valueOf(100L), im.startSingle(1L, 2L));
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "hi", null);
        assertEquals(false, im.listMessages(1L, 100L, 0L, 20).get("blocked"));
        assertEquals("FREE", policy.permission(1L, 2L).get("mode"));
    }

    @Test
    void switchOffAnExistingPendingRequestStopsNobodyAndCannotBeDecided() {
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "你好", null);
        assertEquals("PENDING", db.queryForObject("select status from im_dm_request where conversation_id=100", String.class));

        when(config.selectConfigByKey("feature.flag.imMessageRequests")).thenThrow(new IllegalStateException("redis down"));
        im.send(1L, 100L, null, ImMessage.MSG_TEXT, "在吗", null);
        im.send(2L, 100L, null, ImMessage.MSG_TEXT, "在", null);
        assertEquals(3, count("select count(*) from im_message where conversation_id=100"), "读开关失败按关，双方照常发");
        assertTrue(policy.listRequests(2L, "incoming").isEmpty());
        assertNull(policy.describeConversation(2L, 100L));
        assertCode(IImSendPolicyService.ERR_REQUEST_NOT_FOUND, () -> policy.decline(2L, 100L));
        assertCode(IImSendPolicyService.ERR_REQUEST_NOT_FOUND, () -> policy.accept(2L, 100L));
        assertEquals("PENDING", db.queryForObject("select status from im_dm_request where conversation_id=100", String.class));
        assertEquals(0, count("select deleted from im_conversation_member where conversation_id=100 and member_id=2"));
    }

    // ===== 未成年与拉黑对外不可区分（真 ImServiceImpl 的拉黑拒绝 vs 闸的未成年拒绝）=====

    @Test
    void minorRefusalAndBlockAreIdenticalInEveryField() {
        when(minors.ageBand(2L)).thenReturn(AgeBand.AGE_16_17);
        ServiceException minorSend = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "hi", null));
        ServiceException minorStart = assertThrows(ServiceException.class, () -> im.startSingle(1L, 2L));
        Map<String, Object> minorPermission = policy.permission(1L, 2L);
        Object minorPage = im.listMessages(1L, 100L, 0L, 20).get("blocked");

        when(minors.ageBand(2L)).thenReturn(AgeBand.ADULT);
        db.update("insert into im_block(member_id,blocked_member_id) values(2,1)");
        ServiceException blockSend = assertThrows(ServiceException.class,
                () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "hi", null));
        ServiceException blockStart = assertThrows(ServiceException.class, () -> im.startSingle(1L, 2L));
        Map<String, Object> blockPermission = policy.permission(1L, 2L);
        Object blockPage = im.listMessages(1L, 100L, 0L, 20).get("blocked");

        assertSameRefusal(blockSend, minorSend);
        assertSameRefusal(blockStart, minorStart);
        assertEquals(blockPermission, minorPermission, "预检逐字段相同");
        assertEquals(blockPage, minorPage, "会话页 blocked 相同");
        assertEquals(0, count("select count(*) from im_message"));
    }

    // ===== #47 锁内重读：并发撤回/编辑在锁前提交，锁内必须看到 =====

    @Test
    void pinRightAfterAConcurrentRecallIsRejected() throws Exception {
        db.update("insert into club(id,member_id,status,del_flag) values(7,9,1,0)");
        long id = groupMessage(1L, "要被撤回的", "now()");
        Object result = whileHoldingGroupLock(
                "update im_message set status=1, content='' where id=" + id,
                () -> groupExtras.pin(9L, id));
        assertTrue(result instanceof ServiceException, "撤回已在锁前提交，置顶必须拒绝：" + result);
        assertEquals(IImGroupExtrasService.ERR_MESSAGE_STATE, ((ServiceException) result).getDetailMessage());
        assertEquals(0, count("select count(*) from im_message_pin"));
    }

    @Test
    void editAuditStoresTheTextCommittedBeforeTheLock() throws Exception {
        long id = groupMessage(1L, "第一版", "now()");
        when(safety.checkText(anyString(), any())).thenReturn(null);
        Object result = whileHoldingGroupLock(
                "update im_message set content='第二版' where id=" + id,
                () -> groupExtras.edit(1L, id, "第三版"));
        assertTrue(result instanceof ImMessage, String.valueOf(result));
        assertEquals("第二版", db.queryForObject(
                "select previous_content from im_message_revision where message_id=?", String.class, id));
    }

    @Test
    void parallelSendCannotSkipSlowMode() throws Exception {
        extras.upsertSlowMode(200L, 60, 9L);
        Object result = whileHoldingGroupLock(
                "insert into im_message(conversation_id,sender_id,receiver_id,msg_type,content,status,check_status,create_time,visible_at)"
                        + " values(200,1,0,1,'并行的第一条',0,1,now(),now())",
                () -> im.send(1L, 200L, null, ImMessage.MSG_TEXT, "并行的第二条", null));
        assertTrue(result instanceof ServiceException, "第一条已在锁前提交，第二条必须被慢速模式拒绝：" + result);
        assertEquals(IImSendPolicyService.ERR_SLOW_MODE, ((ServiceException) result).getDetailMessage());
        assertEquals(1, count("select count(*) from im_message where conversation_id=200"));

        // 带 client_message_id 的七参入口（App/小程序重试用）同样不能绕过。
        db.update("delete from im_message");
        Object withId = whileHoldingGroupLock(
                "insert into im_message(conversation_id,sender_id,receiver_id,msg_type,content,status,check_status,create_time,visible_at)"
                        + " values(200,1,0,1,'并行的第一条',0,1,now(),now())",
                () -> im.send(1L, 200L, null, ImMessage.MSG_TEXT, "并行的第二条", null, "client-msg-0000000001"));
        assertTrue(withId instanceof ServiceException, String.valueOf(withId));
        assertEquals(IImSendPolicyService.ERR_SLOW_MODE, ((ServiceException) withId).getDetailMessage());
    }

    @Test
    void recalledOrModeratedPinsNeverCountTowardsTheLimit() {
        db.update("insert into club(id,member_id,status,del_flag) values(7,9,1,0)");
        for (int i = 0; i < IImGroupExtrasService.MAX_PINS; i++) {
            extras.insertPin(pin(groupMessage(1L, "置顶" + i, "now()")));
        }
        long target = groupMessage(1L, "第 21 条", "now()");
        assertCode(IImGroupExtrasService.ERR_PIN_LIMIT, () -> groupExtras.pin(9L, target));
        List<ImMessagePin> pins = extras.selectPins(200L, IImGroupExtrasService.MAX_PINS);
        // 残留置顶行：一条消息被撤回（并发/历史数据），一条被审核屏蔽（审核不删置顶行）。
        db.update("update im_message set status=1 where id=?", pins.get(0).getMessageId());
        db.update("update im_message set status=2 where id=?", pins.get(1).getMessageId());
        assertEquals(IImGroupExtrasService.MAX_PINS - 2, extras.countPins(200L));
        assertEquals(Long.valueOf(target), groupExtras.pin(9L, target).getMessageId());
        assertEquals(IImGroupExtrasService.MAX_PINS - 1, groupExtras.listPins(9L, 200L).size());
    }

    @Test
    void recallThenPinIsRejectedAndRecallRemovesThePin() {
        db.update("insert into club(id,member_id,status,del_flag) values(7,9,1,0)");
        long id = groupMessage(1L, "先置顶后撤回", "now()");
        groupExtras.pin(9L, id);
        groupExtras.recall(1L, id);
        assertEquals(0, count("select count(*) from im_message_pin"));
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, () -> groupExtras.pin(9L, id));
    }

    // ===== #47 群聊扩展开关 feature.flag.imGroupExtras =====

    /** 关着(缺行)时八个入口都回 IM_GROUP_EXTRAS_OFF:不审文本、不写修订/置顶/群设置、消息原样。 */
    @Test
    void switchOffRefusesAllEightRoutesAndWritesNothing() {
        db.update("insert into club(id,member_id,status,del_flag) values(7,9,1,0)");
        long id = groupMessage(1L, "开关关着改不了", "now()");
        extras.insertPin(pin(groupMessage(1L, "早先的置顶", "now()")));
        when(config.selectConfigByKey("feature.flag.imGroupExtras")).thenReturn(null);
        String before = db.queryForObject("select concat(content,'|',status+0,'|',ifnull(extra_json,'')) from im_message where id=?",
                String.class, id);
        List<org.junit.jupiter.api.function.Executable> calls = Arrays.asList(
                () -> groupExtras.edit(1L, id, "改过的"),
                () -> groupExtras.recall(1L, id),
                () -> groupExtras.pin(9L, id),
                () -> groupExtras.unpin(9L, id),
                () -> groupExtras.listPins(1L, 200L),
                () -> groupExtras.search(1L, 200L, "开关", null, null, null, null, null),
                () -> groupExtras.setSlowMode(9L, 200L, 30),
                () -> groupExtras.settings(1L, 200L));
        for (org.junit.jupiter.api.function.Executable call : calls) {
            ServiceException e = assertThrows(ServiceException.class, call);
            assertEquals(IImGroupExtrasService.ERR_GROUP_EXTRAS_OFF, e.getDetailMessage());
            assertEquals(Integer.valueOf(404), e.getCode());
        }
        verify(safety, never()).checkText(anyString(), any());
        assertEquals(before, db.queryForObject(
                "select concat(content,'|',status+0,'|',ifnull(extra_json,'')) from im_message where id=?", String.class, id));
        assertEquals(0, count("select count(*) from im_message_revision"));
        assertEquals(1, count("select count(*) from im_message_pin"), "已有置顶不动");
        assertEquals(0, count("select count(*) from im_group_setting"));

        when(config.selectConfigByKey("feature.flag.imGroupExtras")).thenThrow(new IllegalStateException("config down"));
        assertCode(IImGroupExtrasService.ERR_GROUP_EXTRAS_OFF, () -> groupExtras.recall(1L, id));

        // 打开后同一条消息按 #445 的规则正常处理
        reset(config);
        when(config.selectConfigByKey("feature.flag.imGroupExtras")).thenReturn("true");
        when(safety.checkText(anyString(), any())).thenReturn(null);
        groupExtras.edit(1L, id, "改过的");
        assertEquals("改过的", db.queryForObject("select content from im_message where id=?", String.class, id));
        assertEquals(1, count("select count(*) from im_message_revision"));
    }

    /** 开着时存下的慢速模式:关掉开关后不再拦发送,重新打开后又照常拦。 */
    @Test
    void savedSlowModeIsIgnoredWhileOffAndEnforcedAgainWhenOn() {
        db.update("insert into club(id,member_id,status,del_flag) values(7,9,1,0)");
        groupExtras.setSlowMode(9L, 200L, 60);
        im.send(1L, 200L, null, ImMessage.MSG_TEXT, "第一条", null);
        assertCode(IImSendPolicyService.ERR_SLOW_MODE, () -> im.send(1L, 200L, null, ImMessage.MSG_TEXT, "开着被拦", null));

        when(config.selectConfigByKey("feature.flag.imGroupExtras")).thenReturn("false");
        im.send(1L, 200L, null, ImMessage.MSG_TEXT, "关着照发", null);
        assertEquals(Integer.valueOf(60), extras.selectSlowModeSeconds(200L), "存下的间隔不删,只是不生效");

        when(config.selectConfigByKey("feature.flag.imGroupExtras")).thenReturn("true");
        assertCode(IImSendPolicyService.ERR_SLOW_MODE, () -> im.send(1L, 200L, null, ImMessage.MSG_TEXT, "又被拦", null));
        assertEquals(2, count("select count(*) from im_message where conversation_id=200"));
    }

    /** 开着时撤回 / 编辑的消息,关掉开关后在消息列表、会话列表与变更流里仍是撤回 / 编辑后的样子。 */
    @Test
    void recalledAndEditedMessagesStayThatWayAfterTheSwitchGoesOff() {
        when(safety.checkText(anyString(), any())).thenReturn(null);
        long edited = groupMessage(1L, "原文甲-不该再出现", "now()");
        long recalled = groupMessage(1L, "原文乙-不该再出现", "now()");
        groupExtras.edit(1L, edited, "改过的版本");
        groupExtras.recall(1L, recalled);

        when(config.selectConfigByKey("feature.flag.imGroupExtras")).thenReturn(null);
        Map<String, Object> page = im.listMessages(4L, 200L, 0L, 20, null, 0L);
        String json = JSON.toJSONString(page);
        assertFalse(json.contains("原文甲") || json.contains("原文乙"), "关掉开关不能让原文回来:" + json);
        @SuppressWarnings("unchecked")
        List<ImMessage> changes = (List<ImMessage>) page.get("changes");
        assertEquals(Arrays.asList(edited, recalled), Arrays.asList(changes.get(0).getId(), changes.get(1).getId()));
        assertEquals(Integer.valueOf(ImMessage.STATUS_RECALLED), changes.get(1).getStatus());
        @SuppressWarnings("unchecked")
        List<ImMessage> shown = (List<ImMessage>) page.get("list");
        ImMessage recalledRow = shown.stream().filter(m -> m.getId() == recalled).findFirst().orElseThrow();
        assertEquals(Integer.valueOf(ImMessage.STATUS_RECALLED), recalledRow.getStatus());
        assertEquals("改过的版本", shown.stream().filter(m -> m.getId() == edited).findFirst().orElseThrow().getContent());
        // 会话列表的「[消息已撤回]」摘要不读开关(ImServiceImpl.listConversations),由 ImConversationBatchReadMySqlIT 覆盖
        assertEquals("", db.queryForObject("select content from im_message where id=?", String.class, recalled));
    }

    // ===== #47 变更流 after_change_id =====

    @Test
    void changeFeedDeliversEditsAndRecallsWithoutOriginalText() {
        when(safety.checkText(anyString(), any())).thenReturn(null);
        long edited = groupMessage(1L, "原文甲-不该再出现", "now()");
        long recalled = groupMessage(1L, "原文乙-不该再出现", "now()");
        long untouched = groupMessage(1L, "没改过", "now()");
        Map<String, Object> before = im.listMessages(4L, 200L, 0L, 20, null, 0L);
        assertEquals(0L, ((Number) before.get("nextChangeId")).longValue());
        assertTrue(((List<?>) before.get("changes")).isEmpty());

        groupExtras.edit(1L, edited, "改过的版本");
        groupExtras.recall(1L, recalled);
        Map<String, Object> res = im.listMessages(4L, 200L, 0L, 20, untouched, 0L);
        @SuppressWarnings("unchecked")
        List<ImMessage> changes = (List<ImMessage>) res.get("changes");
        assertEquals(Arrays.asList(edited, recalled), Arrays.asList(changes.get(0).getId(), changes.get(1).getId()));
        assertEquals("改过的版本", changes.get(0).getContent());
        assertEquals(Integer.valueOf(ImMessage.STATUS_RECALLED), changes.get(1).getStatus());
        assertEquals("", changes.get(1).getContent());
        assertTrue(((List<?>) res.get("list")).isEmpty(), "after_id 之后没有新消息");
        String json = JSON.toJSONString(res);
        assertFalse(json.contains("原文甲") || json.contains("原文乙"), "变更流不能带出原文：" + json);
        long next = ((Number) res.get("nextChangeId")).longValue();
        assertEquals(db.queryForObject("select max(id) from im_message_revision", Long.class).longValue(), next);
        assertEquals(false, res.get("changesHasMore"));

        Map<String, Object> again = im.listMessages(4L, 200L, 0L, 20, untouched, next);
        assertTrue(((List<?>) again.get("changes")).isEmpty());
        assertEquals(next, ((Number) again.get("nextChangeId")).longValue());

        Map<String, Object> plain = im.listMessages(4L, 200L, 0L, 20, untouched);
        assertFalse(plain.containsKey("changes") || plain.containsKey("nextChangeId") || plain.containsKey("changesHasMore"),
                "不传 after_change_id 时返回与以前完全相同");
    }

    @Test
    void changeFeedPagesAtOneHundredAndHidesInvisibleRows() {
        long base = groupMessage(1L, "批量", "now()");
        db.update("insert into im_message(conversation_id,sender_id,receiver_id,msg_type,content,status,check_status,create_time) values(200,4,0,2,'https://cdn/p.jpg',0,0,now())");
        long pendingImage = db.queryForObject("select max(id) from im_message", Long.class);
        for (int i = 0; i < 104; i++) {
            db.update("insert into im_message_revision(message_id,conversation_id,actor_member_id,action,actor_role,previous_content,new_content) values(?,200,1,'EDIT','SENDER','旧','新')",
                    i == 50 ? pendingImage : base);
        }
        db.update("insert into im_message_revision(message_id,conversation_id,actor_member_id,action,actor_role,previous_content,new_content) values(?,101,1,'EDIT','SENDER','旧','新')", base);

        Map<String, Object> first = im.listMessages(1L, 200L, 0L, 20, null, 0L);
        assertEquals(true, first.get("changesHasMore"));
        assertEquals(1, ((List<?>) first.get("changes")).size(), "同一条消息一页只回一次；别人待审的图片不回");
        long next = ((Number) first.get("nextChangeId")).longValue();
        long hundredth = db.queryForObject("select id from im_message_revision where conversation_id=200 order by id limit 99,1", Long.class);
        assertEquals(hundredth, next);

        Map<String, Object> second = im.listMessages(1L, 200L, 0L, 20, null, next);
        assertEquals(false, second.get("changesHasMore"));
        assertEquals(1, ((List<?>) second.get("changes")).size());
        assertEquals(db.queryForObject("select max(id) from im_message_revision where conversation_id=200", Long.class).longValue(),
                ((Number) second.get("nextChangeId")).longValue(), "别的会话的变更不推进本会话水位");

        Map<String, Object> sender = im.listMessages(4L, 200L, 0L, 20, null, 0L);
        assertEquals(2, ((List<?>) sender.get("changes")).size(), "发送者自己能看到自己的待审图片");
    }

    @Test
    void changeFeedIsForMembersOnly() {
        long id = groupMessage(1L, "群内", "now()");
        db.update("insert into im_message_revision(message_id,conversation_id,actor_member_id,action,actor_role,previous_content,new_content) values(?,200,1,'EDIT','SENDER','旧','新')", id);
        assertThrows(RuntimeException.class, () -> im.listMessages(3L, 200L, 0L, 20, null, 0L), "非群成员");
        assertThrows(ServiceException.class, () -> im.listMessages(1L, 200L, 0L, 20, null, -1L), "负数位置");
    }

    // ===== helpers =====

    /**
     * 另一个真连接先锁住群 200 的会话行并做一次写（未提交）；被测调用在另一线程开始，读到旧版本后在
     * 会话行锁上等待；确认它确实在等锁之后提交写，再收结果。用来复现「锁前读 → 锁 → 锁内重读」的旧快照问题。
     */
    private Object whileHoldingGroupLock(String writeSql, java.util.concurrent.Callable<Object> call) throws Exception {
        ExecutorService pool = Executors.newSingleThreadExecutor();
        try (Connection holder = DriverManager.getConnection(MybatisItDatabase.url(SUITE),
                MybatisItDatabase.user(), MybatisItDatabase.password())) {
            holder.setAutoCommit(false);
            try (PreparedStatement lock = holder.prepareStatement("select id from im_conversation where id=200 for update")) {
                lock.executeQuery().close();
            }
            try (PreparedStatement write = holder.prepareStatement(writeSql)) {
                write.executeUpdate();
            }
            Future<Object> future = pool.submit(() -> {
                try {
                    return call.call();
                } catch (Exception e) {
                    return e;
                }
            });
            long deadline = System.currentTimeMillis() + 10_000;
            // 被测语句停在会话行的 FOR UPDATE 上（持锁方未提交，它不可能执行完）。
            while (count("select count(*) from information_schema.processlist where id <> connection_id()"
                    + " and info like '%from im_conversation%' and info like '%for update%'") == 0) {
                assertFalse(future.isDone(), "被测调用没有等会话行锁就结束了：" + (future.isDone() ? future.get() : ""));
                assertTrue(System.currentTimeMillis() < deadline, "等不到被测调用进入锁等待");
                Thread.sleep(20);
            }
            holder.commit();
            return future.get(10, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
    }

    private static void assertSameRefusal(ServiceException expected, ServiceException actual) {
        assertEquals(expected.getMessage(), actual.getMessage());
        assertEquals(expected.getCode(), actual.getCode());
        assertEquals(expected.getDetailMessage(), actual.getDetailMessage());
        assertEquals(expected.getData(), actual.getData());
    }

    private static void assertBlockedLike(org.junit.jupiter.api.function.Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call);
        assertEquals("对方暂不可联系", e.getMessage());
        assertNull(e.getCode());
        assertNull(e.getDetailMessage());
    }

    private long groupMessage(long sender, String content, String createTimeExpression) {
        db.update("insert into im_message(conversation_id,sender_id,receiver_id,msg_type,content,status,check_status,create_time,visible_at) values(200,?,0,1,?,0,1,"
                + createTimeExpression + "," + createTimeExpression + ")", sender, content);
        return db.queryForObject("select max(id) from im_message", Long.class);
    }

    private static ImMessagePin pin(long messageId) {
        ImMessagePin pin = new ImMessagePin();
        pin.setConversationId(200L); pin.setMessageId(messageId); pin.setPinnedBy(9L);
        return pin;
    }

    private int count(String sql) {
        return db.queryForObject(sql, Integer.class);
    }

    private static void assertCode(String errorCode, org.junit.jupiter.api.function.Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call);
        assertEquals(errorCode, e.getDetailMessage(), e.getMessage());
    }
}
