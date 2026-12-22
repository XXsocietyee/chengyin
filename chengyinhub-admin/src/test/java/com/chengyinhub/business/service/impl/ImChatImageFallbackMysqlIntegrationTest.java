package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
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

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.mapper.WxContentCallbackInboxMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.contentcheck.FallbackCheckerFixture;
import com.chengyinhub.business.service.contentcheck.FallbackContentCheckProperties;
import com.chengyinhub.business.service.contentcheck.FallbackContentChecker;
import com.chengyinhub.common.config.WxPayConfig;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.sun.net.httpserver.HttpServer;

/**
 * 聊天图片第二通道,真 MySQL 8:真 migration、真 IM/inbox Mapper、真事务(DataSourceTransactionManager)、
 * 真 inbox 认领/落地服务、真 WxContentSecurityServiceImpl 与 FallbackContentChecker。
 * 服务商是本机假服务;微信 HTTP 换成本地应答。不出网。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_IM_SEND_MYSQL_IT", matches = "1")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ImChatImageFallbackMysqlIntegrationTest
{
    private static final String PHOTO = "https://bucket.oss.fixture.invalid/upload/0123456789abcdef0123456789abcdef.jpg"
            + "?Expires=1&OSSAccessKeyId=k&Signature=s";
    private static final String BUSY = "内容审核服务繁忙，请稍后重试";

    private JdbcTemplate admin;
    private JdbcTemplate db;
    private String schema;
    private HttpServer server;
    private final AtomicInteger providerCalls = new AtomicInteger();
    private volatile String riskLevel = "none";
    private volatile int providerStatus = 200;
    private volatile long providerDelayMillis = 0;
    private final AtomicInteger wechatCalls = new AtomicInteger();
    private volatile String openid;
    private IImService service;
    private ImMessageMapper messages;

    @BeforeAll
    void setup() throws Exception
    {
        int port = Integer.parseInt(System.getenv().getOrDefault("CHENGYIN_MYBATIS_IT_PORT", "3306"));
        assertTrue(port > 0 && port <= 65535);
        String user = System.getenv().getOrDefault("CHENGYIN_MYBATIS_IT_USER", "root");
        String password = System.getenv().getOrDefault("CHENGYIN_MYBATIS_IT_PASSWORD", "");
        String base = "jdbc:mysql://127.0.0.1:" + port + "/";
        String options = "?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC";
        admin = new JdbcTemplate(new DriverManagerDataSource(base + "mysql" + options, user, password));
        String version = admin.queryForObject("select version()", String.class);
        assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(version), "需要 MySQL >= 8,实际 " + version);
        schema = "cy_im_photo_" + UUID.randomUUID().toString().replace("-", "");
        admin.execute("create database " + schema);
        DriverManagerDataSource source = new DriverManagerDataSource(base + schema + options, user, password);
        db = new JdbcTemplate(source);
        Path sql = Paths.get("chengyinhub-admin/sql");
        if (!sql.toFile().isDirectory()) sql = Paths.get("sql");
        new ResourceDatabasePopulator(new FileSystemResource(sql.resolve("migration_im.sql").toFile()),
                new FileSystemResource(sql.resolve("migration_im_send_idempotency_20260913.sql").toFile()),
                new FileSystemResource(sql.resolve("migration_20261012_im_media_visibility.sql").toFile()),
                new FileSystemResource(sql.resolve("migration_wx_content_callback_inbox_20260724.sql").toFile()))
                .execute(source);
        db.execute("create table ums_member(id bigint primary key,name varchar(64),nickname varchar(64),avatar varchar(255))");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        factory.setMapperLocations(new ClassPathResource("mapper/business/ImConversationMapper.xml"),
                new ClassPathResource("mapper/business/ImConversationMemberMapper.xml"),
                new ClassPathResource("mapper/business/ImMessageMapper.xml"),
                new ClassPathResource("mapper/business/WxContentCallbackInboxMapper.xml"));
        SqlSessionTemplate session = new SqlSessionTemplate(factory.getObject());
        messages = session.getMapper(ImMessageMapper.class);
        DataSourceTransactionManager transactions = new DataSourceTransactionManager(source);

        WxContentCallbackInboxMapper inboxMapper = session.getMapper(WxContentCallbackInboxMapper.class);
        WxContentCallbackClaimService claims = new WxContentCallbackClaimService();
        ReflectionTestUtils.setField(claims, "mapper", inboxMapper);
        WxContentCallbackMutationService mutations = new WxContentCallbackMutationService();
        ReflectionTestUtils.setField(mutations, "mapper", inboxMapper);
        WxContentCallbackInboxServiceImpl inboxTarget = new WxContentCallbackInboxServiceImpl();
        ReflectionTestUtils.setField(inboxTarget, "mapper", inboxMapper);
        ReflectionTestUtils.setField(inboxTarget, "claimService", transactional(claims, transactions));
        ReflectionTestUtils.setField(inboxTarget, "mutationService", transactional(mutations, transactions));
        IWxContentCallbackInboxService inbox = transactional(inboxTarget, transactions);

        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            providerCalls.incrementAndGet();
            if (providerDelayMillis > 0)
            {
                try { Thread.sleep(providerDelayMillis); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            }
            byte[] bytes = ImChatImageFallbackTest.riskAnswer(riskLevel).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(providerStatus, bytes.length);
            try (OutputStream out = exchange.getResponseBody()) { out.write(bytes); }
        });
        server.start();
        FallbackContentCheckProperties properties = new FallbackContentCheckProperties();
        properties.setEnabled(true);
        properties.setImagesEnabled(true);
        properties.setEndpoint("127.0.0.1:" + server.getAddress().getPort());
        properties.setRegionId("cn-test");
        properties.setDeploymentRegion("CN");
        properties.setAllowedRegions(java.util.List.of("CN"));
        properties.setDedupSeconds(0);
        Map<String, Object> redis = new ConcurrentHashMap<>();
        RedisCache redisCache = mock(RedisCache.class);
        when(redisCache.incrementWithinWindow(anyString(), anyInt(), any(TimeUnit.class))).thenAnswer(call ->
                (Long) redis.merge(call.getArgument(0), 1L, (a, b) -> (Long) a + (Long) b));
        when(redisCache.getCacheObject("wx:mini:access_token")).thenReturn("cached-token");
        FallbackContentChecker checker = FallbackCheckerFixture.create(properties, redisCache);

        WxContentSecurityServiceImpl security = new FakeWechatContentSecurity(() -> {
            wechatCalls.incrementAndGet();
            return "{\"errcode\":0,\"trace_id\":\"wx-trace-" + wechatCalls.get() + "\"}";
        });
        WxPayConfig wxConfig = mock(WxPayConfig.class);
        when(wxConfig.isSecCheckEnabled()).thenReturn(true);
        when(wxConfig.getMiniAppId()).thenReturn("appid");
        when(wxConfig.getMiniSecret()).thenReturn("secret");
        ReflectionTestUtils.setField(security, "wxConfig", wxConfig);
        ReflectionTestUtils.setField(security, "redisCache", redisCache);
        ReflectionTestUtils.setField(security, "callbackInboxService", inbox);
        ReflectionTestUtils.setField(security, "fallbackChecker", checker);
        ReflectionTestUtils.setField(security, "imMessageMapper", messages);
        security.ownPhotoAddress = url -> url.startsWith("https://bucket.oss.fixture.invalid/");

        IUmsMemberService umsMembers = mock(IUmsMemberService.class);
        when(umsMembers.selectUmsMemberById(1L)).thenAnswer(call -> {
            UmsMember m = new UmsMember();
            m.setId(1L);
            m.setWxOpenId(openid);
            return m;
        });
        ImServiceImpl target = new ImServiceImpl();
        // #445:私信规则闸(开关默认关);这里只测 IM 主路径,用替身
        org.springframework.test.util.ReflectionTestUtils.setField(target, "sendPolicy",
                org.mockito.Mockito.mock(com.chengyinhub.business.service.IImSendPolicyService.class));
        ReflectionTestUtils.setField(target, "conversationMapper", session.getMapper(ImConversationMapper.class));
        ReflectionTestUtils.setField(target, "memberMapper", session.getMapper(ImConversationMemberMapper.class));
        ReflectionTestUtils.setField(target, "messageMapper", messages);
        ReflectionTestUtils.setField(target, "blockMapper", mock(ImBlockMapper.class));
        ReflectionTestUtils.setField(target, "umsMemberService", umsMembers);
        ReflectionTestUtils.setField(target, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(target, "wxContentCallbackInboxService", inbox);
        service = transactional(target, transactions);
    }

    @SuppressWarnings("unchecked")
    private static <T> T transactional(Object target, DataSourceTransactionManager transactions)
    {
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(!(target instanceof IImService) && !(target instanceof IWxContentCallbackInboxService));
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        return (T) proxy.getProxy();
    }

    @BeforeEach
    void seed()
    {
        db.update("delete from wx_content_callback_inbox");
        db.update("delete from im_message");
        db.update("delete from im_conversation_member");
        db.update("delete from im_conversation");
        db.update("insert into im_conversation(id,type,biz_key,status) values(100,1,'1_2',0)");
        db.update("insert into im_conversation_member(conversation_id,member_id) values(100,1),(100,2)");
        providerCalls.set(0);
        wechatCalls.set(0);
        riskLevel = "none";
        providerStatus = 200;
        providerDelayMillis = 0;
        openid = null;
    }

    @AfterAll
    void cleanup()
    {
        if (server != null) server.stop(0);
        if (schema != null && admin != null)
        {
            admin.execute("drop database " + schema);
            assertEquals(0, admin.queryForObject(
                    "select count(*) from information_schema.schemata where schema_name=?", Integer.class, schema));
            System.out.println("scratch cleanup verified " + schema);
        }
    }

    @Test
    void passIsStoredApprovedDeliveredWithUnreadAndPreviewAndARetryChangesNothing()
    {
        String key = "chat_photo_pass_0001";
        ImMessage sent = service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, key);

        Map<String, Object> row = db.queryForMap("select status+0 status,check_status+0 check_status,visible_at,trace_id from im_message where id=?", sent.getId());
        assertEquals(0, ((Number) row.get("status")).intValue());
        assertEquals(1, ((Number) row.get("check_status")).intValue(), "approved through applyMediaCheckResult");
        assertNotNull(row.get("visible_at"));
        assertTrue(String.valueOf(row.get("trace_id")).startsWith("fallback-media:"));
        assertEquals(1, unread(2));
        assertEquals(1, messages.selectVisiblePage(100L, 2L, null, 20).size(), "the recipient sees it now");
        assertEquals("[图片]", service.listConversations(2L).get(0).get("lastMsgText"));
        assertEquals(2, inboxState(), "inbox row DONE, same as an applied WeChat callback");
        assertEquals(0, wechatCalls.get());
        assertEquals(1, providerCalls.get());

        ImMessage retry = service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, key);
        assertEquals(sent.getId(), retry.getId());
        assertEquals(1, retry.getCheckStatus());
        assertEquals(1, providerCalls.get(), "no second check");
        assertEquals(1, rows());
        assertEquals(1, unread(2), "no second unread");
    }

    @Test
    void violationIsStoredBlockedLikeAWechatRiskyResultAndARetryGetsTheExistingRefusal()
    {
        riskLevel = "high";
        String key = "chat_photo_risk_0001";
        ServiceException error = assertThrows(ServiceException.class,
                () -> service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, key));
        assertEquals(FallbackContentChecker.VIOLATION_MESSAGE, error.getMessage());

        Map<String, Object> row = db.queryForMap("select status+0 status,check_status+0 check_status,content from im_message");
        assertEquals(ImMessage.STATUS_BLOCKED, ((Number) row.get("status")).intValue());
        assertEquals(2, ((Number) row.get("check_status")).intValue());
        assertEquals(PHOTO, row.get("content"), "kept as evidence, like a WeChat risky result");
        assertEquals(0, unread(2));
        assertEquals(0, messages.selectVisiblePage(100L, 2L, null, 20).size(), "not delivered to anybody");
        assertEquals("", service.listConversations(2L).get(0).get("lastMsgText"));
        assertEquals(2, inboxState());

        ServiceException retry = assertThrows(ServiceException.class,
                () -> service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, key));
        assertEquals("该消息未通过审核", retry.getMessage());
        assertEquals(1, providerCalls.get(), "no second check");
        assertEquals(1, rows());
        assertEquals(0, unread(2));
    }

    @Test
    void noAnswerStoresNothingAndTheSameClientMessageIdCanBeTriedAgain()
    {
        providerStatus = 500;
        String key = "chat_photo_none_0001";
        ServiceException error = assertThrows(ServiceException.class,
                () -> service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, key));
        assertEquals(BUSY, error.getMessage());
        assertEquals(0, rows());
        assertEquals(0, db.queryForObject("select count(*) from wx_content_callback_inbox", Integer.class));
        assertEquals(0, unread(2));

        providerStatus = 200;
        service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, key);
        assertEquals(1, rows());
        assertEquals(1, unread(2));
    }

    @Test
    void concurrentRetriesWithTheSameClientMessageIdCheckOnceAndStoreOnce() throws Exception
    {
        providerDelayMillis = 300;
        String key = "chat_photo_race_0001";
        ExecutorService workers = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        Callable<Long> send = () -> {
            start.await();
            return service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, key).getId();
        };
        try
        {
            Future<Long> first = workers.submit(send);
            Future<Long> second = workers.submit(send);
            start.countDown();
            assertEquals(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS));
        }
        finally
        {
            workers.shutdownNow();
        }
        assertEquals(1, providerCalls.get());
        assertEquals(1, rows());
        assertEquals(1, unread(2));
    }

    @Test
    void peopleWechatCanCheckStillGetAPendingPhotoAndNoProviderCall()
    {
        openid = "o-mini-openid";
        ImMessage sent = service.send(1L, 100L, null, ImMessage.MSG_IMAGE, PHOTO, null, "chat_photo_wx_000001");
        Map<String, Object> row = db.queryForMap("select check_status+0 check_status,trace_id from im_message where id=?", sent.getId());
        assertEquals(0, ((Number) row.get("check_status")).intValue());
        assertEquals("wx-trace-1", row.get("trace_id"));
        assertEquals(0, unread(2));
        assertEquals(0, inboxState(), "waiting for the WeChat callback");
        assertEquals(0, providerCalls.get());
    }

    private int unread(long member)
    {
        return db.queryForObject("select unread_count from im_conversation_member where conversation_id=100 and member_id=?",
                Integer.class, member);
    }

    private int rows()
    {
        return db.queryForObject("select count(*) from im_message", Integer.class);
    }

    private int inboxState()
    {
        return db.queryForObject("select state from wx_content_callback_inbox", Integer.class);
    }
}
