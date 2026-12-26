package com.chengyinhub.business.it;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.dto.CommunityReportSubmitRequest;
import com.chengyinhub.business.domain.vo.PlayPresenceView;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.mapper.PlayCrewMapper;
import com.chengyinhub.business.mapper.PlayInviteMapper;
import com.chengyinhub.business.mapper.PlayPresenceMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.CommunityTrustService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IPlayInviteService;
import com.chengyinhub.business.service.IPlayInviteService.PlayInviteException;
import com.chengyinhub.business.service.IPlayTeamService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.business.service.impl.PlayInviteServiceImpl;
import com.chengyinhub.business.service.impl.PlayPresenceRedisStore;
import com.chengyinhub.business.service.impl.PlayPresenceRefCodec;
import com.chengyinhub.business.service.impl.PlayPresenceServiceImpl;
import com.chengyinhub.business.service.impl.PlayTeamServiceImpl;
import com.chengyinhub.business.service.impl.PlayTogetherFeatureGate;
import com.chengyinhub.business.service.support.PlayCrewService;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.ibatis.executor.statement.StatementHandler;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
import org.mockito.ArgumentCaptor;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 一起玩·邀请:真 MySQL 8(base schema 快照 + 原样 migration,本 PR 的迁移跑两遍)+ 真 Redis(在场名单 Lua 原样执行)
 * + 真 @Transactional 代理(PlayInviteServiceImpl / PlayCrewService / PlayTeamServiceImpl / ImServiceImpl)+ 真 mapper XML。
 * 只有开关读取、头像资料、内容审核与社区举报受理是 mock(举报只验证交给它的参数)。
 *
 * <p>连接同 {@link PlayPresenceMySqlRedisIT}:MySQL 走 {@link MybatisItDatabase}(一类一库,跑完删库);
 * Redis 127.0.0.1,端口 / 库号可用 CHENGYIN_PRESENCE_REDIS_IT_PORT / CHENGYIN_PRESENCE_REDIS_IT_DATABASE 覆盖(默认 6379 / 12)。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(180)
class PlayInviteMySqlRedisIT
{
    private static final String SUITE = "play_invite";
    private static final long TOPIC_ID = 890001L;
    private static final long EVENT_ID = 890101L;
    private static final ZoneId EVENT_ZONE = ZoneId.of("Asia/Shanghai");

    @Intercepts(@Signature(type = StatementHandler.class, method = "prepare",
            args = {java.sql.Connection.class, Integer.class}))
    public static class StatementCounter implements Interceptor
    {
        final AtomicInteger count = new AtomicInteger();

        @Override
        public Object intercept(Invocation invocation) throws Throwable
        {
            count.incrementAndGet();
            return invocation.proceed();
        }

        @Override
        public void setProperties(Properties properties) { }
    }

    static final class MutableClock extends Clock
    {
        final AtomicLong millis;

        MutableClock(AtomicLong millis) { this.millis = millis; }

        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(instant(), zone); }
        @Override public Instant instant() { return Instant.ofEpochMilli(millis.get()); }
        @Override public long millis() { return millis.get(); }
    }

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private SqlSessionTemplate session;
    private final StatementCounter sqlCounter = new StatementCounter();
    private LettuceConnectionFactory redisFactory;
    private StringRedisTemplate redis;
    private DataSourceTransactionManager transactions;
    private final AtomicLong now = new AtomicLong();
    private final AtomicReference<String> flag = new AtomicReference<>("true");
    private PlayPresenceServiceImpl presence;
    private PlayPresenceRefCodec codec;
    private IPlayInviteService invites;
    private PlayCrewService crews;
    private IImService im;
    private CommunityTrustService reports;
    private long nextId;

    private static String env(String name, String fallback)
    {
        String value = System.getenv(name);
        return value == null || value.isEmpty() ? fallback : value;
    }

    @BeforeAll
    void setUp() throws Exception
    {
        dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        P0AcceptanceSchema.baseTables(db, "ums_member", "ums_member_follow", "club", "club_member",
                "cms_topic", "cms_activity", "cms_registration", "sys_config");
        P0AcceptanceSchema.migrations(dataSource, "migration_im.sql", "migration_im_send_idempotency_20260913.sql",
                "migration_20261012_im_media_visibility.sql", "migration_20260820_play_team_core.sql",
                "migration_20260822_play_team_invite_code.sql", "migration_20260915_play_team_public_apply.sql",
                "migration_20261112_dec_c_team_codes.sql", "migration_20261217_member_hero_bg.sql",
                "migration_20261222_member_age_band.sql", "migration_20261222_play_presence_choice.sql",
                // game_session + cms_topic.game_module_config_json:#488 的队友「队伍结束」判据要读(与过期任务一致)
                "migration_20260823_game_session_runtime.sql",
                "migration_20261222_play_crew.sql", "migration_20261222_play_open_team.sql",
                // 本 PR 的迁移跑两遍:可重复执行
                "migration_20261222_play_invite.sql", "migration_20261222_play_invite.sql");
        db.execute("CREATE TABLE audit_task (id BIGINT PRIMARY KEY AUTO_INCREMENT, biz_type VARCHAR(32), biz_id BIGINT,"
                + " status INT) ENGINE=InnoDB");
        assertEquals(1, db.queryForObject("select count(*) from information_schema.tables where table_schema=database()"
                + " and table_name='play_invite'", Integer.class));
        assertEquals("false", db.queryForObject(
                "select config_value from sys_config where config_key='feature.flag.playTogether'", String.class),
                "开关默认关");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/ImConversationMapper.xml"),
                new ClassPathResource("mapper/business/ImConversationMemberMapper.xml"),
                new ClassPathResource("mapper/business/ImMessageMapper.xml"),
                new ClassPathResource("mapper/business/ImBlockMapper.xml"),
                new ClassPathResource("mapper/business/PlayTeamMapper.xml"),
                new ClassPathResource("mapper/business/PlayCrewMapper.xml"),
                new ClassPathResource("mapper/business/PlayPresenceMapper.xml"),
                new ClassPathResource("mapper/business/PlayInviteMapper.xml"));
        factory.setPlugins(sqlCounter);
        session = new SqlSessionTemplate(factory.getObject());
        transactions = new DataSourceTransactionManager(dataSource);

        RedisStandaloneConfiguration config = new RedisStandaloneConfiguration("127.0.0.1",
                Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_PORT", "6379")));
        config.setDatabase(Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_DATABASE", "12")));
        redisFactory = new LettuceConnectionFactory(config);
        redisFactory.afterPropertiesSet();
        redis = new StringRedisTemplate(redisFactory);
        assertEquals("PONG", redis.execute((org.springframework.data.redis.core.RedisCallback<String>) c -> c.ping()));
        nextId = 8_000_000_000L + (System.nanoTime() % 1_000_000L) * 1000L;

        db.update("insert into cms_topic(id,name,status,user_status,del_flag) values (?,'邀请测试主题',1,1,0)", TOPIC_ID);
        db.update("insert into cms_activity(id,name,status,publish_status,del_flag,start_date,end_date)"
                + " values (?,'邀请测试活动',1,1,0,now() - interval 1 day,now() + interval 1 day)", EVENT_ID);
    }

    @BeforeEach
    void wire()
    {
        cleanRedis();
        now.set(System.currentTimeMillis());
        flag.set("true");
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(PlayTogetherFeatureGate.CONFIG_KEY)).thenAnswer(inv -> flag.get());
        PlayTogetherFeatureGate gate = new PlayTogetherFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);

        PlayTeamMapper teamMapper = session.getMapper(PlayTeamMapper.class);
        ImBlockMapper blocks = session.getMapper(ImBlockMapper.class);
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
        ReflectionTestUtils.setField(imTarget, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        ReflectionTestUtils.setField(imTarget, "wxContentCallbackInboxService", mock(IWxContentCallbackInboxService.class));
        im = (IImService) transactional(imTarget, false);

        crews = (PlayCrewService) transactional(
                new PlayCrewService(session.getMapper(PlayCrewMapper.class), teamMapper, im, config), true);
        ReflectionTestUtils.setField(imTarget, "playCrews", crews);

        PlayTeamServiceImpl eventTarget = new PlayTeamServiceImpl();
        ReflectionTestUtils.setField(eventTarget, "teamMapper", teamMapper);
        ReflectionTestUtils.setField(eventTarget, "blockMapper", blocks);
        ReflectionTestUtils.setField(eventTarget, "imService", im);
        IPlayTeamService events = (IPlayTeamService) transactional(eventTarget, false);

        PlayPresenceRedisStore store = new PlayPresenceRedisStore();
        ReflectionTestUtils.setField(store, "redis", redis);
        ReflectionTestUtils.setField(store, "clock", (java.util.function.LongSupplier) now::get);
        codec = new PlayPresenceRefCodec("integration-test-secret-not-real");
        presence = new PlayPresenceServiceImpl();
        ReflectionTestUtils.setField(presence, "mapper", session.getMapper(PlayPresenceMapper.class));
        ReflectionTestUtils.setField(presence, "store", store);
        ReflectionTestUtils.setField(presence, "refCodec", codec);
        ReflectionTestUtils.setField(presence, "featureGate", gate);
        ReflectionTestUtils.setField(presence, "teenAccessEnabled", false);
        ReflectionTestUtils.setField(presence, "clock", new MutableClock(now));

        reports = mock(CommunityTrustService.class);
        PlayInviteServiceImpl target = new PlayInviteServiceImpl(session.getMapper(PlayInviteMapper.class),
                session.getMapper(PlayPresenceMapper.class), teamMapper, presence, gate, crews, events, im, reports, false);
        ReflectionTestUtils.invokeMethod(target, "setClock", new MutableClock(now));
        invites = (IPlayInviteService) transactional(target, false);
        ReflectionTestUtils.setField(presence, "invites",
                new StaticListableBeanFactory(Map.of("invites", invites)).getBeanProvider(IPlayInviteService.class));
    }

    private Object transactional(Object target, boolean byClass)
    {
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(byClass);
        if (!byClass) proxy.setInterfaces(target.getClass().getInterfaces());
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        return proxy.getProxy();
    }

    @AfterAll
    void tearDown()
    {
        cleanRedis();
        if (redisFactory != null) redisFactory.destroy();
        if (db != null) P0AcceptanceSchema.drop(db, SUITE);
    }

    private void cleanRedis()
    {
        if (redis == null) return;
        Set<String> keys = redis.keys(PlayPresenceRedisStore.PREFIX + "*");
        if (keys != null && !keys.isEmpty()) redis.delete(keys);
    }

    // ---------------------------------------------------------------- fixtures

    private long member(String nickname) { return member(nickname, "ADULT"); }

    private long member(String nickname, String band)
    {
        long id = nextId++;
        db.update("insert into ums_member(id,user_type,role,nickname,avatar,status,del_flag,deregister_status,age_band,create_time)"
                + " values (?,1,'player',?,?,1,0,'NORMAL',?,now())", id, nickname, "https://img.invalid/a.png", band);
        return id;
    }

    private void friends(long a, long b)
    {
        db.update("insert into ums_member_follow(member_id,follow_member_id,create_time) values (?,?,now())", a, b);
        db.update("insert into ums_member_follow(member_id,follow_member_id,create_time) values (?,?,now())", b, a);
    }

    private void register(long memberId)
    {
        db.update("insert into cms_registration(registration_no,owner_type,owner_id,ticket_id,ticket_price,member_id,"
                + "original_amount,total_amount,payable_amount,payment_status,registration_status,pay_expire_time,create_time)"
                + " values (?,2,?,1,1,?,1,1,1,2,2,now(),now())", "PI" + memberId, EVENT_ID, memberId);
    }

    /** 活动队(owner_type=2),队长 + 其余成员已入队。 */
    private long eventTeam(int max, long leader, long... others)
    {
        String code = UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();
        db.update("insert into play_team(owner_type,owner_id,leader_member_id,invite_code,title,join_mode,max_members,"
                + "joined_count,status,expire_time,create_time,update_time) values (2,?,?,?,'活动队',1,?,?,0,"
                + "now() + interval 1 day,now(),now())", EVENT_ID, leader, code, max, 1 + others.length);
        long team = db.queryForObject("select max(id) from play_team", Long.class);
        db.update("insert into play_team_member(team_id,member_id,role,status,create_time,update_time)"
                + " values (?,?,1,1,now(),now())", team, leader);
        for (long m : others)
        {
            db.update("insert into play_team_member(team_id,member_id,role,status,create_time,update_time)"
                    + " values (?,?,0,1,now(),now())", team, m);
        }
        return team;
    }

    private static PlayPresenceScope topic()
    {
        return PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, String.valueOf(TOPIC_ID), null);
    }

    private static PlayPresenceScope event()
    {
        return PlayPresenceScope.of(PlayPresenceScope.Kind.EVENT, String.valueOf(EVENT_ID), null);
    }

    /** 心跳(说「让看」)。每次清掉限流计数,用例里可以多次调。 */
    private PlayPresenceView here(long memberId, PlayPresenceScope scope)
    {
        redis.delete(PlayPresenceRedisStore.PREFIX + "rate:" + memberId);
        return presence.heartbeat(memberId, scope, true);
    }

    private String ref(long viewer, long person, PlayPresenceScope scope)
    {
        return codec.ref(viewer, person, scope.listKey(), PlayPresenceRefCodec.window(now.get()));
    }

    private Map<String, Object> send(long from, long to, PlayPresenceScope scope)
    {
        return invites.send(from, UUID.randomUUID().toString(), scope, ref(from, to, scope));
    }

    /** a 与 b 都在这个游戏里、都说了「让看」。 */
    private void bothHere(PlayPresenceScope scope, long... members)
    {
        for (long m : members) here(m, scope);
    }

    private String inviteState(PlayPresenceView view, String nickname)
    {
        return view.getPeople().stream().filter(p -> nickname.equals(p.getNickname())).findFirst()
                .map(PlayPresenceView.Person::getInvite).orElse("ABSENT");
    }

    private static String id(Map<String, Object> answer) { return (String) answer.get("inviteId"); }

    private int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    private static void rejected(String errorCode, Runnable call)
    {
        try
        {
            call.run();
            fail("应被拒绝:" + errorCode);
        }
        catch (PlayInviteException refused)
        {
            assertEquals(errorCode, refused.getErrorCode(), refused.getMessage());
        }
    }

    private static List<Object> race(Callable<?> left, Callable<?> right) throws Exception
    {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CyclicBarrier start = new CyclicBarrier(2);
        try
        {
            List<Future<Object>> futures = new ArrayList<>();
            for (Callable<?> call : List.of(left, right))
            {
                futures.add(pool.submit(() -> {
                    start.await(5, TimeUnit.SECONDS);
                    try { return call.call(); }
                    catch (RuntimeException refused) { return refused; }
                }));
            }
            List<Object> out = new ArrayList<>();
            for (Future<Object> f : futures) out.add(f.get(30, TimeUnit.SECONDS));
            return out;
        }
        finally
        {
            pool.shutdownNow();
        }
    }

    // ---------------------------------------------------------------- send

    @Test
    void sameRequestIdConcurrentlyGivesOneInvite() throws Exception
    {
        long a = member("s-a");
        long b = member("s-b");
        bothHere(topic(), a, b);
        String request = UUID.randomUUID().toString();
        String personRef = ref(a, b, topic());
        List<Object> answers = race(() -> invites.send(a, request, topic(), personRef),
                () -> invites.send(a, request, topic(), personRef));
        assertTrue(answers.get(0) instanceof Map, answers.toString());
        assertEquals(answers.get(0), answers.get(1));
        assertEquals("SENT", ((Map<?, ?>) answers.get(0)).get("state"));
        assertTrue(((String) ((Map<?, ?>) answers.get(0)).get("inviteId")).matches("[A-Za-z0-9_-]{22}"));
        assertEquals(1, count("select count(*) from play_invite where sender_member_id=?", a));
        // 晚到的重试:同一条
        assertEquals(answers.get(0), invites.send(a, request, topic(), personRef));
        // 同一对人换新 requestId:仍是那一条开着的邀请
        assertEquals(id((Map<String, Object>) answers.get(0)), id(send(a, b, topic())));
        assertEquals(1, count("select count(*) from play_invite where sender_member_id=?", a));
        long expires = (Long) ((Map<?, ?>) answers.get(0)).get("expiresAt");
        assertEquals(now.get() + 10 * 60_000L, expires);
    }

    @Test
    void reverseInviteWhileOneIsOpenAnswersReceivedAndAcceptWorks()
    {
        long a = member("r-a");
        long b = member("r-b");
        bothHere(topic(), a, b);
        Map<String, Object> first = send(a, b, topic());
        Map<String, Object> back = send(b, a, topic());
        assertEquals(id(first), id(back));
        assertEquals("RECEIVED", back.get("state"));
        assertEquals(1, count("select count(*) from play_invite where sender_member_id in (?,?)", a, b));
        PlayCrewService.View team = invites.accept(b, id(back));
        assertEquals(2, team.count());
        assertFalse(team.leader());
    }

    @Test
    void tenInvitesPerTenMinutesThenInviteLimit()
    {
        long a = member("l-a");
        here(a, topic());
        List<Long> others = new ArrayList<>();
        for (int i = 0; i < 11; i++) others.add(member("l-" + i));
        for (long o : others) here(o, topic());
        for (int i = 0; i < 10; i++) send(a, others.get(i), topic());
        rejected(PlayInviteException.LIMIT, () -> send(a, others.get(10), topic()));
        now.addAndGet(10 * 60_000L + 1);
        bothHere(topic(), a, others.get(10));
        assertEquals("SENT", send(a, others.get(10), topic()).get("state"));
    }

    // ---------------------------------------------------------------- accept

    @Test
    void twoAcceptsAtOnceMakeOneTeamAndOneSeat() throws Exception
    {
        long a = member("aa-a");
        long b = member("aa-b");
        bothHere(topic(), a, b);
        String invite = id(send(a, b, topic()));
        List<Object> answers = race(() -> invites.accept(b, invite), () -> invites.accept(b, invite));
        assertTrue(answers.get(0) instanceof PlayCrewService.View, answers.toString());
        assertEquals(answers.get(0), answers.get(1), "第二次点拿回同一支队");
        PlayCrewService.View view = (PlayCrewService.View) answers.get(0);
        assertEquals(2, view.count());
        assertEquals(1, count("select count(*) from play_team where owner_type=91 and leader_member_id=?", a));
        assertEquals(2, count("select count(*) from play_team_member where team_id=? and status=1", view.teamId()));
        assertEquals(1, count("select count(*) from play_team_member where member_id=? and status=1", b));
        assertEquals("ACCEPTED", db.queryForObject("select state from play_invite where invite_ref=?", String.class, invite));
        // 别的设备再点一次:还是同一支队
        assertEquals(view, invites.accept(b, invite));
    }

    @Test
    void acceptAgainstCancelEndsInExactlyOneOutcome() throws Exception
    {
        for (int round = 0; round < 4; round++)
        {
            long a = member("ac-a" + round);
            long b = member("ac-b" + round);
            bothHere(topic(), a, b);
            String invite = id(send(a, b, topic()));
            List<Object> answers = race(() -> invites.accept(b, invite), () -> invites.cancel(a, invite));
            int teams = count("select count(*) from play_team where owner_type=91 and leader_member_id=?", a);
            String state = db.queryForObject("select state from play_invite where invite_ref=?", String.class, invite);
            if (answers.get(0) instanceof PlayCrewService.View)
            {
                assertEquals("ACCEPTED", state);
                assertEquals(Map.of("state", "ACCEPTED"), answers.get(1));
                assertEquals(1, teams);
            }
            else
            {
                assertEquals(PlayInviteException.GONE, ((PlayInviteException) answers.get(0)).getErrorCode());
                assertEquals(Map.of("state", "CANCELLED"), answers.get(1));
                assertEquals("CANCELLED", state);
                assertEquals(0, teams, "取消赢了就不建队");
            }
        }
    }

    /**
     * 接受与发起人账号注销同时发生。注销与 AccountDeregistrationServiceImpl.executeOne 同序:先改账号行(anonymizeMember 同一条
     * UPDATE),再删邀请行(eraseMember)。偶数轮让注销先拿到账号锁再停一会儿 —— 旧锁序(先锁邀请行)在这里必然互等成死锁。
     */
    @Test
    void acceptRacingSenderAccountDeletionNeverDeadlocks() throws Exception
    {
        TransactionTemplate tx = new TransactionTemplate(transactions);
        for (int round = 0; round < 4; round++)
        {
            boolean deletionFirst = round % 2 == 0;
            long a = member("dd-a" + round);
            long b = member("dd-b" + round);
            bothHere(topic(), a, b);
            String invite = id(send(a, b, topic()));
            CountDownLatch accountLocked = new CountDownLatch(1);
            List<Object> answers = race(() -> tx.execute(status -> {
                db.update("update ums_member set phone = null, nickname = '已注销用户', avatar = null,"
                        + " deregister_status = 'COMPLETED', del_flag = 2, update_time = now() where id = ?", a);
                accountLocked.countDown();
                if (deletionFirst)
                {
                    try { Thread.sleep(300); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                }
                invites.eraseMember(a);
                return "deleted";
            }), () -> {
                if (deletionFirst) accountLocked.await(5, TimeUnit.SECONDS);
                return invites.accept(b, invite);
            });
            assertEquals("deleted", answers.get(0), "注销不能因死锁回滚:" + answers);
            Object accepted = answers.get(1);
            if (accepted instanceof PlayInviteException refused)
            {
                assertEquals(PlayInviteException.GONE, refused.getErrorCode());
                assertEquals(0, count("select count(*) from play_team where leader_member_id=?", a));
            }
            else
            {
                assertTrue(accepted instanceof PlayCrewService.View, "只能是队伍或 INVITE_GONE:" + accepted);
            }
            if (deletionFirst)
            {
                assertTrue(accepted instanceof PlayInviteException, "注销先拿到账号锁:接受只能是 INVITE_GONE");
            }
            assertEquals(0, count("select count(*) from play_invite where sender_member_id=? or receiver_member_id=?", a, a));
        }
    }

    @Test
    void senderAlreadyInAFreeTeamWithASeat_inviteeJoinsIt()
    {
        long a = member("st-a");
        long b = member("st-b");
        PlayCrewService.View mine = crews.create(a, UUID.randomUUID());
        bothHere(topic(), a, b);
        PlayCrewService.View joined = invites.accept(b, id(send(a, b, topic())));
        assertEquals(mine.teamId(), joined.teamId());
        assertEquals(mine.conversationId(), joined.conversationId());
        assertEquals(2, joined.count());
        assertEquals(1, count("select count(*) from play_team where owner_type=91 and leader_member_id=?", a));
    }

    @Test
    void teamFullAndAlreadyInTeam()
    {
        long a = member("tf-a");
        PlayCrewService.View full = crews.create(a, UUID.randomUUID());
        for (int i = 0; i < 3; i++) crews.join(member("tf-m" + i), full.code());
        long b = member("tf-b");
        bothHere(topic(), a, b);
        String invite = id(send(a, b, topic()));
        rejected(PlayInviteException.TEAM_FULL, () -> invites.accept(b, invite));
        assertEquals(4, count("select joined_count from play_team where id=?", full.teamId()));
        assertEquals("SENT", db.queryForObject("select state from play_invite where invite_ref=?", String.class, invite),
                "失败的接受不改邀请");

        long c = member("ai-c");
        long d = member("ai-d");
        crews.create(d, UUID.randomUUID());
        bothHere(topic(), c, d);
        rejected(PlayInviteException.ALREADY_IN_TEAM, () -> invites.accept(d, id(send(c, d, topic()))));
        assertEquals(0, count("select count(*) from play_team where owner_type=91 and leader_member_id=?", c),
                "被邀请人已在别的队:不为发起人白建一支队");
    }

    @Test
    void freeTeamIsCreatedOnlyAtAccept()
    {
        long a = member("fc-a");
        long b = member("fc-b");
        bothHere(topic(), a, b);
        String invite = id(send(a, b, topic()));
        assertEquals(0, count("select count(*) from play_team where leader_member_id=?", a));
        PlayCrewService.View view = invites.accept(b, invite);
        assertEquals(1, count("select count(*) from play_team where owner_type=91 and leader_member_id=? and max_members=4", a));
        assertEquals(2, view.count());
        assertEquals(PlayCrewService.View.class, view.getClass());
    }

    // ---------------------------------------------------------------- decline

    @Test
    void declineLooksLikeExpiryToTheSenderAlsoInTime_andBlocksReinvitesFor24Hours()
    {
        long a = member("d-a");
        long b = member("d-b");
        bothHere(topic(), a, b);
        Map<String, Object> sent = send(a, b, topic());
        String invite = id(sent);
        assertEquals(1, here(b, topic()).getInvites().size(), "收到的邀请在名单回答里");
        assertEquals(Map.of("state", "DECLINED"), invites.decline(b, invite));
        assertEquals(0, here(b, topic()).getInvites().size());

        // 发起人:到点前一切照旧
        now.addAndGet(5 * 60_000L);
        bothHere(topic(), b);
        assertEquals("SENT", inviteState(here(a, topic()), "d-b"));
        List<?> mine = (List<?>) invites.open(a).get("sent");
        assertEquals(1, mine.size());
        assertEquals("SENT", ((Map<?, ?>) mine.get(0)).get("state"));
        assertEquals(sent, send(a, b, topic()), "再点一次邀请:同一条、仍是 SENT,和没人理一样");

        // 到点:变 EXPIRED / 从列表消失,和没人理的邀请一模一样
        now.addAndGet(5 * 60_000L);
        bothHere(topic(), b);
        assertEquals("CAN_INVITE", inviteState(here(a, topic()), "d-b"));
        assertEquals(List.of(), invites.open(a).get("sent"));
        assertEquals(Map.of("state", "EXPIRED"), invites.cancel(a, invite));
        // 24 小时内:同一个 PERSON_UNAVAILABLE
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(a, b, topic()));

        // 对照:没人理而过期的邀请,可以马上再邀请
        long c = member("d-c");
        bothHere(topic(), a, c);
        send(a, c, topic());
        now.addAndGet(10 * 60_000L + 1);
        bothHere(topic(), a, c);
        assertEquals("SENT", send(a, c, topic()).get("state"));

        // 24 小时后可以再邀请
        now.addAndGet(24 * 3_600_000L);
        bothHere(topic(), a, b);
        assertEquals("SENT", send(a, b, topic()).get("state"));
    }

    @Test
    void cancelOfADeclinedInviteLooksLikeAnyCancelAndKeepsThe24HourRule()
    {
        long a = member("cd-a");
        long b = member("cd-b");
        bothHere(topic(), a, b);
        String invite = id(send(a, b, topic()));
        invites.decline(b, invite);
        assertEquals(Map.of("state", "CANCELLED"), invites.cancel(a, invite));
        assertEquals(Map.of("state", "CANCELLED"), invites.cancel(a, invite));
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(a, b, topic()));
        rejected(PlayInviteException.GONE, () -> invites.cancel(b, invite));
        rejected(PlayInviteException.GONE, () -> invites.decline(a, invite));
    }

    // ---------------------------------------------------------------- block / report

    @Test
    void blockBetweenSendingAndAcceptingCancelsAndHidesBothWays()
    {
        long a = member("b-a");
        long b = member("b-b");
        bothHere(topic(), a, b);
        String invite = id(send(a, b, topic()));
        assertEquals(Map.of("blocked", true), invites.block(b, topic(), ref(b, a, topic())));
        assertEquals("CANCELLED", db.queryForObject("select state from play_invite where invite_ref=?", String.class, invite));
        rejected(PlayInviteException.GONE, () -> invites.accept(b, invite));
        assertEquals("ABSENT", inviteState(here(a, topic()), "b-b"));
        assertEquals("ABSENT", inviteState(here(b, topic()), "b-a"));
        assertEquals(1, count("select count(*) from im_block where member_id=? and blocked_member_id=?", b, a));
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(a, b, topic()));
    }

    @Test
    void blockFromChatIsCheckedAgainAtAccept()
    {
        long a = member("bc-a");
        long b = member("bc-b");
        bothHere(topic(), a, b);
        String invite = id(send(a, b, topic()));
        assertEquals(1, ((List<?>) invites.open(b).get("received")).size());
        im.block(a, b);   // 走既有聊天 / 资料页拉黑,邀请行没被动过
        assertEquals("SENT", db.queryForObject("select state from play_invite where invite_ref=?", String.class, invite));
        assertEquals(List.of(), invites.open(b).get("received"), "列表里不再有这条邀请");
        assertEquals(List.of(), here(b, topic()).getInvites(), "在场名单回答里也没有");
        rejected(PlayInviteException.GONE, () -> invites.accept(b, invite));
        assertEquals(0, count("select count(*) from play_team where leader_member_id=?", a));

        // 反方向:被邀请人在聊天里拉黑发起人,同样不再出现
        long c = member("bc-c");
        long d = member("bc-d");
        bothHere(topic(), c, d);
        String other = id(send(c, d, topic()));
        im.block(d, c);
        assertEquals(List.of(), invites.open(d).get("received"));
        assertEquals(List.of(), here(d, topic()).getInvites());
        rejected(PlayInviteException.GONE, () -> invites.accept(d, other));
        // 发起人看到的不变
        assertEquals(1, ((List<?>) invites.open(c).get("sent")).size());
    }

    @Test
    void senderGoneAtAcceptIsInviteGone()
    {
        long a = member("g-a");
        long b = member("g-b");
        long c = member("g-c");
        long d = member("g-d");
        bothHere(topic(), a, b, c, d);
        String disabled = id(send(a, b, topic()));
        String deleting = id(send(c, d, topic()));
        db.update("update ums_member set status=0 where id=?", a);
        db.update("update ums_member set deregister_status='PENDING' where id=?", c);
        rejected(PlayInviteException.GONE, () -> invites.accept(b, disabled));
        rejected(PlayInviteException.GONE, () -> invites.accept(d, deleting));

        long e = member("g-e");
        long f = member("g-f");
        bothHere(topic(), e, f);
        String left = id(send(e, f, topic()));
        presence.leave(e, topic());   // 发起人关掉了游戏
        rejected(PlayInviteException.GONE, () -> invites.accept(f, left));
    }

    @Test
    void reportReachesTheExistingReviewDeskWithMemberAndGame()
    {
        long a = member("rp-a");
        long b = member("rp-b");
        bothHere(topic(), a, b);
        assertEquals(Map.of("reported", true), invites.report(a, topic(), ref(a, b, topic()), "HARASSMENT", "一直骚扰"));
        ArgumentCaptor<CommunityReportSubmitRequest> sent = ArgumentCaptor.forClass(CommunityReportSubmitRequest.class);
        verify(reports).submitReport(eq(a), sent.capture());
        assertEquals("MEMBER", sent.getValue().getTargetType());
        assertEquals(b, sent.getValue().getTargetId());
        assertEquals("HARASSMENT", sent.getValue().getReasonCode());
        assertTrue(sent.getValue().getDescription().contains("TOPIC:" + TOPIC_ID), sent.getValue().getDescription());
        assertTrue(sent.getValue().getDescription().contains("邀请测试主题"));
        assertTrue(sent.getValue().getDescription().endsWith("一直骚扰"));
        rejected(PlayInviteException.BAD_REQUEST, () -> invites.report(a, topic(), ref(a, b, topic()), "NOPE", null));
        rejected(PlayInviteException.BAD_REQUEST, () -> invites.report(a, topic(), ref(a, b, topic()), "SPAM", "字".repeat(201)));
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> invites.report(a, topic(), "pr1.bogus", "SPAM", null));
    }

    // ---------------------------------------------------------------- age

    @Test
    void ageRule_strangersNeedTwoConfirmedAdults_friendsAndTeammatesDoNot_checkedAgainAtAccept()
    {
        long adult = member("age-adult");
        long teen = member("age-teen", "TEEN_LATE");
        long unknown = member("age-unknown", "not-a-band");
        bothHere(topic(), adult, teen, unknown);
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(adult, teen, topic()));
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(teen, adult, topic()));
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(adult, unknown, topic()));
        assertEquals("ABSENT", inviteState(here(adult, topic()), "age-teen"));

        friends(adult, teen);
        bothHere(topic(), adult, teen);
        String invite = id(send(adult, teen, topic()));
        assertEquals("SENT", inviteState(here(adult, topic()), "age-teen"));
        // 发送后取消互关:接受时重查,不再是好友 → 陌生人 + 未成年 → 失效
        db.update("delete from ums_member_follow where member_id=?", teen);
        rejected(PlayInviteException.GONE, () -> invites.accept(teen, invite));

        // 现在的队友不受限
        long mate = member("age-mate", "TEEN_EARLY");
        PlayCrewService.View team = crews.create(adult, UUID.randomUUID());
        crews.join(mate, team.code());
        bothHere(topic(), adult, mate);
        assertEquals("IN_YOUR_TEAM", inviteState(here(adult, topic()), "age-mate"));
    }

    // ---------------------------------------------------------------- event

    @Test
    void eventWithoutATeamIsUnavailable_withATeamTheInviteeJoinsItThroughTheEventService()
    {
        long a = member("ev-a");
        long b = member("ev-b");
        register(a);
        register(b);
        bothHere(event(), a, b);
        assertEquals("UNAVAILABLE", inviteState(here(a, event()), "ev-b"));
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(a, b, event()));

        long team = eventTeam(3, a);
        assertEquals("CAN_INVITE", inviteState(here(a, event()), "ev-b"));
        String invite = id(send(a, b, event()));
        PlayCrewService.View view = invites.accept(b, invite);
        assertEquals(team, view.teamId());
        assertEquals(2, view.count());
        assertEquals(null, view.code());
        assertEquals(1, count("select count(*) from play_team_member where team_id=? and member_id=? and status=1", team, b));
        assertEquals(0, count("select count(*) from play_team where owner_type=91 and leader_member_id in (?,?)", a, b),
                "活动邀请不建免费队");
        assertEquals(2, count("select joined_count from play_team where id=?", team));
        assertEquals("IN_YOUR_TEAM", inviteState(here(a, event()), "ev-b"));
    }

    @Test
    void eventTeamFilledBetweenSendingAndAcceptingIsTeamFull_inviteeWithoutTicketCannotBeInvited()
    {
        long a = member("ef-a");
        long b = member("ef-b");
        long c = member("ef-c");
        register(a);
        register(b);
        register(c);
        long team = eventTeam(2, a);
        bothHere(event(), a, b);
        String invite = id(send(a, b, event()));
        db.update("insert into play_team_member(team_id,member_id,role,status,create_time,update_time)"
                + " values (?,?,0,1,now(),now())", team, c);
        db.update("update play_team set joined_count=2, status=1 where id=?", team);
        rejected(PlayInviteException.TEAM_FULL, () -> invites.accept(b, invite));

        long d = member("ef-d");   // 没票
        here(d, topic());
        rejected(PlayInviteException.PERSON_UNAVAILABLE, () -> send(a, d, event()));
    }

    // ---------------------------------------------------------------- switch

    @Test
    void switchOff_sendAndAcceptRefused_listEmpty_declineCancelBlockReportWork()
    {
        long a = member("off-a");
        long b = member("off-b");
        long c = member("off-c");
        bothHere(topic(), a, b, c);
        String toB = id(send(a, b, topic()));
        String toC = id(send(a, c, topic()));
        String personRef = ref(b, a, topic());
        flag.set("false");
        rejected(PlayInviteException.OFF, () -> send(a, b, topic()));
        rejected(PlayInviteException.OFF, () -> invites.accept(b, toB));
        assertEquals(Map.of("received", List.of(), "sent", List.of()), invites.open(b));
        assertEquals(Map.of("state", "DECLINED"), invites.decline(b, toB));
        assertEquals(Map.of("state", "CANCELLED"), invites.cancel(a, toC));
        assertEquals(Map.of("reported", true), invites.report(b, topic(), personRef, "SPAM", null));
        assertEquals(Map.of("blocked", true), invites.block(b, topic(), personRef));
        assertEquals(0, count("select count(*) from play_team where leader_member_id=?", a));
    }

    // ---------------------------------------------------------------- privacy / cost / retention

    @Test
    void noAnswerContainsAMemberId() throws Exception
    {
        long a = member("p-a");
        long b = member("p-b");
        bothHere(topic(), a, b);
        List<Object> answers = new ArrayList<>();
        Map<String, Object> sent = send(a, b, topic());
        answers.add(sent);
        answers.add(here(b, topic()));
        answers.add(here(a, topic()));
        answers.add(invites.open(a));
        answers.add(invites.open(b));
        answers.add(invites.accept(b, id(sent)));
        answers.add(invites.cancel(a, id(sent)));
        ObjectMapper json = new ObjectMapper();
        for (Object answer : answers)
        {
            String text = json.writeValueAsString(answer);
            assertFalse(text.contains(String.valueOf(a)), text);
            assertFalse(text.contains(String.valueOf(b)), text);
            assertFalse(text.contains("memberId"), text);
        }
        assertTrue(here(b, topic()).getInvites().isEmpty(), "接受之后不再出现在收到的邀请里");
        assertTrue(((List<?>) invites.open(a).get("sent")).isEmpty());
    }

    @Test
    void inviteBodyShape()
    {
        long a = member("shape-a");
        long b = member("shape-b");
        PlayPresenceScope city = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "mist", "310000");
        bothHere(city, a, b);
        send(a, b, city);
        Map<?, ?> got = (Map<?, ?>) here(b, city).getInvites().get(0);
        assertEquals(Set.of("inviteId", "from", "scope", "title", "state", "expiresAt"), got.keySet());
        assertEquals(Map.of("nickname", "shape-a", "avatar", "https://img.invalid/a.png"), got.get("from"));
        assertEquals(Map.of("kind", "CITY_GAME", "id", "mist", "city", "310000"), got.get("scope"));
        assertEquals("迷雾探索", got.get("title"));
        assertEquals("SENT", got.get("state"));
        Map<?, ?> mine = (Map<?, ?>) ((List<?>) invites.open(a).get("sent")).get(0);
        assertEquals(Set.of("inviteId", "to", "scope", "title", "state", "expiresAt"), mine.keySet());
        Map<?, ?> topicInvite;
        long c = member("shape-c");
        bothHere(topic(), a, c);
        send(a, c, topic());
        topicInvite = (Map<?, ?>) here(c, topic()).getInvites().get(0);
        assertEquals("邀请测试主题", topicInvite.get("title"));
        assertEquals(Map.of("kind", "TOPIC", "id", String.valueOf(TOPIC_ID)), topicInvite.get("scope"));
    }

    @Test
    void presenceSpendsExactlyOneExtraStatementForInvitesWhateverTheListSize()
    {
        long viewer = member("cost-viewer");
        here(viewer, topic());
        long first = member("cost-0");
        here(first, topic());
        int small = statements(viewer);
        for (int i = 1; i < 6; i++)
        {
            long other = member("cost-" + i);
            here(other, topic());
            if (i % 2 == 0) send(viewer, other, topic());
            else send(other, viewer, topic());
        }
        int large = statements(viewer);
        assertEquals(small, large, "不按人查");
        Object saved = ReflectionTestUtils.getField(presence, "invites");
        ReflectionTestUtils.setField(presence, "invites", null);
        try
        {
            assertEquals(large - 1, statements(viewer), "邀请只多一条 SQL");
        }
        finally
        {
            ReflectionTestUtils.setField(presence, "invites", saved);
        }
    }

    private int statements(long viewer)
    {
        redis.delete(PlayPresenceRedisStore.PREFIX + "rate:" + viewer);
        int before = sqlCounter.count.get();
        presence.heartbeat(viewer, topic(), null);
        return sqlCounter.count.get() - before;
    }

    @Test
    void oldInvitesAreRemovedLazilyOnWriteAndDeletedWithTheAccount()
    {
        long a = member("old-a");
        long b = member("old-b");
        long old = now.get() - 49 * 3_600_000L;
        for (int i = 0; i < 25; i++)
        {
            db.update("insert into play_invite(invite_ref,request_key,sender_member_id,receiver_member_id,scope_kind,scope_id,"
                    + "title,state,created_ms,expires_ms) values (?,?,?,?,'TOPIC',?,'x','SENT',?,?)",
                    String.format("old%019d", i), String.format("%064d", nextId++), a, b, String.valueOf(TOPIC_ID),
                    old + i, old + i + 600_000L);
        }
        bothHere(topic(), a, b);
        send(a, b, topic());
        assertEquals(5, count("select count(*) from play_invite where created_ms < ?", now.get() - 48 * 3_600_000L),
                "每次写最多删 20 行");
        invites.eraseMember(b);
        assertEquals(0, count("select count(*) from play_invite where sender_member_id=? or receiver_member_id=?", b, b));
    }

    @Test
    void personRefsFromAnotherViewerOrGameDoNotWork()
    {
        long a = member("x-a");
        long b = member("x-b");
        long c = member("x-c");
        bothHere(topic(), a, b, c);
        rejected(PlayInviteException.PERSON_UNAVAILABLE,
                () -> invites.send(c, UUID.randomUUID().toString(), topic(), ref(a, b, topic())));
        PlayPresenceScope other = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "mist", null);
        rejected(PlayInviteException.PERSON_UNAVAILABLE,
                () -> invites.send(a, UUID.randomUUID().toString(), other, ref(a, b, topic())));
        rejected(PlayInviteException.BAD_REQUEST, () -> invites.send(a, "not-a-uuid", topic(), ref(a, b, topic())));
        rejected(PlayInviteException.BAD_REQUEST, () -> invites.accept(b, "../../etc"));
        rejected(PlayInviteException.GONE, () -> invites.accept(b, "AAAAAAAAAAAAAAAAAAAAAA"));
        String invite = id(send(a, b, topic()));
        rejected(PlayInviteException.GONE, () -> invites.accept(c, invite));
        assertNotNull(invites.accept(b, invite));
        verify(reports, org.mockito.Mockito.never()).submitReport(any(), any());
    }
}
