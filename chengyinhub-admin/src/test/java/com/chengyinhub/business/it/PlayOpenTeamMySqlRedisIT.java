package com.chengyinhub.business.it;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import com.chengyinhub.business.domain.PlayPresenceScope;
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
import com.chengyinhub.business.service.support.PlayOpenTeamService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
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

/**
 * 一起玩·公开队伍(docs/api/play-open-teams.md):真 MySQL 8(base schema 快照 + 原样 migration,本 PR 的迁移跑两遍)
 * + 真 Redis(只有「被移出的人从邀请回来」那条要用在场名单)+ 真 @Transactional 代理 + 真 mapper XML。
 * 只有开关读取、头像资料、内容审核与社区举报受理是 mock。连接同 {@link PlayInviteMySqlRedisIT}。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(180)
class PlayOpenTeamMySqlRedisIT
{
    private static final String SUITE = "play_open_team";
    private static final long TOPIC_ID = 891001L;
    private static final long OTHER_TOPIC_ID = 891002L;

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
    private LettuceConnectionFactory redisFactory;
    private StringRedisTemplate redis;
    private DataSourceTransactionManager transactions;
    private final AtomicLong now = new AtomicLong();
    private final AtomicReference<String> flag = new AtomicReference<>("true");
    private PlayPresenceServiceImpl presence;
    private PlayPresenceRefCodec codec;
    private IPlayInviteService invites;
    private PlayCrewService crews;
    private PlayOpenTeamService open;
    private PlayOpenTeamService openTarget;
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
                "migration_20261222_play_crew.sql", "migration_20261222_play_invite.sql",
                // 本 PR 的迁移跑两遍:可重复执行(读回断言每遍都过)
                "migration_20261222_play_open_team.sql", "migration_20261222_play_open_team.sql");
        db.execute("CREATE TABLE audit_task (id BIGINT PRIMARY KEY AUTO_INCREMENT, biz_type VARCHAR(32), biz_id BIGINT,"
                + " status INT) ENGINE=InnoDB");
        assertEquals("team_id", db.queryForObject("select group_concat(column_name) from information_schema.statistics"
                + " where table_schema=database() and table_name='play_crew_open' and index_name='PRIMARY'", String.class));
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
        session = new SqlSessionTemplate(factory.getObject());
        transactions = new DataSourceTransactionManager(dataSource);

        RedisStandaloneConfiguration config = new RedisStandaloneConfiguration("127.0.0.1",
                Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_PORT", "6379")));
        config.setDatabase(Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_DATABASE", "13")));
        redisFactory = new LettuceConnectionFactory(config);
        redisFactory.afterPropertiesSet();
        redis = new StringRedisTemplate(redisFactory);
        assertEquals("PONG", redis.execute((org.springframework.data.redis.core.RedisCallback<String>) c -> c.ping()));
        nextId = 8_100_000_000L + (System.nanoTime() % 1_000_000L) * 1000L;

        db.update("insert into cms_topic(id,name,status,user_status,del_flag) values (?,'公开队伍主题',1,1,0)", TOPIC_ID);
        db.update("insert into cms_topic(id,name,status,user_status,del_flag) values (?,'另一个主题',1,1,0)", OTHER_TOPIC_ID);
    }

    @BeforeEach
    void wire()
    {
        cleanRedis();
        // 每个用例一个干净的列表:上一个用例留下的公开队不影响「最多 20」「顺序」这类断言
        db.update("update play_crew_open set is_open=0");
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
        IImService im = (IImService) transactional(imTarget, false);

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

        PlayInviteServiceImpl inviteTarget = new PlayInviteServiceImpl(session.getMapper(PlayInviteMapper.class),
                session.getMapper(PlayPresenceMapper.class), teamMapper, presence, gate, crews, events, im,
                mock(CommunityTrustService.class), false);
        ReflectionTestUtils.invokeMethod(inviteTarget, "setClock", new MutableClock(now));
        invites = (IPlayInviteService) transactional(inviteTarget, false);
        ReflectionTestUtils.setField(presence, "invites",
                new StaticListableBeanFactory(Map.of("invites", invites)).getBeanProvider(IPlayInviteService.class));

        PlayOpenTeamService openTarget = new PlayOpenTeamService(crews, session.getMapper(PlayCrewMapper.class),
                teamMapper, session.getMapper(PlayPresenceMapper.class), codec, false);
        ReflectionTestUtils.invokeMethod(openTarget, "setClock", new MutableClock(now));
        this.openTarget = openTarget;
        open = (PlayOpenTeamService) transactional(openTarget, true);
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

    private void block(long from, long to)
    {
        db.update("insert into im_block(member_id,blocked_member_id,create_time) values (?,?,now())", from, to);
    }

    private static Map<String, Object> scope(long topic)
    {
        Map<String, Object> scope = new LinkedHashMap<>();
        scope.put("kind", "TOPIC");
        scope.put("id", topic);
        return scope;
    }

    private static Map<String, Object> topic() { return scope(TOPIC_ID); }

    private static Map<String, Object> mist(String city)
    {
        Map<String, Object> scope = new LinkedHashMap<>();
        scope.put("kind", "CITY_GAME");
        scope.put("id", "mist");
        if (city != null) scope.put("city", city);
        return scope;
    }

    /** 公开的免费队:队长建队,其余的人用邀请码进。 */
    private PlayCrewService.View openTeam(long leader, long... others)
    {
        PlayCrewService.View view = open.create(leader, UUID.randomUUID(), topic(), true);
        for (long other : others) crews.join(other, view.code());
        return crews.status(leader, view.teamId());
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> list(long viewer, Map<String, Object> scope)
    {
        return (List<Map<String, Object>>) open.list(viewer, scope).get("teams");
    }

    private List<Map<String, Object>> list(long viewer) { return list(viewer, topic()); }

    /** viewer 在列表里看到的、成员里有这个昵称的那支队的 teamRef;没有 → null。 */
    private String refOf(long viewer, String nickname)
    {
        for (Map<String, Object> team : list(viewer))
        {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> members = (List<Map<String, Object>>) team.get("members");
            if (members.stream().anyMatch(m -> nickname.equals(m.get("nickname")))) return (String) team.get("teamRef");
        }
        return null;
    }

    private static void refused(String errorCode, Runnable call)
    {
        try
        {
            call.run();
            fail("应被拒绝:" + errorCode);
        }
        catch (ServiceException refused)
        {
            assertEquals(errorCode, refused.getDetailMessage(), refused.getMessage());
        }
    }

    private int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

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

    // ---------------------------------------------------------------- open / close

    @Test
    void createWithoutScopeIsUnchanged_openNeedsAScope_leaderOpensAndClosesTwice()
    {
        long a = member("oc-a");
        long b = member("oc-b");
        long c = member("oc-c");
        PlayCrewService.View plain = open.create(a, UUID.randomUUID(), null, null);
        assertFalse(plain.open());
        assertEquals(0, count("select count(*) from play_crew_open where team_id=?", plain.teamId()), "不带 scope 不写新表");
        refused(PlayCrewService.BAD_REQUEST, () -> crews.setOpen(a, plain.teamId(), true));
        refused(PlayCrewService.BAD_REQUEST, () -> open.create(b, UUID.randomUUID(), null, true));
        Map<String, Object> event = new LinkedHashMap<>(Map.of("kind", "EVENT", "id", 1));
        refused(PlayCrewService.BAD_REQUEST, () -> open.create(b, UUID.randomUUID(), event, true));
        refused(PlayCrewService.BAD_REQUEST, () -> open.create(b, UUID.randomUUID(), scope(999_999_999L), true));
        crews.leave(a, plain.teamId());

        PlayCrewService.View team = open.create(a, UUID.randomUUID(), topic(), false);
        assertFalse(team.open());
        assertTrue(list(c).isEmpty(), "建队时没公开");
        assertTrue(crews.setOpen(a, team.teamId(), true).open());
        assertTrue(crews.setOpen(a, team.teamId(), true).open(), "同一个值发两次没关系");
        assertEquals(1, list(c).size());
        crews.join(b, team.code());
        refused(PlayCrewService.NOT_LEADER, () -> crews.setOpen(b, team.teamId(), false));
        assertTrue(crews.status(b, team.teamId()).open(), "队员的视图里也有 open");
        assertFalse(crews.setOpen(a, team.teamId(), false).open());
        assertFalse(crews.setOpen(a, team.teamId(), false).open());
        assertTrue(list(c).isEmpty(), "关上后不在列表里");
        refused(PlayCrewService.GONE, () -> crews.setOpen(c, team.teamId(), true));
    }

    // ---------------------------------------------------------------- list

    @Test
    void listShowsOnlyOpenRunningTeamsOfThisGameWithASeat_friendsFirstThenNewest() throws Exception
    {
        long viewer = member("ls-viewer");
        long friendLeader = member("ls-friend");
        friends(viewer, friendLeader);
        long old = member("ls-old");
        long newer = member("ls-new");
        long full = member("ls-full");
        long[] fullMates = { member("ls-f1"), member("ls-f2"), member("ls-f3") };
        long otherGame = member("ls-other");
        long city = member("ls-city");

        PlayCrewService.View friendTeam = openTeam(friendLeader);
        openTeam(old);
        openTeam(newer);
        PlayCrewService.View fullTeam = openTeam(full, fullMates);
        open.create(otherGame, UUID.randomUUID(), scope(OTHER_TOPIC_ID), true);
        open.create(city, UUID.randomUUID(), mist("310000"), true);

        List<Map<String, Object>> teams = list(viewer);
        List<String> leaders = new ArrayList<>();
        for (Map<String, Object> team : teams)
        {
            assertEquals(Set.of("teamRef", "count", "relation", "members"), team.keySet());
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> members = (List<Map<String, Object>>) team.get("members");
            for (Map<String, Object> m : members) assertEquals(Set.of("nickname", "avatar"), m.keySet());
            leaders.add((String) members.get(0).get("nickname"));
        }
        assertEquals(List.of("ls-friend", "ls-new", "ls-old"), leaders, "好友的队在前,再按新到旧;满员、别的游戏不出现");
        assertEquals("FRIEND", teams.get(0).get("relation"));
        assertEquals("NONE", teams.get(1).get("relation"));
        assertEquals(1, teams.get(0).get("count"));
        assertTrue(((String) teams.get(0).get("teamRef")).startsWith("tr1."));

        assertEquals(1, list(viewer, mist("310000")).size(), "城市玩法按城市分");
        assertTrue(list(viewer, mist("320000")).isEmpty());
        assertTrue(list(viewer, mist(null)).isEmpty());

        // 满员只是不在列表里;有人走了又出现
        crews.leave(fullMates[0], fullTeam.teamId());
        assertEquals(4, list(viewer).size(), "满员的队有人走后重新出现");
        assertTrue(crews.status(full, fullTeam.teamId()).open(), "满员时 open 开关不变");

        // 结束的队(队长退出)与过期的队不出现
        crews.leave(friendLeader, friendTeam.teamId());
        db.update("update play_team set expire_time=now() - interval 1 second where id=?", fullTeam.teamId());
        assertEquals(List.of("ls-new", "ls-old"), list(viewer).stream()
                .map(t -> (String) ((List<Map<String, Object>>) t.get("members")).get(0).get("nickname")).toList());

        // 最多 20 支
        for (int i = 0; i < 22; i++) openTeam(member("ls-many-" + i));
        assertEquals(PlayOpenTeamService.MAX_TEAMS, list(viewer).size());
        assertTrue(list(newer).stream().noneMatch(t -> ((List<?>) t.get("members")).stream()
                .anyMatch(m -> "ls-new".equals(((Map<?, ?>) m).get("nickname")))), "自己的队不出现在自己的列表里");
    }

    // ---------------------------------------------------------------- join

    @Test
    void joinFromTheListGivesTheTeamView_doubleTapIsTheSame_otherTeamIsAlreadyInCrew()
    {
        long leader = member("jn-leader");
        long viewer = member("jn-viewer");
        long busy = member("jn-busy");
        PlayCrewService.View team = openTeam(leader);
        String ref = refOf(viewer, "jn-leader");
        PlayCrewService.View joined = open.joinOpen(viewer, topic(), ref);
        assertEquals(team.teamId(), joined.teamId());
        assertEquals(2, joined.count());
        assertTrue(joined.open());
        assertFalse(joined.leader());
        assertEquals(null, joined.code(), "只有队长看得到邀请码");
        assertEquals(joined, open.joinOpen(viewer, topic(), ref), "连点:同一个视图,还是一个座位");
        assertEquals(2, count("select count(*) from play_team_member where team_id=? and status=1", team.teamId()));
        assertTrue(crews.permits(session.getMapper(PlayTeamMapper.class).selectPlayTeamById(team.teamId()), viewer),
                "进队后能用队伍群聊");

        PlayCrewService.View mine = open.create(busy, UUID.randomUUID(), null, null);
        String another = refOf(busy, "jn-leader");
        refused(PlayCrewService.ALREADY_IN, () -> open.joinOpen(busy, topic(), another));
        crews.leave(busy, mine.teamId());

        // 同一支队、另一个游戏的 scope:认不出
        refused(PlayCrewService.GONE, () -> open.joinOpen(busy, scope(OTHER_TOPIC_ID), another));
        refused(PlayCrewService.BAD_REQUEST, () -> open.joinOpen(busy, topic(), " "));
    }

    @Test
    void twoPeopleTakingTheLastSeatAtTheSameMomentGiveOneJoinAndOneCrewFull() throws Exception
    {
        long leader = member("ls2-leader");
        PlayCrewService.View team = openTeam(leader, member("ls2-a"), member("ls2-b"));
        long x = member("ls2-x");
        long y = member("ls2-y");
        String refX = refOf(x, "ls2-leader");
        String refY = refOf(y, "ls2-leader");
        List<Object> results = race(() -> open.joinOpen(x, topic(), refX), () -> open.joinOpen(y, topic(), refY));
        int joined = 0;
        int full = 0;
        for (Object r : results)
        {
            if (r instanceof PlayCrewService.View) joined++;
            else if (r instanceof ServiceException e && PlayCrewService.FULL.equals(e.getDetailMessage())) full++;
            else fail("意外结果:" + r);
        }
        assertEquals(1, joined);
        assertEquals(1, full);
        assertEquals(4, count("select joined_count from play_team where id=?", team.teamId()));
        assertEquals(4, count("select count(*) from play_team_member where team_id=? and status=1", team.teamId()));
        assertTrue(list(member("ls2-late")).isEmpty(), "满了就不在列表里");
    }

    /** 列表与加入看的范围必须一致:新的满员队把老队挤出「最新 N 支」时,列表里的老队仍要加得进去。 */
    @Test
    void aListedTeamStaysJoinableWhenNewerFullTeamsFillTheCandidateLimit()
    {
        ReflectionTestUtils.invokeMethod(openTarget, "setCandidateLimit", 2);
        try
        {
            long viewer = member("cl-viewer");
            openTeam(member("cl-old"));
            openTeam(member("cl-full-1"), member("cl-a1"), member("cl-a2"), member("cl-a3"));
            openTeam(member("cl-full-2"), member("cl-b1"), member("cl-b2"), member("cl-b3"));
            String ref = refOf(viewer, "cl-old");
            assertTrue(ref != null, "老队在列表里");
            assertEquals(2, open.joinOpen(viewer, topic(), ref).count(), "列表里的队加得进去");
            assertEquals(2, open.joinOpen(viewer, topic(), ref).count(), "连点:自己的队从更宽的集合里认出");
        }
        finally
        {
            ReflectionTestUtils.invokeMethod(openTarget, "setCandidateLimit", PlayOpenTeamService.CANDIDATE_LIMIT);
        }
    }

    // ---------------------------------------------------------------- remove

    @Test
    void removedPersonCannotComeBackByListCodeOrInvite()
    {
        long leader = member("rm-leader");
        long b = member("rm-b");
        long other = member("rm-other");
        PlayCrewService.View team = openTeam(leader);
        String ref = refOf(b, "rm-leader");
        open.joinOpen(b, topic(), ref);
        PlayPresenceScope game = PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, String.valueOf(TOPIC_ID), null);
        String personRef = codec.ref(leader, b, game.listKey(), PlayPresenceRefCodec.window(now.get()));

        crews.join(other, team.code());
        refused(PlayCrewService.NOT_LEADER, () -> open.remove(other, team.teamId(), personRef));
        String leaderRef = codec.ref(leader, leader, game.listKey(), PlayPresenceRefCodec.window(now.get()));
        refused(PlayCrewService.GONE, () -> open.remove(leader, team.teamId(), leaderRef));
        String foreign = codec.ref(other, b, game.listKey(), PlayPresenceRefCodec.window(now.get()));
        refused(PlayCrewService.GONE, () -> open.remove(leader, team.teamId(), foreign));

        assertEquals(Map.of("removed", true), open.remove(leader, team.teamId(), personRef));
        assertEquals(Map.of("removed", true), open.remove(leader, team.teamId(), personRef), "重复移出同样结果");
        assertEquals(2, crews.status(leader, team.teamId()).count());
        assertFalse(crews.permits(session.getMapper(PlayTeamMapper.class).selectPlayTeamById(team.teamId()), b),
                "被移出后马上用不了群聊");

        assertTrue(list(b).isEmpty(), "列表里不再给他看这支队");
        assertFalse(list(member("rm-someone")).isEmpty(), "别人照样看得到");
        refused(PlayCrewService.GONE, () -> open.joinOpen(b, topic(), ref));
        refused(PlayCrewService.GONE, () -> crews.join(b, team.code()));

        // 邀请:队长从在场名单邀请他,他接受 → INVITE_GONE
        redis.delete(PlayPresenceRedisStore.PREFIX + "rate:" + leader);
        presence.heartbeat(leader, game, true);
        redis.delete(PlayPresenceRedisStore.PREFIX + "rate:" + b);
        presence.heartbeat(b, game, true);
        Map<String, Object> sent = invites.send(leader, UUID.randomUUID().toString(), game,
                codec.ref(leader, b, game.listKey(), PlayPresenceRefCodec.window(now.get())));
        try
        {
            invites.accept(b, (String) sent.get("inviteId"));
            fail("被移出的人不能从邀请回来");
        }
        catch (PlayInviteException refused)
        {
            assertEquals("INVITE_GONE", refused.getErrorCode());
        }
        assertEquals(3, count("select status from play_team_member where team_id=? and member_id=?", team.teamId(), b));
    }

    // ---------------------------------------------------------------- teamRef

    @Test
    void expiredForeignClosedAndEndedTeamRefsAllGiveCrewGone()
    {
        long leader = member("tr-leader");
        long viewer = member("tr-viewer");
        long stranger = member("tr-stranger");
        PlayCrewService.View team = openTeam(leader);
        String ref = refOf(viewer, "tr-leader");

        refused(PlayCrewService.GONE, () -> open.joinOpen(stranger, topic(), ref));
        refused(PlayCrewService.GONE, () -> open.joinOpen(viewer, topic(), "tr1.AAAAAAAAAAAAAAAAAAAAAA"));
        refused(PlayCrewService.GONE, () -> open.joinOpen(viewer, topic(), "not-a-ref"));

        now.addAndGet(PlayPresenceRefCodec.WINDOW_MS);
        assertNotEquals(ref, refOf(viewer, "tr-leader"), "换窗口后 teamRef 变");
        now.addAndGet(PlayPresenceRefCodec.WINDOW_MS);
        refused(PlayCrewService.GONE, () -> open.joinOpen(viewer, topic(), ref));
        now.addAndGet(-2 * PlayPresenceRefCodec.WINDOW_MS);

        crews.setOpen(leader, team.teamId(), false);
        refused(PlayCrewService.GONE, () -> open.joinOpen(viewer, topic(), ref));
        crews.setOpen(leader, team.teamId(), true);
        crews.leave(leader, team.teamId());
        refused(PlayCrewService.GONE, () -> open.joinOpen(viewer, topic(), ref));
        assertEquals(1, count("select count(*) from play_team_member where team_id=?", team.teamId()), "没人进去");
    }

    // ---------------------------------------------------------------- who sees what

    @Test
    void aBlockWithAnyMemberInEitherDirectionHidesTheTeamAndStopsTheJoin()
    {
        long leader = member("bl-leader");
        long mate = member("bl-mate");
        long viewer = member("bl-viewer");
        long other = member("bl-other");
        openTeam(leader, mate);
        String ref = refOf(viewer, "bl-leader");
        String otherRef = refOf(other, "bl-leader");
        block(mate, viewer);
        assertTrue(list(viewer).isEmpty(), "队员拉黑了我");
        refused(PlayCrewService.GONE, () -> open.joinOpen(viewer, topic(), ref));
        block(other, mate);
        assertTrue(list(other).isEmpty(), "我拉黑了队员");
        refused(PlayCrewService.GONE, () -> open.joinOpen(other, topic(), otherRef));
        assertEquals(1, list(member("bl-free")).size(), "与拉黑无关的人照样看得到");
    }

    @Test
    void ageRule_minorsSeeOnlyTeamsWithAFriend_teamsWithAMinorOnlyTheirFriends_checkedAgainAtJoin()
    {
        long minor = member("ag-minor", "TEEN_LATE");
        long adultLeader = member("ag-adult");
        long friendLeader = member("ag-friend");
        friends(minor, friendLeader);
        openTeam(adultLeader);
        PlayCrewService.View withFriend = openTeam(friendLeader, member("ag-stranger"));
        List<Map<String, Object>> seen = list(minor);
        assertEquals(1, seen.size(), "未成年只看到有好友的队");
        assertEquals(2, seen.get(0).get("count"));
        assertEquals(List.of(Map.of("nickname", "ag-friend", "avatar", "https://img.invalid/a.png")),
                seen.get(0).get("members"), "陌生成年人计数、不露名字");

        // 有未成年人的队只给他的好友看
        long adult = member("ag-viewer");
        assertEquals(2, list(adult).size());
        String ref = refOf(adult, "ag-friend");
        open.joinOpen(minor, topic(), refOf(minor, "ag-friend"));
        assertEquals(1, list(adult).size(), "有未成年人加入后,对陌生成年人不再出现");
        refused(PlayCrewService.GONE, () -> open.joinOpen(adult, topic(), ref));
        long minorsFriend = member("ag-minors-friend");
        friends(minor, minorsFriend);
        assertEquals(2, list(minorsFriend).size(), "未成年人的好友看得到");
        assertEquals(3, crews.status(friendLeader, withFriend.teamId()).count());
    }

    // ---------------------------------------------------------------- switch / ids / deletion

    @Test
    void switchOffGivesCrewOff_butClosingAndRemovingStillWork()
    {
        long leader = member("sw-leader");
        long b = member("sw-b");
        PlayCrewService.View team = openTeam(leader);
        String ref = refOf(b, "sw-leader");
        open.joinOpen(b, topic(), ref);
        flag.set("false");
        refused(PlayCrewService.OFF, () -> list(member("sw-c")));
        refused(PlayCrewService.OFF, () -> open.joinOpen(member("sw-d"), topic(), ref));
        refused(PlayCrewService.OFF, () -> open.create(member("sw-e"), UUID.randomUUID(), topic(), true));
        refused(PlayCrewService.OFF, () -> crews.setOpen(leader, team.teamId(), true));
        assertFalse(crews.setOpen(leader, team.teamId(), false).open(), "关着也能关上公开");
        PlayPresenceScope game = PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, String.valueOf(TOPIC_ID), null);
        assertEquals(Map.of("removed", true), open.remove(leader, team.teamId(),
                codec.ref(leader, b, game.listKey(), PlayPresenceRefCodec.window(now.get()))), "关着也能移出");
    }

    @Test
    void noAnswerContainsATeamIdOrAMemberId() throws Exception
    {
        long leader = member("id-leader");
        long mate = member("id-mate");
        long viewer = member("id-viewer");
        friends(viewer, mate);
        PlayCrewService.View team = openTeam(leader, mate);
        ObjectMapper json = new ObjectMapper();
        String listJson = json.writeValueAsString(open.list(viewer, topic()));
        // 列表里唯一的数字是 count;没有一个字符串等于任何 id,也不含成员 id
        List<Long> numbers = new ArrayList<>();
        List<String> strings = new ArrayList<>();
        walk(json.readTree(listJson), null, numbers, strings);
        assertTrue(numbers.isEmpty(), "count 以外出现了数字:" + listJson);
        for (long id : new long[] { team.teamId(), team.conversationId(), leader, mate, viewer })
        {
            assertFalse(strings.contains(String.valueOf(id)), "列表里出现了 id " + id + ":" + listJson);
        }
        for (long id : new long[] { leader, mate, viewer })
        {
            assertFalse(listJson.contains(String.valueOf(id)), "列表里出现了成员 id " + id + ":" + listJson);
        }
        PlayCrewService.View joined = open.joinOpen(viewer, topic(), refOf(viewer, "id-leader"));
        String viewJson = json.writeValueAsString(joined);
        for (long id : new long[] { leader, mate, viewer })
        {
            assertFalse(viewJson.contains(String.valueOf(id)), "队伍视图里出现了成员 id " + id);
        }
        assertTrue(viewJson.contains("\"open\":true"), viewJson);
    }

    private static void walk(com.fasterxml.jackson.databind.JsonNode node, String key, List<Long> numbers,
            List<String> strings)
    {
        if (node.isNumber() && !"count".equals(key)) numbers.add(node.asLong());
        else if (node.isTextual()) strings.add(node.asText());
        else if (node.isObject()) node.fields().forEachRemaining(e -> walk(e.getValue(), e.getKey(), numbers, strings));
        else if (node.isArray()) node.forEach(n -> walk(n, key, numbers, strings));
    }

    @Test
    void accountDeletionRemovesTheOpenRowOfTheLeader_andADeletedMemberIsCountedButNotNamed()
    {
        long leader = member("dl-leader");
        long mate = member("dl-mate");
        long otherLeader = member("dl-other");
        long viewer = member("dl-viewer");
        PlayCrewService.View team = openTeam(leader, mate);
        PlayCrewService.View other = openTeam(otherLeader);

        db.update("update ums_member set deregister_status='DEREGISTERED' where id=?", mate);
        Map<String, Object> shown = list(viewer).stream().filter(t -> ((List<?>) t.get("members")).size() == 1
                && "dl-leader".equals(((Map<?, ?>) ((List<?>) t.get("members")).get(0)).get("nickname")))
                .findFirst().orElseThrow();
        assertEquals(2, shown.get("count"), "注销的人还占座、计数,但不露名字");

        // AccountDeregistrationServiceImpl.executeOne 调的就是这个
        db.update("update ums_member set deregister_status='DEREGISTERED', status=0 where id=?", leader);
        crews.eraseMember(leader);
        assertEquals(0, count("select count(*) from play_crew_open where team_id=?", team.teamId()));
        assertEquals(1, count("select count(*) from play_crew_open where team_id=?", other.teamId()), "别人的不动");
        assertEquals(1, list(viewer).size());
    }
}
