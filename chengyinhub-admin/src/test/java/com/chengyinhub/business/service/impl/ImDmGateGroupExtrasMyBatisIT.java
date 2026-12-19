package com.chengyinhub.business.service.impl;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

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

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImMessagePin;
import com.chengyinhub.business.domain.ImSendClearance;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImDmRequestMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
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
        im = (IImService) proxy(imTarget, tx);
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
        reset(minors, safety, inbox);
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
        assertCode(IImSendPolicyService.ERR_MINOR_CLUB_ONLY, () -> im.send(1L, 100L, null, ImMessage.MSG_TEXT, "hi", null));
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

    // ===== helpers =====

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
