package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.appleauth.AppleLoginNonceService;
import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.framework.web.service.AppLoginService;
import com.chengyinhub.system.service.ISysConfigService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** /api/login/apple/nonce 与 /api/login/apple 的 nonce 模式、authorizationCode 换取接线。真实 nonce 服务 + 内存 Redis。 */
class ApiLoginControllerAppleNonceTest {

    private final ISysConfigService config = mock(ISysConfigService.class);
    private final RedisCache redis = mock(RedisCache.class);
    private final AppLoginService loginService = mock(AppLoginService.class);
    private final Set<String> keys = new HashSet<>();
    private final TestController controller = new TestController();

    @BeforeEach
    void setUp() {
        when(config.selectConfigByKey("apple.clientId")).thenReturn("com.chengyin.app");
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        doAnswer(inv -> {
            keys.add(inv.getArgument(0));
            return null;
        }).when(redis).setCacheObject(anyString(), any(), anyInt(), eq(TimeUnit.SECONDS));
        when(redis.deleteObject(anyString())).thenAnswer(inv -> keys.remove((String) inv.getArgument(0)));
        AppleLoginNonceService nonces = new AppleLoginNonceService();
        ReflectionTestUtils.setField(nonces, "redisCache", redis);
        ReflectionTestUtils.setField(nonces, "configService", config);

        UmsMember member = new UmsMember();
        member.setId(42L);
        member.setAppleId("apple-sub");
        member.setStatus(1L);
        member.setDelFlag(0);
        member.setRole("player");
        IUmsMemberService members = mock(IUmsMemberService.class);
        when(members.selectUmsMemberList(any(UmsMember.class))).thenReturn(Collections.singletonList(member));
        when(loginService.loginByMember(any(UmsMember.class), eq("apple"), eq("apple-sub"), any())).thenReturn("jwt");

        ReflectionTestUtils.setField(controller, "configService", config);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "appLoginService", loginService);
        ReflectionTestUtils.setField(controller, "appleLoginNonceService", nonces);
        ReflectionTestUtils.setField(controller, "appleTokenService", mock(AppleTokenService.class));
    }

    @Test
    void nonceEndpointReturnsRawNonce() {
        AjaxResult result = controller.appleLoginNonce(request());

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        String raw = rawNonce(result);
        assertTrue(raw.matches("[0-9a-f]{64}"));
    }

    @Test
    void nonceEndpointRateLimitIs429() {
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1000L);

        AjaxResult result = controller.appleLoginNonce(request());

        assertEquals(429, result.get(AjaxResult.CODE_TAG));
        assertEquals("APPLE_NONCE_RATE_LIMITED", result.get("errorCode"));
    }

    @Test
    void enforceLoginsOnceAndRejectsReplay() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("enforce");
        String raw = rawNonce(controller.appleLoginNonce(request()));
        controller.claimNonce = AppleLoginNonceService.sha256Hex(raw);

        AjaxResult first = controller.loginApple("identity", raw, "auth-code");
        AjaxResult replay = controller.loginApple("identity", raw, "auth-code");

        assertEquals("jwt", first.get("token"));
        assertEquals(List.of("42:apple-sub:auth-code"), controller.captured);
        assertEquals(500, replay.get(AjaxResult.CODE_TAG));
        assertEquals("APPLE_NONCE_REPLAYED_OR_EXPIRED", replay.get("errorCode"));
    }

    @Test
    void enforceRejectsOldClientWithoutNonce() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("enforce");

        AjaxResult result = controller.loginApple("identity", null, null);

        assertEquals("APPLE_NONCE_MISSING", result.get("errorCode"));
        verify(loginService, never()).loginByMember(any(), anyString(), anyString(), any());
        assertTrue(controller.captured.isEmpty());
    }

    @Test
    void shadowLetsOldClientLogIn() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("shadow");

        AjaxResult result = controller.loginApple("identity", null, null);

        assertEquals("jwt", result.get("token"));
        assertTrue(controller.captured.isEmpty());
    }

    /** refusal codes 1226 PR 1(2.10 2.11 2.16):Apple 登录的拒绝带机器码,code 与 msg 不变。 */
    @Test
    void appleRefusalsCarryMachineCodesWithUnchangedCodeAndMessage() {
        IUmsMemberService members = mock(IUmsMemberService.class);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        UmsMember frozen = new UmsMember();
        frozen.setId(42L);
        frozen.setStatus(2L);
        frozen.setDelFlag(0);
        when(members.selectUmsMemberList(any(UmsMember.class))).thenReturn(Collections.singletonList(frozen));
        AjaxResult frozenResult = controller.loginApple("identity", null, null);
        assertEquals(500, frozenResult.get(AjaxResult.CODE_TAG));
        assertEquals("账号已被冻结", frozenResult.get(AjaxResult.MSG_TAG));
        assertEquals("ACCOUNT_FROZEN", frozenResult.get("errorCode"));

        frozen.setStatus(1L);
        frozen.setDelFlag(2);
        AjaxResult deletedResult = controller.loginApple("identity", null, null);
        assertEquals(500, deletedResult.get(AjaxResult.CODE_TAG));
        assertEquals("账号已删除", deletedResult.get(AjaxResult.MSG_TAG));
        assertEquals("ACCOUNT_DELETED", deletedResult.get("errorCode"));
        verify(loginService, never()).loginByMember(any(), anyString(), anyString(), any());

        when(config.selectConfigByKey("apple.clientId")).thenReturn("");
        AjaxResult unconfigured = controller.loginApple("identity", null, null);
        assertEquals(500, unconfigured.get(AjaxResult.CODE_TAG));
        assertEquals("Apple登录未配置", unconfigured.get(AjaxResult.MSG_TAG));
        assertEquals("APPLE_SIGN_IN_UNAVAILABLE", unconfigured.get("errorCode"));
    }

    @SuppressWarnings("unchecked")
    private static String rawNonce(AjaxResult result) {
        return ((Map<String, String>) result.get("data")).get("rawNonce");
    }

    private static HttpServletRequest request() {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");
        return request;
    }

    private static class TestController extends ApiLoginController {
        String claimNonce;
        final List<String> captured = new ArrayList<>();

        @Override
        protected Claims verifyAppleIdentityToken(String identityToken, String clientId) {
            Claims claims = Jwts.claims().setSubject("apple-sub");
            if (claimNonce != null) {
                claims.put("nonce", claimNonce);
            }
            return claims;
        }

        @Override
        protected void captureAppleTokenAsync(Long memberId, String appleId, String authorizationCode) {
            if (authorizationCode != null) {
                captured.add(memberId + ":" + appleId + ":" + authorizationCode);
            }
        }
    }
}
