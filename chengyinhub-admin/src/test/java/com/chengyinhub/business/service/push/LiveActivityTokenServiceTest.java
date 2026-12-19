package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.AppLiveActivityToken;
import com.chengyinhub.business.mapper.AppLiveActivityTokenMapper;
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
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class LiveActivityTokenServiceTest
{
    /** 80 位小写 hex 的假令牌(拼出来,避免被密钥扫描当成真密钥)。 */
    private static final String TOKEN = "0123456789".repeat(8).replace('9', 'f');
    private static final String BUNDLE = "com.chengyinhub.chengyinApp";

    private AppLiveActivityTokenMapper mapper;
    private ISysConfigService config;
    private LiveActivityTokenService service;

    @BeforeEach
    void setUp()
    {
        mapper = mock(AppLiveActivityTokenMapper.class);
        config = mock(ISysConfigService.class);
        service = new LiveActivityTokenService();
        ReflectionTestUtils.setField(service, "mapper", mapper);
        ReflectionTestUtils.setField(service, "configService", config);
        when(config.selectConfigByKey(LiveActivityTokenService.FLAG_KEY)).thenReturn("true");
    }

    private static Map<String, Object> body(String scope, String token, String planKey, String activityId)
    {
        Map<String, Object> b = new HashMap<>();
        b.put("scope", scope);
        if (token != null) b.put("token", token);
        if (planKey != null) b.put("planKey", planKey);
        if (activityId != null) b.put("activityId", activityId);
        b.put("attributesType", "QuestPlanActivityAttributes");
        b.put("environment", "PRODUCTION");
        b.put("bundleId", BUNDLE);
        b.put("locale", "zh_CN");
        return b;
    }

    private static AppLiveActivityToken stored(Long memberId, String token)
    {
        AppLiveActivityToken r = new AppLiveActivityToken();
        r.setMemberId(memberId);
        r.setToken(token);
        r.setStatus("ACTIVE");
        return r;
    }

    private static String reason(Runnable r)
    {
        return assertThrows(LiveActivityTokenService.Rejected.class, r::run).getReasonCode();
    }

    @Test
    void pushToStartStoresEmptyPlanAndActivityKeys()
    {
        when(mapper.selectOne(any())).thenReturn(null, stored(7L, TOKEN));
        LiveActivityTokenService.Outcome o = service.register(7L, body("PUSH_TO_START", TOKEN, null, null));
        assertEquals("PUSH_TO_START", o.getScope());
        verify(mapper).upsert(argThat(r -> r.getMemberId() == 7L && "".equals(r.getPlanKey()) && "".equals(r.getActivityId())
                && "zh_CN".equals(r.getLocale())));
    }

    @Test
    void activityTokenReplacesOlderToken()
    {
        when(mapper.selectOne(any())).thenReturn(stored(7L, "ab".repeat(20)), stored(7L, TOKEN));
        service.register(7L, body("ACTIVITY", TOKEN, "offer:1", "A-1"));
        verify(mapper).upsert(argThat(r -> TOKEN.equals(r.getToken()) && "offer:1".equals(r.getPlanKey())));
    }

    @Test
    void endedMarksOnlyOwnActivityRows()
    {
        when(mapper.endActivity(eq(7L), anyString(), eq("offer:1"), eq("A-1"), anyString(), anyString())).thenReturn(1);
        LiveActivityTokenService.Outcome o = service.register(7L, body("ENDED", null, "offer:1", "A-1"));
        assertEquals(1, o.getEnded());
        verify(mapper, never()).upsert(any());
        // 重放仍成功(0 行),不是错误
        when(mapper.endActivity(eq(7L), anyString(), eq("offer:1"), eq("A-1"), anyString(), anyString())).thenReturn(0);
        assertEquals(0, service.register(7L, body("ENDED", null, "offer:1", "A-1")).getEnded());
    }

    @Test
    void shapeRulesMatchTheIosRequestModel()
    {
        assertEquals("INVALID_BODY", reason(() -> service.register(7L, body("PUSH_TO_START", TOKEN, "offer:1", null))));
        assertEquals("INVALID_BODY", reason(() -> service.register(7L, body("ACTIVITY", TOKEN, null, "A-1"))));
        assertEquals("INVALID_BODY", reason(() -> service.register(7L, body("ACTIVITY", null, "offer:1", "A-1"))));
        assertEquals("INVALID_BODY", reason(() -> service.register(7L, body("ENDED", TOKEN, "offer:1", "A-1"))));
        assertEquals("INVALID_SCOPE", reason(() -> service.register(7L, body("START", TOKEN, null, null))));
        assertEquals("INVALID_TOKEN", reason(() -> service.register(7L, body("PUSH_TO_START", "XYZ", null, null))));
        Map<String, Object> wrongType = body("PUSH_TO_START", TOKEN, null, null);
        wrongType.put("attributesType", "Other");
        assertEquals("INVALID_ATTRIBUTES_TYPE", reason(() -> service.register(7L, wrongType)));
        Map<String, Object> extra = body("PUSH_TO_START", TOKEN, null, null);
        extra.put("memberId", 9);
        assertEquals("INVALID_BODY", reason(() -> service.register(7L, extra)), "会员号只能来自登录态");
        verify(mapper, never()).upsert(any());
    }

    @Test
    void flagOffAndAnonymousNeverWrite()
    {
        assertEquals("UNAUTHORIZED", reason(() -> service.register(0L, body("PUSH_TO_START", TOKEN, null, null))));
        when(config.selectConfigByKey(LiveActivityTokenService.FLAG_KEY)).thenReturn(null);
        assertEquals("FEATURE_DISABLED", reason(() -> service.register(7L, body("PUSH_TO_START", TOKEN, null, null))));
        verify(mapper, never()).upsert(any());
        verify(mapper, never()).endActivity(anyLong(), anyString(), anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void capAndReadback()
    {
        when(mapper.selectOne(any())).thenReturn(null);
        when(mapper.countActiveByMember(7L)).thenReturn(LiveActivityTokenService.MAX_ACTIVE_PER_MEMBER);
        assertEquals("TOO_MANY_TOKENS", reason(() -> service.register(7L, body("PUSH_TO_START", TOKEN, null, null))));
        when(mapper.countActiveByMember(7L)).thenReturn(0);
        when(mapper.selectOne(any())).thenReturn(null, stored(7L, "cd".repeat(20)));
        assertEquals("READBACK_FAILED", reason(() -> service.register(7L, body("PUSH_TO_START", TOKEN, null, null))));
    }
}
