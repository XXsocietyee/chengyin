package com.chengyinhub.framework.aspectj;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Date;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.common.enums.AgeGatedFeature;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AgeGateAspectTest
{
    @SuppressWarnings("unchecked")
    private static ObjectProvider<UmsMemberMapper> provider(UmsMemberMapper mapper)
    {
        ObjectProvider<UmsMemberMapper> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(mapper);
        return provider;
    }

    private static UmsMember record(String band, Date adultFrom)
    {
        UmsMember member = new UmsMember();
        member.setAgeBand(band);
        member.setAdultFrom(adultFrom);
        return member;
    }

    @Test
    void adultsAndUnrecordedAccountsPass()
    {
        UmsMemberMapper mapper = mock(UmsMemberMapper.class);
        when(mapper.selectAgeRecordById(1L)).thenReturn(record("ADULT", null));
        when(mapper.selectAgeRecordById(2L)).thenReturn(record(null, null));
        when(mapper.selectAgeRecordById(3L)).thenReturn(null);
        AgeGateAspect aspect = new AgeGateAspect(provider(mapper), false);
        for (AgeGatedFeature feature : AgeGatedFeature.values())
        {
            assertDoesNotThrow(() -> aspect.check(feature, 1L));
            assertDoesNotThrow(() -> aspect.check(feature, 2L));
            assertDoesNotThrow(() -> aspect.check(feature, 3L));
        }
    }

    @Test
    void minorBandsAreDeniedWhileTeenAccessIsOff()
    {
        UmsMemberMapper mapper = mock(UmsMemberMapper.class);
        when(mapper.selectAgeRecordById(9L)).thenReturn(record("TEEN_LATE", null));
        AgeGateAspect aspect = new AgeGateAspect(provider(mapper), false);
        ServiceException denied = assertThrows(ServiceException.class, () -> aspect.check(AgeGatedFeature.CLUB_JOIN, 9L));
        assertEquals(AgeGateAspect.DENIED_MESSAGE, denied.getMessage());
    }

    @Test
    void signedOutCallsAreLeftToTheEndpointsOwnAuth()
    {
        UmsMemberMapper mapper = mock(UmsMemberMapper.class);
        AgeGateAspect aspect = new AgeGateAspect(provider(mapper), false);
        assertDoesNotThrow(() -> aspect.check(AgeGatedFeature.PAID_ORDER, null));
        assertDoesNotThrow(() -> aspect.check(AgeGatedFeature.PAID_ORDER, 0L));
        verify(mapper, never()).selectAgeRecordById(anyLong());
    }

    @Test
    void storedDateReadsBackAsTheSameCalendarDay()
    {
        LocalDate day = LocalDate.of(2028, 6, 15);
        Date stored = Date.from(day.atStartOfDay(ZoneId.systemDefault()).toInstant());
        assertEquals(day, AgeGateAspect.toUtcDate(stored));
        assertEquals(day, AgeGateAspect.toUtcDate(java.sql.Date.valueOf(day)));
    }
}
