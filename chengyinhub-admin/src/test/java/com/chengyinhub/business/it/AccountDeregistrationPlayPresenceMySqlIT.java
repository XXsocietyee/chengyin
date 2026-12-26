package com.chengyinhub.business.it;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Collections;
import java.util.Date;
import java.util.Set;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.mapper.MmsMerchantMapper;
import com.chengyinhub.business.mapper.OmsOrderMapper;
import com.chengyinhub.business.mapper.PlayInviteMapper;
import com.chengyinhub.business.mapper.PlayPresenceMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.ICashWithdrawService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IPerkLedgerService;
import com.chengyinhub.business.service.IRoamHangoutService;
import com.chengyinhub.business.service.IUmsMemberWithdrawalService;
import com.chengyinhub.business.service.impl.AccountDeregistrationServiceImpl;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.PlayPresenceRedisStore;
import com.chengyinhub.business.service.impl.PlayPresenceRefCodec;
import com.chengyinhub.business.service.impl.PlayPresenceServiceImpl;
import com.chengyinhub.business.service.impl.PlayTogetherFeatureGate;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * 账号注销 → 一起玩回答行与在场名单一起清掉。真注销流程(AccountDeregistrationServiceImpl.executeDue,
 * 真 AccountDeregistrationMapper / UmsMemberMapper)+ 真 PlayPresenceMapper + 真 Redis。
 * 只读 base schema 快照与仓库原样 migration;其他会员的行不动。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(120)
class AccountDeregistrationPlayPresenceMySqlIT
{
    private static final String SUITE = "deregistration_play_presence";
    private static final long A = 4801L;
    private static final long B = 4802L;
    private static final long TOPIC_ID = 880501L;

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private AccountDeregistrationServiceImpl deregistration;
    private PlayPresenceServiceImpl presence;
    private LettuceConnectionFactory redisFactory;
    private StringRedisTemplate redis;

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
        P0AcceptanceSchema.baseTables(db, "account_deregistration", "ums_member", "cms_registration", "oms_order",
                "refund_application", "ums_member_withdrawal", "member_cash_withdraw", "merchant_lead",
                "ums_member_address", "ums_member_points_detail", "sys_config", "club", "sys_job",
                "im_block", "ums_member_follow", "club_member", "cms_topic", "cms_activity");
        // 与 P0DeregistrationMySqlIT 同一组注销前置迁移,再加本 PR 的迁移
        P0AcceptanceSchema.migrations(dataSource, "migration_app_open_id.sql",
                "migration_20261110_platform_pass.sql", "migration_20261113_platform_pass_hardening.sql",
                "migration_20261222_apple_pass.sql",
                "migration_wechat_identity_unique_20261013.sql", "migration_ums_member_identity_20260919.sql",
                "migration_20260930_registration_first_successful_scan.sql",
                "migration_20260821_commerce_order_idempotency.sql",
                "migration_business_audit_event_20260823.sql",
                "migration_club_role_membership_20260823.sql",
                "migration_wx_payment_callback_inbox_outbox_20260725.sql",
                "migration_20261024_wx_verified_payment_fact.sql",
                "migration_20261024_clm_commerce_payment_proof.sql",
                "migration_20260820_play_team_core.sql",
                "migration_20260823_game_session_runtime.sql",
                "migration_20261217_member_hero_bg.sql", "migration_20261222_member_age_band.sql",
                "migration_20261222_play_presence_choice.sql", "migration_20261222_play_invite.sql",
                "migration_20261222_play_crew.sql", "migration_20261222_play_open_team.sql");

        SqlSessionTemplate sql = P0AcceptanceSchema.sql(dataSource, "AccountDeregistrationMapper", "UmsMemberMapper",
                "CmsRegistrationMapper", "OmsOrderMapper", "PlayPresenceMapper", "PlayInviteMapper", "PlayCrewMapper");

        RedisStandaloneConfiguration config = new RedisStandaloneConfiguration("127.0.0.1",
                Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_PORT", "6379")));
        config.setDatabase(Integer.parseInt(env("CHENGYIN_PRESENCE_REDIS_IT_DATABASE", "11")));
        redisFactory = new LettuceConnectionFactory(config);
        redisFactory.afterPropertiesSet();
        redis = new StringRedisTemplate(redisFactory);

        PlayPresenceRedisStore store = new PlayPresenceRedisStore();
        ReflectionTestUtils.setField(store, "redis", redis);
        ISysConfigService configService = mock(ISysConfigService.class);
        when(configService.selectConfigByKey(PlayTogetherFeatureGate.CONFIG_KEY)).thenReturn("true");
        PlayTogetherFeatureGate gate = new PlayTogetherFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", configService);
        presence = new PlayPresenceServiceImpl();
        ReflectionTestUtils.setField(presence, "mapper", sql.getMapper(PlayPresenceMapper.class));
        ReflectionTestUtils.setField(presence, "store", store);
        ReflectionTestUtils.setField(presence, "refCodec", new PlayPresenceRefCodec("integration-test-secret-not-real"));
        ReflectionTestUtils.setField(presence, "featureGate", gate);

        IAppSessionRegistryService sessions = mock(IAppSessionRegistryService.class);
        when(sessions.beginMemberMutation(anyLong())).thenReturn("pp-mutation");
        ClubMapper clubs = mock(ClubMapper.class);
        when(clubs.selectClubsByMemberId(anyLong())).thenReturn(Collections.emptyList());
        MmsMerchantMapper merchants = mock(MmsMerchantMapper.class);
        when(merchants.selectMmsMerchantList(any())).thenReturn(Collections.emptyList());
        deregistration = new AccountDeregistrationServiceImpl();
        ReflectionTestUtils.setField(deregistration, "deregistrationMapper", sql.getMapper(AccountDeregistrationMapper.class));
        ReflectionTestUtils.setField(deregistration, "memberMapper", sql.getMapper(UmsMemberMapper.class));
        ReflectionTestUtils.setField(deregistration, "orderMapper", sql.getMapper(OmsOrderMapper.class));
        ReflectionTestUtils.setField(deregistration, "registrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(deregistration, "transactionManager", new DataSourceTransactionManager(dataSource));
        ReflectionTestUtils.setField(deregistration, "clubMapper", clubs);
        ReflectionTestUtils.setField(deregistration, "merchantMapper", merchants);
        ReflectionTestUtils.setField(deregistration, "perkLedgerService", mock(IPerkLedgerService.class));
        ReflectionTestUtils.setField(deregistration, "cashWithdrawService", mock(ICashWithdrawService.class));
        ReflectionTestUtils.setField(deregistration, "memberWithdrawalService", mock(IUmsMemberWithdrawalService.class));
        ReflectionTestUtils.setField(deregistration, "alarmService", mock(AlarmService.class));
        ReflectionTestUtils.setField(deregistration, "appSessionRegistryService", sessions);
        ReflectionTestUtils.setField(deregistration, "communityPostMapper", mock(CommunityPostMapper.class));
        ReflectionTestUtils.setField(deregistration, "roamHangoutService", mock(IRoamHangoutService.class));
        ReflectionTestUtils.setField(deregistration, "imService", mock(IImService.class));
        ReflectionTestUtils.setField(deregistration, "joinedAccounts",
                new com.chengyinhub.business.service.impl.JoinedAccounts(sql.getMapper(AccountDeregistrationMapper.class)));
        ReflectionTestUtils.setField(deregistration, "mediaErasure",
                mock(com.chengyinhub.business.service.impl.AccountMediaErasureService.class));
        // 回答行、邀请行与本人当队长的公开队行由真 AccountFootprintEraser 的按表步骤删(真 selectExistingTables +
        // 真 PlayPresenceMapper / PlayInviteMapper / PlayCrewMapper);其余步骤用替身
        ReflectionTestUtils.setField(deregistration, "footprintEraser", eraser(sql, PlayPresenceMapper.class,
                PlayInviteMapper.class, com.chengyinhub.business.mapper.PlayCrewMapper.class));
        ReflectionTestUtils.setField(deregistration, "playPresenceStore", store);
    }

    /** 真 AccountFootprintEraser:注销 mapper(查表是否存在)和点名的 mapper 用真实现,其余字段用替身。 */
    private static com.chengyinhub.business.service.impl.AccountFootprintEraser eraser(SqlSessionTemplate sql,
            Class<?>... real)
    {
        com.chengyinhub.business.service.impl.AccountFootprintEraser eraser =
                new com.chengyinhub.business.service.impl.AccountFootprintEraser();
        java.util.List<Class<?>> wanted = new java.util.ArrayList<>(java.util.Arrays.asList(real));
        wanted.add(AccountDeregistrationMapper.class);
        for (java.lang.reflect.Field field : eraser.getClass().getDeclaredFields())
        {
            if (field.isAnnotationPresent(org.springframework.beans.factory.annotation.Autowired.class))
            {
                ReflectionTestUtils.setField(eraser, field.getName(),
                        wanted.contains(field.getType()) ? sql.getMapper(field.getType()) : mock(field.getType()));
            }
        }
        return eraser;
    }

    @AfterAll
    void tearDown()
    {
        if (redis != null)
        {
            Set<String> keys = redis.keys(PlayPresenceRedisStore.PREFIX + "*");
            if (keys != null && !keys.isEmpty())
            {
                redis.delete(keys);
            }
            redisFactory.destroy();
        }
        if (db != null)
        {
            P0AcceptanceSchema.drop(db, SUITE);
        }
    }

    @Test
    void dueDeregistrationDeletesChoicesPresenceAndInvitesOfThatMemberOnly()
    {
        for (long id : new long[] {A, B})
        {
            db.update("insert into ums_member(id,user_type,role,nickname,status,del_flag,deregister_status,create_time)"
                    + " values (?,1,'player',?,1,0,'NORMAL',now())", id, "pp-" + id);
        }
        db.update("insert into cms_topic(id,status,user_status,del_flag) values (?,1,1,0)", TOPIC_ID);
        PlayPresenceScope topic = PlayPresenceScope.of(PlayPresenceScope.Kind.TOPIC, String.valueOf(TOPIC_ID), null);
        PlayPresenceScope mist = PlayPresenceScope.of(PlayPresenceScope.Kind.CITY_GAME, "mist", "310000");
        presence.heartbeat(A, topic, true);
        presence.heartbeat(A, mist, true);
        presence.heartbeat(B, topic, true);
        assertEquals(2, choices(A));
        assertNotNull(redis.opsForZSet().score(PlayPresenceRedisStore.listKey(mist.listKey()), String.valueOf(A)));

        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,create_time)"
                + " values (88,?,'PENDING',now()-interval 8 day,now()-interval 1 minute,now()-interval 8 day)", A);
        db.update("update ums_member set deregister_status='PENDING' where id=?", A);

        // 一起玩邀请:A 发出的、A 收到的,外加一条与 A 无关的
        invite("ppA2B", A, B);
        invite("ppB2A", B, A);
        invite("ppB2X", B, 4803L);
        // 一起玩公开队伍:A 当队长的队与 B 当队长的队各一行
        long teamOfA = crew(A);
        long teamOfB = crew(B);

        assertEquals(1, deregistration.executeDue(new Date()));
        assertEquals("COMPLETED", db.queryForObject("select status from account_deregistration where id=88", String.class));
        assertEquals(0, choices(A), "注销删掉这个人的全部回答");
        assertNull(redis.opsForZSet().score(PlayPresenceRedisStore.listKey(topic.listKey()), String.valueOf(A)));
        assertNull(redis.opsForZSet().score(PlayPresenceRedisStore.listKey(mist.listKey()), String.valueOf(A)));
        assertFalse(redis.hasKey(PlayPresenceRedisStore.PREFIX + "member:" + A));
        assertFalse(redis.hasKey(PlayPresenceRedisStore.PREFIX + "rate:" + A));

        assertEquals(0, db.queryForObject("select count(*) from play_invite where sender_member_id=? or receiver_member_id=?",
                Integer.class, A, A), "注销删掉这个人发出与收到的邀请");
        assertEquals(1, db.queryForObject("select count(*) from play_invite", Integer.class), "与他无关的邀请不动");

        assertEquals(0, db.queryForObject("select count(*) from play_crew_open where team_id=?", Integer.class, teamOfA),
                "注销删掉此人当队长的公开队行");
        assertEquals(1, db.queryForObject("select count(*) from play_crew_open where team_id=?", Integer.class, teamOfB),
                "别人的公开队不动");

        assertEquals(1, choices(B), "别人的回答不动");
        assertNotNull(redis.opsForZSet().score(PlayPresenceRedisStore.listKey(topic.listKey()), String.valueOf(B)));
    }

    private void invite(String ref, long sender, long receiver)
    {
        long now = System.currentTimeMillis();
        db.update("insert into play_invite(invite_ref,request_key,sender_member_id,receiver_member_id,scope_kind,scope_id,"
                + "title,state,created_ms,expires_ms) values (?,?,?,?,'TOPIC',?,'x','SENT',?,?)",
                (ref + "0000000000000000000000").substring(0, 22), String.format("%064d", ref.hashCode() & 0xffffff),
                sender, receiver, String.valueOf(TOPIC_ID), now, now + 600_000L);
    }

    private long crew(long leader)
    {
        db.update("insert into play_team(owner_type,owner_id,leader_member_id,title,join_mode,max_members,"
                + "joined_count,status,expire_time,create_time,update_time) values (91,?,?,'一起玩的队伍',1,4,1,0,"
                + "now() + interval 1 hour,now(),now())", -leader, leader);
        long team = db.queryForObject("select max(id) from play_team", Long.class);
        db.update("insert into play_crew_open(team_id,scope_kind,scope_id,scope_city,is_open,updated_ms)"
                + " values (?,'TOPIC',?,'',1,0)", team, String.valueOf(TOPIC_ID));
        return team;
    }

    private int choices(long member)
    {
        return db.queryForObject("select count(*) from play_presence_choice where member_id=?", Integer.class, member);
    }
}
