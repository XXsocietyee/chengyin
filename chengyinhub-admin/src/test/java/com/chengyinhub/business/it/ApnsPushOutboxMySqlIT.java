package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import com.chengyinhub.business.service.push.ChatPushPlanner;
import com.chengyinhub.business.service.push.PushOutboxService;
import com.chengyinhub.system.service.ISysConfigService;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 推送发件箱的数据库保证,用真 MySQL 8 与本分支两条原 migration:同一事件只一行、业务回滚则无行、
 * 发件箱坏了业务照常提交、两个工作者不会领到同一行、聊天 30 秒静默窗口、发送前聊天复核、令牌失效时间判断、注销清除。
 */
class ApnsPushOutboxMySqlIT
{
    static final String SUITE = "apns_push_" + UUID.randomUUID().toString().substring(0, 8);
    static DriverManagerDataSource ds;
    static JdbcTemplate jdbc;
    static DataSourceTransactionManager tm;
    static AppPushOutboxMapper outbox;
    static AppDevicePushTokenMapper tokens;
    static PushOutboxService service;

    static Path sql(String name)
    {
        for (String base : List.of("sql/", "chengyinhub-admin/sql/", "../chengyinhub-admin/sql/"))
        {
            Path p = Path.of(base + name);
            if (Files.exists(p)) return p;
        }
        throw new IllegalStateException("migration not found: " + name);
    }

    @BeforeAll
    static void schema() throws Exception
    {
        ds = new DriverManagerDataSource(MybatisItDatabase.url(SUITE), MybatisItDatabase.user(), MybatisItDatabase.password());
        jdbc = new JdbcTemplate(ds);
        jdbc.execute("create table sys_config (config_id int primary key auto_increment, config_name varchar(100), "
                + "config_key varchar(100), config_value varchar(500), config_type char(1), create_by varchar(64), "
                + "create_time datetime, update_by varchar(64), update_time datetime, remark varchar(500)) engine=InnoDB");
        jdbc.execute("create table sys_job (job_id bigint primary key auto_increment, job_name varchar(64), "
                + "job_group varchar(64), invoke_target varchar(500), cron_expression varchar(255), misfire_policy varchar(20), "
                + "concurrent char(1), status char(1), create_by varchar(64), create_time datetime, update_by varchar(64), "
                + "update_time datetime, remark varchar(500)) engine=InnoDB");
        jdbc.execute("create table im_conversation (id bigint primary key, type int, status int) engine=InnoDB");
        jdbc.execute("create table im_conversation_member (id bigint primary key auto_increment, conversation_id bigint, "
                + "member_id bigint, muted int default 0, deleted int default 0) engine=InnoDB");
        jdbc.execute("create table im_message (id bigint primary key, conversation_id bigint, sender_id bigint, "
                + "status int, check_status int) engine=InnoDB");
        jdbc.execute("create table im_block (id bigint primary key auto_increment, member_id bigint, "
                + "blocked_member_id bigint) engine=InnoDB");
        ResourceDatabasePopulator migrations = new ResourceDatabasePopulator(
                new FileSystemResource(sql("migration_20261219_device_push_token.sql")),
                new FileSystemResource(sql("migration_20261222_apns_push_outbox.sql")));
        migrations.execute(ds);
        // 重复执行原 migration 不重复登记。
        migrations.execute(ds);
        assertEquals("false", jdbc.queryForObject("select config_value from sys_config where config_key='feature.flag.apnsPush'", String.class));
        assertEquals(1, jdbc.queryForObject("select count(*) from sys_job where invoke_target='apnsPushSenderTask.run()' and status='1'", Integer.class));

        Configuration config = new Configuration(new Environment("apns-it", new SpringManagedTransactionFactory(), ds));
        config.getTypeAliasRegistry().registerAlias("AppDevicePushToken", AppDevicePushToken.class);
        for (String xml : List.of("mapper/business/AppPushOutboxMapper.xml", "mapper/business/AppDevicePushTokenMapper.xml"))
        {
            try (InputStream in = Resources.getResourceAsStream(xml))
            {
                new XMLMapperBuilder(in, config, xml, config.getSqlFragments()).parse();
            }
        }
        SqlSessionTemplate session = new SqlSessionTemplate(new SqlSessionFactoryBuilder().build(config));
        outbox = session.getMapper(AppPushOutboxMapper.class);
        tokens = session.getMapper(AppDevicePushTokenMapper.class);
        tm = new DataSourceTransactionManager(ds);
        ISysConfigService flags = mock(ISysConfigService.class);
        when(flags.selectConfigByKey(PushOutboxService.FLAG_KEY)).thenReturn("true");
        service = new PushOutboxService();
        ReflectionTestUtils.setField(service, "mapper", outbox);
        ReflectionTestUtils.setField(service, "tokenMapper", tokens);
        ReflectionTestUtils.setField(service, "configService", flags);
        ReflectionTestUtils.invokeMethod(service, "setTransactionManager", tm);
        jdbc.execute("create table business_fact (id bigint primary key) engine=InnoDB");
    }

    @AfterAll
    static void drop()
    {
        jdbc.execute("drop database `" + MybatisItDatabase.databaseName(SUITE) + "`");
    }

    @BeforeEach
    void clean()
    {
        for (String t : List.of("app_push_outbox", "app_push_preference", "app_device_push_token", "business_fact",
                "im_conversation", "im_conversation_member", "im_message", "im_block"))
            jdbc.execute("delete from " + t);
    }

    int rows(String where)
    {
        return jdbc.queryForObject("select count(*) from app_push_outbox where " + where, Integer.class);
    }

    @Test
    void sameEventTwiceIsOneRow()
    {
        service.enqueueRefund(7L, 9L, "12.50");
        service.enqueueRefund(7L, 9L, "12.50");
        new TransactionTemplate(tm).executeWithoutResult(s -> service.enqueueRefund(7L, 9L, "12.50"));
        assertEquals(1, rows("event_key='refund:7'"));
    }

    @Test
    void rolledBackBusinessLeavesNoPushAndCommittedLeavesOne()
    {
        TransactionTemplate business = new TransactionTemplate(tm);
        business.executeWithoutResult(status -> {
            jdbc.update("insert into business_fact values (1)");
            service.enqueueRefund(1L, 9L, "1.00");
            status.setRollbackOnly();
        });
        assertEquals(0, rows("event_key='refund:1'"));
        assertEquals(0, jdbc.queryForObject("select count(*) from business_fact", Integer.class));

        business.executeWithoutResult(status -> {
            jdbc.update("insert into business_fact values (2)");
            service.enqueueRefund(2L, 9L, "1.00");
        });
        assertEquals(1, rows("event_key='refund:2'"));
    }

    @Test
    void brokenOutboxNeverBreaksTheBusinessTransaction()
    {
        jdbc.execute("rename table app_push_outbox to app_push_outbox_away");
        try
        {
            new TransactionTemplate(tm).executeWithoutResult(status -> {
                jdbc.update("insert into business_fact values (3)");
                service.enqueueRefund(3L, 9L, "1.00");
                jdbc.update("insert into business_fact values (4)");
            });
        }
        finally
        {
            jdbc.execute("rename table app_push_outbox_away to app_push_outbox");
        }
        assertEquals(2, jdbc.queryForObject("select count(*) from business_fact", Integer.class),
                "保存点只回滚发件箱那一句,业务两行都提交");
    }

    void due(int n)
    {
        for (int i = 1; i <= n; i++) service.enqueueSignupSuccess((long) i, 9L, "活动" + i);
    }

    @Test
    void twoWorkersNeverClaimTheSameRow() throws Exception
    {
        due(3);
        CountDownLatch aHolds = new CountDownLatch(1);
        CountDownLatch bDone = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try
        {
            Future<List<AppPushOutbox>> a = pool.submit(() -> new TransactionTemplate(tm).execute(s -> {
                List<Long> ids = outbox.selectClaimable(10);
                outbox.claim(ids, "token-a", 120);
                aHolds.countDown();
                try { bDone.await(10, TimeUnit.SECONDS); } catch (InterruptedException e) { throw new IllegalStateException(e); }
                return outbox.selectClaimed("token-a");
            }));
            assertTrue(aHolds.await(10, TimeUnit.SECONDS));
            Future<List<Long>> b = pool.submit(() -> new TransactionTemplate(tm).execute(s -> outbox.selectClaimable(10)));
            List<Long> bWhileLocked = b.get(10, TimeUnit.SECONDS);
            bDone.countDown();
            assertEquals(3, a.get(10, TimeUnit.SECONDS).size());
            assertTrue(bWhileLocked.isEmpty(), "SKIP LOCKED:A 持锁时 B 一行也拿不到");
        }
        finally
        {
            pool.shutdownNow();
        }
        assertTrue(new TransactionTemplate(tm).execute(s -> outbox.selectClaimable(10)).isEmpty(),
                "A 提交后,租约未过期的 SENDING 行不能被再领");
        Long id = jdbc.queryForObject("select min(id) from app_push_outbox", Long.class);
        assertEquals(0, outbox.finish(id, "token-b", "SENT", null, ""), "别人的领取凭证不能收尾");
        assertEquals(1, outbox.finish(id, "token-a", "SENT", null, "s1"));

        // 租约过期:另一工作者重领后,原工作者的迟到收尾无效。
        jdbc.update("update app_push_outbox set claimed_until = utc_timestamp(3) - interval 1 second where state='SENDING'");
        List<Long> again = new TransactionTemplate(tm).execute(s -> {
            List<Long> ids = outbox.selectClaimable(10);
            outbox.claim(ids, "token-c", 120);
            return ids;
        });
        assertEquals(2, again.size());
        assertEquals(0, outbox.finish(again.get(0), "token-a", "SENT", null, ""));
        assertEquals(1, outbox.finish(again.get(0), "token-c", "SENT", null, ""));
    }

    @Test
    void concurrentClaimsAreDisjoint() throws Exception
    {
        due(40);
        CyclicBarrier start = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Future<List<Long>>> results = new ArrayList<>();
        try
        {
            for (String token : List.of("w1", "w2"))
            {
                results.add(pool.submit(() -> {
                    start.await(10, TimeUnit.SECONDS);
                    List<Long> mine = new ArrayList<>();
                    for (int round = 0; round < 5; round++)
                    {
                        mine.addAll(new TransactionTemplate(tm).execute(s -> {
                            List<Long> ids = outbox.selectClaimable(5);
                            if (ids.isEmpty()) return List.<Long>of();
                            // 与生产同形:一次性 UUID(36 字符,claim_token CHAR(36))。
                            assertEquals(ids.size(), outbox.claim(ids, UUID.randomUUID().toString(), 120));
                            return ids;
                        }));
                    }
                    return mine;
                }));
            }
            Set<Long> w1 = new HashSet<>(results.get(0).get(30, TimeUnit.SECONDS));
            Set<Long> w2 = new HashSet<>(results.get(1).get(30, TimeUnit.SECONDS));
            Set<Long> both = new HashSet<>(w1);
            both.retainAll(w2);
            assertTrue(both.isEmpty(), "同一行被两个工作者领取: " + both);
            assertEquals(40, w1.size() + w2.size());
        }
        finally
        {
            pool.shutdownNow();
        }
        assertEquals(40, rows("state='SENDING' and attempts=1"));
    }

    @Test
    void expiredRowsAreDroppedNotSent()
    {
        service.enqueueBeforeStart(5L, 9L, "城市漫游", new java.util.Date(System.currentTimeMillis() + 60_000));
        jdbc.update("update app_push_outbox set expires_at = utc_timestamp(3) - interval 1 second");
        assertTrue(new TransactionTemplate(tm).execute(s -> outbox.selectClaimable(10)).isEmpty(),
                "开始后的出发提醒不能再被领取");
        assertEquals(1, outbox.expireDue("EXPIRED", 100));
        assertEquals(1, rows("state='EXPIRED' and last_error='EXPIRED'"));
    }

    static ImConversationMember part(long id)
    {
        ImConversationMember m = new ImConversationMember();
        m.setMemberId(id);
        m.setMuted(0);
        m.setDeleted(0);
        return m;
    }

    @Test
    void chatIsAtMostOneRowPerConversationAndMemberEveryThirtySeconds()
    {
        service.enqueueChat(ChatPushPlanner.plan(1L, 55L, 77L, false, List.of(part(1), part(2)), true, id -> false, "小王"));
        service.enqueueChat(ChatPushPlanner.plan(1L, 55L, 78L, false, List.of(part(1), part(2)), true, id -> false, "小王"));
        assertEquals(1, rows("member_id=2 and conversation_id=55"));
        service.enqueueChat(ChatPushPlanner.plan(1L, 56L, 79L, false, List.of(part(1), part(2)), true, id -> false, "小王"));
        assertEquals(1, rows("member_id=2 and conversation_id=56"), "另一会话不受影响");
        jdbc.update("update app_push_outbox set create_time = utc_timestamp(3) - interval 31 second where conversation_id=55");
        service.enqueueChat(ChatPushPlanner.plan(1L, 55L, 80L, false, List.of(part(1), part(2)), true, id -> false, "小王"));
        assertEquals(2, rows("member_id=2 and conversation_id=55"), "30 秒后可再推");
        assertEquals(0, rows("member_id=1"), "发送者自己没有行");
        assertEquals(0, jdbc.queryForObject("select count(*) from app_push_outbox where body not like '%发来一条消息'", Integer.class));
    }

    @Test
    void chatRecheckAtSendTimeAppliesEveryPrivacyRule()
    {
        jdbc.update("insert into im_conversation values (55, 1, 0)");
        jdbc.update("insert into im_conversation_member(conversation_id, member_id, muted, deleted) values (55, 1, 0, 0), (55, 2, 0, 0)");
        jdbc.update("insert into im_message values (77, 55, 1, 0, 1)");
        assertEquals(1, outbox.chatStillDeliverable(77L, 55L, 2L));
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 1L), "不推给发送者");

        jdbc.update("update im_conversation_member set muted=1 where member_id=2");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "免打扰");
        jdbc.update("update im_conversation_member set muted=0, deleted=1 where member_id=2");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "已删除会话");
        jdbc.update("update im_conversation_member set deleted=0 where member_id=2");

        jdbc.update("insert into im_block(member_id, blocked_member_id) values (2, 1)");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "收件人拉黑了发送者");
        jdbc.update("delete from im_block");
        jdbc.update("insert into im_block(member_id, blocked_member_id) values (1, 2)");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "发送者拉黑了收件人");
        jdbc.update("delete from im_block");
        jdbc.update("insert into im_block(member_id, blocked_member_id) values (0, 1)");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "发送者被平台禁言");
        jdbc.update("delete from im_block");

        jdbc.update("update im_message set check_status=0 where id=77");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "内容审核中");
        jdbc.update("update im_message set check_status=2 where id=77");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "内容审核未通过");
        jdbc.update("update im_message set check_status=1, status=1 where id=77");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "已撤回");
        jdbc.update("update im_message set status=0 where id=77");
        jdbc.update("update im_conversation set status=1 where id=55");
        assertEquals(0, outbox.chatStillDeliverable(77L, 55L, 2L), "会话已关闭");
        jdbc.update("update im_conversation set status=0 where id=55");
        assertEquals(1, outbox.chatStillDeliverable(77L, 55L, 2L), "全部复原后又可推(正向对照)");
    }

    void token(long member, String hex, String updateTime)
    {
        jdbc.update("insert into app_device_push_token(member_id, platform, bundle_id, environment, token, status, create_time, update_time) "
                + "values (?, 'IOS', 'com.example.app', 'PRODUCTION', ?, 'ACTIVE', ?, ?)", member, hex, updateTime, updateTime);
    }

    @Test
    void appleGoneDoesNotOverrideALaterRegistration()
    {
        String hex = "ab".repeat(32);
        token(9L, hex, "2026-12-22 10:00:00");
        Long id = jdbc.queryForObject("select id from app_device_push_token", Long.class);
        assertEquals(0, tokens.deactivateIfNotRenewed(id, hex, "2026-12-22 09:59:59"), "苹果时间之后重新登记过");
        assertEquals(0, tokens.deactivateIfNotRenewed(id, hex, "2026-12-22 10:00:00"), "同一秒按重新登记处理");
        assertEquals(1, tokens.deactivateIfNotRenewed(id, hex, "2026-12-22 10:00:01"));
        assertEquals("INACTIVE", jdbc.queryForObject("select status from app_device_push_token", String.class));
        assertTrue(tokens.selectActiveByMember(9L).isEmpty());
    }

    @Test
    void revokeOnlyTouchesTheCallersOwnToken()
    {
        String hex = "cd".repeat(32);
        token(9L, hex, "2026-12-22 10:00:00");
        assertEquals(0, tokens.revokeOwn(10L, hex, "PRODUCTION", "com.example.app"));
        assertEquals("ACTIVE", jdbc.queryForObject("select status from app_device_push_token", String.class));
        assertEquals(1, tokens.revokeOwn(9L, hex, "PRODUCTION", "com.example.app"));
        assertEquals("REVOKED", jdbc.queryForObject("select status from app_device_push_token", String.class));
    }

    @Test
    void accountDeletionRemovesTokensUnsentRowsAndSwitchesOfThatMemberOnly()
    {
        token(9L, "11".repeat(32), "2026-12-22 10:00:00");
        token(10L, "22".repeat(32), "2026-12-22 10:00:00");
        service.enqueueRefund(1L, 9L, "1.00");
        service.enqueueRefund(2L, 10L, "1.00");
        service.updatePreferences(9L, java.util.Map.of("chat", false));
        service.updatePreferences(10L, java.util.Map.of("chat", false));
        assertFalse(service.allows(9L, PushOutboxService.TYPE_CHAT));

        service.eraseMember(9L);

        assertEquals(0, jdbc.queryForObject("select count(*) from app_device_push_token where member_id=9", Integer.class));
        assertEquals(0, rows("member_id=9"));
        assertEquals(0, jdbc.queryForObject("select count(*) from app_push_preference where member_id=9", Integer.class));
        assertEquals(1, jdbc.queryForObject("select count(*) from app_device_push_token where member_id=10", Integer.class));
        assertEquals(1, rows("member_id=10"));
        assertEquals(1, jdbc.queryForObject("select count(*) from app_push_preference where member_id=10", Integer.class));
        assertTrue(service.allows(9L, PushOutboxService.TYPE_CHAT), "无行 = 默认开");
    }

    @Test
    void retryAndPruneUseDatabaseUtcTime()
    {
        due(1);
        List<Long> ids = new TransactionTemplate(tm).execute(s -> {
            List<Long> c = outbox.selectClaimable(10);
            outbox.claim(c, "t1", 120);
            return c;
        });
        assertEquals(1, outbox.retryLater(ids.get(0), "t1", 30, "TooManyRequests", "s1"));
        assertTrue(new TransactionTemplate(tm).execute(s -> outbox.selectClaimable(10)).isEmpty(), "退避期内不领取");
        jdbc.update("update app_push_outbox set next_attempt_at = utc_timestamp(3) - interval 1 second");
        List<AppPushOutbox> claimed = new TransactionTemplate(tm).execute(s -> {
            outbox.claim(outbox.selectClaimable(10), "t2", 120);
            return outbox.selectClaimed("t2");
        });
        assertEquals(1, claimed.size());
        assertEquals(2, claimed.get(0).getAttempts());
        assertEquals("s1", claimed.get(0).getSentTokenIds());
        assertTrue(claimed.get(0).getExpiresInSeconds() > 0);
        assertEquals(1, outbox.finish(claimed.get(0).getId(), "t2", "SENT", null, "s1"));
        assertEquals(0, outbox.pruneFinished(7, 100));
        jdbc.update("update app_push_outbox set update_time = utc_timestamp(3) - interval 8 day");
        assertEquals(1, outbox.pruneFinished(7, 100));
    }
}
