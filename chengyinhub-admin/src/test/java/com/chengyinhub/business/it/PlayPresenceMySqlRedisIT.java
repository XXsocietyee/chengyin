package com.chengyinhub.business.it;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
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
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.domain.vo.PlayPresenceView;
import com.chengyinhub.business.mapper.PlayPresenceMapper;
import com.chengyinhub.business.service.IPlayPresenceService.PlayPresenceException;
import com.chengyinhub.business.service.impl.PlayPresenceRedisStore;
import com.chengyinhub.business.service.impl.PlayPresenceRefCodec;
import com.chengyinhub.business.service.impl.PlayPresenceServiceImpl;
import com.chengyinhub.business.service.impl.PlayTogetherFeatureGate;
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
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceClientConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * 一起玩·在场名单:真 MySQL(仓库 base schema 快照 + 原样 migration,含本 PR 的迁移跑两遍)+ 真 Redis(Lua 原样执行)。
 * 每条规则一个用例。SQL 条数由 MyBatis 拦截器数,Redis 调用由模板包装数 —— 证明「不按人查」。
 *
 * <p>连接:MySQL 走 {@link MybatisItDatabase}(一类一库,跑完删库);Redis 走 127.0.0.1,
 * 端口 / 库号可用 CHENGYIN_PRESENCE_REDIS_IT_PORT / CHENGYIN_PRESENCE_REDIS_IT_DATABASE 覆盖(默认 6379 / 11),
 * 只删本类写的 {@code play:presence:v1:*} key。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(120)
class PlayPresenceMySqlRedisIT
{
    private static final String SUITE = "play_presence";
    private static final long TOPIC_ID = 880001L;
    private static final long CLOSED_TOPIC_ID = 880002L;
    private static final long EVENT_ID = 880101L;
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

    static final class CountingTemplate extends StringRedisTemplate
    {
        final AtomicInteger scripts = new AtomicInteger();

        CountingTemplate(LettuceConnectionFactory factory)
        {
            super(factory);
        }

        @Override
        public <T> T execute(RedisScript<T> script, List<String> keys, Object... args)
        {
            scripts.incrementAndGet();
            return super.execute(script, keys, args);
        }
    }

    static final class MutableClock extends Clock
    {
        final AtomicLong millis;

        MutableClock(AtomicLong millis)
        {
            this.millis = millis;
        }

        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(instant(), zone); }
        @Override public Instant instant() { return Instant.ofEpochMilli(millis.get()); }
        @Override public long millis() { return millis.get(); }
    }

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private PlayPresenceMapper mapper;
    private final StatementCounter sqlCounter = new StatementCounter();
    private LettuceConnectionFactory redisFactory;
    private CountingTemplate redis;
    private final AtomicLong now = new AtomicLong();
    private final AtomicReference<String> flag = new AtomicReference<>("true");
    private PlayPresenceRedisStore store;
    private PlayPresenceServiceImpl service;
    private PlayPresenceRefCodec codec;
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
        P0AcceptanceSchema.baseTables(db, "ums_member", "im_block", "ums_member_follow", "club", "club_member",
                "cms_topic", "cms_activity", "cms_registration", "sys_config");
        // 本 PR 的迁移跑两遍:可重复执行
        P0AcceptanceSchema.migrations(dataSource, "migration_20260820_play_team_core.sql",
                "migration_20261217_member_hero_bg.sql", "migration_20261222_member_age_band.sql",
                // game_session + cms_topic.game_module_config_json:队伍「结束」判据与过期任务一致
                "migration_20260823_game_session_runtime.sql",
                "migration_20261222_play_presence_choice.sql", "migration_20261222_play_presence_choice.sql");
        assertEquals("false", db.queryForObject(
                "select config_value from sys_config where config_key='feature.flag.playTogether'", String.class));
        assertEquals(1, db.queryForObject(
                "select count(*) from sys_config where config_key='feature.flag.playTogether'", Integer.class));

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/PlayPresenceMapper.xml"));
        factory.setPlugins(sqlCounter);
        mapper = new SqlSessionTemplate(factory.getObject()).getMapper(PlayPresenceMapper.class);

        RedisStandaloneConfiguration config = new RedisStandaloneConfiguration("127.0.0.1",
                Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_PORT", "6379")));
        config.setDatabase(Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_DATABASE", "11")));
        redisFactory = new LettuceConnectionFactory(config);
        redisFactory.afterPropertiesSet();
        redis = new CountingTemplate(redisFactory);
        assertEquals("PONG", redis.execute((org.springframework.data.redis.core.RedisCallback<String>) c -> c.ping()));
        nextId = 7_000_000_000L + (System.nanoTime() % 1_000_000L) * 1000L;

        db.update("insert into cms_topic(id,status,user_status,del_flag) values (?,1,1,0)", TOPIC_ID);
        db.update("insert into cms_topic(id,status,user_status,del_flag) values (?,1,0,0)", CLOSED_TOPIC_ID);
        db.update("insert into cms_activity(id,name,status,publish_status,del_flag,start_date,end_date)"
                + " values (?,'在场名单活动',1,1,0,now() - interval 1 day,now() + interval 1 day)", EVENT_ID);
    }

    @BeforeEach
    void freshService()
    {
        cleanRedis();
        now.set(System.currentTimeMillis());
        flag.set("true");
        store = new PlayPresenceRedisStore();
        ReflectionTestUtils.setField(store, "redis", redis);
        ReflectionTestUtils.setField(store, "clock", (java.util.function.LongSupplier) now::get);
        service = newService(store);
    }

    private PlayPresenceServiceImpl newService(PlayPresenceRedisStore withStore)
    {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(PlayTogetherFeatureGate.CONFIG_KEY)).thenAnswer(inv -> flag.get());
        PlayTogetherFeatureGate gate = new PlayTogetherFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        codec = new PlayPresenceRefCodec("integration-test-secret-not-real");
        PlayPresenceServiceImpl impl = new PlayPresenceServiceImpl();
        ReflectionTestUtils.setField(impl, "mapper", mapper);
        ReflectionTestUtils.setField(impl, "store", withStore);
        ReflectionTestUtils.setField(impl, "refCodec", codec);
        ReflectionTestUtils.setField(impl, "featureGate", gate);
        ReflectionTestUtils.setField(impl, "teenAccessEnabled", false);
        ReflectionTestUtils.setField(impl, "clock", new MutableClock(now));
        return impl;
    }

    @AfterAll
    void tearDown()
    {
        cleanRedis();
        if (redisFactory != null)
        {
            redisFactory.destroy();
        }
        if (db != null)
        {
            P0AcceptanceSchema.drop(db, SUITE);
        }
    }

    private void cleanRedis()
    {
        if (redis == null)
        {
            return;
        }
        Set<String> keys = redis.keys(PlayPresenceRedisStore.PREFIX + "*");
        if (keys != null && !keys.isEmpty())
        {
            redis.delete(keys);
        }
    }

    // ---------------------------------------------------------------- fixtures

    private long member(String nickname)
    {
        return member(nickname, "ADULT");
    }

    private long member(String nickname, String band)
    {
        long id = nextId++;
        db.update("insert into ums_member(id,user_type,role,nickname,avatar,status,del_flag,deregister_status,age_band,create_time)"
                + " values (?,1,'player',?,?,1,0,'NORMAL',?,now())", id, nickname, "https://img.invalid/a.png", band);
        return id;
    }

    private void follow(long a, long b)
    {
        db.update("insert into ums_member_follow(member_id,follow_member_id,create_time) values (?,?,now())", a, b);
    }

    private void friends(long a, long b)
    {
        follow(a, b);
        follow(b, a);
    }

    private long club(long... members)
    {
        long owner = members[0];
        db.update("insert into club(member_id,name,del_flag) values (?,'IT 俱乐部',0)", owner);
        long clubId = db.queryForObject("select max(id) from club", Long.class);
        for (long m : members)
        {
            db.update("insert into club_member(club_id,member_id,status,del_flag) values (?,?,1,0)", clubId, m);
        }
        return clubId;
    }

    private long team(int status, long... members)
    {
        db.update("insert into play_team(owner_type,owner_id,leader_member_id,status,create_time,update_time)"
                + " values (1,?,?,?,now(),now())", TOPIC_ID, members[0], status);
        long teamId = db.queryForObject("select max(id) from play_team", Long.class);
        for (long m : members)
        {
            db.update("insert into play_team_member(team_id,member_id,role,status,create_time,update_time)"
                    + " values (?,?,0,1,now(),now())", teamId, m);
        }
        return teamId;
    }

    /** 带 expire_time 的队伍;时间用服务同一只时钟算。 */
    private long teamExpiringAt(int status, long expireAtMillis, long... members)
    {
        long teamId = team(status, members);
        db.update("update play_team set expire_time=? where id=?", new java.sql.Timestamp(expireAtMillis), teamId);
        return teamId;
    }

    private void register(long memberId)
    {
        db.update("insert into cms_registration(registration_no,owner_type,owner_id,ticket_id,ticket_price,member_id,"
                + "original_amount,total_amount,payable_amount,payment_status,registration_status,pay_expire_time,create_time)"
                + " values (?,2,?,1,1,?,1,1,1,2,2,now(),now())", "PP" + memberId, EVENT_ID, memberId);
    }

    private static PlayPresenceScope topic()
    {
        return PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, String.valueOf(TOPIC_ID), null);
    }

    private PlayPresenceView call(long memberId, PlayPresenceScope scope, Boolean visible)
    {
        redis.delete(PlayPresenceRedisStore.PREFIX + "rate:" + memberId);
        return service.heartbeat(memberId, scope, visible);
    }

    private static List<String> names(PlayPresenceView view)
    {
        return view.getPeople().stream().map(PlayPresenceView.Person::getNickname).collect(Collectors.toList());
    }

    // ---------------------------------------------------------------- rules

    @Test
    void rule1_notVisibleUntilYes_answerPerGameNotCity_noRemovesImmediately()
    {
        long viewer = member("r1-viewer");
        long other = member("r1-other");
        PlayPresenceScope sh = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "mist", "310000");
        PlayPresenceScope bj = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "mist", "110000");

        PlayPresenceView first = call(other, sh, null);
        assertFalse(first.isAsked());
        assertFalse(first.isVisible());
        assertEquals(List.of(), names(call(viewer, sh, true)), "没问过的人不出现");

        PlayPresenceView yes = call(other, sh, true);
        assertTrue(yes.isAsked());
        assertTrue(yes.isVisible());
        assertEquals(List.of("r1-other"), names(call(viewer, sh, null)));

        // 回答按游戏记,不分城市:到北京那份名单,也已经回答过
        PlayPresenceView elsewhere = call(other, bj, null);
        assertTrue(elsewhere.isAsked());
        assertTrue(elsewhere.isVisible());
        assertEquals(1, db.queryForObject("select count(*) from play_presence_choice where member_id=?", Integer.class, other));
        assertEquals(List.of(), names(call(viewer, PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "monopoly", "310000"), null)),
                "别的游戏要另外问");

        // 改成不让看:下一次别人的回答里立刻没有
        call(other, sh, false);
        assertEquals(List.of(), names(call(viewer, sh, null)));
        assertEquals(0, db.queryForObject("select visible from play_presence_choice where member_id=?", Integer.class, other));
    }

    @Test
    void rule2_viewerWhoSaidNoStillSees_teammatesAlwaysSeeEachOther()
    {
        long a = member("r2-a");
        long mate = member("r2-mate");
        long stranger = member("r2-stranger");
        long exMate = member("r2-ex-mate");
        team(2, a, mate);
        team(4, a, exMate); // 已解散
        call(stranger, topic(), true);
        call(mate, topic(), false);
        call(exMate, topic(), false);

        PlayPresenceView seen = call(a, topic(), false);
        assertFalse(seen.isVisible());
        assertEquals(List.of("r2-mate", "r2-stranger"), names(seen), "说了不让看的人照样看得到名单;队友互相看得到");
        assertEquals("TEAM", seen.getPeople().get(0).getRelation());
        assertEquals(List.of("r2-a", "r2-stranger"), names(call(mate, topic(), null)), "队友那边也看得到 a(a 说了不让看)");
        assertEquals(List.of(), names(call(stranger, topic(), null)), "陌生人看不到说了不让看的人(队友关系只在队友之间)");
    }

    @Test
    void rule2_teamPastExpireTimeNoLongerCountsEvenBeforeTheExpireJobRuns()
    {
        long viewer = member("r2x-viewer");
        long expiredMate = member("r2x-expired-mate");
        long liveMate = member("r2x-live-mate");
        // 主题队伍(没有活动、没有游戏):一秒前过了 expire_time、PlayTeamExpireTask 还没跑(status 仍是 0)
        teamExpiringAt(0, now.get() - 1_000, viewer, expiredMate);
        teamExpiringAt(0, now.get() + 3_600_000, viewer, liveMate);
        call(expiredMate, topic(), false);
        call(liveMate, topic(), false);

        PlayPresenceView view = call(viewer, topic(), null);
        assertEquals(List.of("r2x-live-mate"), names(view), "过期队伍的队友说了不让看,就不能再看到");
        assertEquals("TEAM", view.getPeople().get(0).getRelation());
        assertEquals(1, view.getCount());
        assertFalse(names(call(expiredMate, topic(), null)).contains("r2x-viewer"), "反方向同样不算队友");
    }

    /** 活动队伍:expire_time = 活动开始时间;有游戏的活动队伍活到 end_date(与 PlayTeamMapper.selectExpiredTeamIds 一致)。 */
    private long eventTeam(boolean withGameSession, String topicConfigJson, Long startAt, Long endAt, long... members)
    {
        long topicId = nextId++;
        long activityId = nextId++;
        db.update("insert into cms_topic(id,status,user_status,del_flag,game_module_config_json) values (?,1,1,0,?)",
                topicId, topicConfigJson);
        db.update("insert into cms_activity(id,topic_id,name,status,publish_status,del_flag,start_date,end_date)"
                + " values (?,?,'队伍判据',1,1,0,?,?)", activityId, topicId,
                startAt == null ? null : new java.sql.Timestamp(startAt), endAt == null ? null : new java.sql.Timestamp(endAt));
        if (withGameSession)
        {
            db.update("insert into game_session(activity_id,topic_id,club_id,module_config_snapshot_json,status,prepared_by,"
                    + "create_time,update_time) values (?,?,1,'{}','RUNNING',?,now(),now())", activityId, topicId, members[0]);
        }
        db.update("insert into play_team(owner_type,owner_id,leader_member_id,status,expire_time,create_time,update_time)"
                + " values (2,?,?,0,?,now(),now())", activityId, members[0], new java.sql.Timestamp(startAt));
        long teamId = db.queryForObject("select max(id) from play_team", Long.class);
        for (long m : members)
        {
            db.update("insert into play_team_member(team_id,member_id,role,status,create_time,update_time)"
                    + " values (?,?,0,1,now(),now())", teamId, m);
        }
        return teamId;
    }

    /** 观看者能否把 mate(说了不让看)当队友看到。 */
    private boolean seesAsTeammate(long viewer, long mate)
    {
        call(mate, topic(), false);
        PlayPresenceView view = call(viewer, topic(), null);
        return view.getPeople().stream().anyMatch(p -> "TEAM".equals(p.getRelation()));
    }

    @Test
    void rule2_eventTeamEndsLikeTheExpireJob_notAtTheStartTime()
    {
        long t = now.get();
        // 1. 有游戏的活动,10 分钟前开始、2 小时后结束,expire_time(=开始时间)已过 → 仍是队友
        long v1 = member("r2e-v1");
        long m1 = member("r2e-m1");
        eventTeam(true, null, t - 600_000, t + 7_200_000, v1, m1);
        assertTrue(seesAsTeammate(v1, m1), "游戏进行中队友必须仍然互相可见");

        // 2. 同样的活动已过 end_date,过期任务没跑 → 不再是队友
        long v2 = member("r2e-v2");
        long m2 = member("r2e-m2");
        eventTeam(true, null, t - 7_200_000, t - 60_000, v2, m2);
        assertFalse(seesAsTeammate(v2, m2), "活动结束后不再是队友");

        // 3. 没有游戏的活动,expire_time 已过,过期任务没跑 → 不再是队友
        long v3 = member("r2e-v3");
        long m3 = member("r2e-m3");
        eventTeam(false, null, t - 600_000, t + 7_200_000, v3, m3);
        assertFalse(seesAsTeammate(v3, m3), "没有游戏的活动开始即结束队伍");

        // 4. end_date 为空、活动有游戏(主题配置了游戏模组,无 game_session 行)→ 仍是队友
        long v4 = member("r2e-v4");
        long m4 = member("r2e-m4");
        eventTeam(false, "{\"module\":\"it\"}", t - 600_000, null, v4, m4);
        assertTrue(seesAsTeammate(v4, m4), "end_date 为空 = 不按日期结束");

        // 5. 同一活动有多条 game_session(本测试库去掉唯一键模拟):队友只算一次
        if (db.queryForObject("select count(*) from information_schema.statistics where table_schema=database()"
                + " and table_name='game_session' and index_name='uk_game_session_activity'", Integer.class) > 0)
        {
            db.execute("alter table game_session drop index uk_game_session_activity");
        }
        long v5 = member("r2e-v5");
        long m5 = member("r2e-m5");
        long team5 = eventTeam(true, null, t - 600_000, t + 7_200_000, v5, m5);
        long activity5 = db.queryForObject("select owner_id from play_team where id=?", Long.class, team5);
        db.update("insert into game_session(activity_id,topic_id,club_id,module_config_snapshot_json,status,prepared_by,"
                + "create_time,update_time) select activity_id,topic_id,club_id,'{}','RUNNING',prepared_by,now(),now()"
                + " from game_session where activity_id=?", activity5);
        assertEquals(2, db.queryForObject("select count(*) from game_session where activity_id=?", Integer.class, activity5));
        assertTrue(seesAsTeammate(v5, m5));
        assertEquals(1, call(v5, topic(), null).getPeople().stream().filter(p -> "TEAM".equals(p.getRelation())).count());
    }

    @Test
    void rule3_answerCarriesNoIdsLocationsOrTimes() throws Exception
    {
        long viewer = member("r3-viewer");
        List<Long> others = new ArrayList<>();
        for (int i = 0; i < 3; i++)
        {
            long id = member("r3-p" + i);
            others.add(id);
            call(id, topic(), true);
        }
        long hidden = member("r3-hidden");
        call(hidden, topic(), false);
        PlayPresenceView view = call(viewer, topic(), true);
        assertEquals(3, view.getCount(), "count 只数看得到的人,不暴露说了不让看的人");
        String json = new ObjectMapper().writeValueAsString(view);
        for (long id : others)
        {
            assertFalse(json.contains(String.valueOf(id)));
        }
        assertFalse(json.contains(String.valueOf(viewer)));
        assertFalse(json.contains(String.valueOf(hidden)));
        @SuppressWarnings("unchecked")
        Map<String, Object> top = new ObjectMapper().readValue(json, Map.class);
        assertEquals(Set.of("asked", "visible", "nextInSeconds", "count", "people", "invites"), top.keySet());
        assertEquals(List.of(), top.get("invites"));
        for (Object person : (List<?>) top.get("people"))
        {
            assertEquals(Set.of("personRef", "nickname", "avatar", "relation", "invite"), ((Map<?, ?>) person).keySet());
            assertEquals("UNAVAILABLE", ((Map<?, ?>) person).get("invite"));
        }
    }

    @Test
    void rule4_atMostTwentyInGroupOrderStableBetweenCalls()
    {
        long viewer = member("r4-viewer");
        long mate = member("r4-mate");
        long friend = member("r4-friend");
        long clubMate = member("r4-club");
        team(1, viewer, mate);
        friends(viewer, friend);
        club(viewer, clubMate);
        follow(viewer, member("r4-one-way")); // 单向关注不算好友
        for (long id : List.of(mate, friend, clubMate))
        {
            call(id, topic(), true);
        }
        for (int i = 0; i < 24; i++)
        {
            call(member("r4-other" + i), topic(), true);
        }
        PlayPresenceView first = call(viewer, topic(), null);
        assertEquals(27, first.getCount());
        assertEquals(20, first.getPeople().size());
        assertEquals(List.of("TEAM", "FRIEND", "CLUB"), first.getPeople().subList(0, 3).stream()
                .map(PlayPresenceView.Person::getRelation).collect(Collectors.toList()));
        assertTrue(first.getPeople().subList(3, 20).stream().allMatch(p -> "NONE".equals(p.getRelation())));
        now.addAndGet(5_000);
        assertEquals(names(first), names(call(viewer, topic(), null)), "两次调用之间顺序不变");
    }

    @Test
    void rule5_blockedDisabledDeletedOrBeingDeletedNeverListed()
    {
        long viewer = member("r5-viewer");
        long blockedByViewer = member("r5-blocked-by-viewer");
        long blockedViewer = member("r5-blocked-viewer");
        long disabled = member("r5-disabled");
        long deleted = member("r5-deleted");
        long leaving = member("r5-leaving");
        long fine = member("r5-fine");
        for (long id : List.of(blockedByViewer, blockedViewer, disabled, deleted, leaving, fine))
        {
            call(id, topic(), true);
        }
        team(2, viewer, blockedByViewer, disabled); // 队友也不例外
        db.update("insert into im_block(member_id,blocked_member_id,create_time) values (?,?,now())", viewer, blockedByViewer);
        db.update("insert into im_block(member_id,blocked_member_id,create_time) values (?,?,now())", blockedViewer, viewer);
        db.update("update ums_member set status=2 where id=?", disabled);
        db.update("update ums_member set del_flag=2 where id=?", deleted);
        db.update("update ums_member set deregister_status='PENDING' where id=?", leaving);
        PlayPresenceView view = call(viewer, topic(), null);
        assertEquals(List.of("r5-fine"), names(view));
        assertEquals(1, view.getCount());
        assertFalse(names(call(blockedViewer, topic(), null)).contains("r5-viewer"), "拉黑双向生效");
    }

    @Test
    void rule6_eventOnlyForValidRegistrationsOthers404()
    {
        PlayPresenceScope event = PlayPresenceScope.of(PlayPresenceScope.Kind.EVENT, String.valueOf(EVENT_ID), null);
        long viewer = member("r6-viewer");
        long registered = member("r6-registered");
        long unpaid = member("r6-unpaid");
        long otherDay = member("r6-other-day");
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> call(viewer, event, null)).getCode());
        register(viewer);
        register(registered);
        call(registered, event, true);
        db.update("insert into cms_registration(registration_no,owner_type,owner_id,ticket_id,ticket_price,member_id,"
                + "original_amount,total_amount,payable_amount,payment_status,registration_status,pay_expire_time,create_time)"
                + " values (?,2,?,1,1,?,1,1,1,0,1,now(),now())", "PPU" + unpaid, EVENT_ID, unpaid);
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> call(unpaid, event, true)).getCode());
        register(otherDay);
        String tomorrow = java.time.LocalDate.now(Clock.fixed(Instant.ofEpochMilli(now.get()), EVENT_ZONE)).plusDays(1).toString();
        db.update("update cms_registration set participate_date=? where member_id=?", tomorrow, otherDay);
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> call(otherDay, event, true)).getCode(),
                "报名的不是今天");
        assertEquals(List.of("r6-registered"), names(call(viewer, event, null)));
        // 注册后被取消:下一次就不在名单里了
        db.update("update cms_registration set registration_status=3 where member_id=?", registered);
        assertEquals(List.of(), names(call(viewer, event, null)));
        assertEquals(0, db.queryForObject("select count(*) from play_presence_choice where member_id=?", Integer.class, unpaid),
                "404 时不存回答");
    }

    @Test
    void rule7_minorsGetNoStrangersAndAreNotShownToStrangers()
    {
        long adult = member("r7-adult");
        long minor = member("r7-minor", "TEEN_LATE");
        long minorFriend = member("r7-minor-friend", "TEEN_EARLY");
        long adultFriendOfMinor = member("r7-adult-friend");
        long unreadable = member("r7-unreadable", "SOMETHING_ELSE");
        friends(adult, minorFriend);
        friends(minor, adultFriendOfMinor);
        for (long id : List.of(minor, minorFriend, adultFriendOfMinor, unreadable))
        {
            call(id, topic(), true);
        }
        assertEquals(List.of("r7-minor-friend", "r7-adult-friend"), names(call(adult, topic(), null)),
                "成年人看得到未成年好友,看不到未成年陌生人和读不出年龄的人");
        assertEquals(List.of("r7-adult-friend"), names(call(minor, topic(), null)), "未成年人的名单里没有陌生人");
        assertEquals(List.of(), names(call(unreadable, topic(), null)), "读不出年龄 = 不是成年");
    }

    @Test
    void rule8_personRefIsOpaquePerViewerAndResolvesForTwoWindows()
    {
        long a = member("r8-a");
        long b = member("r8-b");
        long target = member("r8-target");
        call(target, topic(), true);
        String refA = call(a, topic(), null).getPeople().get(0).getPersonRef();
        String refB = call(b, topic(), null).getPeople().stream()
                .filter(p -> p.getNickname().equals("r8-target")).findFirst().orElseThrow().getPersonRef();
        assertNotEquals(refA, refB, "两个观看者之间对不上");
        assertFalse(refA.contains(String.valueOf(target)));
        assertEquals(target, service.resolvePersonRef(a, topic(), refA));
        assertNull(service.resolvePersonRef(b, topic(), refA));
        assertNull(service.resolvePersonRef(a, PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, "1", null), refA));
        // 下一个窗口仍认(上一窗口),再下一个就不认;target 在此期间保持在场
        now.addAndGet(PlayPresenceRefCodec.WINDOW_MS);
        call(target, topic(), null);
        assertEquals(target, service.resolvePersonRef(a, topic(), refA));
        now.addAndGet(PlayPresenceRefCodec.WINDOW_MS);
        call(target, topic(), null);
        assertNull(service.resolvePersonRef(a, topic(), refA));
        // 人改成不让看,就反查不到
        String fresh = call(a, topic(), null).getPeople().get(0).getPersonRef();
        call(target, topic(), false);
        assertNull(service.resolvePersonRef(a, topic(), fresh));
        Set<String> keys = redis.keys(PlayPresenceRedisStore.PREFIX + "*");
        assertTrue(keys.stream().noneMatch(k -> k.contains(refA) || k.contains(fresh)), "不为展示的人建 key");
    }

    @Test
    void rule9_onlyInRedis_150sExpiry_boundedAndCleanedOnWrite_everyKeyExpires()
    {
        long a = member("r9-a");
        long b = member("r9-b");
        call(b, topic(), true);
        assertEquals(List.of("r9-b"), names(call(a, topic(), null)));
        now.addAndGet(149_000);
        assertEquals(List.of("r9-b"), names(call(a, topic(), null)));
        now.addAndGet(2_000);
        assertEquals(List.of(), names(call(a, topic(), null)), "最后一次调用 150 秒后消失");
        String list = PlayPresenceRedisStore.listKey("TOPIC:" + TOPIC_ID);
        assertNull(redis.opsForZSet().score(list, String.valueOf(b)), "过期条目在写时清掉");

        for (String key : redis.keys(PlayPresenceRedisStore.PREFIX + "*"))
        {
            long ttl = redis.getExpire(key, TimeUnit.MILLISECONDS);
            assertTrue(ttl > 0 && ttl <= 150_000, key.replaceAll("[0-9]+", "#") + " 必须带过期");
        }

        // 封顶:塞进 5100 个新近条目,下一次写后只剩 5000
        Set<org.springframework.data.redis.core.ZSetOperations.TypedTuple<String>> fill = new java.util.HashSet<>();
        for (int i = 0; i < 5100; i++)
        {
            fill.add(org.springframework.data.redis.core.ZSetOperations.TypedTuple.of("9" + i, (double) now.get() - 1000));
        }
        redis.opsForZSet().add(list, fill);
        call(a, topic(), null);
        assertEquals(PlayPresenceRedisStore.MAX_LIST, redis.opsForZSet().zCard(list));
        assertTrue(redis.opsForZSet().score(list, String.valueOf(a)) != null, "刚来的人不会被裁掉");
    }

    @Test
    void rule9_leaveAndAccountErasure()
    {
        long a = member("r9e-a");
        long b = member("r9e-b");
        PlayPresenceScope mist = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "mist", "310000");
        call(b, topic(), true);
        call(b, mist, true);
        call(a, mist, true);
        service.leave(b, topic());
        assertEquals(List.of(), names(call(a, topic(), null)), "离开后不在名单里");
        assertEquals(List.of("r9e-b"), names(call(a, mist, null)));

        service.eraseMember(b);
        assertEquals(0, db.queryForObject("select count(*) from play_presence_choice where member_id=?", Integer.class, b));
        assertEquals(1, db.queryForObject("select count(*) from play_presence_choice where member_id=?", Integer.class, a), "别人的行不动");
        assertNull(redis.opsForZSet().score(PlayPresenceRedisStore.listKey(mist.listKey()), String.valueOf(b)));
        assertFalse(redis.hasKey(PlayPresenceRedisStore.PREFIX + "member:" + b));
        assertFalse(redis.hasKey(PlayPresenceRedisStore.PREFIX + "rate:" + b));
    }

    @Test
    void rule10_fixedQueriesPerCallWhateverTheNumberOfPeople()
    {
        long few = member("r10-few");
        PlayPresenceScope game = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "orienteering", "440300");
        for (int i = 0; i < 3; i++)
        {
            call(member("r10-a" + i), game, true);
        }
        int[] small = measure(few, game);

        PlayPresenceScope game2 = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "orienteering", "440100");
        long many = member("r10-many");
        for (int i = 0; i < 60; i++)
        {
            call(member("r10-b" + i), game2, true);
        }
        int[] large = measure(many, game2);
        assertEquals(small[0], large[0], "SQL 条数与人数无关");
        assertEquals(small[1], large[1], "Redis 命令条数与人数无关");
        assertEquals(3, small[0], "CITY_GAME:回答 + 队友 + 候选人批量");
        assertEquals(2, small[1], "限流 + 心跳");
    }

    private int[] measure(long viewer, PlayPresenceScope scope)
    {
        redis.delete(PlayPresenceRedisStore.PREFIX + "rate:" + viewer);
        sqlCounter.count.set(0);
        redis.scripts.set(0);
        service.heartbeat(viewer, scope, null);
        return new int[] {sqlCounter.count.get(), redis.scripts.get()};
    }

    @Test
    void rule10_redisDownAnswersEmptyList120sAndStopsTrying()
    {
        long viewer = member("r10-down");
        LettuceConnectionFactory dead = new LettuceConnectionFactory(new RedisStandaloneConfiguration("127.0.0.1", 1),
                LettuceClientConfiguration.builder().commandTimeout(java.time.Duration.ofMillis(500)).build());
        dead.afterPropertiesSet();
        try
        {
            CountingTemplate deadTemplate = new CountingTemplate(dead);
            PlayPresenceRedisStore down = new PlayPresenceRedisStore();
            ReflectionTestUtils.setField(down, "redis", deadTemplate);
            ReflectionTestUtils.setField(down, "clock", (java.util.function.LongSupplier) now::get);
            PlayPresenceServiceImpl degraded = newService(down);
            PlayPresenceView view = degraded.heartbeat(viewer, topic(), true);
            assertEquals(120, view.getNextInSeconds());
            assertTrue(view.getPeople().isEmpty());
            assertTrue(view.isAsked(), "回答照样存");
            int tried = deadTemplate.scripts.get();
            long started = System.nanoTime();
            assertEquals(120, degraded.heartbeat(viewer, topic(), null).getNextInSeconds());
            assertEquals(tried, deadTemplate.scripts.get(), "熔断期内不再碰 Redis");
            assertTrue(System.nanoTime() - started < TimeUnit.MILLISECONDS.toNanos(300), "熔断期内不等 Redis");
        }
        finally
        {
            dead.destroy();
        }
    }

    @Test
    void rule11_rateLimitAndNoListForUnknownGames()
    {
        long a = member("r11-a");
        for (int i = 0; i < PlayPresenceRedisStore.RATE_MAX; i++)
        {
            service.heartbeat(a, topic(), null);
        }
        assertEquals(429, assertThrows(PlayPresenceException.class, () -> service.heartbeat(a, topic(), null)).getCode());

        long b = member("r11-b");
        PlayPresenceScope missing = PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, "999999999", null);
        PlayPresenceScope closed = PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, String.valueOf(CLOSED_TOPIC_ID), null);
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> call(b, missing, true)).getCode());
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> call(b, closed, true)).getCode());
        assertFalse(redis.hasKey(PlayPresenceRedisStore.listKey(missing.listKey())));
        assertFalse(redis.hasKey(PlayPresenceRedisStore.listKey(closed.listKey())));
        assertEquals(0, db.queryForObject("select count(*) from play_presence_choice where member_id=?", Integer.class, b));
    }

    @Test
    void rule12_offTouchesNothing_exceptStoringNoAndRemoving()
    {
        long a = member("r12-a");
        long b = member("r12-b");
        call(b, topic(), true);
        assertEquals(List.of("r12-b"), names(call(a, topic(), null)));

        flag.set("false");
        sqlCounter.count.set(0);
        redis.scripts.set(0);
        Set<String> before = redis.keys(PlayPresenceRedisStore.PREFIX + "*");
        PlayPresenceException off = assertThrows(PlayPresenceException.class, () -> service.heartbeat(a, topic(), true));
        assertEquals("PLAY_TOGETHER_OFF", off.getErrorCode());
        assertEquals(404, assertThrows(PlayPresenceException.class, () -> service.leave(a, topic())).getCode());
        assertEquals(0, sqlCounter.count.get(), "关着时不碰表");
        assertEquals(0, redis.scripts.get(), "关着时不碰在场 Redis");
        assertEquals(before, redis.keys(PlayPresenceRedisStore.PREFIX + "*"));

        PlayPresenceException saved = assertThrows(PlayPresenceException.class, () -> service.heartbeat(b, topic(), false));
        assertTrue(saved.isChoiceSaved());
        assertEquals(0, db.queryForObject("select visible from play_presence_choice where member_id=?", Integer.class, b));
        assertNull(redis.opsForZSet().score(PlayPresenceRedisStore.listKey("TOPIC:" + TOPIC_ID), String.valueOf(b)),
                "关着时说不让看也立刻从名单摘掉");

        flag.set("true");
        assertEquals(List.of(), names(call(a, topic(), null)));
    }
}
