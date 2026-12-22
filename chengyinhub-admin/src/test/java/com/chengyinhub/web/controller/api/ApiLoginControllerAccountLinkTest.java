package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.accountlink.AccountLinkOutcome;
import com.chengyinhub.business.accountlink.AccountLinkResult;
import com.chengyinhub.business.accountlink.AccountLinkService;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.framework.web.service.AppLoginService;
import com.chengyinhub.framework.web.service.SmsCodeSender;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ApiLoginControllerAccountLinkTest {
    private static final String PHONE = "13800000001";

    private final IUmsMemberService members = mock(IUmsMemberService.class);
    private final AccountLinkService links = mock(AccountLinkService.class);
    private final AppLoginService logins = mock(AppLoginService.class);
    private final RedisCache redis = mock(RedisCache.class);
    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private final StubWechatController controller = new StubWechatController();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "accountLinkService", links);
        ReflectionTestUtils.setField(controller, "appLoginService", logins);
        ReflectionTestUtils.setField(controller, "redisCache", redis);
        ReflectionTestUtils.setField(controller, "configService", mock(ISysConfigService.class));
        ReflectionTestUtils.setField(controller, "smsVerificationService", new SmsVerificationService(redis,
                mock(ISysConfigService.class), new MockEnvironment(), mock(SmsCodeSender.class)));
        when(redis.incrementWithinWindow(anyString(), anyInt(), any(TimeUnit.class))).thenReturn(1L);
        when(redis.setIfAbsent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenReturn(true);
        // 只有未过期的正确验证码能被原子取走；过期与错误在 Redis 层是同一个结果。
        when(redis.compareAndDelete("sms_" + PHONE + "_code", "123456")).thenReturn(true);
    }

    // ---- 开关关闭 = 行为不变 ----

    @Test
    void flagIsOffByDefault() throws Exception {
        assertEquals("${chengyin.account-link.enabled:false}", ApiLoginController.class
                .getDeclaredField("accountLinkEnabled").getAnnotation(Value.class).value());
        assertEquals(false, ReflectionTestUtils.getField(new ApiLoginController(), "accountLinkEnabled"));
    }

    @Test
    void flagOffMiniProgramSignInIgnoresUnionId() {
        when(members.getOrCreateWechatMember("mini-1")).thenReturn(member(7L, null));
        when(logins.login("mini-1")).thenReturn("jwt");

        AjaxResult result = controller.logincode("code");

        assertEquals("jwt", result.get("token"));
        assertEquals(java.util.Set.of("code", "msg", "token", "data"), result.keySet());
        verify(members).getOrCreateWechatMember("mini-1");
        verifyNoMoreInteractions(members);
        verifyNoInteractions(links);
    }

    @Test
    void flagOffWechatPhoneRefusalIsExactlyAsBefore() throws Exception {
        when(members.selectUmsMemberList(any())).thenReturn(List.of(member(9L, PHONE)));
        assertEquals(AjaxResult.error("该手机号已被绑定，请联系客服处理"), controller.getPhoneNumber("code"));
        verify(members, never()).updateUmsMember(any());
        verifyNoInteractions(links);
    }

    @Test
    void flagOffWechatPhoneBindingIsExactlyAsBefore() throws Exception {
        when(members.selectUmsMemberList(any())).thenReturn(List.of());
        assertEquals(AjaxResult.success("操作成功", PHONE), controller.getPhoneNumber("code"));
        verify(members).updateUmsMember(argThat(m -> m.getId() == 7L && PHONE.equals(m.getPhone())));
        verifyNoInteractions(links);
    }

    @Test
    void flagOffEndpointsRefuseWithoutTouchingTheCode() {
        assertError("ACCOUNT_LINK_DISABLED", controller.linkPhone(PHONE, "123456", request));
        assertError("ACCOUNT_LINK_DISABLED", controller.confirmPhoneLink("ticket"));
        verifyNoInteractions(links, redis, logins);
    }

    // ---- 开关打开 ----

    @Test
    void flagOnMiniProgramSignInPassesUnionId() {
        enable();
        when(links.resolveWechatMember("mini-1", "union-1")).thenReturn(member(7L, null));
        when(logins.login("mini-1")).thenReturn("jwt");
        assertEquals("jwt", controller.logincode("code").get("token"));
        verify(members, never()).getOrCreateWechatMember(any());
    }

    @Test
    void flagOnFrozenMemberFoundByUnionIdIsRefused() {
        enable();
        UmsMember frozen = member(7L, null);
        frozen.setStatus(2L);
        when(links.resolveWechatMember("mini-1", "union-1")).thenReturn(frozen);
        assertEquals("账号已被冻结", controller.logincode("code").get("msg"));
        verifyNoInteractions(logins);
    }

    @Test
    void wrongExpiredOrMissingCodeNeverReachesTheLink() {
        enable();
        assertError("ACCOUNT_LINK_CODE_INVALID", controller.linkPhone(PHONE, "000000", request));
        assertError("ACCOUNT_LINK_CODE_INVALID", controller.linkPhone(PHONE, "", request));
        when(redis.compareAndDelete("sms_" + PHONE + "_code", "123456")).thenReturn(false);
        assertError("ACCOUNT_LINK_CODE_INVALID", controller.linkPhone(PHONE, "123456", request));
        assertError("ACCOUNT_LINK_PHONE_INVALID", controller.linkPhone("+8613800000001", "123456", request));
        assertError("ACCOUNT_LINK_PHONE_INVALID", controller.linkPhone(null, "123456", request));
        verifyNoInteractions(links);
    }

    @Test
    void linkedNumberReturnsANewSignIn() {
        enable();
        when(links.linkPhone(7L, PHONE)).thenReturn(new AccountLinkResult(AccountLinkOutcome.LINKED, 7L, null));
        signInWorksFor(7L);
        assertSignedIn(controller.linkPhone(PHONE, "123456", request), "LINKED", 7L);
    }

    @Test
    void joinReturnsASignInForTheSurvivingAccount() {
        enable();
        when(links.confirmJoin(7L, "ticket")).thenReturn(new AccountLinkResult(AccountLinkOutcome.JOINED, 3L, null));
        signInWorksFor(3L);
        assertSignedIn(controller.confirmPhoneLink("ticket"), "JOINED", 3L);
    }

    @Test
    void ownNumberSucceedsWithoutANewSignIn() {
        enable();
        when(links.linkPhone(7L, PHONE)).thenReturn(new AccountLinkResult(AccountLinkOutcome.ALREADY_LINKED, null, null));
        AjaxResult result = controller.linkPhone(PHONE, "123456", request);
        assertEquals(200, result.get("code"));
        assertEquals("ALREADY_LINKED", result.get("result"));
        assertFalse(result.containsKey("token"));
        verifyNoInteractions(logins);
    }

    @Test
    void confirmationCarriesATicketOnlyAfterAnSmsProof() throws Exception {
        enable();
        when(links.linkPhone(7L, PHONE))
                .thenReturn(new AccountLinkResult(AccountLinkOutcome.CONFIRM_REQUIRED, null, "ticket"));
        AjaxResult sms = controller.linkPhone(PHONE, "123456", request);
        assertError("ACCOUNT_LINK_CONFIRM_REQUIRED", sms);
        assertEquals("CONFIRM", sms.get("nextStep"));
        assertEquals("ticket", sms.get("linkTicket"));

        when(members.selectUmsMemberList(any())).thenReturn(List.of(member(9L, PHONE)));
        when(links.check(7L, PHONE)).thenReturn(new AccountLinkResult(AccountLinkOutcome.CONFIRM_REQUIRED, null, null));
        AjaxResult wechat = controller.getPhoneNumber("code");
        // 小程序要给这个号码发短信：只在 phone 字段返回本人微信刚验证的号码，其它地方仍不带号码
        assertEquals(PHONE, wechat.remove("phone"));
        assertError("ACCOUNT_LINK_CONFIRM_REQUIRED", wechat);
        assertEquals("VERIFY_SMS", wechat.get("nextStep"));
        assertFalse(wechat.containsKey("linkTicket"));
        verify(members, never()).updateUmsMember(any());
    }

    /** 两边都有内容：微信换号不算短信证明，先让客户端验证；已有申请则告诉客户端可以继续购买。 */
    @Test
    void bothAccountsWithContentAskForSmsThenReportTheOpenReview() throws Exception {
        enable();
        when(members.selectUmsMemberList(any())).thenReturn(List.of(member(9L, PHONE)));
        when(links.check(7L, PHONE)).thenReturn(new AccountLinkResult(AccountLinkOutcome.REVIEW_REQUIRED, null, null,
                AccountLinkResult.Review.NEEDS_SMS));
        AjaxResult wechat = controller.getPhoneNumber("code");
        assertEquals(PHONE, wechat.remove("phone"));
        assertError("ACCOUNT_LINK_REVIEW_REQUIRED", wechat);
        assertEquals("VERIFY_SMS", wechat.get("nextStep"));
        assertNull(wechat.get("reviewOpen"));

        AccountLinkResult open = new AccountLinkResult(AccountLinkOutcome.REVIEW_REQUIRED, null, null,
                AccountLinkResult.Review.OPEN);
        when(links.linkPhone(7L, PHONE)).thenReturn(open);
        AjaxResult proved = controller.linkPhone(PHONE, "123456", request);
        assertError("ACCOUNT_LINK_REVIEW_REQUIRED", proved);
        assertEquals(true, proved.get("reviewOpen"));
        assertNull(proved.get("phone"));

        when(links.check(7L, PHONE)).thenReturn(open);
        AjaxResult again = controller.getPhoneNumber("code");
        assertEquals(true, again.get("reviewOpen"));
        assertEquals(PHONE, again.get("phone"));
        verifyNoInteractions(logins);
    }

    @ParameterizedTest
    @EnumSource(value = AccountLinkOutcome.class,
            names = {"REVIEW_REQUIRED", "IDENTIFIER_CONFLICT", "ACCOUNT_UNAVAILABLE", "BUSY"})
    void everyRefusalHasTheSameCodeInBothEntrances(AccountLinkOutcome outcome) throws Exception {
        enable();
        AccountLinkResult refusal = new AccountLinkResult(outcome, null, null);
        when(links.linkPhone(7L, PHONE)).thenReturn(refusal);
        when(links.confirmJoin(7L, "ticket")).thenReturn(refusal);
        when(links.check(7L, PHONE)).thenReturn(refusal);
        when(members.selectUmsMemberList(any())).thenReturn(List.of(member(9L, PHONE)));
        String code = "ACCOUNT_LINK_" + outcome.name();
        assertError(code, controller.linkPhone(PHONE, "123456", request));
        assertError(code, controller.confirmPhoneLink("ticket"));
        AjaxResult wechat = controller.getPhoneNumber("code");
        assertError(code, wechat);
        assertFalse(wechat.containsKey("phone"));
        verifyNoInteractions(logins);
    }

    // ---- 绑号后的新登录沿用发起请求的会话渠道（#454 的 iPhone 长会话） ----

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {LoginAppUser.CHANNEL_IOS_APP, LoginAppUser.CHANNEL_MINI_PROGRAM})
    void linkingAFreeNumberKeepsTheSessionChannel(String channel) {
        enable();
        controller.session.setLoginChannel(channel);
        // 结束旧会话会让服务端会话失效：渠道必须在调用关联服务之前读出
        when(links.linkPhone(7L, PHONE)).thenAnswer(call -> {
            controller.session.setLoginChannel("ENDED");
            return new AccountLinkResult(AccountLinkOutcome.LINKED, 7L, null);
        });
        signInWorksFor(7L, channel);
        assertSignedIn(controller.linkPhone(PHONE, "123456", request), "LINKED", 7L);
        verify(logins).loginByMember(any(), eq("phone"), eq(PHONE), isNull(), channel == null ? isNull() : eq(channel));
        verify(logins, never()).loginByMember(any(), any(), any(), any());
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {LoginAppUser.CHANNEL_IOS_APP, LoginAppUser.CHANNEL_MINI_PROGRAM})
    void confirmingAJoinKeepsTheSessionChannel(String channel) {
        enable();
        controller.session.setLoginChannel(channel);
        when(links.confirmJoin(7L, "ticket")).thenAnswer(call -> {
            controller.session.setLoginChannel("ENDED");
            return new AccountLinkResult(AccountLinkOutcome.JOINED, 3L, null);
        });
        signInWorksFor(3L, channel);
        assertSignedIn(controller.confirmPhoneLink("ticket"), "JOINED", 3L);
        verify(logins).loginByMember(any(), eq("phone"), eq(PHONE), isNull(), channel == null ? isNull() : eq(channel));
        verify(logins, never()).loginByMember(any(), any(), any(), any());
    }

    @Test
    void clientCannotChooseTheChannel() {
        enable();
        controller.session.setLoginChannel(LoginAppUser.CHANNEL_MINI_PROGRAM);
        request.addHeader("X-Login-Channel", LoginAppUser.CHANNEL_IOS_APP);
        request.addParameter("loginChannel", LoginAppUser.CHANNEL_IOS_APP);
        when(links.linkPhone(7L, PHONE)).thenReturn(new AccountLinkResult(AccountLinkOutcome.LINKED, 7L, null));
        signInWorksFor(7L, LoginAppUser.CHANNEL_MINI_PROGRAM);
        assertSignedIn(controller.linkPhone(PHONE, "123456", request), "LINKED", 7L);
    }

    private void enable() {
        ReflectionTestUtils.setField(controller, "accountLinkEnabled", true);
    }

    private void signInWorksFor(Long memberId) {
        signInWorksFor(memberId, null);
    }

    private void signInWorksFor(Long memberId, String channel) {
        UmsMember member = member(memberId, PHONE);
        when(members.selectUmsMemberById(memberId)).thenReturn(member);
        when(logins.loginByMember(member, "phone", PHONE, null, channel)).thenReturn("jwt-" + memberId);
    }

    private static void assertSignedIn(AjaxResult result, String outcome, Long memberId) {
        assertEquals(200, result.get("code"));
        assertEquals(outcome, result.get("result"));
        assertEquals("jwt-" + memberId, result.get("token"));
        assertNotNull(result.get("data"));
    }

    private static void assertError(String errorCode, AjaxResult result) {
        assertEquals(500, result.get("code"));
        assertEquals(errorCode, result.get("errorCode"));
        assertFalse(result.containsKey("token"));
        assertFalse(result.toString().contains(PHONE));
    }

    private static UmsMember member(Long id, String phone) {
        UmsMember member = new UmsMember();
        member.setId(id);
        member.setPhone(phone);
        member.setStatus(1L);
        member.setDelFlag(0);
        return member;
    }

    /** 当前登录会员固定为 7，会话渠道由用例设置；微信应答固定，不访问网络。 */
    private static final class StubWechatController extends ApiLoginController {
        private final LoginAppUser session = new LoginAppUser();
        @Override public Long getAppUserId() { return 7L; }
        @Override public LoginAppUser getLoginAppUser() { return session; }
        @Override protected String getWxToken(boolean refresh) { return "wx-token"; }
        @Override protected String sendHttpGet(String url) {
            return "{\"openid\":\"mini-1\",\"unionid\":\"union-1\",\"session_key\":\"k\"}";
        }
        @Override protected String sendHttpPost(String url, String body) {
            return "{\"errcode\":0,\"phone_info\":{\"phoneNumber\":\"" + PHONE + "\"}}";
        }
    }
}
