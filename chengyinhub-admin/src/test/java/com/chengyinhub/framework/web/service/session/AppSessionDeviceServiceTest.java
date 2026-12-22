package com.chengyinhub.framework.web.service.session;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.alibaba.fastjson2.JSON;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.framework.web.service.session.SessionDeviceFixture.Login;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.web.context.request.RequestContextHolder;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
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

/** 登录设备：列表、下线单台、下线其它；鉴权过滤器、令牌服务、设备服务均为生产实现。 */
class AppSessionDeviceServiceTest {

    private static final long ME = 42L;
    private static final long OTHER = 7L;
    private static final long HOUR = TimeUnit.HOURS.toMillis(1);

    private InMemorySessionStore store;
    private SessionDeviceFixture fx;
    private ListAppender<ILoggingEvent> logs;
    private ch.qos.logback.classic.Level userLevel;

    @BeforeEach
    void setUp() {
        store = new InMemorySessionStore();
        fx = new SessionDeviceFixture(store.cache, store.registry);
        logs = new ListAppender<>();
        logs.start();
        ((Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME)).addAppender(logs);
        Logger userLogger = (Logger) LoggerFactory.getLogger("sys-user");
        userLevel = userLogger.getLevel();
        userLogger.setLevel(ch.qos.logback.classic.Level.INFO);
        userLogger.addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        ((Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME)).detachAppender(logs);
        Logger userLogger = (Logger) LoggerFactory.getLogger("sys-user");
        userLogger.detachAppender(logs);
        userLogger.setLevel(userLevel);
        RequestContextHolder.resetRequestAttributes();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> devices(AjaxResult result) {
        assertEquals(200, result.get("code"), String.valueOf(result));
        return (List<Map<String, Object>>) result.get("devices");
    }

    private String idOf(Login target) {
        return fx.devices.deviceId(target.token());
    }

    @Test
    void listShowsMyAppAndMiniProgramSessionsWithoutAnySecret() throws Exception {
        Login phone = fx.signInApp(ME);
        Login mini = fx.signInMini(ME);
        Login stranger = fx.signInApp(OTHER);

        AjaxResult result = fx.devices.list(fx.nextRequest(phone.jwt()));
        List<Map<String, Object>> list = devices(result);

        assertEquals(2, list.size());
        Map<String, Object> first = list.get(0);
        assertEquals(Set.of("deviceId", "deviceName", "clientType", "system", "signedInAt", "lastActiveAt", "current"),
                first.keySet());
        assertEquals(Boolean.TRUE, first.get("current"));
        assertEquals("iPhone 15 Pro", first.get("deviceName"));
        assertEquals("APP", first.get("clientType"));
        assertEquals("iOS 18.2", first.get("system"));
        assertEquals(0L, (Long) first.get("lastActiveAt") % HOUR);
        assertEquals(0L, (Long) first.get("signedInAt") % TimeUnit.MINUTES.toMillis(1));
        Map<String, Object> second = list.get(1);
        assertEquals(Boolean.FALSE, second.get("current"));
        assertEquals("MINI_PROGRAM", second.get("clientType"));
        assertEquals("iPhone", second.get("deviceName"));
        assertEquals("iOS 17.4.1", second.get("system"));
        assertEquals(idOf(mini), second.get("deviceId"));

        String body = JSON.toJSONString(result);
        for (Login login : List.of(phone, mini, stranger)) {
            assertFalse(body.contains(login.token()), "会话 token 不得出现在回包");
            assertFalse(body.contains(login.jwt()), "JWT 不得出现在回包");
            assertFalse(body.contains(login.token().substring(0, 8)), "token 片段不得出现在回包");
        }
        assertFalse(body.contains(SessionDeviceFixture.CLIENT_ADDRESS), "网络地址不得出现在回包");
        assertFalse(body.contains("ipaddr") || body.contains("loginLocation") || body.contains("appUser"));
    }

    @Test
    void anotherMembersDeviceIdIsNotFoundAndThatSessionSurvives() throws Exception {
        Login mine = fx.signInApp(ME);
        Login theirs = fx.signInApp(OTHER);
        String theirId = (String) devices(fx.devices.list(fx.nextRequest(theirs.jwt()))).get(0).get("deviceId");

        AjaxResult result = fx.devices.revoke(fx.nextRequest(mine.jwt()), theirId);

        assertEquals(AppSessionDeviceService.ERROR_NOT_FOUND, result.get("errorCode"));
        assertNotNull(fx.nextRequest(theirs.jwt()), "别人的会话不能被我下线");
        assertNotNull(fx.nextRequest(mine.jwt()));
    }

    /**
     * 会员索引里混进别人的 token（串写、合并残留等）：既不展示也不能下线。
     * 负控：去掉 AppSessionDeviceService.ownSession 的 userId 核对，本用例变红。
     */
    @Test
    void foreignTokenInMyIndexIsNeitherListedNorRevoked() throws Exception {
        Login mine = fx.signInApp(ME);
        Login theirs = fx.signInApp(OTHER);
        store.index.get(ME).add(theirs.token());

        List<Map<String, Object>> list = devices(fx.devices.list(fx.nextRequest(mine.jwt())));
        assertEquals(1, list.size());
        AjaxResult result = fx.devices.revoke(fx.nextRequest(mine.jwt()), fx.devices.deviceId(theirs.token()));
        AjaxResult others = fx.devices.revokeOthers(fx.nextRequest(mine.jwt()));

        assertEquals(AppSessionDeviceService.ERROR_NOT_FOUND, result.get("errorCode"));
        assertEquals(0, others.get("revoked"));
        assertNotNull(fx.nextRequest(theirs.jwt()), "别人的会话不能被我下线");
    }

    @Test
    void currentSessionCannotBeEndedThroughRevoke() throws Exception {
        Login phone = fx.signInApp(ME);
        String myId = (String) devices(fx.devices.list(fx.nextRequest(phone.jwt()))).get(0).get("deviceId");

        AjaxResult result = fx.devices.revoke(fx.nextRequest(phone.jwt()), myId);

        assertEquals(500, result.get("code"));
        assertEquals(AppSessionDeviceService.ERROR_IS_CURRENT, result.get("errorCode"));
        assertTrue(String.valueOf(result.get("msg")).contains("退出登录"));
        assertNotNull(fx.nextRequest(phone.jwt()));
    }

    @Test
    void revokedSessionIsRejectedOnItsVeryNextRequest() throws Exception {
        Login phone = fx.signInApp(ME);
        Login mini = fx.signInMini(ME);

        AjaxResult result = fx.devices.revoke(fx.nextRequest(phone.jwt()), fx.devices.deviceId(mini.token()));

        assertEquals(200, result.get("code"));
        assertEquals(1, result.get("revoked"));
        assertNull(fx.nextRequest(mini.jwt()));
        assertNotNull(fx.nextRequest(phone.jwt()));
        assertFalse(store.index.get(ME).contains(mini.token()));
    }

    /**
     * 被下线的设备恰好有一个请求在续期：它已读出会话、正要写回新的空闲期，此时会话被下线。
     * 续期不得把会话写回来。负控：把 AppTokenService.writeSession 的 setIfPresent 换成
     * setCacheObject（无条件写入），本用例变红。
     */
    @Test
    void renewalRacingWithRevokeNeverBringsTheSessionBack() throws Exception {
        Login phone = fx.signInApp(ME);
        Login lost = fx.signInApp(ME);
        LoginAppUser inFlight = fx.tokens.readSession(lost.token());
        // 距上次写入已超过 1 小时：这次请求一定会续期写缓存。
        inFlight.setExpireTime(inFlight.getExpireTime() - 2 * HOUR);

        fx.devices.revoke(fx.nextRequest(phone.jwt()), fx.devices.deviceId(lost.token()));
        boolean renewed = fx.tokens.verifyToken(inFlight);

        assertFalse(renewed);
        assertNull(store.values.get(store.key(lost.token())));
        assertNull(fx.nextRequest(lost.jwt()));
        assertNull(fx.nextRequest(lost.jwt()));
    }

    /** 同上，两个线程真并发交错 200 轮。 */
    @Test
    void concurrentRenewalAndRevokeAlwaysEndSignedOut() throws Exception {
        Login phone = fx.signInApp(ME);
        LoginAppUser current = fx.nextRequest(phone.jwt());
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 200; round++) {
                Login lost = fx.signInApp(ME);
                LoginAppUser inFlight = fx.tokens.readSession(lost.token());
                inFlight.setExpireTime(inFlight.getExpireTime() - 2 * HOUR);
                String id = fx.devices.deviceId(lost.token());
                CountDownLatch start = new CountDownLatch(1);
                Future<?> renew = pool.submit(() -> { start.await(); return fx.tokens.verifyToken(inFlight); });
                Future<?> revoke = pool.submit(() -> { start.await(); return fx.devices.revoke(current, id); });
                start.countDown();
                renew.get(5, TimeUnit.SECONDS);
                AjaxResult revoked = (AjaxResult) revoke.get(5, TimeUnit.SECONDS);
                store.counters.clear();
                assertEquals(200, revoked.get("code"), "round " + round);
                assertNull(fx.nextRequest(lost.jwt()), "round " + round);
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void revokeOthersEndsEverySessionButTheCurrentOne() throws Exception {
        Login phone = fx.signInApp(ME);
        Login oldPhone = fx.signInApp(ME);
        Login mini = fx.signInMini(ME);
        Login stranger = fx.signInMini(OTHER);

        AjaxResult result = fx.devices.revokeOthers(fx.nextRequest(phone.jwt()));

        assertEquals(200, result.get("code"));
        assertEquals(2, result.get("revoked"));
        assertNotNull(fx.nextRequest(phone.jwt()));
        assertNull(fx.nextRequest(oldPhone.jwt()));
        assertNull(fx.nextRequest(mini.jwt()));
        assertNotNull(fx.nextRequest(stranger.jwt()));
        assertEquals(1, devices(fx.devices.list(fx.nextRequest(phone.jwt()))).size());
    }

    /** 设置或修改密码（#515）时 AppTokenService.endOtherSessions 结束其他会话：列表随即只剩这一台。 */
    @Test
    void afterAPasswordChangeEndsOtherSessionsOnlyThisDeviceIsListed() throws Exception {
        Login phone = fx.signInApp(ME);
        Login tablet = fx.signInApp(ME);
        Login mini = fx.signInMini(ME);
        LoginAppUser current = fx.nextRequest(phone.jwt());

        fx.tokens.endOtherSessions(current);

        List<Map<String, Object>> list = devices(fx.devices.list(fx.nextRequest(phone.jwt())));
        assertEquals(1, list.size());
        assertEquals(Boolean.TRUE, list.get(0).get("current"));
        assertNull(fx.nextRequest(tablet.jwt()));
        assertNull(fx.nextRequest(mini.jwt()));
    }

    /**
     * 代次推进时缓存没被删掉的旧会话（例如在 endOtherSessions 取名单之后才登记的）已经失效，不能出现在列表里。
     * 负控：去掉 ownSession 的代次核对，本用例变红。
     */
    @Test
    void sessionOfAnOlderEpochIsNotListedEvenIfItsEntryRemains() throws Exception {
        Login phone = fx.signInApp(ME);
        Login stale = fx.signInApp(ME);
        LoginAppUser keptEntry = (LoginAppUser) store.values.get(store.key(stale.token()));
        fx.tokens.endOtherSessions(fx.nextRequest(phone.jwt()));
        // 模拟交错：旧代次的条目仍在缓存与索引里。
        store.values.put(store.key(stale.token()), keptEntry);
        store.index.get(ME).add(stale.token());

        AjaxResult result = fx.devices.list(fx.nextRequest(phone.jwt()));

        assertEquals(1, devices(result).size());
        assertNull(fx.nextRequest(stale.jwt()), "旧代次会话本就无法通过鉴权");
        assertEquals(0, fx.devices.revokeOthers(fx.nextRequest(phone.jwt())).get("revoked"));
    }

    @Test
    void sessionCreatedBeforeThisChangeIsListedWithLessDetail() throws Exception {
        Login phone = fx.signInApp(ME);
        // 上线前写入的会话：没有 firstLoginTime / 设备字段，也没有渠道（#454 之前）。
        long absolute = System.currentTimeMillis() + 5 * 24 * HOUR;
        LoginAppUser legacy = new LoginAppUser(ME, new AppUser());
        legacy.setToken("legacy-session-uuid");
        legacy.setSessionEpoch(1L);
        legacy.setLoginTime(System.currentTimeMillis() - 3 * HOUR);
        legacy.setExpireTime(System.currentTimeMillis() + 20 * HOUR);
        legacy.setAbsoluteExpireTime(absolute);
        legacy.setIpaddr(SessionDeviceFixture.CLIENT_ADDRESS);
        legacy.setOs("Mac OS X");
        store.values.put(store.key(legacy.getToken()), legacy);
        store.index.get(ME).add(legacy.getToken());

        AjaxResult result = fx.devices.list(fx.nextRequest(phone.jwt()));
        Map<String, Object> old = devices(result).get(1);

        assertNull(old.get("deviceName"));
        assertNull(old.get("system"));
        assertEquals("UNKNOWN", old.get("clientType"));
        long started = absolute - 7 * 24 * HOUR;
        assertEquals(started - started % TimeUnit.MINUTES.toMillis(1), old.get("signedInAt"));
        assertFalse(JSON.toJSONString(result).contains(SessionDeviceFixture.CLIENT_ADDRESS));

        assertEquals(1, fx.devices.revoke(fx.nextRequest(phone.jwt()), (String) old.get("deviceId")).get("revoked"));
        assertNull(store.values.get(store.key(legacy.getToken())));
    }

    @Test
    void expiredSessionsDisappearAndTheirIndexEntryIsDropped() throws Exception {
        Login phone = fx.signInApp(ME);
        Login expired = fx.signInMini(ME);
        // Redis 到期删除会话缓存，索引里只剩残留。
        store.values.remove(store.key(expired.token()));

        List<Map<String, Object>> list = devices(fx.devices.list(fx.nextRequest(phone.jwt())));

        assertEquals(1, list.size());
        assertEquals(Boolean.TRUE, list.get(0).get("current"));
        assertFalse(store.index.get(ME).contains(expired.token()));
        assertEquals(AppSessionDeviceService.ERROR_NOT_FOUND,
                fx.devices.revoke(fx.nextRequest(phone.jwt()), fx.devices.deviceId(expired.token())).get("errorCode"));
    }

    @Test
    void miniProgramCanSeeAndEndTheAppSession() throws Exception {
        Login phone = fx.signInApp(ME);
        Login mini = fx.signInMini(ME);
        LoginAppUser fromMini = fx.nextRequest(mini.jwt());

        List<Map<String, Object>> list = devices(fx.devices.list(fromMini));
        assertEquals("MINI_PROGRAM", list.get(0).get("clientType"));
        assertEquals(Boolean.TRUE, list.get(0).get("current"));

        assertEquals(1, fx.devices.revoke(fromMini, (String) list.get(1).get("deviceId")).get("revoked"));
        assertNull(fx.nextRequest(phone.jwt()));
        assertNotNull(fx.nextRequest(mini.jwt()));
    }

    @Test
    void appWithoutTheNewSignInFieldsStillSignsInAsUnknownDevice() throws Exception {
        Login oldClient = fx.signIn(ME, LoginAppUser.CHANNEL_IOS_APP, SessionDeviceFixture.APP_USER_AGENT, null, null);
        Login junk = fx.signIn(ME, LoginAppUser.CHANNEL_IOS_APP, SessionDeviceFixture.APP_USER_AGENT, "<>\u0000", "eighteen");

        Map<String, Object> mine = devices(fx.devices.list(fx.nextRequest(oldClient.jwt()))).get(0);
        assertNull(mine.get("deviceName"));
        assertNull(mine.get("system"));
        assertEquals("APP", mine.get("clientType"));
        assertNull(fx.tokens.readSession(junk.token()).getDeviceName());
        assertNull(fx.tokens.readSession(junk.token()).getSystemVersion());
    }

    @Test
    void malformedOrMissingDeviceIdIsNotFound() throws Exception {
        LoginAppUser current = fx.nextRequest(fx.signInApp(ME).jwt());
        for (String bad : new String[] { null, "", "x", "../../etc", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "AAAAAAAAAAAAAAAAAAAA*A" }) {
            assertEquals(AppSessionDeviceService.ERROR_NOT_FOUND, fx.devices.revoke(current, bad).get("errorCode"));
        }
    }

    @Test
    void callsArePerMemberRateLimited() throws Exception {
        LoginAppUser me = fx.nextRequest(fx.signInApp(ME).jwt());
        LoginAppUser other = fx.nextRequest(fx.signInApp(OTHER).jwt());
        for (int i = 0; i < AppSessionDeviceService.LIST_PER_MINUTE; i++) {
            assertEquals(200, fx.devices.list(me).get("code"));
        }
        AjaxResult limited = fx.devices.list(me);
        assertEquals(429, limited.get("code"));
        assertEquals(AppSessionDeviceService.ERROR_RATE_LIMITED, limited.get("errorCode"));
        assertEquals(200, fx.devices.list(other).get("code"), "另一会员不受影响");

        for (int i = 0; i < AppSessionDeviceService.REVOKE_PER_MINUTE; i++) {
            fx.devices.revokeOthers(me);
        }
        assertEquals(429, fx.devices.revoke(me, "AAAAAAAAAAAAAAAAAAAAAA").get("code"));
    }

    @Test
    void endingSessionsIsLoggedWithoutTokenIdOrAddress() throws Exception {
        Login phone = fx.signInApp(ME);
        Login mini = fx.signInMini(ME);
        Login tablet = fx.signInApp(ME);
        String miniId = fx.devices.deviceId(mini.token());
        logs.list.clear();

        fx.devices.revoke(fx.nextRequest(phone.jwt()), miniId);
        fx.devices.revokeOthers(fx.nextRequest(phone.jwt()));

        List<String> userLog = new ArrayList<>();
        for (ILoggingEvent event : new java.util.LinkedHashSet<>(logs.list)) {
            String line = event.getFormattedMessage();
            for (Login login : List.of(phone, mini, tablet)) {
                assertFalse(line.contains(login.token()) || line.contains(login.jwt()), line);
            }
            assertFalse(line.contains(miniId) || line.contains(SessionDeviceFixture.CLIENT_ADDRESS), line);
            if ("sys-user".equals(event.getLoggerName())) {
                userLog.add(line);
            }
        }
        assertEquals(List.of("会员下线登录设备: member=42, scope=ONE, client=MINI_PROGRAM, ended=1",
                "会员下线登录设备: member=42, scope=OTHERS, ended=1"), userLog);
    }

    @Test
    void deviceIdIsStableOpaqueAndNotTheToken() {
        Login phone = fx.signInApp(ME);
        String id = fx.devices.deviceId(phone.token());
        assertEquals(id, fx.devices.deviceId(phone.token()));
        assertEquals(22, id.length());
        assertFalse(phone.token().replace("-", "").contains(id));
        assertFalse(id.contains(phone.token().substring(0, 6)));
    }
}
