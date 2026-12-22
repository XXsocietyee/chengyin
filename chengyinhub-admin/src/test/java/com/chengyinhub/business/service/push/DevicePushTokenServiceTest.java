package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DevicePushTokenServiceTest
{
    /** 64 位小写 hex 的假令牌(拼出来,避免被密钥扫描当成真密钥)。 */
    private static final String TOKEN = "0123456789".repeat(7).substring(0, 64);
    private static final String BUNDLE = "com.chengyinhub.chengyinApp";

    private AppDevicePushTokenMapper mapper;
    private ISysConfigService config;
    private DevicePushTokenService service;

    @BeforeEach
    void setUp()
    {
        mapper = mock(AppDevicePushTokenMapper.class);
        config = mock(ISysConfigService.class);
        service = new DevicePushTokenService();
        ReflectionTestUtils.setField(service, "mapper", mapper);
        ReflectionTestUtils.setField(service, "configService", config);
        when(config.selectConfigByKey(DevicePushTokenService.FLAG_KEY)).thenReturn("true");
    }

    private static Map<String, Object> body(String token, String env, String bundle)
    {
        Map<String, Object> b = new HashMap<>();
        b.put("token", token);
        b.put("environment", env);
        b.put("bundleId", bundle);
        return b;
    }

    private static AppDevicePushToken row(Long memberId, String status)
    {
        AppDevicePushToken r = new AppDevicePushToken();
        r.setMemberId(memberId);
        r.setStatus(status);
        r.setPlatform("IOS");
        r.setToken(TOKEN);
        r.setEnvironment("PRODUCTION");
        r.setBundleId(BUNDLE);
        return r;
    }

    private static String reason(Runnable r)
    {
        return assertThrows(DevicePushTokenService.Rejected.class, r::run).getReasonCode();
    }

    @Test
    void registersForSessionMemberAndReadsBack()
    {
        when(mapper.selectByToken(TOKEN, "PRODUCTION", BUNDLE)).thenReturn(null, row(7L, "ACTIVE"));
        AppDevicePushToken saved = service.register(7L, body(TOKEN, "PRODUCTION", BUNDLE));
        assertEquals(7L, saved.getMemberId());
        verify(mapper).upsert(org.mockito.ArgumentMatchers.argThat(r -> r.getMemberId() == 7L && "IOS".equals(r.getPlatform())));
    }

    @Test
    void flagOffRejectsWithoutWriting()
    {
        when(config.selectConfigByKey(DevicePushTokenService.FLAG_KEY)).thenReturn("false");
        assertEquals("FEATURE_DISABLED", reason(() -> service.register(7L, body(TOKEN, "PRODUCTION", BUNDLE))));
        verify(mapper, never()).upsert(any());
    }

    @Test
    void anonymousRejected()
    {
        assertEquals("UNAUTHORIZED", reason(() -> service.register(0L, body(TOKEN, "PRODUCTION", BUNDLE))));
        assertEquals("UNAUTHORIZED", reason(() -> service.register(null, body(TOKEN, "PRODUCTION", BUNDLE))));
        verify(mapper, never()).upsert(any());
    }

    @Test
    void rejectsMalformedBodies()
    {
        assertEquals("INVALID_TOKEN", reason(() -> service.register(7L, body(TOKEN.replace('0', 'A'), "PRODUCTION", BUNDLE))));
        assertEquals("INVALID_TOKEN", reason(() -> service.register(7L, body("fixture-abc", "PRODUCTION", BUNDLE))));
        assertEquals("INVALID_TOKEN", reason(() -> service.register(7L, body(TOKEN + "00", "PRODUCTION", BUNDLE))));
        assertEquals("INVALID_ENVIRONMENT", reason(() -> service.register(7L, body(TOKEN, "PRODUCTION_LABEL", BUNDLE))));
        assertEquals("INVALID_BUNDLE_ID", reason(() -> service.register(7L, body(TOKEN, "SANDBOX", "com.x app"))));
        assertEquals("INVALID_BUNDLE_ID", reason(() -> service.register(7L, body(TOKEN, "SANDBOX", ""))));
        Map<String, Object> withMember = body(TOKEN, "SANDBOX", BUNDLE);
        withMember.put("memberId", 9);
        assertEquals("INVALID_BODY", reason(() -> service.register(7L, withMember)), "会员号只能来自登录态");
        assertEquals("INVALID_BODY", reason(() -> service.register(7L, null)));
        verify(mapper, never()).upsert(any());
    }

    @Test
    void tokenMovesToNewAccountOnReRegistration()
    {
        when(mapper.selectByToken(TOKEN, "PRODUCTION", BUNDLE)).thenReturn(row(7L, "ACTIVE"), row(8L, "ACTIVE"));
        AppDevicePushToken saved = service.register(8L, body(TOKEN, "PRODUCTION", BUNDLE));
        assertEquals(8L, saved.getMemberId());
    }

    @Test
    void capsActiveDevicesPerMemberButAllowsRefreshingOwnToken()
    {
        when(mapper.countActiveByMember(anyLong())).thenReturn(DevicePushTokenService.MAX_ACTIVE_PER_MEMBER);
        when(mapper.selectByToken(TOKEN, "PRODUCTION", BUNDLE)).thenReturn(null);
        assertEquals("TOO_MANY_DEVICES", reason(() -> service.register(7L, body(TOKEN, "PRODUCTION", BUNDLE))));
        verify(mapper, never()).upsert(any());

        when(mapper.selectByToken(TOKEN, "PRODUCTION", BUNDLE)).thenReturn(row(7L, "ACTIVE"));
        assertEquals(7L, service.register(7L, body(TOKEN, "PRODUCTION", BUNDLE)).getMemberId());
    }

    @Test
    void readbackMismatchIsNotReportedAsSuccess()
    {
        when(mapper.selectByToken(TOKEN, "PRODUCTION", BUNDLE)).thenReturn(null, row(9L, "ACTIVE"));
        assertEquals("READBACK_FAILED", reason(() -> service.register(7L, body(TOKEN, "PRODUCTION", BUNDLE))));
    }
}
