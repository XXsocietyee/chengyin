package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mockito.ArgumentCaptor;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.AuditTask;
import com.chengyinhub.business.domain.ClubPost;
import com.chengyinhub.business.domain.ContentSafetyRecheck;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.dto.AuditReviewDTO;
import com.chengyinhub.business.mapper.AuditTaskMapper;
import com.chengyinhub.business.mapper.ClubPostMapper;
import com.chengyinhub.business.mapper.ClubPostMediaReviewOutboxMapper;
import com.chengyinhub.business.mapper.ContentSafetyRecheckMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.mapper.WxContentCallbackInboxMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IClubPostService;
import com.chengyinhub.business.service.ICommunityPostService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.MysqlIntegrationTestConfig;
import com.chengyinhub.business.service.contentcheck.FallbackContentCheckProperties;
import com.chengyinhub.business.service.contentcheck.PostPhotoCheckerFixture;
import com.chengyinhub.common.config.WxPayConfig;
import com.chengyinhub.common.core.redis.RedisCache;
import com.sun.net.httpserver.HttpServer;

/**
 * 无小程序 openid 的作者发图,真 MySQL 8:真 migration、真 outbox / inbox / 复检队列 Mapper XML、真事务,
 * 真 WxContentSecurityServiceImpl + 真 FallbackContentChecker 打本机假服务商;微信 HTTP 换成本地应答。不出网。
 * 覆盖:社区帖文(复检放行 → 同一请求后续送检不再发出去)、俱乐部动态(发件箱)、复检队列(放行/驳回/关着照旧/耗尽行不动)。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_FUNDS_MYSQL_IT", matches = "1")
class PostPhotoFallbackMySqlIT
{
    private static final String HOST = "bucket.oss.fixture.invalid";
    private static final long MEMBER = 42L;
    private static final long CLUB_POST = 81L;
    private static final long COMMUNITY_POST = 91L;
    private static MysqlIntegrationTestConfig mysql;
    private static boolean created;

    private DriverManagerDataSource source;
    private JdbcTemplate db;
    private DataSourceTransactionManager manager;
    private HttpServer server;
    private final AtomicInteger providerCalls = new AtomicInteger();
    private final Map<String, String> riskByKey = new ConcurrentHashMap<>();
    private final AtomicInteger wechatCalls = new AtomicInteger();
    private final Map<String, Object> redis = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Object>> assets = new HashMap<>();
    private FallbackContentCheckProperties properties;
    private WxContentSecurityServiceImpl security;
    private ClubPostMediaReviewOutboxMapper outboxMapper;
    private ClubPostMediaReviewTransactionService outboxTransactions;
    private ClubPostMediaReviewServiceImpl outbox;
    private ContentSafetyRecheckServiceImpl recheck;
    private ContentSafetyRecheckMapper recheckMapper;
    private IAuditTaskService audits;

    @BeforeAll
    static void createScratch() throws Exception
    {
        Map<String, String> env = new HashMap<>(System.getenv());
        for (String key : new String[] { "CHENGYIN_TEST_MYSQL_HOST", "CHENGYIN_TEST_MYSQL_PORT",
                "CHENGYIN_TEST_MYSQL_USER", "CHENGYIN_TEST_MYSQL_PASSWORD" })
        {
            if (!env.containsKey(key)) throw new IllegalStateException("Missing explicit IT setting: " + key);
        }
        if (!"127.0.0.1".equals(env.get("CHENGYIN_TEST_MYSQL_HOST"))
                && !"localhost".equals(env.get("CHENGYIN_TEST_MYSQL_HOST")))
        {
            throw new IllegalStateException("Post photo scratch requires an approved loopback MySQL");
        }
        env.put("CHENGYIN_TEST_MYSQL_DATABASE_BASE", "arch_h");
        env.put("CHENGYIN_TEST_MYSQL_DATABASE_SUFFIX", "_" + UUID.randomUUID().toString().replace("-", ""));
        mysql = MysqlIntegrationTestConfig.from(env, "post_photo");
        try (Connection c = DriverManager.getConnection(mysql.adminUrl(), mysql.user(), mysql.password());
             Statement st = c.createStatement())
        {
            assertTrue(MysqlIntegrationTestConfig.isMysql8OrNewer(c.getMetaData().getDatabaseProductVersion()));
            st.execute("CREATE DATABASE " + mysql.databaseName() + " CHARACTER SET utf8mb4");
            created = true;
        }
    }

    @AfterAll
    static void dropOwnScratch() throws Exception
    {
        if (!created) return;
        try (Connection c = DriverManager.getConnection(mysql.adminUrl(), mysql.user(), mysql.password());
             Statement st = c.createStatement())
        {
            st.execute("DROP DATABASE " + mysql.databaseName());
        }
    }

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() throws Exception
    {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            byte[] raw;
            try (InputStream in = exchange.getRequestBody())
            {
                raw = in.readAllBytes();
            }
            providerCalls.incrementAndGet();
            String risk = "none";
            for (String pair : new String(raw, StandardCharsets.UTF_8).split("&"))
            {
                if (pair.startsWith("ServiceParameters="))
                {
                    String url = JSON.parseObject(URLDecoder.decode(pair.substring(18), StandardCharsets.UTF_8))
                            .getString("imageUrl");
                    risk = riskByKey.getOrDefault(URI.create(url).getPath().substring(1), "none");
                }
            }
            byte[] bytes = PostPhotoCheckerFixture.providerAnswer(risk).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream out = exchange.getResponseBody())
            {
                out.write(bytes);
            }
        });
        server.start();

        source = new DriverManagerDataSource(mysql.databaseUrl(), mysql.user(), mysql.password());
        source.setDriverClassName("com.mysql.cj.jdbc.Driver");
        db = new JdbcTemplate(source);
        for (String table : new String[] { "club_post_media_review_outbox", "wx_content_callback_inbox", "club_post",
                "content_safety_recheck", "community_post" })
        {
            db.execute("DROP TABLE IF EXISTS " + table);
        }
        executeMigration("migration_club_role_media_review_outbox_20260824.sql");
        executeMigration("migration_club_post_media_review_budget_20261024.sql");
        executeMigration("migration_wx_content_callback_inbox_20260724.sql");
        executeMigration("migration_20261103_content_safety_recheck.sql");
        // 读目标的最小夹具(与 ClubPostMediaReviewBudgetMySqlIT 同口径)。
        db.execute("CREATE TABLE club_post(id BIGINT PRIMARY KEY,version INT NOT NULL,del_flag INT NOT NULL,images VARCHAR(500)) ENGINE=InnoDB");
        // inbox 落地前按 biz_type 锁目标行(lockBusinessTarget):社区帖文只需要这一行存在。
        db.execute("CREATE TABLE community_post(id BIGINT PRIMARY KEY) ENGINE=InnoDB");
        db.update("INSERT INTO community_post VALUES (?)", COMMUNITY_POST);
        manager = new DataSourceTransactionManager(source);

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/ClubPostMediaReviewOutboxMapper.xml"),
                new ClassPathResource("mapper/business/WxContentCallbackInboxMapper.xml"),
                new ClassPathResource("mapper/business/ContentSafetyRecheckMapper.xml"));
        factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        outboxMapper = sql.getMapper(ClubPostMediaReviewOutboxMapper.class);
        WxContentCallbackInboxMapper callbackMapper = sql.getMapper(WxContentCallbackInboxMapper.class);
        recheckMapper = sql.getMapper(ContentSafetyRecheckMapper.class);

        WxContentCallbackClaimService claim = new WxContentCallbackClaimService();
        ReflectionTestUtils.setField(claim, "mapper", callbackMapper);
        WxContentCallbackMutationService mutation = new WxContentCallbackMutationService();
        ReflectionTestUtils.setField(mutation, "mapper", callbackMapper);
        WxContentCallbackInboxServiceImpl inbox = new WxContentCallbackInboxServiceImpl();
        ReflectionTestUtils.setField(inbox, "mapper", callbackMapper);
        ReflectionTestUtils.setField(inbox, "claimService", proxy(claim));
        ReflectionTestUtils.setField(inbox, "mutationService", proxy(mutation));
        IWxContentCallbackInboxService callbacks = proxy(inbox);

        properties = new FallbackContentCheckProperties();
        properties.setEnabled(true);
        properties.setImagesEnabled(true);
        properties.setEndpoint("127.0.0.1:" + server.getAddress().getPort());
        properties.setRegionId("cn-test");
        properties.setDeploymentRegion("CN");
        properties.setAllowedRegions(List.of("CN"));
        RedisCache redisCache = mock(RedisCache.class);
        when(redisCache.incrementWithinWindow(anyString(), anyInt(), any(TimeUnit.class))).thenAnswer(call ->
                (Long) redis.merge(call.getArgument(0), 1L, (a, b) -> (Long) a + (Long) b));
        when(redisCache.getCacheObject(anyString())).thenAnswer(call -> redis.get(call.getArgument(0)));
        org.mockito.Mockito.doAnswer(call -> redis.put(call.getArgument(0), call.getArgument(1)))
                .when(redisCache).setCacheObject(anyString(), any(), any(Integer.class), any(TimeUnit.class));
        when(redisCache.getCacheObject("wx:mini:access_token")).thenReturn("cached-token");

        security = new FakeWechatContentSecurity(() -> {
            wechatCalls.incrementAndGet();
            return "{\"errcode\":0,\"trace_id\":\"wx-trace\"}";
        });
        WxPayConfig wxConfig = mock(WxPayConfig.class);
        when(wxConfig.isSecCheckEnabled()).thenReturn(true);
        when(wxConfig.getMiniAppId()).thenReturn("appid");
        when(wxConfig.getMiniSecret()).thenReturn("secret");
        ReflectionTestUtils.setField(security, "wxConfig", wxConfig);
        ReflectionTestUtils.setField(security, "redisCache", redisCache);
        ReflectionTestUtils.setField(security, "callbackInboxService", callbacks);
        ReflectionTestUtils.setField(security, "fallbackChecker", PostPhotoCheckerFixture.create(properties, redisCache));
        ReflectionTestUtils.setField(security, "ownPictureAddress",
                (java.util.function.Predicate<String>) url -> HOST.equals(URI.create(url).getHost()));
        ReflectionTestUtils.setField(security, "ownPictureFetchUrl",
                (java.util.function.Function<String, String>) key -> "https://" + HOST + "/" + key + "?Signature=server");
        AppMediaAssetService mediaAssets = mock(AppMediaAssetService.class);
        when(mediaAssets.safetyFacts(anyString())).thenAnswer(call -> assets.get(call.getArgument(0).toString().trim()));
        when(mediaAssets.securityCheckFetchUrl(anyLong())).thenAnswer(call ->
                "https://" + HOST + "/" + assets.get("media-asset:" + call.getArgument(0)).get("objectKey") + "?Signature=asset");
        ObjectProvider<AppMediaAssetService> assetProvider = mock(ObjectProvider.class);
        when(assetProvider.getIfAvailable()).thenReturn(mediaAssets);
        when(assetProvider.getObject()).thenReturn(mediaAssets);
        ReflectionTestUtils.setField(security, "appMediaAssets", assetProvider);
        ReflectionTestUtils.setField(security, "mediaAssetServiceProvider", assetProvider);
        IClubPostService clubPosts = mock(IClubPostService.class);
        when(clubPosts.selectClubPostById(CLUB_POST)).thenAnswer(call -> readClubPost());
        ReflectionTestUtils.setField(security, "clubPostService", clubPosts);
        ICommunityPostService communityPosts = mock(ICommunityPostService.class);
        when(communityPosts.activeMediaKeys(COMMUNITY_POST)).thenReturn(List.of(key(1), key(2)));
        ObjectProvider<ICommunityPostService> communityProvider = mock(ObjectProvider.class);
        when(communityProvider.getObject()).thenReturn(communityPosts);
        ReflectionTestUtils.setField(security, "communityPostServiceProvider", communityProvider);

        UmsMemberMapper members = mock(UmsMemberMapper.class);
        UmsMember appOnly = new UmsMember();
        appOnly.setId(MEMBER);
        appOnly.setWxOpenId(""); // iPhone-only:Apple / 手机号 / App 内微信登录
        when(members.selectUmsMemberById(MEMBER)).thenReturn(appOnly);

        outboxTransactions = proxy(new ClubPostMediaReviewTransactionService(outboxMapper));
        ClubPostMapper postMapper = mock(ClubPostMapper.class);
        when(postMapper.selectClubPostById(CLUB_POST)).thenAnswer(call -> readClubPost());
        outbox = new ClubPostMediaReviewServiceImpl(outboxMapper, outboxTransactions, postMapper, members, security,
                callbacks, mock(AlarmService.class));

        recheck = new ContentSafetyRecheckServiceImpl();
        audits = mock(IAuditTaskService.class);
        when(audits.findOpenContentTaskId(anyString(), anyLong())).thenReturn(900L);
        AuditTaskMapper taskMapper = mock(AuditTaskMapper.class);
        AuditTask task = new AuditTask();
        task.setId(900L);
        task.setVersion(1);
        when(taskMapper.selectAuditTaskById(900L)).thenReturn(task);
        ObjectProvider<IAuditTaskService> auditProvider = mock(ObjectProvider.class);
        when(auditProvider.getObject()).thenReturn(audits);
        ReflectionTestUtils.setField(recheck, "mapper", recheckMapper);
        ReflectionTestUtils.setField(recheck, "wx", security);
        ReflectionTestUtils.setField(recheck, "memberMapper", members);
        ReflectionTestUtils.setField(recheck, "auditTaskMapper", taskMapper);
        ReflectionTestUtils.setField(recheck, "auditTaskServiceProvider", auditProvider);
    }

    @AfterEach
    void tearDown()
    {
        server.stop(0);
    }

    // ---------- 俱乐部动态 ----------

    @Test
    void clubPostWithAnApprovedUploadIsSubmittedWithoutANewCallAndTheInboxRowIsDone()
    {
        asset(41L, key(41), "APPROVED", 2);
        long id = seedClubPost("media-asset:41");

        assertEquals(1, outbox.retryDue());

        assertEquals(0, providerCalls.get(), "本版本已审核通过的上传图算已审");
        assertEquals(0, wechatCalls.get());
        assertEquals(2L, outboxNumber("state", id));
        assertEquals(1L, db.queryForObject("SELECT COUNT(*) FROM wx_content_callback_inbox WHERE biz_type=3 AND biz_id=?",
                Long.class, CLUB_POST).longValue());
        assertEquals(2, db.queryForObject("SELECT state FROM wx_content_callback_inbox WHERE biz_id=?", Integer.class,
                CLUB_POST).intValue(), "结论按 trace 认领并落地一次");
        assertEquals(0, db.queryForObject("SELECT del_flag FROM club_post WHERE id=?", Integer.class, CLUB_POST).intValue());
    }

    @Test
    void clubPostWhileTheSecondCheckerIsOffIsMarkedExactlyAsToday()
    {
        properties.setImagesEnabled(false);
        asset(41L, key(41), "APPROVED", 2);
        long id = seedClubPost("media-asset:41");

        assertEquals(0, outbox.retryDue());

        assertEquals("SUBMITTER_IDENTITY_UNAVAILABLE",
                db.queryForObject("SELECT last_error_code FROM club_post_media_review_outbox WHERE id=?", String.class, id));
        assertEquals(0L, db.queryForObject("SELECT COUNT(*) FROM wx_content_callback_inbox", Long.class).longValue());
        assertEquals(0, providerCalls.get());
    }

    // ---------- 复检队列(社区帖文 / 活动) ----------

    @Test
    void postWaitingOnlyForItsPhotosIsReleasedAndTheLaterSubmitCostsNoNewCall()
    {
        long row = queue(AuditTask.BIZ_COMMUNITY_POST, COMMUNITY_POST, photo(1), photo(2));

        assertEquals(1, recheck.runDue());

        assertEquals(2, providerCalls.get());
        assertEquals(ContentSafetyRecheck.STATE_PASSED, recheckNumber("state", row));
        ArgumentCaptor<AuditReviewDTO> review = ArgumentCaptor.forClass(AuditReviewDTO.class);
        verify(audits).review(eq(900L), eq(0L), review.capture());
        assertEquals(AuditTask.STATUS_APPROVED, review.getValue().getStatus());

        // 审核通过后帖文服务按对象 key 补送检(applyAuditDecision → submitMediaCheckOne):复用结论,不再发出去。
        for (int n = 1; n <= 2; n++)
        {
            assertNotNull(security.submitMediaCheckOne(IWxContentSecurityService.BIZ_TYPE_COMMUNITY_POST, COMMUNITY_POST,
                    photo(n), key(n), ""));
        }
        assertEquals(2, providerCalls.get());
        assertEquals(2L, db.queryForObject("SELECT COUNT(*) FROM wx_content_callback_inbox WHERE biz_type=17 AND state=2",
                Long.class).longValue());
    }

    @Test
    void riskyPhotoInTheQueueIsRefusedAndTheAuthorGetsTheExistingRejection()
    {
        riskByKey.put(key(3), "high");
        long row = queue(AuditTask.BIZ_ACTIVITY, 77L, photo(3));

        recheck.runDue();

        assertEquals(ContentSafetyRecheck.STATE_REJECTED, recheckNumber("state", row));
        assertEquals("RISKY", db.queryForObject("SELECT last_error_code FROM content_safety_recheck WHERE id=?", String.class, row));
        ArgumentCaptor<AuditReviewDTO> review = ArgumentCaptor.forClass(AuditReviewDTO.class);
        verify(audits).review(eq(900L), eq(0L), review.capture());
        assertEquals(AuditTask.STATUS_REJECTED, review.getValue().getStatus());
        assertEquals(ContentSafetyRecheckServiceImpl.REASON_RISKY, review.getValue().getReasonText());
    }

    @Test
    void whileTheSecondCheckerIsOffTheQueueRowIsRetriedExactlyAsToday()
    {
        properties.setEnabled(false);
        long row = queue(AuditTask.BIZ_TOPIC, 66L, photo(4));

        recheck.runDue();

        assertEquals(ContentSafetyRecheck.STATE_PENDING, recheckNumber("state", row));
        assertEquals(1, recheckNumber("attempt_count", row));
        assertEquals("MEDIA_UNCHECKABLE",
                db.queryForObject("SELECT last_error_code FROM content_safety_recheck WHERE id=?", String.class, row));
        assertEquals(0, providerCalls.get());
        verify(audits, never()).review(anyLong(), anyLong(), any());
    }

    @Test
    void rowsThatAlreadyUsedUpTheirRetriesAreNotTouched()
    {
        long row = queue(AuditTask.BIZ_TOPIC, 65L, photo(5));
        db.update("UPDATE content_safety_recheck SET state=3,attempt_count=12,last_error_code='MEDIA_UNCHECKABLE' WHERE id=?", row);
        Map<String, Object> before = db.queryForMap("SELECT * FROM content_safety_recheck WHERE id=?", row);

        assertEquals(0, recheck.runDue());

        assertEquals(before, db.queryForMap("SELECT * FROM content_safety_recheck WHERE id=?", row));
        assertEquals(0, providerCalls.get());
    }

    // ---------- helpers ----------

    private long seedClubPost(String images)
    {
        db.update("INSERT INTO club_post VALUES (?,3,0,?)", CLUB_POST, images);
        Integer inserted = new TransactionTemplate(manager).execute(status ->
                outboxTransactions.enqueueUpdatedMedia(CLUB_POST, 3, MEMBER, images));
        assertEquals(1, inserted.intValue());
        return outboxMapper.selectByKey(CLUB_POST, 3, WxContentCallbackInboxServiceImpl.sha256Hex(images)).getId();
    }

    private ClubPost readClubPost()
    {
        return db.queryForObject("SELECT * FROM club_post WHERE id=?", (rs, n) -> {
            ClubPost p = new ClubPost();
            p.setId(rs.getLong("id"));
            p.setVersion(rs.getInt("version"));
            p.setDelFlag(rs.getInt("del_flag"));
            p.setImages(rs.getString("images"));
            return p;
        }, CLUB_POST);
    }

    private long queue(String bizType, long bizId, String... media)
    {
        recheck.enqueue(bizType, bizId, MEMBER, null, List.of(media), false);
        db.update("UPDATE content_safety_recheck SET next_attempt_at=DATE_SUB(NOW(), INTERVAL 1 MINUTE)");
        return db.queryForObject("SELECT id FROM content_safety_recheck WHERE biz_type=? AND biz_id=?", Long.class,
                bizType, bizId);
    }

    private int recheckNumber(String column, long id)
    {
        if (!java.util.Set.of("state", "attempt_count").contains(column)) throw new IllegalArgumentException();
        return db.queryForObject("SELECT " + column + " FROM content_safety_recheck WHERE id=?", Integer.class, id);
    }

    private long outboxNumber(String column, long id)
    {
        if (!java.util.Set.of("state", "attempt_count").contains(column)) throw new IllegalArgumentException();
        return db.queryForObject("SELECT " + column + " FROM club_post_media_review_outbox WHERE id=?", Long.class, id);
    }

    private void asset(Long id, String objectKey, String state, int version)
    {
        Map<String, Object> row = new HashMap<>();
        row.put("id", id);
        row.put("objectKey", objectKey);
        row.put("mediaType", "IMAGE");
        row.put("reviewState", state);
        row.put("version", version);
        assets.put("media-asset:" + id, row);
        assets.put(objectKey, row);
    }

    private static String key(int n)
    {
        return "upload/" + String.format("%032x", n) + ".jpg";
    }

    private static String photo(int n)
    {
        return "https://" + HOST + "/" + key(n) + "?Expires=1&OSSAccessKeyId=k&Signature=s" + n;
    }

    @SuppressWarnings("unchecked")
    private <T> T proxy(T target)
    {
        ProxyFactory factory = new ProxyFactory(target);
        factory.setProxyTargetClass(true);
        factory.addAdvice(new TransactionInterceptor(manager, new AnnotationTransactionAttributeSource()));
        return (T) factory.getProxy();
    }

    private void executeMigration(String name) throws Exception
    {
        Path p = Path.of("sql", name);
        if (!Files.exists(p)) p = Path.of("chengyinhub-admin", "sql", name);
        String fixedScript = Files.readString(p).replaceAll("(?m)^\\s*--.*$", "");
        try (Connection c = source.getConnection(); Statement st = c.createStatement())
        {
            for (String statement : fixedScript.split(";\\s*(?:\\r?\\n|$)"))
            {
                if (statement.isBlank()) continue;
                if (st.execute(statement)) try (ResultSet rows = st.getResultSet())
                {
                    if (rows.getMetaData().getColumnCount() == 1
                            && "assertion_ok".equalsIgnoreCase(rows.getMetaData().getColumnLabel(1)))
                    {
                        assertTrue(rows.next() && rows.getBoolean(1), "Migration metadata assertion failed: " + name);
                    }
                }
            }
        }
    }
}
