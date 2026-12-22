package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class MonopolyShopStateTest
{
    static final LocalDateTime T0 = LocalDateTime.of(2026, 12, 1, 10, 0);

    static MonopolyShop held(long holder, LocalDateTime tended)
    {
        MonopolyShop s = new MonopolyShop();
        s.setId(1L);
        s.setCategory("CAFE");
        s.setTier(2);
        s.setLevel(2);
        MonopolyShopState.takeOver(s, holder, 2, tended);
        return s;
    }

    @Test
    void takeOverStartsProtectionAndClock()
    {
        MonopolyShop s = held(7L, T0);
        assertEquals(7L, s.getHolderMemberId());
        assertEquals(T0.plusHours(24), s.getProtectedUntil());
        assertEquals(T0, s.getTendedAt());
        assertEquals("HELD", s.getState());
    }

    @Test
    void sevenDaysWithoutVisitWeathers()
    {
        MonopolyShop s = held(7L, T0);
        assertFalse(MonopolyShopState.advance(s, T0.plusDays(7).minusSeconds(1)));
        assertEquals("HELD", s.getState());
        assertTrue(MonopolyShopState.advance(s, T0.plusDays(7)));
        assertEquals("WEATHERED", s.getState());
        assertEquals(7L, s.getHolderMemberId(), "风化仍归原主");
        assertEquals(MonopolyRules.Weather.WEATHERED, MonopolyShopState.weatherFor(s));
    }

    @Test
    void fifteenDaysFadesWithHalfPriceReclaimWindowThenReleases()
    {
        MonopolyShop s = held(7L, T0);
        assertTrue(MonopolyShopState.advance(s, T0.plusDays(15)));
        assertEquals("FADED", s.getState());
        assertNull(s.getHolderMemberId(), "褪色后任何人都能圈");
        assertEquals(7L, s.getFadedHolderMemberId());
        assertEquals(T0.plusDays(22), s.getReclaimUntil());
        assertFalse(MonopolyShopState.advance(s, T0.plusDays(22).minusSeconds(1)));
        assertTrue(MonopolyShopState.advance(s, T0.plusDays(22)));
        assertEquals("EMPTY", s.getState());
        assertNull(s.getFadedHolderMemberId());
        assertEquals(1, s.getLevel(), "释放后回到插旗");
    }

    @Test
    void jobThatNeverRanStillReleasesAfterTwentyTwoDays()
    {
        MonopolyShop s = held(7L, T0);
        assertTrue(MonopolyShopState.advance(s, T0.plusDays(30)));
        assertEquals("EMPTY", s.getState());
        assertNull(s.getHolderMemberId());
    }

    @Test
    void arrivalResetsTheClock()
    {
        MonopolyShop s = held(7L, T0);
        MonopolyShopState.advance(s, T0.plusDays(8));
        assertEquals("WEATHERED", s.getState());
        s.setTendedAt(T0.plusDays(8));
        MonopolyShopState.advance(s, T0.plusDays(9));
        assertEquals("HELD", s.getState());
    }

    static MonopolyShop shop(long id, String cat, Long holder)
    {
        MonopolyShop s = new MonopolyShop();
        s.setId(id);
        s.setCategory(cat);
        s.setHolderMemberId(holder);
        return s;
    }

    @Test
    void colourSetAndHalfDistrict()
    {
        List<MonopolyShop> d = new ArrayList<>(List.of(shop(1, "CAFE", 7L), shop(2, "CAFE", 7L), shop(3, "BAR", 8L),
                shop(4, "BAR", null), shop(5, "PARK", null), shop(6, "LANE", null)));
        MonopolyShopState.SetStatus s = MonopolyShopState.setStatus(d, 7L, "CAFE");
        assertTrue(s.fullCategorySet());
        assertFalse(s.halfDistrict(), "2/6 不到一半");
        assertEquals(2.0, s.multiplier());
        assertEquals(1, MonopolyShopState.completedSets(d, 7L));
        d.get(4).setHolderMemberId(7L);
        MonopolyShopState.SetStatus half = MonopolyShopState.setStatus(d, 7L, "PARK");
        assertFalse(half.fullCategorySet(), "公园只有 1 家,不成色组");
        assertTrue(half.halfDistrict(), "3/6 = 一半");
        assertEquals(1.2, half.multiplier());
        assertEquals(0, MonopolyShopState.completedSets(d, 8L), "8 只有 1/2 家酒吧");
        assertFalse(MonopolyShopState.setStatus(d, null, "CAFE").fullCategorySet());
    }
}
