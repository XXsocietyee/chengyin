package com.chengyinhub.web.controller.api;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.chengyinhub.business.appleauth.AppleDeregistrationProofService;
import com.chengyinhub.business.appleauth.AppleLoginNonceService;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IPersonalDataCopyService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.compliance.ComplianceFeatureSwitches;
import com.chengyinhub.business.service.privacy.PersonalDataCopyException;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.apple.FakeAppleIdentity;
import com.chengyinhub.framework.web.service.MemberFreshProofService;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.framework.web.service.WechatReconfirmationService;
import com.chengyinhub.system.service.ISysConfigService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 数据副本 HTTP 入口：开关、登录、和账号注销同一套本人新鲜确认（短信 / 小程序微信 / iPhone 微信 / Apple，
 * 同一个 MemberFreshProofService）、下载只给本人且只给做确认的那个会话、下载中断退回次数且日志不带内容。
 */
class ApiPersonalDataCopyControllerTest {
    private static final String CLIENT_ID = "com.example.app";
    private static final String SUB = "fixture-sub-owner";
    private static final String SESSION = "session-token-1";
    private static final IPersonalDataCopyService.Status READY = new IPersonalDataCopyService.Status(
            "0123456789abcdef0123456789abcdef", new Date(), new Date(), 3, 0, 3, "READY", true);

    private final IPersonalDataCopyService copy = mock(IPersonalDataCopyService.class);
    private final IUmsMemberService members = mock(IUmsMemberService.class);
    private final SmsVerificationService sms = mock(SmsVerificationService.class);
    private final WechatReconfirmationService wechat = mock(WechatReconfirmationService.class);
    private final ComplianceFeatureSwitches switches = mock(ComplianceFeatureSwitches.class);
    private final ISysConfigService config = mock(ISysConfigService.class);
    private final RedisCache redis = mock(RedisCache.class);
    private final Set<String> nonceKeys = new HashSet<>();
    private final AppleLoginNonceService nonces = new AppleLoginNonceService();
    private final AppleDeregistrationProofService appleProofs;
    private final UmsMember member = new UmsMember();
    private FakeAppleIdentity apple;

    ApiPersonalDataCopyControllerTest() {
        when(switches.personalDataCopyOn()).thenReturn(true);
        member.setId(1001L);
        member.setPhone("13800138000");
        member.setWxOpenId("fixture-openid");
        when(members.selectUmsMemberById(1001L)).thenReturn(member);
        when(sms.verify("13800138000", "123456", "198.51.100.20")).thenReturn(true);
        when(copy.request(eq(1001L), eq("client-req-1"), eq(SESSION), any())).thenReturn(READY);
        // Apple：与 #473 的注销测试同一套真实 nonce 服务 + 真实验签（假 Apple 密钥）。
        when(config.selectConfigByKey("apple.clientId")).thenReturn(CLIENT_ID);
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("shadow");
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        doAnswer(inv -> nonceKeys.add(inv.getArgument(0)))
                .when(redis).setCacheObject(anyString(), any(), anyInt(), eq(TimeUnit.SECONDS));
        when(redis.deleteObject(anyString())).thenAnswer(inv -> nonceKeys.remove((String) inv.getArgument(0)));
        ReflectionTestUtils.setField(nonces, "redisCache", redis);
        ReflectionTestUtils.setField(nonces, "configService", config);
        appleProofs = mock(AppleDeregistrationProofService.class,
                org.mockito.AdditionalAnswers.delegatesTo(new AppleDeregistrationProofService(config, nonces)));
    }

    @AfterEach
    void closeApple() {
        if (apple != null) apple.close();
    }

    private ApiPersonalDataCopyController controller(Long memberId) {
        return controller(memberId, SESSION);
    }

    private ApiPersonalDataCopyController controller(Long memberId, String session) {
        return new ApiPersonalDataCopyController(copy, members, new MemberFreshProofService(sms, wechat, appleProofs),
                switches) {
            @Override
            public Long getAppUserId() {
                return memberId;
            }

            @Override
            public LoginAppUser getLoginAppUser() {
                LoginAppUser login = new LoginAppUser();
                login.setToken(session);
                return login;
            }
        };
    }

    private static HttpServletRequest http() {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");
        return request;
    }

    private static Map<String, Object> body(String... pairs) {
        Map<String, Object> body = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) body.put(pairs[i], pairs[i + 1]);
        return body;
    }

    private void appleOnly() throws Exception {
        member.setPhone("");
        member.setWxOpenId(null);
        member.setAppleId(SUB);
        apple = new FakeAppleIdentity();
    }

    private String freshAppleToken(String sub, String raw) {
        return apple.token(CLIENT_ID, sub, System.currentTimeMillis() - 1_000, AppleLoginNonceService.sha256Hex(raw));
    }

    @Test
    void requestWithTheRightSmsCodeCreatesTheRequest() {
        AjaxResult result = controller(1001L).request(body("requestId", "client-req-1", "smscode", "123456"), http());
        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertEquals("READY", ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("state"));
        assertEquals(true, ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("downloadableHere"));
        assertEquals("文件包含个人信息，请妥善保管 / This file contains personal information. Keep it safe.",
                ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("notice"), "下载页提示语在回答里,App 与小程序同一句");
        verify(copy).request(1001L, "client-req-1", SESSION, "SMS");
    }

    @Test
    void missingOrWrongProofCreatesNothing() {
        AjaxResult none = controller(1001L).request(body("requestId", "client-req-1"), http());
        assertEquals(ApiPersonalDataCopyController.PROOF_SMS_FAILED, none.get("errorCode"));
        AjaxResult wrong = controller(1001L).request(body("requestId", "client-req-1", "smscode", "000000"), http());
        assertEquals(ApiPersonalDataCopyController.PROOF_SMS_FAILED, wrong.get("errorCode"));
        // 已绑定手机号时，带微信 code 也绕不过短信。
        when(wechat.verify(anyLong(), anyString(), anyString(), any())).thenReturn(true);
        AjaxResult bypass = controller(1001L).request(body("requestId", "client-req-1", "wxcode", "fresh"), http());
        assertEquals(ApiPersonalDataCopyController.PROOF_SMS_FAILED, bypass.get("errorCode"));
        verify(copy, never()).request(anyLong(), anyString(), anyString(), any());
    }

    @Test
    void boundPhoneCannotBeReplacedByAppleOrWechatAppProof() throws Exception {
        apple = new FakeAppleIdentity();
        member.setAppleId(SUB);
        member.setAppOpenId("fixture-app-openid");
        when(wechat.verifyApp(anyLong(), anyString(), anyString(), any())).thenReturn(true);
        String raw = nonces.issue("ip");
        AjaxResult viaApple = controller(1001L).request(body("requestId", "client-req-1", "method", "APPLE",
                "identityToken", freshAppleToken(SUB, raw), "rawNonce", raw), http());
        assertEquals(ApiPersonalDataCopyController.METHOD_NOT_AVAILABLE, viaApple.get("errorCode"));
        AjaxResult viaWechatApp = controller(1001L).request(body("requestId", "client-req-1", "method", "WECHAT_APP",
                "wxcode", "fresh"), http());
        assertEquals(ApiPersonalDataCopyController.METHOD_NOT_AVAILABLE, viaWechatApp.get("errorCode"));
        // 不带 method 只交 Apple 证明：按 SMS 校验，失败。
        AjaxResult silent = controller(1001L).request(body("requestId", "client-req-1",
                "identityToken", freshAppleToken(SUB, raw), "rawNonce", raw), http());
        assertEquals(ApiPersonalDataCopyController.PROOF_SMS_FAILED, silent.get("errorCode"));
        verifyNoInteractions(appleProofs);
        verify(wechat, never()).verifyApp(anyLong(), any(), any(), any());
        verify(copy, never()).request(anyLong(), anyString(), anyString(), any());
    }

    @Test
    void memberWithoutPhoneUsesAFreshWechatProof() {
        member.setPhone("");
        when(wechat.verify(1001L, "fixture-openid", "fresh", "198.51.100.20")).thenReturn(true);
        when(copy.request(eq(1001L), eq("client-req-1"), eq(SESSION), any())).thenReturn(READY);
        assertEquals(200, controller(1001L).request(
                body("requestId", "client-req-1", "wxcode", "fresh"), http()).get(AjaxResult.CODE_TAG));
        assertEquals(ApiPersonalDataCopyController.PROOF_WECHAT_FAILED, controller(1001L).request(
                body("requestId", "client-req-2", "wxcode", "stale"), http()).get("errorCode"));
    }

    @Test
    void iphoneWechatOnlyMemberUsesTheAppWechatProof() {
        member.setPhone("");
        member.setWxOpenId(null);
        member.setAppOpenId("fixture-app-openid");
        when(wechat.verifyApp(1001L, "fixture-app-openid", "fresh-app", "198.51.100.20")).thenReturn(true);
        assertEquals(200, controller(1001L).request(body("requestId", "client-req-1", "method", "WECHAT_APP",
                "wxcode", "fresh-app"), http()).get(AjaxResult.CODE_TAG));
        assertEquals(ApiPersonalDataCopyController.PROOF_WECHAT_APP_FAILED, controller(1001L).request(
                body("requestId", "client-req-2", "wxcode", "stale"), http()).get("errorCode"));
        verify(wechat, never()).verify(anyLong(), any(), any(), any());
    }

    @Test
    void appleOnlyMemberRequestsWithAFreshAppleProofAndNonceRules() throws Exception {
        appleOnly();
        String raw = nonces.issue("ip");
        String token = freshAppleToken(SUB, raw);
        assertEquals(200, controller(1001L).request(body("requestId", "client-req-1", "method", "APPLE",
                "identityToken", token, "rawNonce", raw), http()).get(AjaxResult.CODE_TAG));
        verify(copy).request(1001L, "client-req-1", SESSION, "APPLE");
        // 同一个 nonce 不能用第二次。
        assertEquals("DATA_COPY_APPLE_NONCE_USED", controller(1001L).request(body("requestId", "client-req-2",
                "identityToken", token, "rawNonce", raw), http()).get("errorCode"));
        // nonce 永远必填（登录的 nonce 模式是 shadow 也一样）。
        assertEquals("DATA_COPY_APPLE_NONCE_MISSING", controller(1001L).request(body("requestId", "client-req-3",
                "identityToken", freshAppleToken(SUB, nonces.issue("ip"))), http()).get("errorCode"));
        String other = nonces.issue("ip");
        assertEquals("DATA_COPY_APPLE_WRONG_ACCOUNT", controller(1001L).request(body("requestId", "client-req-4",
                "identityToken", freshAppleToken("fixture-sub-someone-else", other), "rawNonce", other), http())
                .get("errorCode"));
        String old = nonces.issue("ip");
        assertEquals("DATA_COPY_APPLE_PROOF_EXPIRED", controller(1001L).request(body("requestId", "client-req-5",
                "identityToken", apple.token(CLIENT_ID, SUB, System.currentTimeMillis() - 6 * 60_000,
                        AppleLoginNonceService.sha256Hex(old)), "rawNonce", old), http()).get("errorCode"));
        assertEquals("DATA_COPY_APPLE_PROOF_MISSING", controller(1001L).request(body("requestId", "client-req-6"),
                http()).get("errorCode"));
        verify(copy, never()).request(anyLong(), eq("client-req-2"), anyString(), any());
        verifyNoInteractions(sms, wechat);
    }

    @Test
    void memberWithNoProofMethodIsRefusedAndStatusSaysSo() {
        member.setPhone("");
        member.setWxOpenId(null);
        AjaxResult refused = controller(1001L).request(body("requestId", "client-req-1", "wxcode", "x"), http());
        assertEquals(ApiPersonalDataCopyController.METHOD_NOT_AVAILABLE, refused.get("errorCode"));
        AjaxResult status = controller(1001L).status();
        assertEquals(List.of(), status.get("availableMethods"));
        assertEquals("UNAVAILABLE", status.get("verificationMethod"));
        verifyNoInteractions(sms, wechat, appleProofs);
        verify(copy, never()).request(anyLong(), anyString(), anyString(), any());
    }

    @Test
    void statusListsTheMethodsInTheSameFieldsAsTheDeletionPrecheck() throws Exception {
        assertEquals(List.of("SMS"), controller(1001L).status().get("availableMethods"));
        assertEquals("SMS", controller(1001L).status().get("verificationMethod"));
        appleOnly();
        member.setAppOpenId("fixture-app-openid");
        AjaxResult status = controller(1001L).status();
        assertEquals(List.of("WECHAT_APP", "APPLE"), status.get("availableMethods"));
        assertEquals("WECHAT_APP", status.get("verificationMethod"));
        assertEquals(null, status.get(AjaxResult.DATA_TAG), "data 仍是最近一次申请或 null");
    }

    @Test
    void replayOfTheSameRequestIdNeedsNoNewProof() {
        when(copy.findReplay(1001L, "client-req-1", SESSION)).thenReturn(READY);
        AjaxResult result = controller(1001L).request(body("requestId", "client-req-1"), http());
        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        verifyNoInteractions(sms, wechat, appleProofs);
        verify(copy, never()).request(anyLong(), anyString(), anyString(), any());
    }

    @Test
    void featureOffLoginAndRequestIdAreCheckedFirst() throws Exception {
        assertEquals(ApiPersonalDataCopyController.REQUEST_ID_INVALID,
                controller(1001L).request(body("requestId", "x", "smscode", "123456"), http()).get("errorCode"));
        assertEquals(ApiPersonalDataCopyController.LOGIN_REQUIRED,
                controller(null).request(body("requestId", "client-req-1", "smscode", "123456"), http()).get("errorCode"));
        assertEquals(ApiPersonalDataCopyController.LOGIN_REQUIRED, controller(1001L, null)
                .request(body("requestId", "client-req-1", "smscode", "123456"), http()).get("errorCode"));
        when(switches.personalDataCopyOn()).thenReturn(false);
        assertEquals(ApiPersonalDataCopyController.FEATURE_OFF,
                controller(1001L).request(body("requestId", "client-req-1", "smscode", "123456"), http()).get("errorCode"));
        assertEquals(ApiPersonalDataCopyController.FEATURE_OFF, controller(1001L).status().get("errorCode"));
        MockHttpServletResponse response = new MockHttpServletResponse();
        controller(1001L).download(body("requestNo", "n"), response);
        assertTrue(response.getContentAsString().contains(ApiPersonalDataCopyController.FEATURE_OFF));
        verifyNoInteractions(sms, wechat, copy);
    }

    @Test
    void downloadStreamsTheFileForTheSignedInMemberAndSessionOnly() throws Exception {
        when(copy.openDownload(1001L, "0123456789abcdef0123456789abcdef", SESSION)).thenReturn(7L);
        doAnswer(call -> {
            ((java.io.OutputStream) call.getArgument(1)).write("{\"format\":\"chengyin.personal-data-copy.v1\"}".getBytes());
            return null;
        }).when(copy).writeCopy(eq(1001L), any(), any(), anyLong());
        MockHttpServletResponse response = new MockHttpServletResponse();
        controller(1001L).download(body("requestNo", "0123456789abcdef0123456789abcdef"), response);
        verify(copy).openDownload(1001L, "0123456789abcdef0123456789abcdef", SESSION);
        verify(copy).writeCopy(eq(1001L), any(), any(), anyLong());
        verify(copy, never()).refundDownload(anyLong(), anyLong());
        assertTrue(response.getHeader("Content-Disposition").startsWith("attachment; filename=\"chengyin-my-data-"));
        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertTrue(response.getContentAsString().contains("chengyin.personal-data-copy.v1"));
    }

    @Test
    void continueFromIsPassedOnAndAWrongOneIsRefusedBeforeADownloadIsUsed() throws Exception {
        when(copy.openDownload(1001L, "mine", SESSION)).thenReturn(7L);
        Map<String, Object> next = body("requestNo", "mine");
        next.put("continueFrom", Map.of("section", "usageEvents", "afterId", 4200));
        controller(1001L).download(next, new MockHttpServletResponse());
        verify(copy).writeCopy(eq(1001L), any(), eq("usageEvents"), eq(4200L));

        for (Object wrong : new Object[] {Map.of("section", "profile", "afterId", 0), Map.of("section", "nope", "afterId", 1),
                Map.of("section", "usageEvents", "afterId", -1), Map.of("section", "usageEvents"), "usageEvents"}) {
            Map<String, Object> bad = body("requestNo", "mine");
            bad.put("continueFrom", wrong);
            MockHttpServletResponse response = new MockHttpServletResponse();
            controller(1001L).download(bad, response);
            assertTrue(response.getContentAsString().contains(ApiPersonalDataCopyController.CONTINUE_INVALID), String.valueOf(wrong));
        }
        verify(copy, org.mockito.Mockito.times(1)).openDownload(anyLong(), any(), any());
    }

    @Test
    void refusedDownloadWritesTheErrorCodeAndNoData() throws Exception {
        doThrow(new PersonalDataCopyException("DATA_COPY_NOT_FOUND", "没有找到这次申请"))
                .when(copy).openDownload(1001L, "someone-elses", SESSION);
        MockHttpServletResponse response = new MockHttpServletResponse();
        controller(1001L).download(body("requestNo", "someone-elses"), response);
        assertTrue(response.getContentAsString().contains("DATA_COPY_NOT_FOUND"));
        doThrow(new PersonalDataCopyException("DATA_COPY_OTHER_SESSION", "请在申请时的设备上下载，或重新申请"))
                .when(copy).openDownload(1001L, "mine", "another-session");
        MockHttpServletResponse other = new MockHttpServletResponse();
        controller(1001L, "another-session").download(body("requestNo", "mine"), other);
        assertTrue(other.getContentAsString().contains("DATA_COPY_OTHER_SESSION"));
        verify(copy, never()).writeCopy(anyLong(), any(), any(), anyLong());
    }

    @Test
    void droppedConnectionGivesTheDownloadBackAndLogsNoContent() throws Exception {
        String secret = "A-private-message-content-should-never-be-logged";
        when(copy.openDownload(1001L, "mine", SESSION)).thenReturn(7L);
        doAnswer(call -> {
            ((java.io.OutputStream) call.getArgument(1)).write(("{\"rows\":[\"" + secret + "\"").getBytes());
            throw new IOException("Broken pipe while writing " + secret);
        }).when(copy).writeCopy(eq(1001L), any(), any(), anyLong());
        Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        ListAppender<ILoggingEvent> logs = new ListAppender<>();
        logs.start();
        root.addAppender(logs);
        try {
            MockHttpServletResponse response = new MockHttpServletResponse();
            controller(1001L).download(body("requestNo", "mine"), response);
            verify(copy).refundDownload(1001L, 7L);
            // 还没提交给客户端时改回一个普通的错误回答，不带已写出的半截内容。
            assertTrue(response.getContentAsString().contains(ApiPersonalDataCopyController.INTERRUPTED));
            assertFalse(response.getContentAsString().contains(secret));
            assertEquals(null, response.getHeader("Content-Disposition"));

            // 已经提交（半个文件已到客户端）：照样退回，异常不往外抛。
            doAnswer(call -> {
                ((java.io.OutputStream) call.getArgument(1)).write(("{\"rows\":[\"" + secret + "\"").getBytes());
                ((java.io.OutputStream) call.getArgument(1)).flush();
                throw new IllegalStateException("db failed near " + secret);
            }).when(copy).writeCopy(eq(1001L), any(), any(), anyLong());
            MockHttpServletResponse committed = new MockHttpServletResponse();
            committed.setBufferSize(8);
            controller(1001L).download(body("requestNo", "mine"), committed);
            verify(copy, org.mockito.Mockito.times(2)).refundDownload(1001L, 7L);
        } finally {
            root.detachAppender(logs);
        }
        assertFalse(logs.list.isEmpty(), "中断要留一行 WARN");
        for (ILoggingEvent event : logs.list) {
            assertFalse(event.getFormattedMessage().contains(secret), event.getFormattedMessage());
            assertEquals(null, event.getThrowableProxy(), "不带堆栈：异常消息里可能有内容或 SQL");
        }
    }
}
