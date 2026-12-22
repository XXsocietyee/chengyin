package com.chengyinhub.framework.web.service.session;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.service.impl.AppSessionRegistryServiceImpl;
import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.framework.config.RedisConfig;
import com.chengyinhub.framework.web.service.session.SessionDeviceFixture.Login;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 真 Redis：生产 FastJson2 序列化、生产会话索引实现、真 SET XX 续期与真 Lua 限频计数。
 * 只连本机 127.0.0.1，键全部以随机会员 id 隔离，用完逐个删除。
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_SESSION_DEVICES_REDIS_IT", matches = "1")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Timeout(60)
class AppSessionDevicesRedisIT {

    private static final long HOUR = TimeUnit.HOURS.toMillis(1);

    private LettuceConnectionFactory factory;
    private RedisTemplate<Object, Object> production;
    private StringRedisTemplate raw;
    private SessionDeviceFixture fx;
    private long me;
    private long other;
    private final List<String> tokens = new ArrayList<>();

    private static String required(String name) {
        String value = System.getenv(name);
        assertNotNull(value, "explicit task environment required: " + name);
        return value;
    }

    @BeforeAll
    void connect() {
        String host = required("CHENGYIN_SESSION_DEVICES_REDIS_IT_HOST");
        assertEquals("127.0.0.1", host);
        int port = Integer.parseInt(required("CHENGYIN_SESSION_DEVICES_REDIS_IT_PORT"));
        RedisStandaloneConfiguration config = new RedisStandaloneConfiguration(host, port);
        String password = System.getenv("CHENGYIN_SESSION_DEVICES_REDIS_IT_PASSWORD");
        if (password != null && !password.isEmpty()) {
            config.setPassword(password);
        }
        factory = new LettuceConnectionFactory(config);
        factory.afterPropertiesSet();
        production = new RedisConfig().redisTemplate(factory);
        raw = new StringRedisTemplate(factory);
        assertEquals("PONG", raw.execute((RedisCallback<String>) connection -> connection.ping()));
    }

    @BeforeEach
    void wire() {
        me = 2_000_000_000_000L + Math.floorMod(UUID.randomUUID().getMostSignificantBits(), 1_000_000_000_000L);
        other = me + 1;
        RedisCache cache = new RedisCache();
        cache.redisTemplate = production;
        AppSessionRegistryServiceImpl registry = new AppSessionRegistryServiceImpl();
        ReflectionTestUtils.setField(registry, "redisTemplate", production);
        ReflectionTestUtils.setField(registry, "stringRedisTemplate", raw);
        fx = new SessionDeviceFixture(cache, registry);
    }

    @AfterEach
    void cleanup() {
        List<String> keys = new ArrayList<>();
        for (long member : new long[] { me, other }) {
            keys.add(CacheConstants.LOGIN_APP_MEMBER_TOKENS_KEY + member);
            keys.add(CacheConstants.LOGIN_APP_MEMBER_EPOCH_KEY + member);
            keys.add(CacheConstants.LOGIN_APP_DEVICES_RATE_KEY + "list:" + member);
            keys.add(CacheConstants.LOGIN_APP_DEVICES_RATE_KEY + "revoke:" + member);
        }
        for (String token : tokens) {
            keys.add(CacheConstants.LOGIN_APP_TOKEN_KEY + token);
        }
        raw.delete(keys);
        tokens.clear();
    }

    @AfterAll
    void disconnect() {
        if (factory != null) {
            factory.destroy();
        }
    }

    private Login app(long member) {
        Login login = fx.signInApp(member);
        tokens.add(login.token());
        return login;
    }

    private Login mini(long member) {
        Login login = fx.signInMini(member);
        tokens.add(login.token());
        return login;
    }

    private boolean stored(String token) {
        return Boolean.TRUE.equals(raw.hasKey(CacheConstants.LOGIN_APP_TOKEN_KEY + token));
    }

    private boolean indexed(long member, String token) {
        return Boolean.TRUE.equals(production.opsForSet().isMember(CacheConstants.LOGIN_APP_MEMBER_TOKENS_KEY + member, token));
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> devices(AjaxResult result) {
        assertEquals(200, result.get("code"), String.valueOf(result));
        return (List<Map<String, Object>>) result.get("devices");
    }

    @Test
    void listAfterRealSerializationShowsOnlyMyDevicesAndNoSecret() throws Exception {
        Login phone = app(me);
        Login wx = mini(me);
        Login stranger = app(other);

        AjaxResult result = fx.devices.list(fx.nextRequest(phone.jwt()));
        List<Map<String, Object>> list = devices(result);

        assertEquals(2, list.size());
        assertEquals("iPhone 15 Pro", list.get(0).get("deviceName"));
        assertEquals("iOS 18.2", list.get(0).get("system"));
        assertEquals("MINI_PROGRAM", list.get(1).get("clientType"));
        String body = JSON.toJSONString(result);
        for (Login login : List.of(phone, wx, stranger)) {
            assertFalse(body.contains(login.token()) || body.contains(login.jwt()));
        }
        assertFalse(body.contains(SessionDeviceFixture.CLIENT_ADDRESS));
        // 会话缓存本身仍照旧记录（已有行为）；只是不进回包。
        LoginAppUser cached = fx.tokens.readSession(phone.token());
        assertNotNull(cached.getFirstLoginTime());
        assertEquals("iPhone 15 Pro", cached.getDeviceName());
    }

    @Test
    void otherMembersDeviceAndForeignIndexEntryCannotBeEnded() throws Exception {
        Login mine = app(me);
        Login theirs = app(other);
        String theirId = fx.devices.deviceId(theirs.token());

        assertEquals(AppSessionDeviceService.ERROR_NOT_FOUND,
                fx.devices.revoke(fx.nextRequest(mine.jwt()), theirId).get("errorCode"));
        production.opsForSet().add(CacheConstants.LOGIN_APP_MEMBER_TOKENS_KEY + me, theirs.token());
        assertEquals(1, devices(fx.devices.list(fx.nextRequest(mine.jwt()))).size());
        assertEquals(AppSessionDeviceService.ERROR_NOT_FOUND,
                fx.devices.revoke(fx.nextRequest(mine.jwt()), theirId).get("errorCode"));
        assertEquals(0, fx.devices.revokeOthers(fx.nextRequest(mine.jwt())).get("revoked"));

        assertTrue(stored(theirs.token()));
        assertNotNull(fx.nextRequest(theirs.jwt()));
    }

    /** 真 Redis 上的续期（SET XX）与下线（DEL）两线程交错；任何顺序结束后都必须已下线。 */
    @Test
    void renewalRacingWithRevokeNeverResurrectsOnRealRedis() throws Exception {
        Login phone = app(me);
        LoginAppUser current = fx.nextRequest(phone.jwt());
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 60; round++) {
                Login lost = app(me);
                LoginAppUser inFlight = fx.tokens.readSession(lost.token());
                inFlight.setExpireTime(inFlight.getExpireTime() - 2 * HOUR);
                String id = fx.devices.deviceId(lost.token());
                CountDownLatch start = new CountDownLatch(1);
                Future<Boolean> renew = pool.submit(() -> { start.await(); return fx.tokens.verifyToken(inFlight); });
                Future<AjaxResult> revoke = pool.submit(() -> { start.await(); return fx.devices.revoke(current, id); });
                start.countDown();
                renew.get(10, TimeUnit.SECONDS);
                assertEquals(200, revoke.get(10, TimeUnit.SECONDS).get("code"), "round " + round);
                raw.delete(CacheConstants.LOGIN_APP_DEVICES_RATE_KEY + "revoke:" + me);
                assertFalse(stored(lost.token()), "round " + round);
                assertNull(fx.nextRequest(lost.jwt()), "round " + round);
            }
            // 确定性的一种交错：续期方已读出会话，下线先落地，续期随后写。
            Login lost = app(me);
            LoginAppUser inFlight = fx.tokens.readSession(lost.token());
            inFlight.setExpireTime(inFlight.getExpireTime() - 2 * HOUR);
            fx.devices.revoke(current, fx.devices.deviceId(lost.token()));
            assertFalse(fx.tokens.verifyToken(inFlight));
            assertFalse(stored(lost.token()));
        } finally {
            pool.shutdownNow();
        }
        assertNotNull(fx.nextRequest(phone.jwt()));
    }

    @Test
    void revokeOthersKeepsTheCurrentSessionOnRealRedis() throws Exception {
        Login phone = app(me);
        Login older = app(me);
        Login wx = mini(me);

        AjaxResult result = fx.devices.revokeOthers(fx.nextRequest(phone.jwt()));

        assertEquals(2, result.get("revoked"));
        assertNotNull(fx.nextRequest(phone.jwt()));
        assertNull(fx.nextRequest(older.jwt()));
        assertNull(fx.nextRequest(wx.jwt()));
        assertTrue(indexed(me, phone.token()));
        assertFalse(indexed(me, older.token()) || indexed(me, wx.token()));
    }

    /** 真 Redis 上的 endOtherSessions（#515 设置/修改密码时调用）：两台设备改一次密码，列表只剩这一台。 */
    @Test
    void passwordChangeEndingOtherSessionsLeavesOnlyThisDeviceListed() throws Exception {
        Login phone = app(me);
        Login other = app(me);
        Login wx = mini(me);
        assertEquals(3, devices(fx.devices.list(fx.nextRequest(phone.jwt()))).size());

        fx.tokens.endOtherSessions(fx.nextRequest(phone.jwt()));

        List<Map<String, Object>> list = devices(fx.devices.list(fx.nextRequest(phone.jwt())));
        assertEquals(1, list.size());
        assertEquals(Boolean.TRUE, list.get(0).get("current"));
        assertEquals(fx.devices.deviceId(phone.token()), list.get(0).get("deviceId"));
        assertNull(fx.nextRequest(other.jwt()));
        assertNull(fx.nextRequest(wx.jwt()));
        assertFalse(stored(other.token()) || stored(wx.token()));
        assertFalse(indexed(me, other.token()) || indexed(me, wx.token()));
    }

    /** 上线前写入的会话（原样的旧 JSON，无新字段、无渠道）照常出现在列表并可下线。 */
    @Test
    void sessionStoredBeforeThisChangeIsListedAndCanBeEnded() throws Exception {
        Login phone = app(me);
        String legacyToken = UUID.randomUUID().toString();
        tokens.add(legacyToken);
        long now = System.currentTimeMillis();
        long absolute = now + 3 * 24 * HOUR;
        String json = "{\"@type\":\"com.chengyinhub.common.core.domain.model.LoginAppUser\",\"userId\":" + me
                + ",\"token\":\"" + legacyToken + "\",\"loginTime\":" + (now - 5 * HOUR)
                + ",\"expireTime\":" + (now + 19 * HOUR) + ",\"absoluteExpireTime\":" + absolute
                + ",\"sessionEpoch\":1,\"ipaddr\":\"" + SessionDeviceFixture.CLIENT_ADDRESS + "\",\"loginLocation\":\"XX XX\""
                + ",\"browser\":\"Unknown\",\"os\":\"Unknown\",\"appUser\":{\"userId\":" + me + "}}";
        byte[] key = (CacheConstants.LOGIN_APP_TOKEN_KEY + legacyToken).getBytes(StandardCharsets.UTF_8);
        raw.execute((RedisCallback<Object>) connection -> connection.stringCommands()
                .set(key, json.getBytes(StandardCharsets.UTF_8)));
        raw.expire(CacheConstants.LOGIN_APP_TOKEN_KEY + legacyToken, 19, TimeUnit.HOURS);
        production.opsForSet().add(CacheConstants.LOGIN_APP_MEMBER_TOKENS_KEY + me, legacyToken);

        AjaxResult result = fx.devices.list(fx.nextRequest(phone.jwt()));
        Map<String, Object> legacy = devices(result).get(1);

        assertNull(legacy.get("deviceName"));
        assertNull(legacy.get("system"));
        assertEquals("UNKNOWN", legacy.get("clientType"));
        long started = absolute - 7 * 24 * HOUR;
        assertEquals(started - started % 60_000L, legacy.get("signedInAt"));
        long lastWrite = now - 5 * HOUR;
        assertEquals(lastWrite - lastWrite % HOUR, legacy.get("lastActiveAt"));
        assertFalse(JSON.toJSONString(result).contains(SessionDeviceFixture.CLIENT_ADDRESS));

        assertEquals(1, fx.devices.revoke(fx.nextRequest(phone.jwt()), (String) legacy.get("deviceId")).get("revoked"));
        assertFalse(stored(legacyToken));
    }

    @Test
    void expiredSessionsDisappearByThemselves() throws Exception {
        Login phone = app(me);
        Login wx = mini(me);
        raw.expire(CacheConstants.LOGIN_APP_TOKEN_KEY + wx.token(), 50, TimeUnit.MILLISECONDS);
        Thread.sleep(200);

        List<Map<String, Object>> list = devices(fx.devices.list(fx.nextRequest(phone.jwt())));

        assertEquals(1, list.size());
        assertFalse(indexed(me, wx.token()), "过期会话的索引残留应被移除");
        Long indexTtl = raw.getExpire(CacheConstants.LOGIN_APP_MEMBER_TOKENS_KEY + me, TimeUnit.SECONDS);
        assertTrue(indexTtl != null && indexTtl > 0, "会员索引本身带过期时间");
    }

    @Test
    void rateLimitUsesTheRealFixedWindowCounter() throws Exception {
        LoginAppUser current = fx.nextRequest(app(me).jwt());
        for (int i = 0; i < AppSessionDeviceService.LIST_PER_MINUTE; i++) {
            assertEquals(200, fx.devices.list(current).get("code"));
        }
        assertEquals(429, fx.devices.list(current).get("code"));
        Long ttl = raw.getExpire(CacheConstants.LOGIN_APP_DEVICES_RATE_KEY + "list:" + me, TimeUnit.MILLISECONDS);
        assertTrue(ttl != null && ttl > 0 && ttl <= 60_000L);
        Set<String> tokenKeys = raw.keys(CacheConstants.LOGIN_APP_DEVICES_RATE_KEY + "*:" + me);
        assertEquals(Set.of(CacheConstants.LOGIN_APP_DEVICES_RATE_KEY + "list:" + me), tokenKeys);
    }
}
