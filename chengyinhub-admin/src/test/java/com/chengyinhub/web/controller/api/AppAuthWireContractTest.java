package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.domain.entity.AppUser;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.framework.web.service.AppLoginService;
import com.chengyinhub.framework.web.service.AppTokenService;
import com.chengyinhub.framework.web.service.SmsCodeSender;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * App(chein-app Core: AuthService / AuthChannelService / Account) ↔ 后端登录族接口的线上契约。
 *
 * App 侧解码规则(须与本测试同步):
 * - 所有接口 HTTP 200 + 包体 {@code code}(数字)；code==401 → 未登录，code==200 才算成功，其它 → businessCode。
 * - 登录类：{@code token} 为非空 ASCII 字符串；{@code data} 为 {id:数字>0, nickname, avatar, role, userType:数字}。
 * - {@code /api/userInfo}：{@code appUser.userId} 数字>0，{@code appUser.role} ∈ player/club/merchant，否则会话恢复失败。
 * - 失败映射：包体 {@code errorCode} ∈ SMS_RATE_LIMITED / SMS_DAILY_LIMIT / SMS_INTL_NOT_CONFIGURED → 类型化 SMS 状态；
 *   {@code /api/login/phone} 的 msg == "验证码错误或已过期" → codeRejected。
 * 表单均为 multipart/form-data，userInfo 为无 body 的 POST。全部为合成数据，不连任何库。
 */
class AppAuthWireContractTest {

    private static final String PHONE = "13800000000";
    private final ObjectMapper json = new ObjectMapper();

    // ---------- /api/login/phone ----------

    @Test
    void phoneLoginSuccessCarriesTokenAndNumericAccountFieldsTheAppDecodes() throws Exception {
        Fixture f = new Fixture(true);
        when(f.members.selectUmsMemberList(any())).thenReturn(List.of(member(42L, "club")));
        when(f.appLogin.loginByMember(any(), eq("phone"), eq(PHONE), eq(null), eq(LoginAppUser.CHANNEL_IOS_APP)))
                .thenReturn("synthetic.jwt.token");

        JsonNode body = f.call(form("/api/login/phone").param("phone", PHONE).param("code", "123456"));

        assertEquals(200, body.get("code").intValue());
        assertTrue(body.get("code").isInt(), "code must be a JSON number (Swift decodes Int)");
        assertEquals("synthetic.jwt.token", body.get("token").textValue());
        JsonNode data = body.get("data");
        assertTrue(data.get("id").isIntegralNumber(), "data.id must be numeric, not a string");
        assertEquals(42L, data.get("id").longValue());
        assertEquals("club", data.get("role").textValue());
        assertTrue(data.get("userType").isIntegralNumber());
        assertTrue(data.has("nickname") && data.has("avatar"));
        assertFalse(data.has("phone") || data.has("password") || data.has("wxOpenId"),
                "login projection must stay the minimal public VO");
    }

    @Test
    void phoneLoginRejectedCodeUsesTheExactMessageTheAppMapsToCodeRejected() throws Exception {
        Fixture f = new Fixture(false);

        JsonNode body = f.call(form("/api/login/phone").param("phone", PHONE).param("code", "000000"));

        assertEquals(500, body.get("code").intValue());
        assertEquals("验证码错误或已过期", body.get("msg").textValue());
        assertFalse(body.has("token"));
        verify(f.members, never()).selectUmsMemberList(any());
    }

    @Test
    void phoneLoginMalformedPhoneIsBusinessFailureNotHttpError() throws Exception {
        JsonNode body = new Fixture(true).call(form("/api/login/phone").param("phone", "+12025550123").param("code", "123456"));
        assertEquals(500, body.get("code").intValue());
        assertFalse(body.has("token"));
    }

    // ---------- /api/sms/send ----------

    @Test
    void smsRateLimitedCarriesMachineErrorCode() throws Exception {
        Fixture f = new Fixture(true);
        when(f.redis.setIfAbsent(anyString(), anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(false);

        JsonNode body = f.call(form("/api/sms/send").param("phone", PHONE));

        assertEquals(500, body.get("code").intValue());
        assertEquals("SMS_RATE_LIMITED", body.get("errorCode").textValue());
    }

    @Test
    void smsDailyLimitCarriesMachineErrorCode() throws Exception {
        Fixture f = new Fixture(true);
        when(f.redis.setIfAbsent(anyString(), anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(f.redis.incrementWithinWindow(startsWith("sms_send_ip_window_"), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        when(f.redis.incrementWithinWindow(startsWith("sms_send_phone_day_"), eq(1), eq(TimeUnit.DAYS))).thenReturn(11L);

        JsonNode body = f.call(form("/api/sms/send").param("phone", PHONE));

        assertEquals("SMS_DAILY_LIMIT", body.get("errorCode").textValue());
    }

    @Test
    void smsInternationalNumberCarriesRegionUnavailableCode() throws Exception {
        JsonNode body = new Fixture(true).call(form("/api/sms/send").param("phone", "+12025550123"));
        assertEquals(500, body.get("code").intValue());
        assertEquals("SMS_INTL_NOT_CONFIGURED", body.get("errorCode").textValue());
    }

    @Test
    void smsUnconfiguredAndInvalidPhoneHaveDistinctNonMappedCodes() throws Exception {
        Fixture unconfigured = new Fixture(true, new MockEnvironment());
        assertEquals("SMS_NOT_CONFIGURED",
                unconfigured.call(form("/api/sms/send").param("phone", PHONE)).get("errorCode").textValue());
        assertEquals("SMS_INVALID_PHONE",
                new Fixture(true).call(form("/api/sms/send").param("phone", "123")).get("errorCode").textValue());
    }

    @Test
    void smsSuccessHasCode200AndNoErrorCode() throws Exception {
        Fixture f = new Fixture(true);
        when(f.redis.setIfAbsent(anyString(), anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(f.redis.incrementWithinWindow(startsWith("sms_send_ip_window_"), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        when(f.redis.incrementWithinWindow(startsWith("sms_send_phone_day_"), eq(1), eq(TimeUnit.DAYS))).thenReturn(1L);
        when(f.sender.send(anyString(), anyString(), anyString(), anyString(), anyString(), anyString())).thenReturn(true);

        JsonNode body = f.call(form("/api/sms/send").param("phone", PHONE));

        assertEquals(200, body.get("code").intValue());
        assertFalse(body.has("errorCode"));
    }

    // ---------- /api/userInfo ----------

    @Test
    void userInfoExposesNumericUserIdAndServerRoleForSessionRestore() throws Exception {
        Fixture f = new Fixture(true);
        when(f.members.selectUmsMemberById(42L)).thenReturn(member(42L, "merchant"));

        JsonNode body = f.call(post("/api/userInfo"));

        assertEquals(200, body.get("code").intValue());
        JsonNode user = body.get("appUser");
        assertTrue(user.get("userId").isIntegralNumber());
        assertEquals(42L, user.get("userId").longValue());
        assertEquals("merchant", user.get("role").textValue());
        assertTrue(user.has("nickName") && user.has("avatar"));
        assertFalse(user.has("password") || user.has("salt"), "session projection stays whitelisted");
        verify(f.members).selectUmsMemberById(42L);
    }

    @Test
    void userInfoOmitsRoleRatherThanInventingOneWhenMemberHasNone() throws Exception {
        Fixture f = new Fixture(true);
        when(f.members.selectUmsMemberById(42L)).thenReturn(member(42L, null));

        JsonNode user = f.call(post("/api/userInfo")).get("appUser");

        assertFalse(user.has("role"));
    }

    @Test
    void userInfoFillsNameAndPictureFromTheMembersOwnRowAndKeepsTheRestOfTheAnswer() throws Exception {
        Fixture f = new Fixture(true);
        UmsMember row = member(42L, "club");
        row.setNickname("本人行昵称");
        row.setAvatar("profile/42/avatar.png");
        when(f.members.selectUmsMemberById(42L)).thenReturn(row);

        JsonNode body = f.call(post("/api/userInfo"));

        assertEquals(200, body.get("code").intValue());
        JsonNode user = body.get("appUser");
        assertEquals("本人行昵称", user.get("nickName").textValue());
        assertEquals("profile/42/avatar.png", user.get("avatar").textValue());
        assertEquals(42L, user.get("userId").longValue());
        assertEquals("club", user.get("role").textValue());
        assertEquals(1, user.get("userType").intValue());
        assertEquals(java.util.Set.of("createBy", "createTime", "updateBy", "updateTime", "remark", "userId",
                "userName", "nickName", "email", "mobile", "sex", "avatar", "status", "delFlag", "loginIp",
                "loginDate", "userType", "role"), toKeySet(user));
        // 只读一次本人行，角色与资料共用；会话对象不被改写。
        verify(f.members).selectUmsMemberById(42L);
        assertEquals("合成用户", f.session.getAppUser().getNickName());
        assertEquals(null, f.session.getAppUser().getAvatar());
    }

    @Test
    void userInfoKeepsTodaysNameAndPictureWhenTheRowIsMissingOrTheMemberIsUnavailable() throws Exception {
        Fixture missing = new Fixture(true);
        when(missing.members.selectUmsMemberById(42L)).thenReturn(null);
        JsonNode none = missing.call(post("/api/userInfo")).get("appUser");
        assertEquals("合成用户", none.get("nickName").textValue());
        assertTrue(none.get("avatar").isNull());
        assertFalse(none.has("role"));

        Fixture disabled = new Fixture(true);
        UmsMember row = member(42L, "player");
        row.setNickname("停用会员昵称");
        row.setAvatar("profile/42/avatar.png");
        row.setStatus(0L);
        when(disabled.members.selectUmsMemberById(42L)).thenReturn(row);
        JsonNode off = disabled.call(post("/api/userInfo")).get("appUser");
        assertEquals("合成用户", off.get("nickName").textValue());
        assertTrue(off.get("avatar").isNull());
        assertEquals("player", off.get("role").textValue());

        Fixture blank = new Fixture(true);
        UmsMember empty = member(42L, "player");
        empty.setNickname(" ");
        empty.setAvatar("");
        when(blank.members.selectUmsMemberById(42L)).thenReturn(empty);
        JsonNode kept = blank.call(post("/api/userInfo")).get("appUser");
        assertEquals("合成用户", kept.get("nickName").textValue());
        assertTrue(kept.get("avatar").isNull());
    }

    private static java.util.Set<String> toKeySet(JsonNode node) {
        java.util.Set<String> keys = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(keys::add);
        return keys;
    }

    // ---------- /api/login/apple ----------

    @Test
    void appleLoginWithoutConfiguredClientIsBusinessFailure() throws Exception {
        JsonNode body = new Fixture(true).call(form("/api/login/apple")
                .param("identityToken", "synthetic.identity.token").param("givenName", "A").param("familyName", "B"));
        assertEquals(500, body.get("code").intValue());
        assertFalse(body.has("token"));
    }

    // ---------- /api/logout ----------

    @Test
    void logoutReturnsCode200Envelope() throws Exception {
        JsonNode body = new Fixture(true).call(post("/api/logout"));
        assertEquals(200, body.get("code").intValue());
    }

    // ---------- fixtures ----------

    private static MockMultipartHttpServletRequestBuilder form(String path) {
        return multipart(path);
    }

    private static UmsMember member(Long id, String role) {
        UmsMember m = new UmsMember();
        m.setId(id);
        m.setNickname("合成用户");
        m.setAvatar("");
        m.setRole(role);
        m.setUserType(1L);
        m.setStatus(1L);
        m.setDelFlag(0);
        return m;
    }

    private final class Fixture {
        final IUmsMemberService members = mock(IUmsMemberService.class);
        final AppLoginService appLogin = mock(AppLoginService.class);
        final AppTokenService tokens = mock(AppTokenService.class);
        final RedisCache redis = mock(RedisCache.class);
        final SmsCodeSender sender = mock(SmsCodeSender.class);
        final MockMvc mvc;
        LoginAppUser session;

        Fixture(boolean codeAccepted) {
            this(codeAccepted, new MockEnvironment()
                    .withProperty("CHENGYIN_SMS_ACCESS_KEY_ID", "synthetic-id")
                    .withProperty("CHENGYIN_SMS_ACCESS_KEY_SECRET", "synthetic-secret")
                    .withProperty("CHENGYIN_SMS_SIGN_NAME", "synthetic-sign")
                    .withProperty("CHENGYIN_SMS_TEMPLATE_CODE", "synthetic-template"));
        }

        Fixture(boolean codeAccepted, MockEnvironment smsEnvironment) {
            ISysConfigService config = mock(ISysConfigService.class);
            AppUser appUser = new AppUser();
            appUser.setUserId(42L);
            appUser.setNickName("合成用户");
            appUser.setUserType(1);
            LoginAppUser session = new LoginAppUser(42L, appUser);
            session.setToken("synthetic-session");
            this.session = session;
            ApiLoginController controller = new ApiLoginController() {
                @Override
                protected boolean checkMscode(String phone, String code, HttpServletRequest request) {
                    return codeAccepted;
                }

                @Override
                public LoginAppUser getLoginAppUser() {
                    return session;
                }
            };
            ReflectionTestUtils.setField(controller, "umsMemberService", members);
            ReflectionTestUtils.setField(controller, "appLoginService", appLogin);
            ReflectionTestUtils.setField(controller, "appTokenService", tokens);
            ReflectionTestUtils.setField(controller, "configService", config);
            ReflectionTestUtils.setField(controller, "redisCache", redis);
            ReflectionTestUtils.setField(controller, "environment", new MockEnvironment());
            ReflectionTestUtils.setField(controller, "smsVerificationService",
                    new SmsVerificationService(redis, config, smsEnvironment, sender));
            mvc = MockMvcBuilders.standaloneSetup(controller).build();
        }

        JsonNode call(RequestBuilder request) throws Exception {
            String text = mvc.perform(request).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            return json.readTree(text);
        }
    }
}
