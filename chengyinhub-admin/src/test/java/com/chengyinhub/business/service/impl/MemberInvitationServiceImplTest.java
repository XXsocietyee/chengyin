package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.MemberInvitationMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MemberInvitationServiceImplTest {

    private MemberInvitationMapper mapper;
    private MemberInvitationServiceImpl service;

    @BeforeEach
    void setUp() {
        mapper = mock(MemberInvitationMapper.class);
        service = new MemberInvitationServiceImpl();
        ReflectionTestUtils.setField(service, "memberInvitationMapper", mapper);
    }

    @Test
    void rejectsSelfInvitationBeforeSql() {
        assertFalse(service.bindInviter(1001L, "1001"));
        verify(mapper, never()).bindInviterIfAbsent(anyLong(), anyLong(), any(Date.class));
    }

    @Test
    void rejectsMalformedInvitationBeforeSql() {
        assertFalse(service.bindInviter(1001L, "not-a-number"));
        verify(mapper, never()).bindInviterIfAbsent(anyLong(), anyLong(), any(Date.class));
    }

    @Test
    void zeroAffectedRowsIsFailure() {
        when(mapper.bindInviterIfAbsent(eq(1001L), eq(2002L), any(Date.class))).thenReturn(0);

        assertFalse(service.bindInviter(1001L, "2002"));
    }

    @Test
    void exactlyOneAffectedRowIsSuccess() {
        when(mapper.bindInviterIfAbsent(eq(1001L), eq(2002L), any(Date.class))).thenReturn(1);

        assertTrue(service.bindInviter(1001L, "2002"));
    }

    /** routes16 B3 / G-09:只给 24 小时内新注册的账号绑,老账号(如 2025 年注册的 100092)打开邀请卡不改邀请关系。 */
    @Test
    void bindsOnlyAccountsCreatedWithinTheInviteWindow() {
        when(mapper.bindInviterIfAbsent(eq(1001L), eq(2002L), any(Date.class))).thenReturn(1);
        long before = System.currentTimeMillis();
        assertTrue(service.bindInviter(1001L, "2002"));
        long after = System.currentTimeMillis();

        ArgumentCaptor<Date> cutoff = ArgumentCaptor.forClass(Date.class);
        verify(mapper).bindInviterIfAbsent(eq(1001L), eq(2002L), cutoff.capture());
        long window = TimeUnit.HOURS.toMillis(MemberInvitationServiceImpl.BIND_WINDOW_HOURS);
        assertTrue(cutoff.getValue().getTime() >= before - window && cutoff.getValue().getTime() <= after - window,
                "SQL 只放行 create_time 晚于 now-24h 的账号");
    }
}
