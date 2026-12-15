package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.framework.web.service.AppLoginService;
import com.chengyinhub.framework.web.service.SmsCodeSender;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.system.service.ISysConfigService;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.core.env.Environment;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PhoneBridgeContractTest {
    private final SmsVerificationService sms = mock(SmsVerificationService.class);
    private final IUmsMemberService members = mock(IUmsMemberService.class);
    private final AppLoginService login = mock(AppLoginService.class);
    private final String phone = "1" + "0".repeat(10);
    private final String input = "0".repeat(6);
    private MockMvc mvc;

    @BeforeEach
    void fixture() {
        var handler = new ApiLoginController();
        ReflectionTestUtils.setField(handler, "smsVerificationService", sms);
        ReflectionTestUtils.setField(handler, "umsMemberService", members);
        ReflectionTestUtils.setField(handler, "appLoginService", login);
        mvc = MockMvcBuilders.standaloneSetup(handler).build();
    }

    @ParameterizedTest
    @CsvSource({
        "false, 1, 1, SMS_RATE_LIMITED, 发送过于频繁，请稍后再试",
        "true, 11, 1, SMS_RATE_LIMITED, 发送过于频繁，请稍后再试",
        "true, 1, 11, SMS_DAILY_LIMIT, 今日验证码发送次数已达上限，请明天再试"
    })
    void throttlingRetainsLegacyErrorAndAddsMachineCode(
            boolean lockAcquired, long ipCount, long dailyCount, String errorCode, String message) throws Exception {
        RedisCache redis = mock(RedisCache.class);
        when(redis.setIfAbsent(anyString(), anyString(), eq(60), eq(TimeUnit.SECONDS))).thenReturn(lockAcquired);
        when(redis.incrementWithinWindow(anyString(), eq(60), eq(TimeUnit.SECONDS))).thenReturn(ipCount);
        when(redis.incrementWithinWindow(anyString(), eq(1), eq(TimeUnit.DAYS))).thenReturn(dailyCount);
        Environment env = mock(Environment.class);
        when(env.getProperty(anyString())).thenReturn("fixture");
        SmsCodeSender sender = mock(SmsCodeSender.class);
        var verification = new SmsVerificationService(redis, mock(ISysConfigService.class), env, sender);
        var handler = new ApiLoginController();
        ReflectionTestUtils.setField(handler, "smsVerificationService", verification);

        MockMvcBuilders.standaloneSetup(handler).build()
            .perform(multipart("/api/sms/send").param("phone", phone))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(500))
            .andExpect(jsonPath("$.msg").value(message))
            .andExpect(jsonPath("$.errorCode").value(errorCode));
        verifyNoInteractions(sender);
    }

    private ResultActions send(boolean allowed) throws Exception {
        var outcome = mock(SmsVerificationService.SendResult.class);
        when(outcome.isSuccess()).thenReturn(allowed);
        // Matching the legacy message alone must never add a machine code.
        when(outcome.getMessage()).thenReturn(allowed ? "验证码已发送" : "发送过于频繁，请稍后再试");
        when(sms.send(eq(phone), anyString())).thenReturn(outcome);
        var result = mvc.perform(multipart("/api/sms/send").param("phone", phone)).andExpect(status().isOk());
        verify(sms, times(1)).send(eq(phone), anyString());
        verifyNoInteractions(login, members);
        return result;
    }

    @Test
    void sentOnce() throws Exception {
        send(true).andExpect(jsonPath("$.code").value(200))
            .andExpect(jsonPath("$.msg").value("验证码已发送"))
            .andExpect(jsonPath("$.errorCode").doesNotHaveJsonPath());
    }

    @Test
    void genericErrorIsUntyped() throws Exception {
        send(false).andExpect(jsonPath("$.code").value(500))
            .andExpect(jsonPath("$.msg").value("发送过于频繁，请稍后再试"))
            .andExpect(jsonPath("$.errorCode").doesNotHaveJsonPath());
    }

    private ResultActions submit(String number) throws Exception {
        return mvc.perform(multipart("/api/login/phone").param("phone", number).param("code", input))
            .andExpect(status().isOk());
    }

    private UmsMember existing(long state, int removed) {
        var m = new UmsMember();
        m.setPhone(phone);
        m.setPassword(UUID.randomUUID().toString());
        m.setId(42L);
        m.setRole("player");
        m.setUserType(1L);
        m.setStatus(state);
        m.setDelFlag(removed);
        when(sms.verify(eq(phone), eq(input), anyString())).thenReturn(true);
        when(members.selectUmsMemberList(any(UmsMember.class))).thenReturn(List.of(m));
        return m;
    }

    private void verifyMemberLookup() {
        verify(sms).verify(eq(phone), eq(input), anyString());
        verify(members).selectUmsMemberList(argThat(member -> phone.equals(member.getPhone())));
    }

    @Test
    void loginUsesServerMemberIdentity() throws Exception {
        var m = existing(1L, 0);
        when(login.loginByMember(m, "phone", phone, null)).thenReturn(UUID.randomUUID().toString());
        submit(phone).andExpect(jsonPath("$.code").value(200)).andExpect(jsonPath("$.data.id").value(42))
            .andExpect(jsonPath("$.data.role").value("player")).andExpect(jsonPath("$.token").isNotEmpty())
            .andExpect(jsonPath("$.data.password").doesNotExist());
        verifyMemberLookup();
        verify(login).loginByMember(m, "phone", phone, null);
    }

    @Test
    void nonDomesticWireRejectedBeforeVerify() throws Exception {
        submit("+" + phone).andExpect(jsonPath("$.code").value(500));
        verifyNoInteractions(sms, members, login);
    }

    @Test
    void otpRejectedWithoutCreatingSession() throws Exception {
        submit(phone).andExpect(jsonPath("$.code").value(500))
            .andExpect(jsonPath("$.msg").value("验证码错误或已过期")).andExpect(jsonPath("$.token").doesNotExist());
        verify(sms).verify(eq(phone), eq(input), anyString());
        verifyNoInteractions(members, login);
    }

    @Test
    void frozenDoesNotLogin() throws Exception {
        existing(2L, 0);
        submit(phone).andExpect(jsonPath("$.code").value(500)).andExpect(jsonPath("$.msg").value("账号已被冻结"))
            .andExpect(jsonPath("$.token").doesNotExist());
        verifyMemberLookup();
        verifyNoInteractions(login);
    }

    @Test
    void deletedDoesNotLogin() throws Exception {
        existing(1L, 2);
        submit(phone).andExpect(jsonPath("$.code").value(500)).andExpect(jsonPath("$.msg").value("账号已删除"))
            .andExpect(jsonPath("$.token").doesNotExist());
        verifyMemberLookup();
        verifyNoInteractions(login);
    }
}
