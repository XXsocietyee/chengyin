package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.task.MonopolyTask;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 定时任务:逐条独立事务、一条失败不拖垮其余、赛季没结算完不开下一季。 */
class MonopolyTaskTest
{
    IMonopolyMaintenanceService maintenance = mock(IMonopolyMaintenanceService.class);
    IMonopolyBattleService battles = mock(IMonopolyBattleService.class);
    IMonopolySeasonService seasons = mock(IMonopolySeasonService.class);
    MonopolyTask task = new MonopolyTask(maintenance, battles, seasons);

    @Test
    void weatheringContinuesPastAFailingShop()
    {
        when(maintenance.tendedShopIdsAfter(0L, 200)).thenReturn(List.of(1L, 2L, 3L));
        when(maintenance.weatherShop(1L)).thenReturn(true);
        when(maintenance.weatherShop(2L)).thenThrow(new IllegalStateException("boom"));
        when(maintenance.weatherShop(3L)).thenReturn(true);
        assertEquals(2, task.weathering());
        verify(maintenance).weatherShop(3L);
    }

    @Test
    void battlesAndOffersAreSettledOneByOne()
    {
        when(battles.expiredBattleIds(200)).thenReturn(List.of(10L, 11L));
        when(battles.resolveExpiredBattle(10L)).thenReturn(true);
        when(battles.resolveExpiredBattle(11L)).thenReturn(false);
        assertEquals(1, task.settleBattles());
        when(battles.expiredOfferIds(200)).thenReturn(List.of(20L));
        when(battles.expireOffer(20L)).thenReturn(true);
        assertEquals(1, task.expireOffers());
    }

    @Test
    void seasonOpensFirstSeasonWhenNoneIsDue()
    {
        when(seasons.seasonDueForSettlement()).thenReturn(null);
        assertEquals(0, task.season());
        verify(seasons).ensureSeason();
        verify(seasons, never()).closeAndRoll(anyLong());
    }

    @Test
    void seasonSettlesEveryoneThenRolls()
    {
        when(seasons.seasonDueForSettlement()).thenReturn(3L);
        when(seasons.memberIdsAfter(0L, 200)).thenReturn(List.of(7L, 8L));
        when(seasons.settleMember(eq(3L), anyLong())).thenReturn(true);
        assertEquals(2, task.season());
        verify(seasons).closeAndRoll(3L);
    }

    @Test
    void seasonDoesNotRollWhenASettlementFails()
    {
        when(seasons.seasonDueForSettlement()).thenReturn(3L);
        when(seasons.memberIdsAfter(0L, 200)).thenReturn(List.of(7L, 8L));
        when(seasons.settleMember(3L, 7L)).thenThrow(new IllegalStateException("db"));
        task.season();
        verify(seasons, never()).closeAndRoll(anyLong());
    }

    @Test
    void weeklyTollChargesEachHolderForTheCurrentWeek()
    {
        when(seasons.currentWeekCode()).thenReturn("2026-W51");
        when(seasons.holderIdsAfter(0L, 200)).thenReturn(List.of(7L, 8L));
        when(seasons.chargeWeeklyToll(7L, "2026-W51")).thenReturn(true);
        when(seasons.chargeWeeklyToll(8L, "2026-W51")).thenReturn(false); // 本周已收过
        assertEquals(1, task.cityToll());
    }

    @Test
    void importWalksOpenDistricts()
    {
        when(maintenance.openDistrictIds()).thenReturn(List.of(1L, 2L));
        when(maintenance.importDistrict(1L)).thenReturn(4);
        when(maintenance.importDistrict(2L)).thenReturn(0);
        assertEquals(4, task.importShops());
    }
}
