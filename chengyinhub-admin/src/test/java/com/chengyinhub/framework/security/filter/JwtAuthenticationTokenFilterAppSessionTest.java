package com.chengyinhub.framework.security.filter;

import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.common.constant.Constants;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.impl.UmsMemberServiceImpl;
import com.chengyinhub.framework.web.service.AppTokenService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.anyLong;

class JwtAuthenticationTokenFilterAppSessionTest {

    @AfterEach
    void clearContexts() {
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void absoluteExpiredAppSessionIsNotAuthenticatedForCurrentRequest() throws Exception {
        RedisCache redisCache = mock(RedisCache.class);
        AppTokenService tokenService = tokenService(redisCache);
        MockHttpServletRequest loginRequest = new MockHttpServletRequest();
        loginRequest.setRemoteAddr("127.0.0.1");
        loginRequest.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(loginRequest));
        AppUser appUser = new AppUser();
        appUser.setUserId(42L);
        LoginAppUser loginAppUser = new LoginAppUser(42L, appUser);
        loginAppUser.setSessionEpoch(1L);
        String jwt = tokenService.createAppToken(loginAppUser);
        loginAppUser.setAbsoluteExpireTime(System.currentTimeMillis() - 1);
        loginAppUser.setExpireTime(System.currentTimeMillis() + 12 * 60 * 60 * 1000L);
        String redisKey = CacheConstants.LOGIN_APP_TOKEN_KEY + loginAppUser.getToken();
        when(redisCache.getCacheObject(redisKey)).thenReturn(loginAppUser);

        JwtAuthenticationTokenFilter filter = new JwtAuthenticationTokenFilter();
        ReflectionTestUtils.setField(filter, "appTokenService", tokenService);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI("/api/protected");
        request.addHeader("Authorization", Constants.TOKEN_PREFIX + jwt);

        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());

        assertNull(SecurityContextHolder.getContext().getAuthentication());
        verify(redisCache).deleteObject(redisKey);
    }

    @Test
    void frozenAccountIsRejectedOnTheVeryNextRequest() throws Exception {
        assertRejectedOnNextRequestAfter((members, tokens, session) -> {
            UmsMember update = new UmsMember();
            update.setId(42L);
            update.setStatus(2L);
            members.updateUmsMember(update);
        });
    }

    @Test
    void softDeletedAccountIsRejectedOnTheVeryNextRequest() throws Exception {
        assertRejectedOnNextRequestAfter((members, tokens, session) -> {
            UmsMember update = new UmsMember();
            update.setId(42L);
            update.setDelFlag(2);
            members.updateUmsMember(update);
        });
    }

    @Test
    void physicallyDeletedAccountIsRejectedOnTheVeryNextRequest() throws Exception {
        assertRejectedOnNextRequestAfter((members, tokens, session) -> members.deleteUmsMemberById(42L));
    }

    @Test
    void signedOutSessionIsRejectedOnTheVeryNextRequest() throws Exception {
        assertRejectedOnNextRequestAfter((members, tokens, session) -> tokens.delLoginAppUser(session.getToken()));
    }

    private interface AccountAction {
        void run(UmsMemberServiceImpl members, AppTokenService tokens, LoginAppUser session);
    }

    /** 真实过滤器 + 真实令牌服务 + 真实会员服务；仅 Redis 与会员表用内存替身。 */
    private void assertRejectedOnNextRequestAfter(AccountAction action) throws Exception {
        Map<String, Object> redis = new HashMap<>();
        RedisCache redisCache = mock(RedisCache.class);
        doAnswer(call -> redis.put(call.getArgument(0), call.getArgument(1)))
                .when(redisCache).setCacheObject(anyString(), any(), anyInt(), any(TimeUnit.class));
        when(redisCache.setIfPresent(anyString(), any(), anyInt(), any(TimeUnit.class)))
                .thenAnswer(call -> redis.replace(call.getArgument(0), call.getArgument(1)) != null);
        when(redisCache.getCacheObject(anyString())).thenAnswer(call -> redis.get(call.<String>getArgument(0)));
        when(redisCache.deleteObject(anyString())).thenAnswer(call -> redis.remove(call.<String>getArgument(0)) != null);
        // 只推进代次、不清 token 缓存：证明即使旧会话条目残留，代次校验也会拒绝。
        AtomicLong epoch = new AtomicLong(1);
        IAppSessionRegistryService registry = mock(IAppSessionRegistryService.class);
        when(registry.currentOrCreateEpoch(42L)).thenAnswer(call -> epoch.get());
        when(registry.isCurrentEpoch(eq(42L), anyLong()))
                .thenAnswer(call -> epoch.get() == call.<Long>getArgument(1));
        when(registry.beginMemberMutation(42L)).thenReturn("mutation");
        doAnswer(call -> epoch.incrementAndGet()).when(registry).revokeAll(42L);
        AppTokenService tokenService = tokenService(redisCache, registry);
        UmsMember stored = new UmsMember();
        stored.setId(42L);
        stored.setStatus(1L);
        stored.setDelFlag(0);
        UmsMemberMapper memberMapper = mock(UmsMemberMapper.class);
        when(memberMapper.selectUmsMemberById(42L)).thenReturn(stored);
        UmsMemberServiceImpl members = new UmsMemberServiceImpl();
        ReflectionTestUtils.setField(members, "umsMemberMapper", memberMapper);
        ReflectionTestUtils.setField(members, "appSessionRegistryService", registry);

        MockHttpServletRequest loginRequest = new MockHttpServletRequest();
        loginRequest.setRemoteAddr("127.0.0.1");
        loginRequest.addHeader("User-Agent", "JUnit");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(loginRequest));
        AppUser appUser = new AppUser();
        appUser.setUserId(42L);
        LoginAppUser session = new LoginAppUser(42L, appUser);
        session.setSessionEpoch(1L);
        session.setLoginChannel(LoginAppUser.CHANNEL_IOS_APP);
        String jwt = tokenService.createAppToken(session);

        assertTrue(authenticates(tokenService, jwt));
        // 让会话处于“下一次请求就该续期”的状态，确保续期不会绕过撤销。
        session.setExpireTime(session.getExpireTime() - 2 * 60 * 60 * 1000L);

        action.run(members, tokenService, session);

        assertFalse(authenticates(tokenService, jwt));
        assertFalse(authenticates(tokenService, jwt));
        assertTrue(redis.isEmpty());
    }

    private boolean authenticates(AppTokenService tokenService, String jwt) throws Exception {
        SecurityContextHolder.clearContext();
        JwtAuthenticationTokenFilter filter = new JwtAuthenticationTokenFilter();
        ReflectionTestUtils.setField(filter, "appTokenService", tokenService);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI("/api/protected");
        request.addHeader("Authorization", Constants.TOKEN_PREFIX + jwt);
        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        return SecurityContextHolder.getContext().getAuthentication() != null;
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
        ReflectionTestUtils.setField(tokenService, "header", "Authorization");
        ReflectionTestUtils.setField(tokenService, "secret",
                "unit-test-secret-unit-test-secret-unit-test-secret");
        ReflectionTestUtils.setField(tokenService, "idleTime", 24 * 60);
        ReflectionTestUtils.setField(tokenService, "absoluteTime", 7 * 24 * 60);
        return tokenService;
    }
}
