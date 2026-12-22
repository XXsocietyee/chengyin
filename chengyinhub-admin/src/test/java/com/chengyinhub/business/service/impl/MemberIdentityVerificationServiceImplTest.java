package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.MemberIdentityVerificationMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 身份验证结论只读;无记录、非法 id、读失败一律按未验证(fail-closed)。 */
class MemberIdentityVerificationServiceImplTest {

    @Test
    void readsOnlyActiveVerdictsAndFailsClosed() {
        MemberIdentityVerificationMapper mapper = mock(MemberIdentityVerificationMapper.class);
        MemberIdentityVerificationServiceImpl service = new MemberIdentityVerificationServiceImpl();
        ReflectionTestUtils.setField(service, "mapper", mapper);

        when(mapper.selectVerifiedMemberIds(any())).thenReturn(Arrays.asList(7L));
        assertTrue(service.isVerified(7L));
        assertEquals(Collections.singleton(7L), service.verifiedAmong(Arrays.asList(7L, 8L)));

        when(mapper.selectVerifiedMemberIds(any())).thenReturn(Collections.emptyList());
        assertFalse(service.isVerified(8L));

        when(mapper.selectVerifiedMemberIds(any())).thenThrow(new RuntimeException("table missing"));
        assertFalse(service.isVerified(7L));
    }

    @Test
    void invalidIdsNeverReachTheDatabase() {
        MemberIdentityVerificationMapper mapper = mock(MemberIdentityVerificationMapper.class);
        MemberIdentityVerificationServiceImpl service = new MemberIdentityVerificationServiceImpl();
        ReflectionTestUtils.setField(service, "mapper", mapper);

        assertFalse(service.isVerified(null));
        assertFalse(service.isVerified(0L));
        assertTrue(service.verifiedAmong(Collections.emptyList()).isEmpty());
        verify(mapper, never()).selectVerifiedMemberIds(any());
    }
}
