package com.chengyinhub.passwordsignin;

import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.loginpassword.mapper.MemberLoginPasswordMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.SecurityUtils;
import com.chengyinhub.framework.web.service.AppLoginService;
import com.chengyinhub.framework.web.service.AppTokenService;
import com.chengyinhub.framework.web.service.PasswordSignInLimiter;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.web.controller.api.ApiConfigController;
import com.chengyinhub.web.controller.api.ApiPasswordSignInController;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.MockedStatic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static com.chengyinhub.passwordsignin.PasswordSignInWeb.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** HTTP 层与失败分支；计数、会话和 SQL 的真实行为由 {@link PasswordSignInMySqlRedisIT} 验证。 */
class PasswordSignInTest {
    private static final long MEMBER = 42L;
    private static final String PHONE = "13800000001";
    private static final String CODE = "864209";
    private static final Map<String, Object> CACHE = new ConcurrentHashMap<>();
    private static final Map<Long, String> HASHES = new ConcurrentHashMap<>();
    private static PasswordSignInWeb web;

    private UmsMember member;
    private String token;

    @BeforeAll
    static void start() throws Exception {
        web = new PasswordSignInWeb(Map.of("chengyin.password-sign-in.enabled", "true"), Storage.class);
    }

    @AfterAll
    static void stop() {
        web.close();
    }

    @BeforeEach
    void reset() {
        CACHE.clear();
        HASHES.clear();
        member = new UmsMember();
        member.setId(MEMBER);
        member.setPhone(PHONE);
        member.setStatus(1L);
        member.setDelFlag(0);
        prepare(web);
        token = session(web);
    }

    private void prepare(PasswordSignInWeb target) {
        IUmsMemberService members = target.context.getBean(IUmsMemberService.class);
        MemberLoginPasswordMapper passwords = target.context.getBean(MemberLoginPasswordMapper.class);
        PasswordSignInLimiter limiter = target.context.getBean(PasswordSignInLimiter.class);
        SmsVerificationService sms = target.context.getBean(SmsVerificationService.class);
        org.mockito.Mockito.reset(members, passwords, limiter, sms);
        when(members.selectUmsMemberById(MEMBER)).thenReturn(member);
        when(members.selectUmsMemberList(any())).thenAnswer(call ->
                PHONE.equals(call.<UmsMember>getArgument(0).getPhone()) ? List.of(member) : List.of());
        when(passwords.selectHash(anyLong())).thenAnswer(call -> HASHES.get(call.<Long>getArgument(0)));
        when(passwords.selectHashForUpdate(anyLong())).thenAnswer(call -> HASHES.get(call.<Long>getArgument(0)));
        when(passwords.save(anyLong(), any())).thenAnswer(call -> {
            HASHES.put(call.getArgument(0), new String(call.<byte[]>getArgument(1), StandardCharsets.US_ASCII));
            return 1;
        });
        when(sms.verify(eq(PHONE), eq(CODE), anyString())).thenReturn(true);
    }

    private static String session(PasswordSignInWeb target) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        AppUser appUser = new AppUser();
        appUser.setUserId(MEMBER);
        LoginAppUser user = new LoginAppUser(appUser);
        user.setUserId(MEMBER);
        user.setSessionEpoch(1L);
        try {
            return target.context.getBean(AppTokenService.class).createAppToken(user);
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }

    private JSONObject set(String password) {
        return web.call(SET, token, Map.of("code", CODE, "password", password));
    }

    private static void assertError(String errorCode, JSONObject answer) {
        assertEquals(errorCode, answer.getString("errorCode"), answer.toString());
        assertEquals(500, answer.getIntValue("code"));
        assertFalse(answer.containsKey("token"));
    }

    // ---- 密码原样通过过滤器 ----

    @ParameterizedTest
    @ValueSource(strings = {"<script>alert(1)</script>", "a<b>c</b>&amp;&\"'d", "  spaces around  ", "back\\slash\"quote'",
            "emoji🙂🚶‍♀️pass", "城市 <漫步> & 记忆", "%3Cb%3E+plus%20", "Zoë\u0301 naïve"})
    void whatWasSetIsAcceptedAtSignIn(String password) {
        assertEquals(200, set(password).getIntValue("code"));
        assertTrue(SecurityUtils.matchesPassword(password, HASHES.get(MEMBER)),
                "存下的就是用户输入的原文");
        assertEquals(200, web.signIn(PHONE, password, "203.0.113.1").getIntValue("code"));
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, password.strip() + "x", "203.0.113.1"));
    }

    /** 负控：不排除这两个地址时，过滤器确实会改掉密码。 */
    @Test
    void withoutTheExclusionTheXssFilterWouldChangeThePassword() throws Exception {
        try (PasswordSignInWeb filtered = new PasswordSignInWeb(Map.of("chengyin.password-sign-in.enabled", "true",
                "xss.excludes", "/system/notice"), Storage.class)) {
            prepare(filtered);
            String password = "a<script>b</script>cdefgh";
            filtered.call(SET, session(filtered), Map.of("code", CODE, "password", password));
            String stored = HASHES.get(MEMBER);
            assertTrue(stored == null || !SecurityUtils.matchesPassword(password, stored));
        }
    }

    // ---- 登录 ----

    @Test
    void unknownNumberNoPasswordAndWrongPasswordLookTheSameAndEachRunOneBcrypt() {
        for (int kind = 0; kind < 6; kind++) {
            HASHES.clear();
            if (kind >= 2) HASHES.put(MEMBER, SecurityUtils.encryptPassword("right password"));
            Map<String, String> body = switch (kind) {
                case 0 -> Map.of("phone", "13800000009", "password", "whatever 1");
                case 1, 2 -> Map.of("phone", PHONE, "password", "whatever 1");
                case 3 -> Map.of("phone", "not a number", "password", "whatever 1");
                case 4 -> Map.of("phone", PHONE);
                default -> Map.of("phone", PHONE, "password", "right password" + "x".repeat(60));
            };
            MemberLoginPasswordMapper passwords = web.context.getBean(MemberLoginPasswordMapper.class);
            clearInvocations(passwords);
            try (MockedStatic<SecurityUtils> utils = mockStatic(SecurityUtils.class, CALLS_REAL_METHODS)) {
                JSONObject answer = web.call(SIGN_IN, null, body);
                assertError("PASSWORD_INCORRECT", answer);
                assertEquals("手机号或密码错误", answer.getString("msg"));
                assertEquals(java.util.Set.of("code", "msg", "errorCode"), answer.keySet());
                utils.verify(() -> SecurityUtils.matchesPassword(any(), any()), times(1));
            }
            verify(passwords, times(1)).selectHash(anyLong());
        }
        verify(web.context.getBean(IUmsMemberService.class), never()).insertUmsMember(any());
    }

    /**
     * App 在 JSON 请求体里带 deviceName / systemVersion（#470）：经应用自己的 JSON 配置读出，
     * 与其他登录同样清洗、限长后记进会话，供登录设备列表展示。不带时照常登录、显示为未知设备。
     */
    @Test
    void deviceFieldsInTheJsonBodyReachTheSessionCleanedAndOptional() throws Exception {
        set("right password");
        AppLoginService login = web.context.getBean(AppLoginService.class);
        // 登录服务本身是替身；这里转给真实的 AppTokenService 建会话，与生产 loginByMember 的最后一步相同。
        // 密码登录调用的重载是包内可见，只能经反射打桩。
        Method sixArgs = AppLoginService.class.getDeclaredMethod("loginByMember", UmsMember.class, String.class,
                String.class, String.class, String.class, Long.class);
        sixArgs.setAccessible(true);
        sixArgs.invoke(doAnswer(call -> {
            AppUser appUser = new AppUser();
            appUser.setUserId(MEMBER);
            LoginAppUser user = new LoginAppUser(MEMBER, appUser);
            user.setSessionEpoch(call.getArgument(5));
            user.setLoginChannel(LoginAppUser.CHANNEL_IOS_APP);
            return web.context.getBean(AppTokenService.class).createAppToken(user);
        }).when(login), any(), eq("phone"), eq(PHONE), isNull(), eq(LoginAppUser.CHANNEL_IOS_APP), any());
        try {
            JSONObject named = web.call(SIGN_IN, null, "203.0.113.1", Map.of("phone", PHONE, "password", "right password",
                    "deviceName", "  iPhone\t17 <Pro>\u0000" + "x".repeat(60), "systemVersion", "27.0"));
            assertEquals(200, named.getIntValue("code"), named.toString());
            LoginAppUser session = sessionOf(named);
            assertEquals(("iPhone 17 Pro" + "x".repeat(60)).substring(0, 40), session.getDeviceName());
            assertEquals("iOS 27.0", session.getSystemVersion());

            JSONObject junk = web.call(SIGN_IN, null, "203.0.113.1", Map.of("phone", PHONE, "password", "right password",
                    "deviceName", "<>", "systemVersion", "27.0; drop"));
            assertEquals(200, junk.getIntValue("code"), junk.toString());
            assertNull(sessionOf(junk).getDeviceName());
            assertNull(sessionOf(junk).getSystemVersion());

            JSONObject plain = web.signIn(PHONE, "right password", "203.0.113.1");
            assertEquals(200, plain.getIntValue("code"), plain.toString());
            assertNull(sessionOf(plain).getDeviceName(), "旧版 App 不带字段：未知设备");
            assertEquals(java.util.Set.of("code", "msg", "token", "data"), named.keySet(), "回包不变");
        } finally {
            org.mockito.Mockito.reset(login);
        }
    }

    /** 回包 JWT 指向的会话缓存。 */
    private static LoginAppUser sessionOf(JSONObject answer) {
        String jwt = answer.getString("token");
        assertNotNull(jwt, answer.toString());
        String claims = new String(java.util.Base64.getUrlDecoder().decode(jwt.split("\\.")[1]), StandardCharsets.UTF_8);
        String uuid = String.valueOf(com.alibaba.fastjson2.JSON.parseObject(claims).values().iterator().next());
        LoginAppUser session = (LoginAppUser) CACHE.get(com.chengyinhub.common.constant.CacheConstants.LOGIN_APP_TOKEN_KEY + uuid);
        assertNotNull(session);
        return session;
    }

    /** 太长的输入会被 BCrypt 截断成同一个密码，必须拒绝。 */
    @Test
    void aLongerPasswordSharingTheFirst72BytesIsNotAccepted() {
        String password = "城市".repeat(12);
        assertEquals(200, set(password).getIntValue("code"));
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, password + "extra", "203.0.113.1"));
    }

    @Test
    void frozenAndDeletedAreToldOnlyAfterTheRightPassword() {
        set("right password");
        member.setStatus(2L);
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "wrong password", "203.0.113.1"));
        JSONObject frozen = web.signIn(PHONE, "right password", "203.0.113.1");
        assertError("ACCOUNT_FROZEN", frozen);
        assertEquals("账号已被冻结", frozen.getString("msg"));
        member.setStatus(1L);
        member.setDelFlag(2);
        assertError("PASSWORD_INCORRECT", web.signIn(PHONE, "wrong password", "203.0.113.1"));
        JSONObject deleted = web.signIn(PHONE, "right password", "203.0.113.1");
        assertError("ACCOUNT_DELETED", deleted);
        assertEquals("账号已删除", deleted.getString("msg"));
    }

    @Test
    void lockedAnswersCarryTheWaitAndNothingIsCompared() {
        set("right password");
        PasswordSignInLimiter limiter = web.context.getBean(PasswordSignInLimiter.class);
        when(limiter.takeForPhone(PHONE)).thenReturn(599L);
        JSONObject answer = web.signIn(PHONE, "right password", "203.0.113.1");
        assertError("PASSWORD_LOCKED", answer);
        assertEquals(599, answer.getJSONObject("data").getIntValue("retryAfterSeconds"));
        when(limiter.takeForAddress("203.0.113.7")).thenReturn(30L);
        assertError("PASSWORD_LOCKED", web.signIn("13800000009", "right password", "203.0.113.7"));
        verify(limiter, never()).takeForPhone("13800000009");
    }

    @Test
    void withoutRedisTheSignInIsRefused() {
        LettuceConnectionFactory dead = new LettuceConnectionFactory("127.0.0.1", 1);
        dead.afterPropertiesSet();
        dead.start();
        try {
            PasswordSignInLimiter limiter = new PasswordSignInLimiter(new StringRedisTemplate(dead));
            assertThrows(PasswordSignInLimiter.Unavailable.class, () -> limiter.takeForPhone(PHONE));
            assertThrows(PasswordSignInLimiter.Unavailable.class, () -> limiter.takeForAddress("203.0.113.1"));
            assertThrows(PasswordSignInLimiter.Unavailable.class, () -> limiter.clearPhone(PHONE));
        } finally {
            dead.destroy();
        }
        set("right password");
        doThrow(new PasswordSignInLimiter.Unavailable()).when(web.context.getBean(PasswordSignInLimiter.class)).takeForPhone(PHONE);
        assertError("PASSWORD_SIGN_IN_UNAVAILABLE", web.signIn(PHONE, "right password", "203.0.113.1"));
    }

    // ---- 设置 ----

    @Test
    void everyFailureOfSettingHasItsCodeAndStoresNothing() {
        assertError("SMS_CODE_INCORRECT", web.call(SET, token, Map.of("code", "000000", "password", "right password")));
        assertError("SMS_CODE_INCORRECT", web.call(SET, token, Map.of("password", "right password")));
        SmsVerificationService sms = web.context.getBean(SmsVerificationService.class);
        clearInvocations(sms);
        assertError("PASSWORD_INVALID", set("short"));
        assertError("PASSWORD_INVALID", set(PHONE));
        assertError("PASSWORD_INVALID", web.call(SET, token, Map.of("code", CODE)));
        verifyNoInteractions(sms);
        member.setPhone("");
        assertError("PASSWORD_PHONE_REQUIRED", set("right password"));
        assertError("PASSWORD_PHONE_REQUIRED", web.call(SEND_CODE, token, null));
        assertTrue(HASHES.isEmpty());
    }

    @Test
    void theCodeGoesToTheBoundNumberWhateverTheClientSends() {
        SmsVerificationService sms = web.context.getBean(SmsVerificationService.class);
        SmsVerificationService.SendResult busy = mock(SmsVerificationService.SendResult.class);
        when(busy.getMessage()).thenReturn("发送过于频繁，请稍后再试");
        when(sms.send(PHONE, "203.0.113.1")).thenReturn(busy);
        JSONObject answer = web.call(SEND_CODE, token, Map.of("phone", "13800000009"));
        assertError("SMS_NOT_SENT", answer);
        assertEquals("发送过于频繁，请稍后再试", answer.getString("msg"));
        verify(sms, never()).send(eq("13800000009"), any());
    }

    /** 审计#20:短信服务自己的拒绝(太勤、今日上限)把 errorCode 原样转给 App;其余没发出去仍是 SMS_NOT_SENT。 */
    @Test
    void sendCodePassesTheSmsServiceRefusalCodeOnAndKeepsTheMessage() {
        SmsVerificationService sms = web.context.getBean(SmsVerificationService.class);
        Map<String, String> cases = new java.util.LinkedHashMap<>();
        cases.put("SMS_RATE_LIMITED", "SMS_RATE_LIMITED");
        cases.put("SMS_DAILY_LIMIT", "SMS_DAILY_LIMIT");
        cases.put("SMS_SEND_FAILED", "SMS_NOT_SENT");
        cases.put("SMS_NOT_CONFIGURED", "SMS_NOT_SENT");
        for (Map.Entry<String, String> c : cases.entrySet()) {
            SmsVerificationService.SendResult refused = mock(SmsVerificationService.SendResult.class);
            when(refused.getErrorCode()).thenReturn(c.getKey());
            when(refused.getMessage()).thenReturn("短信服务原话:" + c.getKey());
            when(sms.send(eq(PHONE), any())).thenReturn(refused);
            JSONObject answer = web.call(SEND_CODE, token, null);
            assertError(c.getValue(), answer);
            assertEquals("短信服务原话:" + c.getKey(), answer.getString("msg"), "msg 照旧是短信服务的原话");
        }
    }

    @Test
    void sendCodeWithoutABoundNumberAnswersTheSameWhateverTheSmsLimitsSay() {
        SmsVerificationService sms = web.context.getBean(SmsVerificationService.class);
        SmsVerificationService.SendResult limited = mock(SmsVerificationService.SendResult.class);
        when(limited.getErrorCode()).thenReturn("SMS_DAILY_LIMIT");
        when(sms.send(any(), any())).thenReturn(limited);
        member.setPhone("");
        JSONObject answer = web.call(SEND_CODE, token, Map.of("phone", PHONE));
        assertError("PASSWORD_PHONE_REQUIRED", answer);
        assertEquals("请先绑定手机号", answer.getString("msg"));
        verify(sms, never()).send(any(), any());
    }

    @Test
    void statusTellsWhatIsMissing() {
        assertEquals(JSONObject.of("enabled", true, "available", true, "set", false, "phoneMasked", "138****0001"),
                web.call(STATUS, token, null).getJSONObject("data"));
        set("right password");
        assertTrue(web.call(STATUS, token, Map.of()).getJSONObject("data").getBooleanValue("set"));
        member.setPhone(null);
        JSONObject data = web.call(STATUS, token, null).getJSONObject("data");
        assertFalse(data.getBooleanValue("available"));
        assertNull(data.get("phoneMasked"));
    }

    // ---- 会话与开关 ----

    @Test
    void onlyTheSignInRouteIsOpenWithoutASession() {
        for (String path : List.of(STATUS, SEND_CODE, SET, SIGN_IN + "/extra", "/api/user/login-password")) {
            MockHttpServletResponse response = web.raw(path, null, "203.0.113.1", "{}");
            assertEquals(401, response.getStatus(), path);
        }
        assertEquals(200, web.raw(SIGN_IN, null, "203.0.113.1", "{}").getStatus());
    }

    @Test
    void switchIsOffByDefaultAndThenNothingHappens() throws Exception {
        try (PasswordSignInWeb off = new PasswordSignInWeb(Map.of(), Storage.class)) {
            prepare(off);
            String own = session(off);
            assertError("PASSWORD_SIGN_IN_DISABLED", off.signIn(PHONE, "right password", "203.0.113.1"));
            assertError("PASSWORD_SIGN_IN_DISABLED", off.call(SEND_CODE, own, null));
            assertError("PASSWORD_SIGN_IN_DISABLED", off.call(SET, own, Map.of("code", CODE, "password", "right password")));
            assertEquals(JSONObject.of("enabled", false, "available", true, "set", false, "phoneMasked", "138****0001"),
                    off.call(STATUS, own, null).getJSONObject("data"));
            verifyNoInteractions(off.context.getBean(MemberLoginPasswordMapper.class),
                    off.context.getBean(PasswordSignInLimiter.class), off.context.getBean(SmsVerificationService.class));
        }
        assertEquals("${chengyin.password-sign-in.enabled:false}",
                ApiConfigController.class.getDeclaredField("passwordSignInEnabled").getAnnotation(Value.class).value());
    }

    // ---- 不泄露 ----

    @Test
    void unreadableBodiesGetAContractAnswerAndNothingSecretIsLogged() {
        String secret = "Secret-9f3a";
        try (Logs logs = new Logs()) {
            assertError("PASSWORD_INCORRECT", com.alibaba.fastjson2.JSON.parseObject(content(
                    web.raw(SIGN_IN, null, "203.0.113.1", "{\"phone\":\"" + PHONE + "\",\"password\":" + secret + "}"))));
            assertError("PASSWORD_INVALID", com.alibaba.fastjson2.JSON.parseObject(content(
                    web.raw(SET, token, "203.0.113.1", "{\"code\":\"" + CODE + "\",\"password\":{\"" + secret + "\":1}}"))));
            set(secret);
            web.signIn(PHONE, secret, "203.0.113.1");
            web.signIn(PHONE, secret + "x", "203.0.113.1");
            String text = logs.text();
            assertTrue(text.contains("ApiPasswordSignInController"), "对照：确实收到了请求日志");
            for (String hidden : List.of(secret, CODE, HASHES.get(MEMBER))) {
                assertFalse(text.contains(hidden), () -> "日志里出现了不该有的内容：" + text.lines().filter(l -> l.contains(hidden)).toList());
            }
        }
    }

    /** 操作日志只记录带 @Log 的方法；这里的接口都不写。 */
    @Test
    void noRouteWritesAnOperationLogRow() {
        for (Method method : ApiPasswordSignInController.class.getDeclaredMethods()) {
            assertNull(method.getAnnotation(Log.class), method.getName());
        }
    }

    private static String content(MockHttpServletResponse response) {
        return new String(response.getContentAsByteArray(), StandardCharsets.UTF_8);
    }

    @Configuration
    static class Storage {
        @Bean IUmsMemberService members() { return mock(IUmsMemberService.class); }
        @Bean RedisTemplate<Object, Object> redisTemplate() { return mock(RedisTemplate.class); }
        @Bean UmsMemberMapper memberMapper() { return mock(UmsMemberMapper.class); }
        @Bean MemberLoginPasswordMapper passwords() { return mock(MemberLoginPasswordMapper.class); }
        @Bean PasswordSignInLimiter limiter() { return mock(PasswordSignInLimiter.class); }
        @Bean SmsVerificationService sms() { return mock(SmsVerificationService.class); }
        @Bean AppLoginService appLogin() { return mock(AppLoginService.class); }
        @Bean PlatformTransactionManager transactions() { return mock(PlatformTransactionManager.class); }

        @Bean
        IAppSessionRegistryService sessions() {
            IAppSessionRegistryService sessions = mock(IAppSessionRegistryService.class);
            when(sessions.currentOrCreateEpoch(anyLong())).thenReturn(1L);
            when(sessions.isCurrentEpoch(anyLong(), anyLong())).thenReturn(true);
            when(sessions.endOtherSessions(any())).thenReturn(true);
            return sessions;
        }

        @Bean
        RedisCache redisCache() {
            RedisCache cache = mock(RedisCache.class);
            doAnswer(call -> CACHE.put(call.getArgument(0), call.getArgument(1)))
                    .when(cache).setCacheObject(anyString(), any(), anyInt(), any());
            when(cache.getCacheObject(anyString())).thenAnswer(call -> CACHE.get(call.<String>getArgument(0)));
            return cache;
        }
    }
}
