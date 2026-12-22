package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.appleauth.AppleDeregistrationProofService;
import com.chengyinhub.business.appleauth.AppleLoginNonceService;
import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.DeregistrationStatusVO;
import com.chengyinhub.business.service.IAccountDeregistrationService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.apple.FakeAppleIdentity;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.framework.web.service.WechatReconfirmationService;
import com.chengyinhub.system.service.ISysConfigService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * /api/user/deregister/apply 的 APPLE 与 WECHAT_APP 本人确认:真 Apple 证明服务(假 Apple JWKS + 内存 Redis nonce),
 * 注销服务 mock。拒绝时不调 deregistrationService.apply、不换 Apple 令牌;同意 → 请求标识 → 已有 PENDING → 证明 的顺序不变。
 */
class ApiAccountDeregistrationProofTest {

    private static final long MEMBER = 1001L;
    private static final String CLIENT_ID = "com.example.app";
    private static final String SUB = "fixture-sub-owner";

    private final IAccountDeregistrationService deregistration = mock(IAccountDeregistrationService.class);
    private final IConsentRecordService consents = mock(IConsentRecordService.class);
    private final SmsVerificationService sms = mock(SmsVerificationService.class);
    private final WechatReconfirmationService wechat = mock(WechatReconfirmationService.class);
    private final AppleTokenService appleTokens = mock(AppleTokenService.class);
    private final ISysConfigService config = mock(ISysConfigService.class);
    private final RedisCache redis = mock(RedisCache.class);
    private final Set<String> keys = new HashSet<>();
    private final AppleLoginNonceService nonces = new AppleLoginNonceService();
    private final UmsMember member = new UmsMember();
    private AppleDeregistrationProofService proofs;
    private FakeAppleIdentity apple;
    private final ApiAccountDeregistrationController controller = new ApiAccountDeregistrationController() {
        @Override
        public Long getAppUserId() {
            return MEMBER;
        }
    };

    @BeforeEach
    void setUp() throws Exception {
        apple = new FakeAppleIdentity();
        member.setId(MEMBER);
        member.setPhone("");
        member.setAppleId(SUB);
        IUmsMemberService members = mock(IUmsMemberService.class);
        when(members.selectUmsMemberById(MEMBER)).thenReturn(member);
        when(consents.latest(MEMBER, "account_cancellation_notice", "account_cancel")).thenReturn(consent("v2.0", "AGREE"));
        ComplianceProperties compliance = new ComplianceProperties();
        compliance.setDocVersions(Collections.singletonMap("account_cancellation_notice", "v2.0"));
        when(config.selectConfigByKey("apple.clientId")).thenReturn(CLIENT_ID);
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("shadow");
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        doAnswer(inv -> keys.add(inv.getArgument(0))).when(redis).setCacheObject(anyString(), any(), anyInt(), eq(TimeUnit.SECONDS));
        when(redis.deleteObject(anyString())).thenAnswer(inv -> keys.remove((String) inv.getArgument(0)));
        ReflectionTestUtils.setField(nonces, "redisCache", redis);
        ReflectionTestUtils.setField(nonces, "configService", config);
        proofs = mock(AppleDeregistrationProofService.class,
                org.mockito.AdditionalAnswers.delegatesTo(new AppleDeregistrationProofService(config, nonces)));
        DeregistrationStatusVO pending = new DeregistrationStatusVO();
        pending.setStatus("PENDING");
        when(deregistration.apply(MEMBER)).thenReturn(pending);

        ReflectionTestUtils.setField(controller, "deregistrationService", deregistration);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "smsVerificationService", sms);
        ReflectionTestUtils.setField(controller, "wechatReconfirmationService", wechat);
        ReflectionTestUtils.setField(controller, "consentRecordService", consents);
        ReflectionTestUtils.setField(controller, "complianceProperties", compliance);
        ReflectionTestUtils.setField(controller, "appleTokenService", appleTokens);
        ReflectionTestUtils.setField(controller, "appleProofService", proofs);
    }

    @AfterEach
    void tearDown() {
        apple.close();
    }

    @Test
    void appleOnlyAccountAppliesWithFreshProofAndKeepsTheCodeForRevocation() {
        String raw = nonces.issue("ip");
        AjaxResult result = apply(null, freshToken(SUB, raw), raw, "fixture-auth-code");

        assertEquals(HttpStatus.SUCCESS, result.get(AjaxResult.CODE_TAG), String.valueOf(result));
        verify(deregistration).apply(MEMBER);
        verify(appleTokens).captureFromCode(MEMBER, SUB, "fixture-auth-code", AppleTokenService.SOURCE_DEREGISTER);
        verifyNoInteractions(sms, wechat);
    }

    @Test
    void appleProofRefusalsChangeNothingAndCarryAStableErrorCode() {
        String raw = nonces.issue("ip");
        String good = freshToken(SUB, raw);
        assertRefused(apply(null, freshToken("fixture-sub-someone-else", nonces.issue("ip")), raw, "c"),
                "DEREGISTER_APPLE_NONCE_INVALID");
        String other = nonces.issue("ip");
        assertRefused(apply(null, freshToken("fixture-sub-someone-else", other), other, "c"), "DEREGISTER_APPLE_WRONG_ACCOUNT");
        String oldNonce = nonces.issue("ip");
        String old = apple.token(CLIENT_ID, SUB, System.currentTimeMillis() - 6 * 60_000, AppleLoginNonceService.sha256Hex(oldNonce));
        assertRefused(apply(null, old, oldNonce, "c"), "DEREGISTER_APPLE_PROOF_EXPIRED");
        assertRefused(apply(null, good, null, "c"), "DEREGISTER_APPLE_NONCE_MISSING");
        assertRefused(apply(null, null, null, "c"), "DEREGISTER_APPLE_PROOF_MISSING");
        String badSig = nonces.issue("ip");
        assertRefused(apply(null, apple.tokenSignedByOtherKey(CLIENT_ID, SUB, System.currentTimeMillis(),
                AppleLoginNonceService.sha256Hex(badSig)), badSig, "c"), "DEREGISTER_APPLE_PROOF_INVALID");

        verify(deregistration, never()).apply(anyLong());
        verifyNoInteractions(appleTokens);

        // 仍未用过的 nonce 随后照常可用;再用一次即被拒(一次性)。
        assertEquals(HttpStatus.SUCCESS, apply(null, good, raw, null).get(AjaxResult.CODE_TAG));
        when(deregistration.status(MEMBER)).thenReturn(null);
        AjaxResult replay = apply(null, good, raw, null);
        assertEquals("DEREGISTER_APPLE_NONCE_USED", replay.get("errorCode"));
    }

    @Test
    void consentRequestIdAndPendingReplayStillComeBeforeTheProof() {
        String raw = nonces.issue("ip");
        String token = freshToken(SUB, raw);
        when(consents.latest(MEMBER, "account_cancellation_notice", "account_cancel")).thenReturn(null);
        assertEquals("请先同意账号注销须知", apply(null, token, raw, null).get(AjaxResult.MSG_TAG));
        when(consents.latest(MEMBER, "account_cancellation_notice", "account_cancel")).thenReturn(consent("v2.0", "AGREE"));
        assertEquals("请求标识不合法", controller.apply(null, null, "", null, token, raw, request()).get(AjaxResult.MSG_TAG));
        DeregistrationStatusVO existing = new DeregistrationStatusVO();
        existing.setStatus("PENDING");
        when(deregistration.status(MEMBER)).thenReturn(existing);
        AjaxResult replayed = apply(null, null, null, null);
        assertEquals(HttpStatus.SUCCESS, replayed.get(AjaxResult.CODE_TAG));
        assertEquals(existing, replayed.get(AjaxResult.DATA_TAG));

        verifyNoInteractions(proofs);
        verify(deregistration, never()).apply(anyLong());
        // 被前面几步挡下的请求没有消费 nonce。
        when(deregistration.status(MEMBER)).thenReturn(null);
        assertEquals(HttpStatus.SUCCESS, apply(null, token, raw, null).get(AjaxResult.CODE_TAG));
    }

    @Test
    void phoneAndMiniProgramAccountsCannotSwitchToAnAppleProof() {
        String raw = nonces.issue("ip");
        String token = freshToken(SUB, raw);
        member.setPhone("13800138000");
        assertEquals("验证码输入有误", apply(null, token, raw, null).get(AjaxResult.MSG_TAG));
        member.setPhone("");
        member.setWxOpenId("fixture-mini-openid");
        assertEquals("微信身份确认失败，请重新确认本人", apply(null, token, raw, null).get(AjaxResult.MSG_TAG));
        verifyNoInteractions(proofs);
        verify(deregistration, never()).apply(anyLong());
    }

    @Test
    void iphoneWechatAccountUsesTheAppExchangeNotTheMiniProgramOne() {
        member.setAppleId(null);
        member.setAppOpenId("fixture-app-openid");
        when(wechat.verifyApp(eq(MEMBER), eq("fixture-app-openid"), eq("fresh-app-code"), anyString())).thenReturn(true);

        AjaxResult refused = apply("stale-app-code", null, null, null);
        assertEquals("DEREGISTER_WECHAT_APP_FAILED", refused.get("errorCode"));
        verify(deregistration, never()).apply(anyLong());

        assertEquals(HttpStatus.SUCCESS, apply("fresh-app-code", null, null, null).get(AjaxResult.CODE_TAG));
        verify(deregistration).apply(MEMBER);
        verify(wechat, never()).verify(anyLong(), anyString(), anyString(), anyString());
        verifyNoInteractions(proofs);
    }

    @Test
    void accountWithNoProofAtAllIsStillRefusedAsBefore() {
        member.setAppleId(null);
        assertEquals("微信身份确认失败，请重新确认本人", apply(null, null, null, null).get(AjaxResult.MSG_TAG));
        verify(deregistration, never()).apply(anyLong());
    }

    @Test
    void miniProgramAccountLaterSignedInOnIphoneCanConfirmWithEitherWechat() {
        member.setAppleId(null);
        member.setWxOpenId("fixture-mini-openid");
        member.setAppOpenId("fixture-app-openid");
        when(wechat.verifyApp(eq(MEMBER), eq("fixture-app-openid"), eq("fresh-app-code"), anyString())).thenReturn(true);
        when(wechat.verify(eq(MEMBER), eq("fixture-mini-openid"), eq("fresh-mini-code"), anyString())).thenReturn(true);

        assertEquals(HttpStatus.SUCCESS, applyWith("WECHAT_APP", null, "fresh-app-code", null, null).get(AjaxResult.CODE_TAG));
        verify(wechat).verifyApp(eq(MEMBER), eq("fixture-app-openid"), eq("fresh-app-code"), anyString());
        verify(wechat, never()).verify(anyLong(), anyString(), anyString(), anyString());

        assertEquals(HttpStatus.SUCCESS, applyWith("WECHAT", null, "fresh-mini-code", null, null).get(AjaxResult.CODE_TAG));
        verify(wechat).verify(eq(MEMBER), eq("fixture-mini-openid"), eq("fresh-mini-code"), anyString());
        verify(deregistration, org.mockito.Mockito.times(2)).apply(MEMBER);
        verifyNoInteractions(proofs, sms);
    }

    @Test
    void iphoneWechatAndAppleAccountCanConfirmWithApple() {
        member.setAppOpenId("fixture-app-openid");
        String raw = nonces.issue("ip");
        AjaxResult result = applyWith("APPLE", null, null, freshToken(SUB, raw), raw);
        assertEquals(HttpStatus.SUCCESS, result.get(AjaxResult.CODE_TAG), String.valueOf(result));
        verify(deregistration).apply(MEMBER);
        verifyNoInteractions(wechat, sms);
    }

    @Test
    void phoneAccountCannotChooseApple() {
        member.setPhone("13800138000");
        String raw = nonces.issue("ip");
        AjaxResult result = applyWith("APPLE", null, null, freshToken(SUB, raw), raw);
        assertEquals(HttpStatus.ERROR, result.get(AjaxResult.CODE_TAG));
        assertEquals("DEREGISTER_METHOD_NOT_AVAILABLE", result.get("errorCode"));
        verifyNoInteractions(proofs, sms, wechat, appleTokens);
        verify(deregistration, never()).apply(anyLong());
    }

    @Test
    void methodTheAccountDoesNotHaveIsRefusedAndChangesNothing() {
        // Apple-only 账号
        for (String bad : new String[] {"WECHAT", "WECHAT_APP", "SMS", "UNAVAILABLE", "PASSWORD"}) {
            AjaxResult result = applyWith(bad, "13800138000", "some-code", null, null);
            assertEquals("DEREGISTER_METHOD_NOT_AVAILABLE", result.get("errorCode"), bad);
        }
        member.setAppleId(null);
        assertEquals("DEREGISTER_METHOD_NOT_AVAILABLE", applyWith("APPLE", null, null, null, null).get("errorCode"));
        verifyNoInteractions(proofs, sms, wechat, appleTokens);
        verify(deregistration, never()).apply(anyLong());
    }

    @Test
    void withoutMethodEveryAccountTypeKeepsTheOldProof() {
        when(sms.verify(eq("13800138000"), eq("123456"), anyString())).thenReturn(true);
        when(wechat.verify(eq(MEMBER), eq("fixture-mini-openid"), eq("mini"), anyString())).thenReturn(true);
        when(wechat.verifyApp(eq(MEMBER), eq("fixture-app-openid"), eq("app"), anyString())).thenReturn(true);

        member.setPhone("13800138000");
        member.setWxOpenId("fixture-mini-openid");
        member.setAppOpenId("fixture-app-openid");
        assertEquals(HttpStatus.SUCCESS, applyWith(null, "123456", null, null, null).get(AjaxResult.CODE_TAG));
        verify(sms).verify(eq("13800138000"), eq("123456"), anyString());

        member.setPhone("");
        // wx + app + apple:旧规则走 WECHAT(小程序 code),App 的 code 不被接受
        assertEquals("微信身份确认失败，请重新确认本人", applyWith(null, null, "app", null, null).get(AjaxResult.MSG_TAG));
        assertEquals(HttpStatus.SUCCESS, applyWith(null, null, "mini", null, null).get(AjaxResult.CODE_TAG));

        member.setWxOpenId(null);
        assertEquals(HttpStatus.SUCCESS, applyWith(null, null, "app", null, null).get(AjaxResult.CODE_TAG));

        member.setAppOpenId(null);
        String raw = nonces.issue("ip");
        assertEquals(HttpStatus.SUCCESS, applyWith(null, null, null, freshToken(SUB, raw), raw).get(AjaxResult.CODE_TAG));

        member.setAppleId(null);
        AjaxResult none = applyWith(null, null, null, null, null);
        assertEquals("微信身份确认失败，请重新确认本人", none.get(AjaxResult.MSG_TAG));
        assertEquals(null, none.get("errorCode"));
        verify(deregistration, org.mockito.Mockito.times(4)).apply(MEMBER);
    }

    private AjaxResult applyWith(String method, String smscode, String wxcode, String identityToken, String rawNonce) {
        return controller.apply(smscode, wxcode, "deregister-request-001", null, identityToken, rawNonce, method, request());
    }

    private void assertRefused(AjaxResult result, String errorCode) {
        assertEquals(HttpStatus.ERROR, result.get(AjaxResult.CODE_TAG));
        assertEquals(errorCode, result.get("errorCode"), String.valueOf(result));
        assertEquals(true, String.valueOf(result.get(AjaxResult.MSG_TAG)).matches(".*[\\u4e00-\\u9fa5].*"));
    }

    private String freshToken(String sub, String raw) {
        return apple.token(CLIENT_ID, sub, System.currentTimeMillis() - 1_000, AppleLoginNonceService.sha256Hex(raw));
    }

    private AjaxResult apply(String wxcode, String identityToken, String rawNonce, String authorizationCode) {
        return controller.apply(null, wxcode, "deregister-request-001", authorizationCode, identityToken, rawNonce, request());
    }

    private static HttpServletRequest request() {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");
        return request;
    }

    private static ConsentRecord consent(String version, String eventType) {
        ConsentRecord record = new ConsentRecord();
        record.setDocVersion(version);
        record.setEventType(eventType);
        return record;
    }
}
