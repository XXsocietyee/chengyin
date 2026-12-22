package com.chengyinhub.passwordsignin;

import com.alibaba.druid.filter.stat.StatFilter;
import com.alibaba.druid.pool.DruidDataSource;
import com.alibaba.druid.wall.WallConfig;
import com.alibaba.druid.wall.WallFilter;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.loginpassword.mapper.MemberLoginPasswordMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.impl.AppSessionRegistryServiceImpl;
import com.chengyinhub.business.service.impl.UmsMemberServiceImpl;
import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.SecurityUtils;
import com.chengyinhub.framework.config.RedisConfig;
import com.chengyinhub.framework.web.service.AppLoginService;
import com.chengyinhub.framework.web.service.PasswordSignInLimiter;
import com.chengyinhub.framework.web.service.PasswordSignInService;
import com.chengyinhub.framework.web.service.SmsCodeSender;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mockito.AdditionalAnswers;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerAdapter;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.chengyinhub.passwordsignin.PasswordSignInWeb.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

/**
 * 真 MySQL 8（仓库建表语句）+ 真 Redis，经真实过滤器链走完整流程；只有短信网关是替身。
 *
 * <p>CI 的 backend 任务没有 Redis，所以不在 ci/backend-test.sh 的清单里，要显式打开：
 * {@code CHENGYIN_PASSWORD_SIGN_IN_IT=1 CHENGYIN_PASSWORD_SIGN_IN_IT_REDIS_PORT=6379}，MySQL 连接同 {@link MybatisItDatabase}。
 * 会清空所连 Redis 的 15 号库。</p>
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_PASSWORD_SIGN_IN_IT", matches = "1")
@Timeout(120)
class PasswordSignInMySqlRedisIT {
    private static final String PHONE = "13800000001";
    private static final String UNKNOWN = "13800000009";
    private static final String PASSWORD = "first <pass> & \"word\" 🙂";
    private static final Path REPO = Files.isDirectory(Path.of("chengyinhub-admin/sql")) ? Path.of("") : Path.of("..");

    private static volatile String sentTo;
    private static volatile String sentCode;
    private static PasswordSignInWeb web;
    private static JdbcTemplate jdbc;
    private static StringRedisTemplate redis;

    private int address;
    private long member;

    @BeforeAll
    static void start() throws Exception {
        DriverManagerDataSource plain = new DriverManagerDataSource(MybatisItDatabase.url("password_sign_in"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        jdbc = new JdbcTemplate(plain);
        String base = Files.readString(REPO.resolve("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        Matcher table = Pattern.compile("CREATE TABLE `ums_member` \\(.*?\\n\\)[^;]*;", Pattern.DOTALL).matcher(base);
        assertTrue(table.find());
        jdbc.execute(table.group());
        try (Connection connection = plain.getConnection()) {
            for (String migration : List.of("migration_app_open_id.sql", "migration_20261012_member_password_width.sql",
                    "migration_20261217_member_hero_bg.sql",
                    // 跑两遍：迁移必须可重复执行
                    "migration_20261222_member_login_password.sql", "migration_20261222_member_login_password.sql")) {
                ScriptUtils.executeSqlScript(connection, new FileSystemResource(REPO.resolve("chengyinhub-admin/sql/" + migration)));
            }
        }
        String script = Files.readString(REPO.resolve("chengyinhub-admin/sql/migration_20261222_member_login_password.sql"));
        assertEquals(1, jdbc.queryForObject(script.substring(script.indexOf("SELECT\n"), script.lastIndexOf(';')), Integer.class),
                "迁移自带的结构核对");
        web = new PasswordSignInWeb(Map.of("chengyin.password-sign-in.enabled", "true",
                "CHENGYIN_SMS_ACCESS_KEY_ID", "fixture", "CHENGYIN_SMS_ACCESS_KEY_SECRET", "fixture",
                "CHENGYIN_SMS_SIGN_NAME", "fixture", "CHENGYIN_SMS_TEMPLATE_CODE", "fixture"), Storage.class);
        redis = web.context.getBean(StringRedisTemplate.class);
    }

    @AfterAll
    static void stop() {
        if (web != null) web.close();
        if (jdbc != null) jdbc.execute("DROP DATABASE `" + MybatisItDatabase.databaseName("password_sign_in") + "`");
    }

    @BeforeEach
    void reset() {
        redis.execute((org.springframework.data.redis.core.RedisCallback<Object>) connection -> {
            connection.serverCommands().flushDb();
            return null;
        });
        jdbc.update("DELETE FROM member_login_password");
        jdbc.update("DELETE FROM ums_member");
        member = member(PHONE);
    }

    // ---- 主流程 ----

    @Test
    void setThenSignInWithTheSameSessionLengthAsSmsSignIn() {
        String own = smsSession(member);
        assertEquals(JSONObject.of("enabled", true, "available", true, "set", false, "phoneMasked", "138****0001"),
                web.call(STATUS, own, null).getJSONObject("data"));

        JSONObject saved = set(own, PASSWORD);

        assertEquals(200, saved.getIntValue("code"), saved.toString());
        assertEquals(JSONObject.of("enabled", true, "available", true, "set", true, "phoneMasked", "138****0001"),
                saved.getJSONObject("data"));
        assertFalse(saved.containsKey("token"));
        assertEquals(PHONE, sentTo);
        long before = members();
        JSONObject signedIn = web.signIn(PHONE, PASSWORD, nextAddress());
        assertEquals(200, signedIn.getIntValue("code"), signedIn.toString());
        assertEquals(java.util.Set.of("code", "msg", "token", "data"), signedIn.keySet());
        assertEquals(member, signedIn.getJSONObject("data").getLongValue("id"));
        assertTrue(web.call(STATUS, signedIn.getString("token"), null).getJSONObject("data").getBooleanValue("set"));
        assertEquals(before, members());

        LoginAppUser bySms = stored(own);
        LoginAppUser byPassword = stored(signedIn.getString("token"));
        assertEquals(LoginAppUser.CHANNEL_IOS_APP, byPassword.getLoginChannel());
        assertEquals(bySms.getAbsoluteExpireTime(), byPassword.getAbsoluteExpireTime(), 60_000);
        assertEquals(30 * 86400, redis.getExpire(key(signedIn.getString("token"))), 60);
        assertEquals(30 * 86400, redis.getExpire(key(own)), 60, "保留的会话时限不变");
    }

    @Test
    void passwordsFromTheWebDoNotOpenThisDoorAndAreNotTouched() {
        String web1 = SecurityUtils.encryptPassword("old web password");
        jdbc.update("UPDATE ums_member SET password=? WHERE id=?", web1, member);
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "old web password", nextAddress()));
        set(smsSession(member), PASSWORD);
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "old web password", nextAddress()));
        assertEquals(200, web.signIn(PHONE, PASSWORD, nextAddress()).getIntValue("code"));
        assertEquals(web1, jdbc.queryForObject("SELECT password FROM ums_member WHERE id=?", String.class, member));
    }

    @Test
    void severalAccountsWithOneNumberUseTheOneSmsSignInPicks() {
        long second = member(PHONE);
        UmsMember query = new UmsMember();
        query.setPhone(PHONE);
        long picked = web.context.getBean(IUmsMemberService.class).selectUmsMemberList(query).get(0).getId();
        long other = picked == member ? second : member;
        set(smsSession(other), "password of the other");
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "password of the other", nextAddress()));
        set(smsSession(picked), PASSWORD);
        assertEquals(picked, web.signIn(PHONE, PASSWORD, nextAddress()).getJSONObject("data").getLongValue("id"));
    }

    @Test
    void frozenDeletedAndUnlinkedAccounts() {
        set(smsSession(member), PASSWORD);
        jdbc.update("UPDATE ums_member SET status=2 WHERE id=?", member);
        assertError("ACCOUNT_FROZEN", web.signIn(PHONE, PASSWORD, nextAddress()));
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "wrong password", nextAddress()));
        jdbc.update("UPDATE ums_member SET status=1, del_flag=2 WHERE id=?", member);
        assertError("ACCOUNT_DELETED", web.signIn(PHONE, PASSWORD, nextAddress()));
        long noPhone = member(null);
        String session = smsSession(noPhone);
        assertError("PASSWORD_PHONE_REQUIRED", web.call(SEND_CODE, session, null));
        assertError("PASSWORD_PHONE_REQUIRED", web.call(SET, session, Map.of("code", "123456", "password", PASSWORD)));
    }

    @Test
    void theCodeIsSingleUseAndTheSmsLimitsApply() {
        String own = smsSession(member);
        assertEquals("验证码已发送", web.call(SEND_CODE, own, null).getString("msg"));
        assertError("SMS_NOT_SENT", web.call(SEND_CODE, own, null));
        assertError("SMS_CODE_INCORRECT", web.call(SET, own, Map.of("code", "000000", "password", PASSWORD)));
        assertError("PASSWORD_INVALID", web.call(SET, own, Map.of("code", sentCode, "password", "12345678")));
        assertEquals(0, rows());
        assertEquals(200, web.call(SET, own, Map.of("code", sentCode, "password", PASSWORD)).getIntValue("code"), "前面的失败没有用掉验证码");
        assertError("SMS_CODE_INCORRECT", web.call(SET, own, Map.of("code", sentCode, "password", "another password")));
    }

    // ---- 猜密码 ----

    @Test
    void parallelTriesGetNoMoreThanFiveGuesses() throws Exception {
        set(smsSession(member), PASSWORD);
        for (String phone : List.of(PHONE, UNKNOWN)) {
            List<JSONObject> answers = parallel(40, () -> web.signIn(phone, "wrong password", nextAddress()));
            assertEquals(5, answers.stream().filter(a -> "PASSWORD_INCORRECT".equals(a.getString("errorCode"))).count(), phone);
            assertEquals(35, answers.stream().filter(a -> "PASSWORD_LOCKED".equals(a.getString("errorCode"))).count(), phone);
            JSONObject locked = web.signIn(phone, PASSWORD, nextAddress());
            assertError("PASSWORD_LOCKED", locked);
            assertEquals(600, locked.getJSONObject("data").getIntValue("retryAfterSeconds"), 10, phone);
        }
    }

    @Test
    void theLockStartsAtTheFifthTryAndEndsByItself() {
        set(smsSession(member), PASSWORD);
        String counter = "password_sign_in_phone_" + PHONE;
        for (int i = 0; i < 4; i++) assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "wrong password", nextAddress()));
        redis.expire(counter, 5, TimeUnit.SECONDS);
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "wrong password", nextAddress()));
        assertEquals(600, redis.getExpire(counter), 5, "第五次错才开始算 10 分钟");
        redis.expire(counter, 20, TimeUnit.MILLISECONDS);
        await(() -> !Boolean.TRUE.equals(redis.hasKey(counter)));
        assertEquals(200, web.signIn(PHONE, PASSWORD, nextAddress()).getIntValue("code"));
    }

    @Test
    void aSuccessClearsTheCount() {
        set(smsSession(member), PASSWORD);
        for (int round = 0; round < 3; round++) {
            for (int i = 0; i < 4; i++) assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "wrong password", nextAddress()));
            assertEquals(200, web.signIn(PHONE, PASSWORD, nextAddress()).getIntValue("code"));
        }
    }

    /** App 还会带 deviceName 与 systemVersion（#470）：记进会话供登录设备列表用，回包与失败计数不变。用应用自己的 Jackson 2 配置。 */
    @Test
    void unknownFieldsAreIgnoredAndAWrongPasswordStillCountsOnce() {
        List<String> json = web.context.getBean(RequestMappingHandlerAdapter.class).getMessageConverters().stream()
                .map(converter -> converter.getClass().getSimpleName()).toList();
        assertTrue(json.contains("MappingJackson2HttpMessageConverter") && !json.contains("JacksonJsonHttpMessageConverter"), json.toString());
        set(smsSession(member), PASSWORD);
        String counter = "password_sign_in_phone_" + PHONE;

        JSONObject plain = web.signIn(PHONE, PASSWORD, nextAddress());
        JSONObject extra = web.call(SIGN_IN, null, nextAddress(), Map.of("phone", PHONE, "password", PASSWORD,
                "deviceName", "iPhone 17", "systemVersion", "27.0"));
        assertEquals(200, extra.getIntValue("code"), extra.toString());
        LoginAppUser named = stored(extra.getString("token"));
        assertEquals("iPhone 17", named.getDeviceName());
        assertEquals("iOS 27.0", named.getSystemVersion());
        assertNull(stored(plain.getString("token")).getDeviceName());
        assertNotNull(extra.remove("token"));
        plain.remove("token");
        assertEquals(plain, extra);
        assertFalse(Boolean.TRUE.equals(redis.hasKey(counter)), "登录成功清零");

        for (int tries = 1; tries <= 5; tries++) {
            assertError("PASSWORD_INCORRECT", web.call(SIGN_IN, null, nextAddress(), Map.of("phone", PHONE,
                    "password", "wrong password", "deviceName", "iPhone 17", "systemVersion", "27.0")));
            assertEquals(Integer.toString(tries), redis.opsForValue().get(counter));
        }
        assertError("PASSWORD_LOCKED", web.signIn(PHONE, PASSWORD, nextAddress()));
    }

    @Test
    void oneAddressGetsTenTriesAMinute() {
        for (int i = 0; i < 10; i++) {
            assertError("PASSWORD_INCORRECT", web.signIn("1380000010" + i, "wrong password", "198.51.100.7"));
        }
        JSONObject locked = web.signIn("13800000200", "wrong password", "198.51.100.7");
        assertError("PASSWORD_LOCKED", locked);
        assertEquals(60, locked.getJSONObject("data").getIntValue("retryAfterSeconds"), 5);
        assertFalse(Boolean.TRUE.equals(redis.hasKey("password_sign_in_phone_13800000200")), "被地址限制挡下的不占号码的次数");
        assertError("PASSWORD_INCORRECT", web.signIn("13800000200", "wrong password", "198.51.100.8"));
    }

    // ---- 会话 ----

    @Test
    void aNewPasswordEndsEveryOtherSessionAndKeepsTheOneThatSetIt() {
        set(smsSession(member), PASSWORD);
        String own = web.signIn(PHONE, PASSWORD, nextAddress()).getString("token");
        String phone2 = smsSession(member);
        String miniProgram = session(member, LoginAppUser.CHANNEL_MINI_PROGRAM);
        String stranger = smsSession(member("13800000002"));

        assertEquals(200, set(own, "second password").getIntValue("code"));

        for (String ended : List.of(phone2, miniProgram)) {
            assertEquals(401, web.raw(STATUS, ended, "203.0.113.1", null).getStatus());
            assertFalse(Boolean.TRUE.equals(redis.hasKey(key(ended))));
        }
        for (String alive : List.of(own, stranger)) assertEquals(200, web.call(STATUS, alive, null).getIntValue("code"));
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, PASSWORD, nextAddress()));
        assertEquals(200, web.signIn(PHONE, "second password", nextAddress()).getIntValue("code"));
        web.context.getBean(IAppSessionRegistryService.class).revokeAll(member);
        assertEquals(401, web.raw(STATUS, own, "203.0.113.1", null).getStatus(), "保留的会话仍在名单里，之后照样能撤销");
    }

    /** App 会在设置密码的同时发别的请求；任何一个收到 401 都会让用户被退出。 */
    @Test
    void otherRequestsOfTheKeptSessionNeverSee401() throws Exception {
        String own = smsSession(member);
        AtomicBoolean done = new AtomicBoolean();
        ExecutorService threads = Executors.newFixedThreadPool(6);
        try {
            List<Future<Integer>> readers = new ArrayList<>();
            for (int i = 0; i < 6; i++) {
                readers.add(threads.submit(() -> {
                    int calls = 0;
                    while (!done.get()) {
                        assertEquals(200, web.raw(STATUS, own, "203.0.113.1", null).getStatus());
                        calls++;
                    }
                    return calls;
                }));
            }
            LoginAppUser current = stored(own);
            com.chengyinhub.framework.web.service.AppTokenService tokens =
                    web.context.getBean(com.chengyinhub.framework.web.service.AppTokenService.class);
            for (int i = 0; i < 400; i++) {
                tokens.endOtherSessions(current);
                Thread.sleep(3); // 真实间隔至少是一次短信；一个请求内不会遇到两次
            }
            done.set(true);
            int calls = 0;
            for (Future<Integer> reader : readers) calls += reader.get(30, TimeUnit.SECONDS);
            assertTrue(calls > 200, "并发请求太少，证明不了什么：" + calls);
        } finally {
            done.set(true);
            threads.shutdownNow();
        }
    }

    /** 旧密码刚比对通过、新密码随后生效：不能留下一个用旧密码换来的会话。 */
    @Test
    void aSignInWithTheOldPasswordCannotSlipThroughWhileItIsBeingChanged() throws Exception {
        String own = smsSession(member);
        set(own, PASSWORD);
        try (Connection changing = jdbc.getDataSource().getConnection()) {
            changing.setAutoCommit(false);
            try (PreparedStatement update = changing.prepareStatement("UPDATE member_login_password SET password_hash=? WHERE member_id=?")) {
                update.setBytes(1, SecurityUtils.encryptPassword("second password").getBytes(StandardCharsets.US_ASCII));
                update.setLong(2, member);
                update.executeUpdate();
            }
            CompletableFuture<JSONObject> signIn = CompletableFuture.supplyAsync(() -> web.signIn(PHONE, PASSWORD, nextAddress()));
            await(() -> jdbc.queryForObject("SELECT COUNT(*) FROM performance_schema.data_lock_waits", Integer.class) > 0);
            assertFalse(signIn.isDone());
            web.context.getBean(com.chengyinhub.framework.web.service.AppTokenService.class).endOtherSessions(stored(own));
            changing.commit();
            assertError("PASSWORD_INCORRECT", signIn.get(20, TimeUnit.SECONDS));
        }
    }

    @Test
    void ifTheSessionIsAlreadyGoneThePasswordDoesNotChange() {
        String own = smsSession(member);
        LoginAppUser current = stored(own);
        web.call(SEND_CODE, own, null);
        redis.delete(key(own));
        ServiceException refused = assertThrows(ServiceException.class, () ->
                web.context.getBean(PasswordSignInService.class).set(current, sentCode, PASSWORD, "203.0.113.1"));
        assertEquals(401, refused.getCode());
        assertEquals(0, rows());
        assertFalse(Boolean.TRUE.equals(redis.hasKey(key(own))), "已退出的会话不会被写回来");
    }

    // ---- 不泄露 ----

    /** Druid 把每条 SQL 都当慢 SQL 连参数打印，MyBatis 与 Spring 开到 TRACE。 */
    @Test
    void nothingSecretReachesTheLogs() {
        String secret = "Secret <9f3a> & more";
        try (Logs logs = new Logs()) {
            set(smsSession(member), secret);
            web.signIn(PHONE, secret, nextAddress());
            web.signIn(PHONE, secret + "x", nextAddress());
            String hash = new String(jdbc.queryForObject("SELECT password_hash FROM member_login_password", byte[].class), StandardCharsets.US_ASCII);
            String text = logs.text();
            assertTrue(text.contains("slow sql"), "对照：Druid 慢 SQL 日志确实打开了");
            assertTrue(text.contains("insert into member_login_password"), "对照：写入语句确实被记录了");
            assertTrue(hash.startsWith("$2"));
            for (String hidden : List.of(secret, "9f3a", sentCode, hash)) {
                assertFalse(text.contains(hidden), () -> "日志里出现了不该有的内容：" + text.lines().filter(l -> l.contains(hidden)).toList());
            }
        }
    }

    // ---- 夹具 ----

    private JSONObject set(String session, String password) {
        redis.delete("sms_limit_phone_" + PHONE);
        JSONObject sent = web.call(SEND_CODE, session, nextAddress(), null);
        assertEquals(200, sent.getIntValue("code"), sent.toString());
        return web.call(SET, session, nextAddress(), Map.of("code", sentCode, "password", password));
    }

    private static void assertError(String errorCode, JSONObject answer) {
        assertEquals(errorCode, answer.getString("errorCode"), answer.toString());
        assertEquals(500, answer.getIntValue("code"));
        assertFalse(answer.containsKey("token"));
    }

    private static String smsSession(long memberId) {
        return session(memberId, LoginAppUser.CHANNEL_IOS_APP);
    }

    /** 与 /api/login/phone 同一个签发方法。没有手机号的会员借 unionid 登录。 */
    private static String session(long memberId, String channel) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        try {
            UmsMember row = web.context.getBean(IUmsMemberService.class).selectUmsMemberById(memberId);
            AppLoginService login = web.context.getBean(AppLoginService.class);
            return row.getPhone() == null ? login.loginByMember(row, "wechat", null, row.getUnionId(), channel)
                    : login.loginByMember(row, "phone", row.getPhone(), null, channel);
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }

    private static LoginAppUser stored(String jwt) {
        return web.context.getBean(RedisCache.class).getCacheObject(key(jwt));
    }

    private static String key(String jwt) {
        String claims = new String(java.util.Base64.getUrlDecoder().decode(jwt.split("\\.")[1]), StandardCharsets.UTF_8);
        return CacheConstants.LOGIN_APP_TOKEN_KEY + com.alibaba.fastjson2.JSON.parseObject(claims).values().iterator().next();
    }

    private static long member(String phone) {
        jdbc.update("INSERT INTO ums_member(phone, union_id, nickname, role, user_type, status, del_flag) VALUES(?,?,'fixture','player',1,1,0)",
                phone, "union-" + java.util.UUID.randomUUID());
        return jdbc.queryForObject("SELECT MAX(id) FROM ums_member", Long.class);
    }

    private static long members() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM ums_member", Long.class);
    }

    private static int rows() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM member_login_password", Integer.class);
    }

    private synchronized String nextAddress() {
        address++;
        return "10.1." + address / 250 + "." + (address % 250 + 1);
    }

    private static <T> List<T> parallel(int times, Callable<T> call) throws Exception {
        ExecutorService threads = Executors.newFixedThreadPool(times);
        CountDownLatch go = new CountDownLatch(1);
        try {
            List<Future<T>> running = new ArrayList<>();
            for (int i = 0; i < times; i++) {
                running.add(threads.submit(() -> {
                    go.await();
                    return call.call();
                }));
            }
            go.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> one : running) results.add(one.get(60, TimeUnit.SECONDS));
            return results;
        } finally {
            threads.shutdownNow();
        }
    }

    private static void await(java.util.function.BooleanSupplier condition) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (!condition.getAsBoolean()) {
            assertTrue(System.nanoTime() < deadline, "等待超时");
            Thread.onSpinWait();
        }
    }

    @Configuration
    @Import({RedisCache.class, AppSessionRegistryServiceImpl.class, AppLoginService.class,
            PasswordSignInLimiter.class, SmsVerificationService.class})
    static class Storage {
        @Bean
        LettuceConnectionFactory redisConnectionFactory() {
            LettuceConnectionFactory factory = new LettuceConnectionFactory("127.0.0.1",
                    Integer.parseInt(System.getenv("CHENGYIN_PASSWORD_SIGN_IN_IT_REDIS_PORT")));
            factory.setDatabase(15);
            return factory;
        }

        @Bean RedisTemplate<Object, Object> redisTemplate(LettuceConnectionFactory factory) { return new RedisConfig().redisTemplate(factory); }
        @Bean StringRedisTemplate stringRedisTemplate(LettuceConnectionFactory factory) { return new StringRedisTemplate(factory); }
        @Bean ISysConfigService config() { return mock(ISysConfigService.class); }

        @Bean
        SmsCodeSender sender() {
            return (id, secret, sign, template, phone, code) -> {
                sentTo = phone;
                sentCode = code;
                return true;
            };
        }

        @Bean(destroyMethod = "close")
        DruidDataSource dataSource() {
            WallConfig rules = new WallConfig();
            rules.setMultiStatementAllow(false);
            WallFilter wall = new WallFilter();
            wall.setDbType("mysql");
            wall.setConfig(rules);
            StatFilter slow = new StatFilter();
            slow.setLogSlowSql(true);
            slow.setSlowSqlMillis(0);
            DruidDataSource pool = new DruidDataSource();
            pool.setUrl(MybatisItDatabase.url("password_sign_in"));
            pool.setUsername(MybatisItDatabase.user());
            pool.setPassword(MybatisItDatabase.password());
            pool.setMaxActive(20);
            pool.setProxyFilters(List.of(slow, wall));
            return pool;
        }

        @Bean PlatformTransactionManager transactions(DataSource source) { return new DataSourceTransactionManager(source); }

        @Bean
        SqlSessionTemplate sql(DataSource source) throws Exception {
            SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
            factory.setDataSource(source);
            factory.setTypeAliasesPackage("com.chengyinhub.business.domain");
            factory.setMapperLocations(new ClassPathResource("mapper/business/UmsMemberMapper.xml"),
                    new ClassPathResource("mapper/loginpassword/MemberLoginPasswordMapper.xml"));
            return new SqlSessionTemplate(factory.getObject());
        }

        @Bean UmsMemberMapper memberMapper(SqlSessionTemplate sql) { return sql.getMapper(UmsMemberMapper.class); }
        @Bean MemberLoginPasswordMapper passwords(SqlSessionTemplate sql) { return sql.getMapper(MemberLoginPasswordMapper.class); }

        /** 真实现；包一层接口替身，免得容器去注入它与本流程无关的依赖。 */
        @Bean
        IUmsMemberService members(UmsMemberMapper mapper) {
            UmsMemberServiceImpl real = new UmsMemberServiceImpl();
            ReflectionTestUtils.setField(real, "umsMemberMapper", mapper);
            return mock(IUmsMemberService.class, org.mockito.Mockito.withSettings().stubOnly()
                    .defaultAnswer(AdditionalAnswers.delegatesTo(real)));
        }
    }
}
