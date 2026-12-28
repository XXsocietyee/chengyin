package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CrewPhrase;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.mapper.PlayCrewMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.business.service.impl.PlayTeamServiceImpl;
import com.chengyinhub.business.service.support.PlayCrewService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.function.Executable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * 一起玩的队伍:真 MySQL 8 + 真 mapper XML + 真 @Transactional 代理(PlayCrewService / ImServiceImpl / PlayTeamServiceImpl)。
 * 只有开关读取、头像资料与内容审核是 mock。仓库迁移(含本次 play_crew)按原文执行,play_crew 迁移连跑两遍证可重复。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(90)
class PlayCrewMySqlIT {
    private static final long A = 101, B = 102, C = 103, D = 104, E = 105, F = 106, G = 107;
    private static final List<String> TABLES = List.of("play_crew", "play_team", "play_team_member", "im_conversation",
            "im_conversation_member", "im_message", "im_block", "ums_member", "audit_task");

    private String database;
    private JdbcTemplate admin;
    private JdbcTemplate db;
    private PlayCrewService crews;
    private IImService im;
    private IPlayTeamService events;
    private ISysConfigService config;
    /** 内容审核:一键短句不调它,普通发送照常调它。 */
    private final IWxContentSecurityService textCheck = mock(IWxContentSecurityService.class);
    private final IAuditTaskService audits = mock(IAuditTaskService.class);
    /** 并发用例的交汇点:两个事务都过了「本人是否已在队里」后,在查拉黑时互等。锁住时第二个事务到不了这里。 */
    private final AtomicReference<CyclicBarrier> rendezvous = new AtomicReference<>();

    @BeforeAll
    void setup() throws Exception {
        assertTrue("127.0.0.1".equals(MybatisItDatabase.host()) || "localhost".equals(MybatisItDatabase.host()),
                "Only localhost scratch MySQL");
        String url = MybatisItDatabase.url("play_crew");
        database = MybatisItDatabase.databaseName("play_crew");
        admin = new JdbcTemplate(new DriverManagerDataSource(url.replace("/" + database + "?", "/mysql?"),
                MybatisItDatabase.user(), MybatisItDatabase.password()));
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(admin.queryForObject("SELECT VERSION()", String.class)));
        DataSource source = new DriverManagerDataSource(url, MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        db.execute("CREATE TABLE sys_config (config_id BIGINT PRIMARY KEY AUTO_INCREMENT, config_name VARCHAR(100),"
                + " config_key VARCHAR(100) UNIQUE, config_value VARCHAR(500), config_type CHAR(1), create_by VARCHAR(64),"
                + " create_time DATETIME, update_by VARCHAR(64), update_time DATETIME, remark VARCHAR(500)) ENGINE=InnoDB");
        Path sql = Paths.get("sql");
        if (!Files.isDirectory(sql)) sql = Paths.get("chengyinhub-admin/sql");
        new ResourceDatabasePopulator(
                new FileSystemResource(sql.resolve("migration_im.sql")),
                new FileSystemResource(sql.resolve("migration_im_send_idempotency_20260913.sql")),
                new FileSystemResource(sql.resolve("migration_20261012_im_media_visibility.sql")),
                new FileSystemResource(sql.resolve("migration_20260820_play_team_core.sql")),
                new FileSystemResource(sql.resolve("migration_20260822_play_team_invite_code.sql")),
                new FileSystemResource(sql.resolve("migration_20260915_play_team_public_apply.sql")),
                new FileSystemResource(sql.resolve("migration_20261112_dec_c_team_codes.sql"))).execute(source);
        for (int run = 0; run < 2; run++) {
            new ResourceDatabasePopulator(new FileSystemResource(sql.resolve("migration_20261222_play_crew.sql"))).execute(source);
        }
        // 公开队伍(队伍视图里的 open 读这张表)
        new ResourceDatabasePopulator(new FileSystemResource(sql.resolve("migration_20261222_play_open_team.sql"))).execute(source);
        assertEquals(1, db.queryForObject("select count(*) from sys_config where config_key='feature.flag.playTogether'"
                + " and config_value='false'", Integer.class), "迁移重跑不重复插开关,默认关");
        assertEquals(List.of("create_key", "created_at", "join_code", "team_id"), db.queryForList(
                "select column_name from information_schema.columns where table_schema=database() and table_name='play_crew'"
                        + " order by column_name", String.class), "play_crew 不存成员 id");
        db.execute("CREATE TABLE ums_member (id BIGINT PRIMARY KEY, name VARCHAR(64), nickname VARCHAR(64),"
                + " avatar VARCHAR(255), status INT NOT NULL DEFAULT 1, del_flag INT NOT NULL DEFAULT 0) ENGINE=InnoDB");
        db.execute("CREATE TABLE audit_task (id BIGINT PRIMARY KEY AUTO_INCREMENT, biz_type VARCHAR(32), biz_id BIGINT,"
                + " status INT) ENGINE=InnoDB");
        db.execute("CREATE TABLE cms_activity (id BIGINT PRIMARY KEY, topic_id BIGINT, end_date DATETIME) ENGINE=InnoDB");
        db.execute("CREATE TABLE cms_topic (id BIGINT PRIMARY KEY, name VARCHAR(255), img_url VARCHAR(512), img_arr TEXT, game_module_config_json TEXT) ENGINE=InnoDB");
        db.execute("CREATE TABLE game_session (id BIGINT PRIMARY KEY, activity_id BIGINT) ENGINE=InnoDB");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/ImConversationMapper.xml"),
                new ClassPathResource("mapper/business/ImConversationMemberMapper.xml"),
                new ClassPathResource("mapper/business/ImMessageMapper.xml"),
                new ClassPathResource("mapper/business/ImBlockMapper.xml"),
                new ClassPathResource("mapper/business/PlayTeamMapper.xml"),
                new ClassPathResource("mapper/business/PlayCrewMapper.xml"));
        SqlSessionTemplate session = new SqlSessionTemplate(factory.getObject());
        PlayTeamMapper teamMapper = session.getMapper(PlayTeamMapper.class);
        ImBlockMapper realBlocks = session.getMapper(ImBlockMapper.class);
        ImBlockMapper blocks = (ImBlockMapper) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{ImBlockMapper.class}, (proxy, method, args) -> {
                    CyclicBarrier barrier = rendezvous.get();
                    if (barrier != null && "existsBetween".equals(method.getName())) {
                        try { barrier.await(3, TimeUnit.SECONDS); } catch (Exception lockedOut) { /* 被锁挡住 = 期望 */ }
                    }
                    try { return method.invoke(realBlocks, args); }
                    catch (InvocationTargetException failure) { throw failure.getCause(); }
                });
        DataSourceTransactionManager transactions = new DataSourceTransactionManager(source);
        config = mock(ISysConfigService.class);

        ImServiceImpl imTarget = new ImServiceImpl();

        // #445:私信规则闸(开关默认关);这里只测 IM 主路径,用替身

        org.springframework.test.util.ReflectionTestUtils.setField(imTarget, "sendPolicy",

                org.mockito.Mockito.mock(com.chengyinhub.business.service.IImSendPolicyService.class));
        ReflectionTestUtils.setField(imTarget, "conversationMapper", session.getMapper(ImConversationMapper.class));
        ReflectionTestUtils.setField(imTarget, "memberMapper", session.getMapper(ImConversationMemberMapper.class));
        ReflectionTestUtils.setField(imTarget, "messageMapper", session.getMapper(ImMessageMapper.class));
        ReflectionTestUtils.setField(imTarget, "blockMapper", blocks);
        ReflectionTestUtils.setField(imTarget, "playTeamMapper", teamMapper);
        ReflectionTestUtils.setField(imTarget, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(imTarget, "wxContentSecurityService", textCheck);
        ReflectionTestUtils.setField(imTarget, "auditTaskService", audits);
        ReflectionTestUtils.setField(imTarget, "wxContentCallbackInboxService", mock(IWxContentCallbackInboxService.class));
        im = (IImService) transactional(imTarget, transactions, false);

        PlayCrewService crewTarget = new PlayCrewService(session.getMapper(PlayCrewMapper.class), teamMapper, im, config);
        crews = (PlayCrewService) transactional(crewTarget, transactions, true);
        ReflectionTestUtils.setField(imTarget, "playCrews", crews);

        PlayTeamServiceImpl eventTarget = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(eventTarget, "teamMapper", teamMapper);
        ReflectionTestUtils.setField(eventTarget, "blockMapper", realBlocks);
        ReflectionTestUtils.setField(eventTarget, "imService", im);
        events = (IPlayTeamService) transactional(eventTarget, transactions, false);
    }

    private static Object transactional(Object target, DataSourceTransactionManager transactions, boolean byClass) {
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(byClass);
        if (!byClass) proxy.setInterfaces(target.getClass().getInterfaces());
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        return proxy.getProxy();
    }

    @BeforeEach
    void seed() {
        rendezvous.set(null);
        for (String table : TABLES) db.update("delete from " + table);
        for (long member = A; member <= G; member++) {
            db.update("insert into ums_member(id,name,nickname,status,del_flag) values(?,?,?,1,0)", member, "m" + member, "m" + member);
        }
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn("true");
        clearInvocations(textCheck, audits);
    }

    @AfterAll
    void cleanup() {
        if (database != null) admin.execute("DROP DATABASE " + database);
    }

    @Test
    void createRetriedWithSameRequestIdMakesOneTeamEvenWhenConcurrent() throws Exception {
        UUID request = UUID.randomUUID();
        List<Object> answers = race(() -> crews.create(A, request), () -> crews.create(A, request));
        PlayCrewService.View first = (PlayCrewService.View) answers.get(0);
        assertEquals(first, answers.get(1));
        assertEquals(first, crews.create(A, request));
        assertTrue(first.leader());
        assertEquals(1, first.count());
        assertTrue(first.code().matches("[2-9A-HJ-NP-Z]{10}"));
        long hours = (first.expiresAt() - System.currentTimeMillis()) / 60_000;
        assertTrue(hours > 11 * 60 + 58 && hours <= 12 * 60, "12 小时后结束");
        assertEquals(1, count("select count(*) from play_team"));
        assertEquals(1, count("select count(*) from play_crew"));
        assertEquals(1, count("select count(*) from play_team where owner_type=91 and owner_id=-101 and title='一起玩的队伍'"
                + " and max_members=4 and join_mode=1"));
        assertEquals(1, count("select count(*) from im_conversation where biz_key=concat('team_', ?)", first.teamId()));
        // 同一个人换新 requestId 不能再开第二个队
        rejected(409, PlayCrewService.ALREADY_IN, () -> crews.create(A, UUID.randomUUID()));
        // 别人用同一个 requestId 得到自己的新队,不会撞到 A 的队
        assertNotEquals(first.teamId(), crews.create(B, request).teamId());
    }

    @Test
    void twoPeopleRacingForTheLastSeatOnlyOneGetsIt() throws Exception {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        crews.join(C, team.code());
        rendezvous.set(new CyclicBarrier(2));
        List<Object> answers = race(() -> crews.join(D, team.code()), () -> crews.join(E, team.code()));
        assertEquals(1, answers.stream().filter(PlayCrewService.View.class::isInstance).count(), answers.toString());
        ServiceException loser = (ServiceException) answers.stream().filter(ServiceException.class::isInstance).findFirst().orElseThrow();
        assertEquals(PlayCrewService.FULL, loser.getDetailMessage());
        assertEquals(4, count("select joined_count from play_team where id=?", team.teamId()));
        assertEquals(4, count("select count(*) from play_team_member where team_id=? and status=1", team.teamId()));
        assertEquals(1, count("select status from play_team where id=?", team.teamId()));
        rejected(409, PlayCrewService.FULL, () -> crews.join(F, team.code()));
    }

    @Test
    void samePersonJoiningTwoTeamsAtOnceEndsUpInOne() throws Exception {
        PlayCrewService.View first = crews.create(A, UUID.randomUUID());
        PlayCrewService.View second = crews.create(B, UUID.randomUUID());
        rendezvous.set(new CyclicBarrier(2));
        List<Object> answers = race(() -> crews.join(C, first.code()), () -> crews.join(C, second.code()));
        assertEquals(1, answers.stream().filter(PlayCrewService.View.class::isInstance).count(), answers.toString());
        ServiceException loser = (ServiceException) answers.stream().filter(ServiceException.class::isInstance).findFirst().orElseThrow();
        assertEquals(PlayCrewService.ALREADY_IN, loser.getDetailMessage());
        assertEquals(1, count("select count(*) from play_team_member m join play_team t on t.id=m.team_id"
                + " where m.member_id=103 and m.status=1 and t.owner_type=91"));
        // 顺序再试一次也一样
        rendezvous.set(null);
        PlayCrewService.View mine = crews.status(C, 0L);
        String other = mine.teamId() == first.teamId() ? second.code() : first.code();
        rejected(409, PlayCrewService.ALREADY_IN, () -> crews.join(C, other));
    }

    @Test
    void leaveThenJoinWithTheOldCodeIsRefusedAndChatStopsAtOnce() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        PlayCrewService.View joined = crews.join(B, team.code());
        assertFalse(joined.leader());
        assertNull(joined.code(), "邀请码只给队长");
        assertEquals(team.conversationId(), joined.conversationId());
        assertNotNull(im.listMessages(B, joined.conversationId(), null, 10));
        assertEquals(Map.of("left", true), crews.leave(B, team.teamId()));
        assertEquals(Map.of("left", true), crews.leave(B, team.teamId()), "重复退出同样结果");
        assertThrows(RuntimeException.class, () -> im.listMessages(B, joined.conversationId(), null, 10));
        assertThrows(RuntimeException.class, () -> im.send(B, joined.conversationId(), null, 1, "hi", null, null));
        rejected(404, PlayCrewService.GONE, () -> crews.join(B, team.code()));
        rejected(404, PlayCrewService.GONE, () -> crews.status(B, 0L));
        assertEquals(1, crews.status(A, team.teamId()).count());
        assertEquals(1, count("select joined_count from play_team where id=?", team.teamId()));
    }

    @Test
    void expiredTeamIsClosedBeforeAndAfterTheCleanupJob() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        db.update("update play_team set expire_time=date_sub(now(), interval 1 minute) where id=?", team.teamId());
        rejected(404, PlayCrewService.GONE, () -> crews.status(A, 0L));
        rejected(404, PlayCrewService.GONE, () -> crews.join(C, team.code()));
        assertThrows(RuntimeException.class, () -> im.listMessages(B, team.conversationId(), null, 10));
        assertTrue(im.listConversations(B).isEmpty(), "到期后不再出现在会话列表");
        // 到期后可以马上开新队
        assertNotEquals(team.teamId(), crews.create(B, UUID.randomUUID()).teamId());
        // 现有定时任务按 12 小时结束一起玩的队伍,并关群
        assertTrue(events.selectExpiredTeamIds(new java.util.Date(), 50).contains(team.teamId()));
        assertEquals(1, events.endExpiredTeam(team.teamId(), new java.util.Date()));
        assertEquals(1, count("select status from im_conversation where id=?", team.conversationId()));
        assertEquals(Map.of("left", true), crews.leave(A, team.teamId()));
    }

    @Test
    void leaderLeavingEndsTheTeamForEveryone() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        crews.join(C, team.code());
        assertEquals(Map.of("left", true), crews.leave(A, team.teamId()));
        assertEquals(PlayTeam.STATUS_DISBANDED, count("select status from play_team where id=?", team.teamId()));
        assertEquals(0, count("select count(*) from play_team_member where team_id=? and status=1", team.teamId()));
        assertEquals(1, count("select status from im_conversation where id=?", team.conversationId()));
        for (long member : List.of(B, C)) {
            rejected(404, PlayCrewService.GONE, () -> crews.status(member, 0L));
            assertThrows(RuntimeException.class, () -> im.listMessages(member, team.conversationId(), null, 10));
            assertEquals(Map.of("left", true), crews.leave(member, team.teamId()));
        }
        rejected(404, PlayCrewService.GONE, () -> crews.join(D, team.code()));
    }

    @Test
    void switchOffStopsCreateAndJoinButNotStatusOrLeave() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn("false");
        rejected(404, PlayCrewService.OFF, () -> crews.create(C, UUID.randomUUID()));
        rejected(404, PlayCrewService.OFF, () -> crews.join(C, team.code()));
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn(null);
        rejected(404, PlayCrewService.OFF, () -> crews.create(C, UUID.randomUUID()));
        assertEquals(2, crews.status(B, 0L).count());
        assertEquals(Map.of("left", true), crews.leave(B, team.teamId()));
        assertEquals(1, crews.status(A, 0L).count());
        assertEquals(0, count("select count(*) from play_team_member where member_id=103"));
    }

    @Test
    void blockedEndedAndUnknownCodesAllReadTheSame() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        db.update("insert into im_block(member_id, blocked_member_id, create_time) values(?, ?, now())", A, C);
        ServiceException blocked = rejected(404, PlayCrewService.GONE, () -> crews.join(C, team.code()));
        ServiceException unknown = rejected(404, PlayCrewService.GONE, () -> crews.join(C, "2222222222"));
        assertEquals(unknown.getMessage(), blocked.getMessage());
        // 被拉黑的一方反过来也一样
        db.update("insert into im_block(member_id, blocked_member_id, create_time) values(?, ?, now())", D, A);
        assertEquals(unknown.getMessage(), rejected(404, PlayCrewService.GONE, () -> crews.join(D, team.code())).getMessage());
        db.update("insert into audit_task(biz_type,biz_id,status) values('TEAM',?,0)", team.teamId());
        assertEquals(unknown.getMessage(), rejected(404, PlayCrewService.GONE, () -> crews.join(E, team.code())).getMessage());
        db.update("delete from audit_task");
        crews.leave(A, team.teamId());
        assertEquals(unknown.getMessage(), rejected(404, PlayCrewService.GONE, () -> crews.join(E, team.code())).getMessage());
        assertEquals(0, count("select count(*) from play_team_member where member_id in (103,104,105)"));
    }

    @Test
    void accountDeletionClosesTheDeletedPersonsAccessAndALeaderDeletionClosesTheTeam() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        crews.join(C, team.code());
        // 注销把账号标成 del_flag=1;play_team 现有处理不改队伍行。
        db.update("update ums_member set del_flag=1 where id=?", C);
        rejected(401, null, () -> crews.status(C, 0L));
        assertThrows(RuntimeException.class, () -> im.listMessages(C, team.conversationId(), null, 10));
        assertEquals(3, crews.status(A, 0L).count(), "成员注销后席位保留到队伍结束,其他人照常");
        db.update("update ums_member set del_flag=1 where id=?", A);
        rejected(404, PlayCrewService.GONE, () -> crews.status(B, 0L));
        rejected(404, PlayCrewService.GONE, () -> crews.join(D, team.code()));
        assertThrows(RuntimeException.class, () -> im.listMessages(B, team.conversationId(), null, 10));
        assertNotEquals(team.teamId(), crews.create(B, UUID.randomUUID()).teamId(), "队长注销后其他人可以另开新队");
    }

    @Test
    void eventTeamEntriesIgnoreCrewsAndNoPollsInACrew() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        String legacy = db.queryForObject("select invite_code from play_team where id=?", String.class, team.teamId());
        assertTrue(events.my(A).isEmpty());
        assertTrue(events.my(B).isEmpty());
        assertThrows(IllegalArgumentException.class, () -> events.info(team.teamId(), null, A));
        assertThrows(IllegalArgumentException.class, () -> events.info(null, legacy, C));
        assertThrows(IPlayTeamService.TeamRejection.class, () -> events.join(legacy, C));
        assertThrows(RuntimeException.class, () -> events.join(team.code(), C));
        assertThrows(RuntimeException.class, () -> events.updateJoinMode(team.teamId(), A, 2));
        assertThrows(RuntimeException.class, () -> events.rotateInviteCode(team.teamId(), A));
        assertThrows(RuntimeException.class, () -> events.inviteQrcode(team.teamId(), A));
        assertThrows(RuntimeException.class, () -> events.quit(team.teamId(), B));
        assertThrows(RuntimeException.class, () -> events.kick(team.teamId(), A, B));
        assertThrows(RuntimeException.class, () -> events.apply(team.teamId(), C, "hi"));
        assertEquals(2, crews.status(A, 0L).count());
        assertEquals(1, count("select join_mode from play_team where id=?", team.teamId()));
        assertEquals(legacy, db.queryForObject("select invite_code from play_team where id=?", String.class, team.teamId()));
        ServiceException poll = assertThrows(ServiceException.class, () -> im.requireActiveGroupMembership(A, team.conversationId()));
        assertEquals(403, poll.getCode());
    }

    // ===== 一键固定短句 =====

    @Test
    void eachPhraseArrivesAsANormalTextMessageUnreadForTheOthersWithoutTheTextCheck() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        crews.join(C, team.code());
        assertEquals(List.of("READY", "WAIT", "ARRIVED", "HELP"), crews.phrases().get("phrases").stream()
                .map(PlayCrewService.Phrase::phraseId).toList());
        List<Long> sent = new ArrayList<>();
        for (CrewPhrase phrase : CrewPhrase.values()) {
            PlayCrewService.Sent answer = crews.sendPhrase(A, team.teamId(), team.conversationId(), phrase.name(), UUID.randomUUID());
            long dbNow = db.queryForObject("select now(6)", java.sql.Timestamp.class).getTime();
            assertTrue(Math.abs(answer.sentAt() - dbNow) < 60_000, "sentAt 是库里的发送时间");
            sent.add(answer.messageId());
            assertEquals(1, count("select count(*) from im_message where id=? and conversation_id=? and sender_id=? and msg_type=1"
                    + " and status=0 and check_status=1 and content=? and extra_json=?", answer.messageId(),
                    team.conversationId(), A, phrase.zh(), "{\"phraseId\":\"" + phrase.name() + "\"}"));
        }
        verify(textCheck, never()).checkText(anyString(), any());
        for (long other : List.of(B, C)) {
            assertEquals(4, count("select unread_count from im_conversation_member where conversation_id=? and member_id=?",
                    team.conversationId(), other));
            // 群聊不进角标总数(sumInboxUnread 排除 type=4),会话列表里的未读照常
            assertEquals(4, im.listConversations(other).stream()
                    .filter(row -> Long.valueOf(team.conversationId()).equals(row.get("conversationId")))
                    .map(row -> ((Number) row.get("unread")).intValue()).findFirst().orElse(-1));
        }
        assertEquals(0, count("select unread_count from im_conversation_member where conversation_id=? and member_id=?",
                team.conversationId(), A));
        @SuppressWarnings("unchecked")
        List<ImMessage> seen = (List<ImMessage>) im.listMessages(B, team.conversationId(), null, 10).get("list");
        assertTrue(seen.stream().map(ImMessage::getContent).toList().containsAll(List.of("准备好了", "等我一下", "我到了", "需要帮忙")),
                seen.toString());
        assertEquals("需要帮忙", db.queryForObject("select last_msg_text from im_conversation where id=?", String.class,
                team.conversationId()));
        // 举报照常:B 举报 A 的短句进普通审核单
        im.report(B, sent.get(3), "test");
        verify(audits).reportContent("IM_MESSAGE", sent.get(3), B, "test");
        // 普通发送路径仍然调内容审核
        im.send(B, team.conversationId(), null, ImMessage.MSG_TEXT, "随便说点什么", null, null);
        verify(textCheck).checkText(eq("随便说点什么"), any());
    }

    @Test
    void notAMemberLeftExpiredAndWrongConversationAllReadCrewGone() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        PlayCrewService.View other = crews.create(D, UUID.randomUUID());
        rejected(404, PlayCrewService.GONE, () -> crews.sendPhrase(C, team.teamId(), team.conversationId(), "READY", UUID.randomUUID()));
        // 队伍和会话对不上:别的队的会话、或别的队配自己的会话
        rejected(404, PlayCrewService.GONE, () -> crews.sendPhrase(A, team.teamId(), other.conversationId(), "READY", UUID.randomUUID()));
        rejected(404, PlayCrewService.GONE, () -> crews.sendPhrase(A, other.teamId(), team.conversationId(), "READY", UUID.randomUUID()));
        crews.leave(B, team.teamId());
        rejected(404, PlayCrewService.GONE, () -> crews.sendPhrase(B, team.teamId(), team.conversationId(), "READY", UUID.randomUUID()));
        db.update("update play_team set expire_time=date_sub(now(), interval 1 minute) where id=?", team.teamId());
        rejected(404, PlayCrewService.GONE, () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", UUID.randomUUID()));
        assertEquals(0, count("select count(*) from im_message"));
    }

    @Test
    void unknownPhraseIsRefusedAndNothingIsStored() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        for (String id : java.util.Arrays.asList("HELLO", "准备好了", "", null)) {
            rejected(400, PlayCrewService.PHRASE_UNKNOWN, () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), id, UUID.randomUUID()));
        }
        assertEquals(0, count("select count(*) from im_message"));
    }

    @Test
    void sameRequestIdIsTheSameMessageAlsoWhenConcurrent() throws Exception {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.join(B, team.code());
        UUID request = UUID.randomUUID();
        List<Object> answers = race(() -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", request),
                () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", request));
        assertEquals(answers.get(0), answers.get(1), answers.toString());
        PlayCrewService.Sent first = (PlayCrewService.Sent) answers.get(0);
        // 5 秒内再用同一 requestId:是重试,不是太快
        assertEquals(first, crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", request));
        assertEquals(1, count("select count(*) from im_message"));
        assertEquals(1, count("select unread_count from im_conversation_member where conversation_id=? and member_id=?",
                team.conversationId(), B));
        assertEquals(request.toString(), db.queryForObject("select client_message_id from im_message where id=?",
                String.class, first.messageId()));
        // 同一 requestId 换一句话:走聊天原有的冲突判定
        ServiceException reused = assertThrows(ServiceException.class,
                () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "WAIT", request));
        assertEquals(409, reused.getCode());
        assertEquals(1, count("select count(*) from im_message"));
    }

    @Test
    void samePhraseOncePerFiveSecondsAndTwentyPerMinute() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        crews.sendPhrase(A, team.teamId(), team.conversationId(), "WAIT", UUID.randomUUID());
        rejected(429, PlayCrewService.PHRASE_TOO_FAST, () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "WAIT", UUID.randomUUID()));
        crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", UUID.randomUUID());
        db.update("update im_message set visible_at=date_sub(now(6), interval 6 second)");
        crews.sendPhrase(A, team.teamId(), team.conversationId(), "WAIT", UUID.randomUUID());
        // 每人每分钟 20 条:把已发的都挪到 10 秒前,避开 5 秒规则,只剩分钟名额
        CrewPhrase[] all = CrewPhrase.values();
        for (int i = count("select count(*) from im_message"); i < PlayCrewService.PHRASES_PER_MINUTE; i++) {
            db.update("update im_message set visible_at=date_sub(now(6), interval 10 second)");
            crews.sendPhrase(A, team.teamId(), team.conversationId(), all[i % all.length].name(), UUID.randomUUID());
        }
        db.update("update im_message set visible_at=date_sub(now(6), interval 10 second)");
        assertEquals(20, count("select count(*) from im_message"));
        rejected(429, PlayCrewService.PHRASE_TOO_FAST, () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "HELP", UUID.randomUUID()));
        // 名额只数短句:普通消息不占
        assertEquals(0, count("select count(*) from im_message where extra_json is null"));
        db.update("update im_message set visible_at=date_sub(now(6), interval 61 second)");
        crews.sendPhrase(A, team.teamId(), team.conversationId(), "HELP", UUID.randomUUID());
        // 名额按人算,别人不受影响
        PlayCrewService.View joined = crews.join(B, team.code());
        crews.sendPhrase(B, team.teamId(), joined.conversationId(), "HELP", UUID.randomUUID());
    }

    @Test
    void platformMutedMemberIsRefusedByTheNormalSendRule() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        db.update("insert into im_block(member_id, blocked_member_id, create_time) values(0, ?, now())", A);
        ServiceException muted = assertThrows(ServiceException.class,
                () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", UUID.randomUUID()));
        assertEquals("账号已被限制发言", muted.getMessage());
        assertEquals(0, count("select count(*) from im_message"));
    }

    @Test
    void closedChatIsRefusedByTheNormalSendRule() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        db.update("update im_conversation set status=1 where id=?", team.conversationId());
        assertThrows(ServiceException.class,
                () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", UUID.randomUUID()));
        assertEquals(0, count("select count(*) from im_message"));
    }

    @Test
    void switchOffStopsPhrasesAndSendingButNotStatus() {
        PlayCrewService.View team = crews.create(A, UUID.randomUUID());
        when(config.selectConfigByKey(PlayCrewService.SWITCH_KEY)).thenReturn("false");
        rejected(404, PlayCrewService.OFF, crews::phrases);
        rejected(404, PlayCrewService.OFF, () -> crews.sendPhrase(A, team.teamId(), team.conversationId(), "READY", UUID.randomUUID()));
        assertEquals(1, crews.status(A, 0L).count());
        assertEquals(0, count("select count(*) from im_message"));
    }

    private List<Object> race(Callable<Object> left, Callable<Object> right) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<Object>> futures = new ArrayList<>();
            for (Callable<Object> call : List.of(left, right)) {
                futures.add(pool.submit(() -> {
                    try { return call.call(); } catch (ServiceException refused) { return refused; }
                }));
            }
            List<Object> answers = new ArrayList<>();
            for (Future<Object> future : futures) answers.add(future.get(30, TimeUnit.SECONDS));
            return answers;
        } finally {
            pool.shutdownNow();
        }
    }

    private int count(String sql, Object... args) {
        return db.queryForObject(sql, Integer.class, args);
    }

    private static ServiceException rejected(int code, String errorCode, Executable action) {
        ServiceException failure = assertThrows(ServiceException.class, action);
        assertEquals(code, failure.getCode());
        if (errorCode != null) assertEquals(errorCode, failure.getDetailMessage());
        return failure;
    }
}
