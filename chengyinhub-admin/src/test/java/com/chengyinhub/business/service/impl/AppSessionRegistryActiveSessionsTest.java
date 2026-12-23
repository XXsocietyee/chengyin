package com.chengyinhub.business.service.impl;

import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.SetOperations;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 数据副本的「当前登录会话」:只取本人的有效会话,只给时间、IP、所在地、浏览器、系统,不给令牌。 */
class AppSessionRegistryActiveSessionsTest {

    @Test
    @SuppressWarnings("unchecked")
    void onlyTheMembersOwnLiveSessionsAndNoTokens() {
        RedisTemplate<Object, Object> redis = mock(RedisTemplate.class);
        SetOperations<Object, Object> sets = mock(SetOperations.class);
        ValueOperations<Object, Object> values = mock(ValueOperations.class);
        when(redis.opsForSet()).thenReturn(sets);
        when(redis.opsForValue()).thenReturn(values);
        Set<Object> tokens = new LinkedHashSet<>(List.of("tok-own", "tok-expired", "tok-foreign"));
        when(sets.members(anyString())).thenReturn(tokens);
        LoginAppUser own = new LoginAppUser();
        own.setUserId(1001L);
        own.setToken("tok-own");
        own.setLoginTime(1_766_000_000_000L);
        own.setIpaddr("198.51.100.7");
        own.setLoginLocation("上海");
        own.setBrowser("Safari");
        own.setOs("iOS");
        LoginAppUser foreign = new LoginAppUser();
        foreign.setUserId(2002L);
        foreign.setIpaddr("203.0.113.9");
        when(values.get(CacheConstants.LOGIN_APP_TOKEN_KEY + "tok-own")).thenReturn(own);
        when(values.get(CacheConstants.LOGIN_APP_TOKEN_KEY + "tok-expired")).thenReturn(null);
        when(values.get(CacheConstants.LOGIN_APP_TOKEN_KEY + "tok-foreign")).thenReturn(foreign);
        AppSessionRegistryServiceImpl registry = new AppSessionRegistryServiceImpl();
        ReflectionTestUtils.setField(registry, "redisTemplate", redis);

        List<Map<String, Object>> sessions = registry.describeActiveSessions(1001L);

        assertEquals(1, sessions.size(), "过期的不算,别人的会话即使挂错索引也不给");
        assertEquals("198.51.100.7", sessions.get(0).get("ipaddr"));
        assertEquals("Safari", sessions.get(0).get("browser"));
        assertFalse(sessions.get(0).containsKey("token"));
        assertFalse(sessions.get(0).containsKey("userId"));
        assertFalse(sessions.get(0).toString().contains("tok-own"));
    }
}
