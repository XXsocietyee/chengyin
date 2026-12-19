package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyFix;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.mapper.monopoly.MonopolyPlayMapper;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** 位置 + 速度守卫与反小号规则(服务端判定,拒绝也留痕)。 */
class MonopolyGuardServiceTest
{
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 19, 15, 0);
    static final double LAT = 31.2047, LNG = 121.4380;

    MonopolyPlayMapper mapper;
    MonopolyGuardService guard;
    MonopolyShop shop;

    @BeforeEach
    void setUp()
    {
        mapper = mock(MonopolyPlayMapper.class);
        MonopolyClock clock = new MonopolyClock();
        clock.setClock(Clock.fixed(NOW.atZone(MonopolyClock.ZONE).toInstant(), MonopolyClock.ZONE));
        guard = new MonopolyGuardService();
        ReflectionTestUtils.setField(guard, "playMapper", mapper);
        ReflectionTestUtils.setField(guard, "clock", clock);
        shop = new MonopolyShop();
        shop.setId(5L);
        shop.setLat(BigDecimal.valueOf(LAT));
        shop.setLng(BigDecimal.valueOf(LNG));
    }

    static MonopolyGuardService.Location at(double lat, double lng, Double acc, Boolean simulated)
    {
        return new MonopolyGuardService.Location(lat, lng, acc, simulated);
    }

    String code(Runnable r)
    {
        ServiceException e = assertThrows(ServiceException.class, r::run);
        return e.getDetailMessage();
    }

    MonopolyFix recorded()
    {
        ArgumentCaptor<MonopolyFix> fix = ArgumentCaptor.forClass(MonopolyFix.class);
        verify(mapper).insertFix(fix.capture());
        return fix.getValue();
    }

    @Test
    void atTheDoorWithGoodAccuracyPassesAndIsRecorded()
    {
        guard.checkAtShop(7L, shop, at(LAT + 0.0002, LNG, 10d, false), "device-0001");
        MonopolyFix f = recorded();
        assertEquals(1, f.getAccepted());
        assertNull(f.getReasonCode());
        assertTrue(Math.abs(f.getDistanceM() - 22) <= 1, "约 22 米");
        assertEquals(BigDecimal.valueOf(LAT), f.getShopLat(), "只记店铺坐标");
    }

    @Test
    void outsideFortyMetresIsRejectedButStillRecorded()
    {
        assertEquals("OUT_OF_RANGE", code(() -> guard.checkAtShop(7L, shop, at(LAT + 0.0005, LNG, 5d, false), "device-0001")));
        MonopolyFix f = recorded();
        assertEquals(0, f.getAccepted());
        assertEquals("OUT_OF_RANGE", f.getReasonCode());
    }

    @Test
    void simulatedAndPoorAccuracyAreRejected()
    {
        assertEquals("LOCATION_SIMULATED", code(() -> guard.checkAtShop(7L, shop, at(LAT, LNG, 5d, true), "device-0001")));
        assertEquals("LOCATION_ACCURACY_MISSING", code(() -> guard.checkAtShop(7L, shop, at(LAT, LNG, null, false), "d-000001")));
        assertEquals("LOCATION_ACCURACY_LOW", code(() -> guard.checkAtShop(7L, shop, at(LAT, LNG, 80d, false), "d-000001")));
        assertEquals("LOCATION_REQUIRED", code(() -> guard.checkAtShop(7L, shop, null, "d-000001")));
        assertEquals("LOCATION_INVALID", code(() -> guard.checkAtShop(7L, shop, at(Double.NaN, LNG, 5d, false), "d-000001")));
    }

    static MonopolyFix fix(double lat, double lng, LocalDateTime at)
    {
        MonopolyFix f = new MonopolyFix();
        f.setShopLat(BigDecimal.valueOf(lat));
        f.setShopLng(BigDecimal.valueOf(lng));
        f.setAccuracyM(10);
        f.setAccepted(1);
        f.setCreateTime(at);
        return f;
    }

    @Test
    void impossibleSpeedSinceLastAcceptedFixIsRejected()
    {
        MonopolyFix far = fix(LAT + 0.05, LNG, NOW.minusSeconds(60)); // ~5.5 km 一分钟前
        when(mapper.selectLastEvaluatedFix(7L)).thenReturn(far);
        when(mapper.selectLastAcceptedFix(7L)).thenReturn(far);
        assertEquals("ARRIVE_GUARD_SPEED", code(() -> guard.checkAtShop(7L, shop, at(LAT, LNG, 5d, false), "device-0001")));
        assertEquals("ARRIVE_GUARD_SPEED", recorded().getReasonCode());
    }

    @Test
    void walkingSpeedPasses()
    {
        MonopolyFix near = fix(LAT + 0.005, LNG, NOW.minusMinutes(10)); // ~550 m 十分钟前
        when(mapper.selectLastEvaluatedFix(7L)).thenReturn(near);
        when(mapper.selectLastAcceptedFix(7L)).thenReturn(near);
        assertDoesNotThrow(() -> guard.checkAtShop(7L, shop, at(LAT, LNG, 5d, false), "device-0001"));
    }

    @Test
    void burstWithinFiveSecondsIsThrottled()
    {
        when(mapper.selectLastEvaluatedFix(7L)).thenReturn(fix(LAT, LNG, NOW.minusSeconds(2)));
        assertEquals("ARRIVE_GUARD_THROTTLE", code(() -> guard.checkAtShop(7L, shop, at(LAT, LNG, 5d, false), "device-0001")));
    }

    @Test
    void deviceIsRequiredAndLimitedToTwoAccounts()
    {
        assertEquals("DEVICE_REQUIRED", code(() -> guard.registerDevice(7L, null)));
        assertEquals("DEVICE_REQUIRED", code(() -> guard.registerDevice(7L, "x")));
        when(mapper.countDeviceLink("device-0001", 9L)).thenReturn(0);
        when(mapper.countDeviceMembersSince(eq("device-0001"), any())).thenReturn(2);
        assertEquals("ALT_DEVICE_LIMIT", code(() -> guard.registerDevice(9L, "device-0001")));
        verify(mapper, never()).upsertDeviceLink(anyString(), anyLong(), any());
        when(mapper.countDeviceLink("device-0001", 7L)).thenReturn(1);
        guard.registerDevice(7L, "device-0001");
        verify(mapper).upsertDeviceLink(eq("device-0001"), eq(7L), any());
    }

    @Test
    void accountsSharingADeviceAreLinked()
    {
        when(mapper.countSharedDevices(7L, 8L)).thenReturn(1);
        assertEquals("ALT_ACCOUNT_LINKED", code(() -> guard.assertNotLinked(7L, 8L)));
        assertDoesNotThrow(() -> guard.assertNotLinked(7L, 9L));
        assertDoesNotThrow(() -> guard.assertNotLinked(7L, null));
    }
}
