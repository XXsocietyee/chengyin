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
    private final IUmsMemberService members = mock(IUmsMemberService.class);
    private final com.chengyinhub.business.service.INicknameSuggestionService nicknames =
            mock(com.chengyinhub.business.service.INicknameSuggestionService.class);
    private final com.chengyinhub.business.service.IWxContentSecurityService textCheck =
            mock(com.chengyinhub.business.service.IWxContentSecurityService.class);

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
        when(members.selectUmsMemberList(any(UmsMember.class))).thenReturn(Collections.singletonList(member));
        when(loginService.loginByMember(any(UmsMember.class), eq("apple"), eq("apple-sub"), any())).thenReturn("jwt");

        ReflectionTestUtils.setField(controller, "configService", config);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "appLoginService", loginService);
        ReflectionTestUtils.setField(controller, "appleLoginNonceService", nonces);
        ReflectionTestUtils.setField(controller, "appleTokenService", mock(AppleTokenService.class));
        ReflectionTestUtils.setField(controller, "nicknameSuggestionService", nicknames);
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", textCheck);
        ReflectionTestUtils.setField(controller, "cmsPointsSettingService",
                mock(com.chengyinhub.business.service.ICmsPointsSettingService.class));
    }

    // ---------------------------------------------------------------- 审计#18:Apple 首登名字

    @Test
    void newAccountAnswersAsBeforeAndHandsTheAppleNameToTheBackgroundStep() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("shadow");
        when(members.selectUmsMemberList(any(UmsMember.class))).thenReturn(Collections.emptyList());
        when(members.insertUmsMember(any(UmsMember.class))).thenAnswer(inv -> {
            inv.getArgument(0, UmsMember.class).setId(77L);
            return 1;
        });
        when(loginService.loginByMember(any(UmsMember.class), eq("apple"), eq("apple-sub"), any())).thenReturn("jwt");

        AjaxResult result = controller.loginApple("identity", null, null, "  三 ", "张");

        assertEquals("jwt", result.get("token"));
        assertEquals("城瘾用户", ((com.chengyinhub.business.domain.vo.LoginResponseVO) result.get("data")).getNickname(),
                "回包照旧是默认名,换名不拖慢登录");
        assertEquals(List.of("77:张三"), controller.renamed);
    }

    @Test
    void newAccountWithoutNameKeepsTheDefaultAndExistingAccountNeverTakesTheName() {
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("shadow");

        controller.loginApple("identity", null, null, "Ada", "Lovelace");   // 42 号是已有账号
        assertTrue(controller.renamed.isEmpty(), "已有账号的名字绝不覆盖");

        when(members.selectUmsMemberList(any(UmsMember.class))).thenReturn(Collections.emptyList());
        when(members.insertUmsMember(any(UmsMember.class))).thenAnswer(inv -> {
            inv.getArgument(0, UmsMember.class).setId(78L);
            return 1;
        });
        controller.loginApple("identity", null, null, " ", null);
        controller.loginApple("identity", null, null);
        assertTrue(controller.renamed.isEmpty(), "没带名字就不起后台换名");
        verify(members, never()).renameIfStillDefault(any(), anyString(), anyString());
    }

    @Test
    void appleDisplayNameJoinsTrimsAndCapsAtTheNicknameLimit() {
        assertEquals("张三", ApiLoginController.appleDisplayName(" 三 ", " 张 "));
        assertEquals("Ada Lovelace", ApiLoginController.appleDisplayName("Ada", "Lovelace"));
        assertEquals("Ada", ApiLoginController.appleDisplayName("Ada", "  "));
        assertEquals(null, ApiLoginController.appleDisplayName(" ", null));
        String longName = ApiLoginController.appleDisplayName("A".repeat(40), "B");
        assertEquals(com.chengyinhub.business.service.impl.NicknameSuggestionServiceImpl.MAX_LENGTH, longName.length());
    }

    @Test
    void backgroundStepRenamesOnlyWhenEveryNicknameCheckPasses() {
        when(nicknames.check("张三", 77L)).thenReturn(nickname("张三", true));
        when(textCheck.checkText("张三", null)).thenReturn(null);
        when(members.renameIfStillDefault(77L, "张三", "城瘾用户")).thenReturn(1);

        assertTrue(controller.applyAppleName(77L, "张三"));
        verify(members).renameIfStillDefault(77L, "张三", "城瘾用户");
    }

    @Test
    void backgroundStepKeepsTheDefaultWhenACheckRefusesOrCannotAnswer() {
        when(nicknames.check("占用名", 77L)).thenReturn(nickname("占用名", false));
        assertEquals(false, controller.applyAppleName(77L, "占用名"));

        when(nicknames.check("违禁名", 77L)).thenReturn(nickname("违禁名", true));
        when(textCheck.checkText("违禁名", null)).thenReturn("内容含有违规信息");
        assertEquals(false, controller.applyAppleName(77L, "违禁名"));

        when(nicknames.check("查不了", 77L)).thenReturn(nickname("查不了", true));
        when(textCheck.checkText("查不了", null)).thenThrow(new IllegalStateException("检测通道不可用"));
        assertEquals(false, controller.applyAppleName(77L, "查不了"));

        verify(members, never()).renameIfStillDefault(any(), anyString(), anyString());
    }

    private static com.chengyinhub.business.domain.vo.NicknameCheckVO nickname(String value, boolean available) {
        com.chengyinhub.business.domain.vo.NicknameCheckVO vo = new com.chengyinhub.business.domain.vo.NicknameCheckVO();
        vo.setNickname(value);
        vo.setAvailable(available);
        return vo;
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
        final List<String> renamed = new ArrayList<>();

        @Override
        protected void applyAppleNameAsync(Long memberId, String candidate) {
            if (candidate != null) {
                renamed.add(memberId + ":" + candidate);
            }
        }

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
