package com.chengyinhub.framework.web.service.session;

import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.common.constant.Constants;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.framework.security.filter.JwtAuthenticationTokenFilter;
import com.chengyinhub.framework.web.service.AppTokenService;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** 真实令牌服务 + 真实设备服务 + 真实鉴权过滤器；Redis 与会话索引由调用方给（内存替身或真 Redis）。 */
final class SessionDeviceFixture {

    static final String SECRET = "unit-test-secret-unit-test-secret-unit-test-secret";
    /** 登录请求的来源地址：断言它不出现在任何回包或日志里。 */
    static final String CLIENT_ADDRESS = "203.0.113.77";
    static final String APP_USER_AGENT = "Chein/42 CFNetwork/1568 Darwin/24.2.0";
    static final String MINI_USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 "
            + "(KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003129) NetType/WIFI Language/zh_CN miniProgram";

    final RedisCache redisCache;
    final IAppSessionRegistryService registry;
    final AppTokenService tokens;
    final AppSessionDeviceService devices;

    SessionDeviceFixture(RedisCache redisCache, IAppSessionRegistryService registry) {
        this.redisCache = redisCache;
        this.registry = registry;
        tokens = new AppTokenService();
        ReflectionTestUtils.setField(tokens, "redisCache", redisCache);
        ReflectionTestUtils.setField(tokens, "appSessionRegistryService", registry);
        ReflectionTestUtils.setField(tokens, "header", "Authorization");
        ReflectionTestUtils.setField(tokens, "secret", SECRET);
        ReflectionTestUtils.setField(tokens, "idleTime", 24 * 60);
        ReflectionTestUtils.setField(tokens, "absoluteTime", 7 * 24 * 60);
        devices = new AppSessionDeviceService();
        ReflectionTestUtils.setField(devices, "secret", SECRET);
        ReflectionTestUtils.setField(devices, "appTokenService", tokens);
        ReflectionTestUtils.setField(devices, "appSessionRegistryService", registry);
        ReflectionTestUtils.setField(devices, "redisCache", redisCache);
    }

    /** 一次登录：走 AppTokenService.createAppToken，与登录端点相同。 */
    Login signIn(long memberId, String channel, String userAgent, String deviceName, String systemVersion) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/login/phone");
        request.setRemoteAddr(CLIENT_ADDRESS);
        request.addHeader("User-Agent", userAgent);
        if (deviceName != null) {
            request.addParameter(AppSessionDeviceLabels.FIELD_DEVICE_NAME, deviceName);
        }
        if (systemVersion != null) {
            request.addParameter(AppSessionDeviceLabels.FIELD_SYSTEM_VERSION, systemVersion);
        }
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        try {
            AppUser appUser = new AppUser();
            appUser.setUserId(memberId);
            LoginAppUser session = new LoginAppUser(memberId, appUser);
            session.setSessionEpoch(registry.currentOrCreateEpoch(memberId));
            session.setLoginChannel(channel);
            String jwt = tokens.createAppToken(session);
            return new Login(jwt, session);
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }

    Login signInApp(long memberId) {
        return signIn(memberId, LoginAppUser.CHANNEL_IOS_APP, APP_USER_AGENT, "iPhone 15 Pro", "18.2");
    }

    Login signInMini(long memberId) {
        return signIn(memberId, LoginAppUser.CHANNEL_MINI_PROGRAM, MINI_USER_AGENT, null, null);
    }

    /** 下一次请求：真实过滤器能否认出该 JWT；认出时返回会话（等同 SecurityUtils.getLoginAppUser()）。 */
    LoginAppUser nextRequest(String jwt) throws Exception {
        SecurityContextHolder.clearContext();
        try {
            JwtAuthenticationTokenFilter filter = new JwtAuthenticationTokenFilter();
            ReflectionTestUtils.setField(filter, "appTokenService", tokens);
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/session/devices/list");
            request.setRequestURI("/api/session/devices/list");
            request.addHeader("Authorization", Constants.TOKEN_PREFIX + jwt);
            filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
            var authentication = SecurityContextHolder.getContext().getAuthentication();
            return authentication == null ? null : (LoginAppUser) authentication.getPrincipal();
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    record Login(String jwt, LoginAppUser session) {
        String token() {
            return session.getToken();
        }
    }
}
