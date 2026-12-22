package com.chengyinhub.framework.web.service;

import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.same;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.doAnswer;

class AppTokenServiceSessionTest {

    private static final int IDLE_MINUTES = 24 * 60;
    private static final int ABSOLUTE_MINUTES = 7 * 24 * 60;
    private static final long MINUTE_MILLIS = 60_000L;

    @AfterEach
    void resetRequestContext() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void refreshTokenUsesTwentyFourHourIdleWindowWithinSevenDayAbsoluteLifetime() {
        RedisCache redisCache = mock(RedisCache.class);
        AppTokenService tokenService = tokenService(redisCache);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setToken("session-id");
        loginAppUser.setAbsoluteExpireTime(System.currentTimeMillis() + ABSOLUTE_MINUTES * MINUTE_MILLIS);

        tokenService.refreshToken(loginAppUser);

        assertEquals(IDLE_MINUTES * MINUTE_MILLIS,
                loginAppUser.getExpireTime() - loginAppUser.getLoginTime());
        ArgumentCaptor<Integer> ttlCaptor = ArgumentCaptor.forClass(Integer.class);
        verify(redisCache).setCacheObject(anyString(), same(loginAppUser), ttlCaptor.capture(),
                same(TimeUnit.MILLISECONDS));
        assertTrue(ttlCaptor.getValue() <= IDLE_MINUTES * MINUTE_MILLIS);
        assertTrue(ttlCaptor.getValue() >= IDLE_MINUTES * MINUTE_MILLIS - 1_000L);
    }

    @Test
    void refreshTokenNeverExtendsCachePastAbsoluteLifetime() {
        RedisCache redisCache = mock(RedisCache.class);
        AppTokenService tokenService = tokenService(redisCache);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setToken("session-id");
        long absoluteExpireTime = System.currentTimeMillis() + 60 * MINUTE_MILLIS;
        loginAppUser.setAbsoluteExpireTime(absoluteExpireTime);

        tokenService.refreshToken(loginAppUser);

        assertEquals(absoluteExpireTime, loginAppUser.getExpireTime());
        ArgumentCaptor<Integer> ttlCaptor = ArgumentCaptor.forClass(Integer.class);
        verify(redisCache).setCacheObject(anyString(), same(loginAppUser), ttlCaptor.capture(),
                same(TimeUnit.MILLISECONDS));
        assertTrue(ttlCaptor.getValue() <= 60 * MINUTE_MILLIS);
        assertTrue(ttlCaptor.getValue() >= 60 * MINUTE_MILLIS - 1_000L);
    }

    @Test
    void refreshTokenRevokesSessionAfterAbsoluteLifetime() {
        RedisCache redisCache = mock(RedisCache.class);
        AppTokenService tokenService = tokenService(redisCache);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setToken("session-id");
        loginAppUser.setAbsoluteExpireTime(System.currentTimeMillis() - 1);

        tokenService.refreshToken(loginAppUser);

        verify(redisCache).deleteObject(anyString());
        verify(redisCache, never()).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
    }

    @Test
    void verifyTokenRevokesAbsoluteExpiredSessionWithoutSlidingIdleWindow() {
        RedisCache redisCache = mock(RedisCache.class);
        AppTokenService tokenService = tokenService(redisCache);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setToken("session-id");
        loginAppUser.setExpireTime(System.currentTimeMillis() + 12 * 60 * MINUTE_MILLIS);
        loginAppUser.setAbsoluteExpireTime(System.currentTimeMillis() - 1);

        boolean valid = tokenService.verifyToken(loginAppUser);

        assertFalse(valid);
        verify(redisCache).deleteObject(anyString());
        verify(redisCache, never()).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
    }

    @Test
    void verifyTokenRevokesExistingSessionWithoutAbsoluteExpiry() {
        RedisCache redisCache = mock(RedisCache.class);
        AppTokenService tokenService = tokenService(redisCache);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setToken("legacy-session-id");
        loginAppUser.setLoginTime(System.currentTimeMillis() - 6 * 24 * 60 * MINUTE_MILLIS);
        loginAppUser.setExpireTime(System.currentTimeMillis() + 9 * 24 * 60 * MINUTE_MILLIS);

        boolean valid = tokenService.verifyToken(loginAppUser);

        assertFalse(valid);
        assertNull(loginAppUser.getAbsoluteExpireTime());
        verify(redisCache).deleteObject(anyString());
        verify(redisCache, never()).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
    }

    @Test
    void verifyTokenSlidesNearIdleExpiryWithoutChangingAbsoluteExpiry() {
        RedisCache redisCache = mock(RedisCache.class);
        when(redisCache.setIfPresent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenReturn(true);
        AppTokenService tokenService = tokenService(redisCache);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setToken("session-id");
        loginAppUser.setUserId(42L);
        loginAppUser.setSessionEpoch(1L);
        long absoluteExpireTime = System.currentTimeMillis() + 3 * 24 * 60 * MINUTE_MILLIS;
        loginAppUser.setAbsoluteExpireTime(absoluteExpireTime);
        loginAppUser.setExpireTime(System.currentTimeMillis() + 10 * MINUTE_MILLIS);

        boolean valid = tokenService.verifyToken(loginAppUser);

        assertTrue(valid);
        assertEquals(absoluteExpireTime, loginAppUser.getAbsoluteExpireTime());
        assertEquals(IDLE_MINUTES * MINUTE_MILLIS,
                loginAppUser.getExpireTime() - loginAppUser.getLoginTime());
        verify(redisCache).setIfPresent(anyString(), same(loginAppUser), anyInt(),
                same(TimeUnit.MILLISECONDS));
    }

    @Test
    void createAppTokenStartsTwentyFourHourIdleAndSevenDayAbsoluteWindows() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        RedisCache redisCache = mock(RedisCache.class);
        AppTokenService tokenService = tokenService(redisCache);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setUserId(42L);
        loginAppUser.setSessionEpoch(1L);
        long before = System.currentTimeMillis();

        String jwt = tokenService.createAppToken(loginAppUser);

        long after = System.currentTimeMillis();
        assertFalse(jwt.isEmpty());
        assertEquals(1L, loginAppUser.getSessionEpoch());
        assertEquals(IDLE_MINUTES * MINUTE_MILLIS,
                loginAppUser.getExpireTime() - loginAppUser.getLoginTime());
        assertTrue(loginAppUser.getAbsoluteExpireTime() >= before + ABSOLUTE_MINUTES * MINUTE_MILLIS);
        assertTrue(loginAppUser.getAbsoluteExpireTime() <= after + ABSOLUTE_MINUTES * MINUTE_MILLIS);
    }

    @Test
    void verifyTokenRejectsSessionMissingFromCurrentMemberEpochEvenWhenTokenEntryRemains() {
        RedisCache redisCache = mock(RedisCache.class);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.isCurrentEpoch(42L, 1L)).thenReturn(false);
        AppTokenService tokenService = tokenService(redisCache, registry);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setUserId(42L);
        loginAppUser.setSessionEpoch(1L);
        loginAppUser.setToken("unindexed-session-id");
        loginAppUser.setSessionEpoch(1L);
        loginAppUser.setAbsoluteExpireTime(System.currentTimeMillis() + MINUTE_MILLIS);
        loginAppUser.setExpireTime(System.currentTimeMillis() + MINUTE_MILLIS);

        assertFalse(tokenService.verifyToken(loginAppUser));

        verify(redisCache).deleteObject(anyString());
    }

    @Test
    void revokeAllMemberSessionsDelegatesToRaceSafeRegistry() {
        RedisCache redisCache = mock(RedisCache.class);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        AppTokenService tokenService = tokenService(redisCache, registry);

        tokenService.revokeAllMemberSessions(42L);

        verify(registry).revokeAll(42L);
    }

    @Test
    void concurrentRevokePreventsInFlightTokenCreationFromReturningUsableSession() throws Exception {
        RedisCache redisCache = mock(RedisCache.class);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        AtomicBoolean currentEpoch = new AtomicBoolean(true);
        CountDownLatch tokenRegistered = new CountDownLatch(1);
        CountDownLatch memberRevoked = new CountDownLatch(1);
        when(registry.currentOrCreateEpoch(42L)).thenReturn(1L);
        doAnswer(invocation -> {
            tokenRegistered.countDown();
            assertTrue(memberRevoked.await(5, TimeUnit.SECONDS));
            return null;
        }).when(registry).registerToken(anyLong(), anyString(), anyLong());
        when(registry.isCurrentEpoch(42L, 1L)).thenAnswer(invocation -> currentEpoch.get());
        doAnswer(invocation -> {
            assertTrue(tokenRegistered.await(5, TimeUnit.SECONDS));
            currentEpoch.set(false);
            memberRevoked.countDown();
            return null;
        }).when(registry).revokeAll(42L);
        AppTokenService tokenService = tokenService(redisCache, registry);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setUserId(42L);
        loginAppUser.setSessionEpoch(1L);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<String> create = executor.submit(() -> {
                MockHttpServletRequest request = new MockHttpServletRequest();
                request.setRemoteAddr("127.0.0.1");
                request.addHeader("User-Agent", "JUnit");
                RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
                try {
                    return tokenService.createAppToken(loginAppUser);
                } finally {
                    RequestContextHolder.resetRequestAttributes();
                }
            });
            Future<?> revoke = executor.submit(() -> tokenService.revokeAllMemberSessions(42L));
            revoke.get(5, TimeUnit.SECONDS);

            ExecutionException exception = assertThrows(ExecutionException.class,
                    () -> create.get(5, TimeUnit.SECONDS));
            assertTrue(exception.getCause() instanceof ServiceException);
            verify(redisCache).deleteObject(anyString());
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void memberMutationGuardPreventsNewTokenCreation() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        RedisCache redisCache = mock(RedisCache.class);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.currentOrCreateEpoch(42L))
                .thenThrow(new ServiceException("会员认证状态正在变更，请稍后重试"));
        AppTokenService tokenService = tokenService(redisCache, registry);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setUserId(42L);

        assertThrows(ServiceException.class, () -> tokenService.createAppToken(loginAppUser));

        verify(redisCache, never()).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
    }

    @Test
    void tokenCreationRejectsCredentialSnapshotFromOlderMemberEpoch() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        RedisCache redisCache = mock(RedisCache.class);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.currentOrCreateEpoch(42L)).thenReturn(3L);
        AppTokenService tokenService = tokenService(redisCache, registry);
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setUserId(42L);
        loginAppUser.setSessionEpoch(2L);

        assertThrows(ServiceException.class, () -> tokenService.createAppToken(loginAppUser));

        verify(redisCache, never()).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
    }

    @Test
    void iphoneSessionUsedDailyStaysSignedInThenExpiresAtDay180EvenWhenActive() {
        SessionStore store = new SessionStore();
        AppTokenService tokenService = tokenService(store.cache);
        createSession(tokenService, LoginAppUser.CHANNEL_IOS_APP);
        long absolute = store.session.getAbsoluteExpireTime();
        assertNear(180 * DAY_MILLIS, absolute - System.currentTimeMillis());
        assertNear(30 * DAY_MILLIS, store.ttlMillis);

        for (int day = 1; day <= 179; day++) {
            store.advance(DAY_MILLIS);
            assertTrue(use(tokenService, store), "day " + day);
            store.assertTtlMatchesExpireTime();
            assertTrue(store.session.getExpireTime() <= store.session.getAbsoluteExpireTime());
        }
        // 续期从不改动绝对有效期（advance 把所有时间戳同步前移）。
        assertEquals(absolute - 179 * DAY_MILLIS, store.session.getAbsoluteExpireTime());

        store.advance(DAY_MILLIS + MINUTE_MILLIS);
        assertFalse(use(tokenService, store));
    }

    @Test
    void iphoneSessionSurvives29IdleDaysAndExpiresAfter30() {
        SessionStore store = new SessionStore();
        AppTokenService tokenService = tokenService(store.cache);
        createSession(tokenService, LoginAppUser.CHANNEL_IOS_APP);

        store.advance(29 * DAY_MILLIS);
        assertTrue(use(tokenService, store));

        store.advance(30 * DAY_MILLIS + MINUTE_MILLIS);
        assertNull(store.session);
        assertFalse(use(tokenService, store));
    }

    @Test
    void idleExpiredSessionIsRejectedEvenIfRedisEntryStillExists() {
        SessionStore store = new SessionStore();
        AppTokenService tokenService = tokenService(store.cache);
        createSession(tokenService, LoginAppUser.CHANNEL_IOS_APP);
        store.session.setExpireTime(System.currentTimeMillis() - 1);

        assertFalse(use(tokenService, store));

        assertNull(store.session);
        assertEquals(0, store.renewals);
    }

    @Test
    void miniProgramAndUnrecordedChannelsKeepOneDayIdleAndSevenDayAbsoluteLimits() {
        for (String channel : new String[]{LoginAppUser.CHANNEL_MINI_PROGRAM, null, "unknown"}) {
            SessionStore store = new SessionStore();
            AppTokenService tokenService = tokenService(store.cache);
            createSession(tokenService, channel);
            assertNear(DAY_MILLIS, store.ttlMillis);
            assertNear(7 * DAY_MILLIS, store.session.getAbsoluteExpireTime() - System.currentTimeMillis());

            // 持续使用也只到第 7 天。
            for (int halfDay = 1; halfDay <= 13; halfDay++) {
                store.advance(DAY_MILLIS / 2);
                assertTrue(use(tokenService, store));
                store.assertTtlMatchesExpireTime();
            }
            store.advance(DAY_MILLIS / 2 + MINUTE_MILLIS);
            assertFalse(use(tokenService, store));

            createSession(tokenService, channel);
            store.advance(DAY_MILLIS + MINUTE_MILLIS);
            assertFalse(use(tokenService, store));
        }
    }

    @Test
    void renewalWritesRedisAtMostOncePerHour() {
        SessionStore store = new SessionStore();
        AppTokenService tokenService = tokenService(store.cache);
        createSession(tokenService, LoginAppUser.CHANNEL_IOS_APP);

        for (int minute = 1; minute <= 59; minute++) {
            store.advance(MINUTE_MILLIS);
            assertTrue(use(tokenService, store));
        }
        assertEquals(0, store.renewals);

        store.advance(MINUTE_MILLIS);
        assertTrue(use(tokenService, store));
        assertTrue(use(tokenService, store));
        assertEquals(1, store.renewals);

        for (int minute = 1; minute <= 24 * 60; minute++) {
            store.advance(MINUTE_MILLIS);
            assertTrue(use(tokenService, store));
        }
        assertTrue(store.renewals <= 25, "renewals=" + store.renewals);
        assertTrue(store.renewals >= 24, "renewals=" + store.renewals);
    }

    @Test
    void sessionCreatedBeforeChannelRecordingStaysValidOnItsOriginalLimits() {
        SessionStore store = new SessionStore();
        AppTokenService tokenService = tokenService(store.cache);
        LoginAppUser old = new LoginAppUser();
        old.setToken("pre-change-session");
        old.setUserId(42L);
        old.setSessionEpoch(1L);
        long now = System.currentTimeMillis();
        long absolute = now + 3 * DAY_MILLIS;
        old.setLoginTime(now - 10 * 60 * MINUTE_MILLIS);
        old.setExpireTime(now + 14 * 60 * MINUTE_MILLIS);
        old.setAbsoluteExpireTime(absolute);
        store.session = old;
        store.ttlMillis = 14 * 60 * MINUTE_MILLIS;

        assertTrue(use(tokenService, store));

        assertNull(store.session.getLoginChannel());
        assertNear(DAY_MILLIS, store.ttlMillis);
        assertEquals(absolute, store.session.getAbsoluteExpireTime());
        store.assertTtlMatchesExpireTime();
    }

    @Test
    void renewalRacingWithSignOutNeitherAuthenticatesNorRestoresTheSession() {
        SessionStore store = new SessionStore();
        AppTokenService tokenService = tokenService(store.cache);
        createSession(tokenService, LoginAppUser.CHANNEL_IOS_APP);
        store.advance(DAY_MILLIS);
        LoginAppUser readBeforeSignOut = store.session;

        tokenService.delLoginAppUser(readBeforeSignOut.getToken());

        assertFalse(tokenService.verifyToken(readBeforeSignOut));
        assertNull(store.session);
    }

    private static final long DAY_MILLIS = 24 * 60 * MINUTE_MILLIS;

    private static void assertNear(long expected, long actual) {
        assertTrue(Math.abs(expected - actual) <= 5_000L, "expected≈" + expected + " actual=" + actual);
    }

    private static boolean use(AppTokenService tokenService, SessionStore store) {
        return store.session != null && tokenService.verifyToken(store.session);
    }

    private static void createSession(AppTokenService tokenService, String channel) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        LoginAppUser loginAppUser = new LoginAppUser();
        loginAppUser.setUserId(42L);
        loginAppUser.setSessionEpoch(1L);
        loginAppUser.setLoginChannel(channel);
        tokenService.createAppToken(loginAppUser);
    }

    /** 单会话内存 Redis：记录 TTL；advance 把会话时间戳与 TTL 一起前移来模拟时间流逝。 */
    private static class SessionStore {
        final RedisCache cache = mock(RedisCache.class);
        LoginAppUser session;
        long ttlMillis;
        int renewals;

        SessionStore() {
            doAnswer(call -> {
                write(call.getArgument(1), call.<Integer>getArgument(2), call.getArgument(3));
                return null;
            }).when(cache).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
            when(cache.setIfPresent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenAnswer(call -> {
                if (session == null) {
                    return false;
                }
                write(call.getArgument(1), call.<Integer>getArgument(2), call.getArgument(3));
                renewals++;
                return true;
            });
            when(cache.getCacheObject(anyString())).thenAnswer(call -> session);
            when(cache.deleteObject(anyString())).thenAnswer(call -> {
                boolean existed = session != null;
                session = null;
                return existed;
            });
        }

        private void write(LoginAppUser value, int timeout, TimeUnit unit) {
            session = value;
            ttlMillis = unit.toMillis(timeout);
        }

        void advance(long millis) {
            ttlMillis -= millis;
            if (ttlMillis <= 0) {
                session = null;
                return;
            }
            session.setLoginTime(session.getLoginTime() - millis);
            session.setExpireTime(session.getExpireTime() - millis);
            session.setAbsoluteExpireTime(session.getAbsoluteExpireTime() - millis);
        }

        void assertTtlMatchesExpireTime() {
            assertNear(session.getExpireTime() - System.currentTimeMillis(), ttlMillis);
        }
    }

    /** 设置密码会把保留的会话换到新代次；已读出旧副本的并发请求必须认得它，不能删掉它。 */
    @Test
    void requestHoldingTheOldCopyFollowsTheKeptSessionToItsNewEpoch() {
        LoginAppUser stored = session(2L);
        RedisCache redisCache = mock(RedisCache.class);
        when(redisCache.getCacheObject(anyString())).thenReturn(stored);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.isCurrentEpoch(42L, 2L)).thenReturn(true);
        LoginAppUser oldCopy = session(1L);

        assertTrue(tokenService(redisCache, registry).verifyToken(oldCopy));

        assertEquals(2L, oldCopy.getSessionEpoch());
        verify(redisCache, never()).deleteObject(anyString());
        when(registry.isCurrentEpoch(42L, 2L)).thenReturn(false);
        assertFalse(tokenService(redisCache, registry).verifyToken(session(1L)), "两个代次都已失效");
        verify(redisCache).deleteObject(anyString());
    }

    @Test
    void endingOtherSessionsFailsWhenTheCurrentOneIsGone() {
        RedisCache redisCache = mock(RedisCache.class);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        ServiceException refused = assertThrows(ServiceException.class,
                () -> tokenService(redisCache, registry).endOtherSessions(session(1L)));
        assertEquals(401, refused.getCode());
        verify(registry, never()).endOtherSessions(any());
    }

    private static LoginAppUser session(long epoch) {
        LoginAppUser user = new LoginAppUser();
        user.setUserId(42L);
        user.setToken("session-id");
        user.setSessionEpoch(epoch);
        user.setExpireTime(System.currentTimeMillis() + IDLE_MINUTES * MINUTE_MILLIS);
        user.setAbsoluteExpireTime(System.currentTimeMillis() + ABSOLUTE_MINUTES * MINUTE_MILLIS);
        return user;
    }

    private AppTokenService tokenService(RedisCache redisCache) {
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.currentOrCreateEpoch(anyLong())).thenReturn(1L);
        when(registry.isCurrentEpoch(anyLong(), anyLong())).thenReturn(true);
        return tokenService(redisCache, registry);
    }

    private AppTokenService tokenService(RedisCache redisCache, IAppSessionRegistryService registry) {
        AppTokenService tokenService = new AppTokenService();
        ReflectionTestUtils.setField(tokenService, "redisCache", redisCache);
        ReflectionTestUtils.setField(tokenService, "appSessionRegistryService", registry);
        ReflectionTestUtils.setField(tokenService, "idleTime", IDLE_MINUTES);
        ReflectionTestUtils.setField(tokenService, "absoluteTime", ABSOLUTE_MINUTES);
        ReflectionTestUtils.setField(tokenService, "secret", "unit-test-secret-unit-test-secret-unit-test-secret");
        return tokenService;
    }
}
