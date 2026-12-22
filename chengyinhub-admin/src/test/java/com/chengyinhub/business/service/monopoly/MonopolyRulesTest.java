package com.chengyinhub.business.service.monopoly;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** plan §2.4 / §4 每一条数值规则。 */
class MonopolyRulesTest
{
    @Test
    void claimPriceAndBaseRentFollowTheFourTiers()
    {
        assertEquals(List.of(60, 120, 240, 400), List.of(MonopolyRules.claimPrice(1), MonopolyRules.claimPrice(2),
                MonopolyRules.claimPrice(3), MonopolyRules.claimPrice(4)));
        assertEquals(List.of(3, 5, 8, 12), List.of(MonopolyRules.baseRent(1), MonopolyRules.baseRent(2),
                MonopolyRules.baseRent(3), MonopolyRules.baseRent(4)));
    }

    @Test
    void categoriesMapToTiers()
    {
        assertEquals(1, MonopolyRules.tierOf("STORE"));
        for (String c : List.of("CAFE", "BAR", "BOOKSTORE", "BAKERY", "RESTAURANT")) assertEquals(2, MonopolyRules.tierOf(c));
        assertEquals(3, MonopolyRules.tierOf("PARK"));
        assertEquals(3, MonopolyRules.tierOf("LANE"));
        assertEquals(4, MonopolyRules.tierOf("LANDMARK"));
        assertEquals(1, MonopolyRules.tierOf("unknown"), "未知店型按小店");
    }

    @Test
    void levelMultipliers()
    {
        assertEquals(1.0, MonopolyRules.levelMultiplier(1));
        assertEquals(1.4, MonopolyRules.levelMultiplier(2));
        assertEquals(1.8, MonopolyRules.levelMultiplier(3));
        assertEquals(2.4, MonopolyRules.levelMultiplier(4));
        assertEquals(2.4, MonopolyRules.levelMultiplier(9), "封顶地标旗");
    }

    @Test
    void rentAppliesLevelSetWeatherAndRegularAndRoundsUp()
    {
        assertEquals(5, MonopolyRules.rent(2, 1, 1d, MonopolyRules.Weather.FRESH, 1));
        assertEquals(7, MonopolyRules.rent(2, 2, 1d, MonopolyRules.Weather.FRESH, 1), "5×1.4=7,不因浮点误差取成 8");
        assertEquals(10, MonopolyRules.rent(2, 1, 2d, MonopolyRules.Weather.FRESH, 1), "色组 ×2");
        assertEquals(6, MonopolyRules.rent(2, 1, 1.2d, MonopolyRules.Weather.FRESH, 1), "半个街区 ×1.2");
        assertEquals(3, MonopolyRules.rent(2, 1, 1d, MonopolyRules.Weather.WEATHERED, 1), "风化减半 2.5→3");
        assertEquals(5, MonopolyRules.rent(2, 1, 1d, MonopolyRules.Weather.FRESH, 2), "第 2 次还不是常客");
        assertEquals(3, MonopolyRules.rent(2, 1, 1d, MonopolyRules.Weather.FRESH, 3), "第 3 次起常客减半");
        assertEquals(0, MonopolyRules.rent(4, 4, 2d, MonopolyRules.Weather.FADED, 1), "褪色不收租");
        assertEquals(1, MonopolyRules.rent(1, 1, 1d, MonopolyRules.Weather.WEATHERED, 5), "最少 1 城币");
    }

    @Test
    void setMultiplierRules()
    {
        assertTrue(MonopolyRules.isFullSet(2, 2));
        assertFalse(MonopolyRules.isFullSet(1, 1), "店型在街区只有 1 家不算色组");
        assertFalse(MonopolyRules.isFullSet(2, 3));
        assertTrue(MonopolyRules.isHalfDistrict(5, 10));
        assertFalse(MonopolyRules.isHalfDistrict(4, 10));
        assertEquals(2.0, MonopolyRules.setMultiplier(true, false));
        assertEquals(1.2, MonopolyRules.setMultiplier(false, true));
        assertEquals(2.4, MonopolyRules.setMultiplier(true, true), 1e-9);
        assertEquals(1.0, MonopolyRules.setMultiplier(false, false));
    }

    @Test
    void weatheringThresholds()
    {
        long day = 86_400L;
        assertEquals(MonopolyRules.Weather.FRESH, MonopolyRules.weatherOf(7 * day - 1));
        assertEquals(MonopolyRules.Weather.WEATHERED, MonopolyRules.weatherOf(7 * day));
        assertEquals(MonopolyRules.Weather.FADED, MonopolyRules.weatherOf(15 * day));
        assertEquals(MonopolyRules.Weather.FADED, MonopolyRules.weatherOf(22 * day - 1));
        assertEquals(MonopolyRules.Weather.RELEASED, MonopolyRules.weatherOf(22 * day));
    }

    @Test
    void reputationGainLevelsAndUnlocks()
    {
        assertEquals(5, MonopolyRules.reputationGain(1), "+3 打卡 +2 首访");
        assertEquals(3, MonopolyRules.reputationGain(2));
        assertEquals(1, MonopolyRules.reputationLevel(0));
        assertEquals(2, MonopolyRules.reputationLevel(10));
        assertEquals(3, MonopolyRules.reputationLevel(30));
        assertEquals(4, MonopolyRules.reputationLevel(60));
        assertEquals(5, MonopolyRules.reputationLevel(100));
        assertEquals(6, MonopolyRules.reputationLevel(160));
        assertEquals(30, MonopolyRules.nextLevelThreshold(12));
        assertEquals(-1, MonopolyRules.nextLevelThreshold(500));
        assertEquals(List.of("TEXT_NOTE"), MonopolyRules.unlocks(0));
        assertEquals(List.of("TEXT_NOTE", "PHOTO_POST", "PIN_3D"), MonopolyRules.unlocks(30));
        assertFalse(MonopolyRules.unlocked(59, MonopolyRules.Unlock.DICE_PLUS_ONE));
        assertTrue(MonopolyRules.unlocked(60, MonopolyRules.Unlock.DICE_PLUS_ONE));
        assertFalse(MonopolyRules.unlocked(99, MonopolyRules.Unlock.BUYOUT_OFFER));
        assertTrue(MonopolyRules.unlocked(100, MonopolyRules.Unlock.BUYOUT_OFFER));
        assertTrue(MonopolyRules.unlocked(160, MonopolyRules.Unlock.START_TEAM));
        assertEquals(0, MonopolyRules.diceModifier(59));
        assertEquals(1, MonopolyRules.diceModifier(60));
    }

    @Test
    void diceTieGoesToDefender()
    {
        assertTrue(MonopolyRules.attackerWins(12, 11));
        assertFalse(MonopolyRules.attackerWins(11, 11));
        assertFalse(MonopolyRules.attackerWins(3, 20));
    }

    @Test
    void buyoutTakeoverReclaimAndToll()
    {
        assertEquals(120, MonopolyRules.shopValue(2, 1));
        assertEquals(192, MonopolyRules.buyoutPrice(2, 1), "价值 ×1.6");
        assertEquals(269, MonopolyRules.buyoutPrice(2, 2), "120×1.4=168,×1.6=268.8 → 269");
        assertEquals(30, MonopolyRules.takeoverFee(2, false));
        assertEquals(60, MonopolyRules.takeoverFee(2, true), "加注 ×2");
        assertEquals(60, MonopolyRules.reclaimPrice(2), "褪色半价收回");
        assertEquals(12, MonopolyRules.weeklyToll(4, 1));
        assertEquals(7, MonopolyRules.weeklyToll(2, 2));
    }

    @Test
    void fixedTimersAndLimits()
    {
        assertEquals(40d, MonopolyRules.RANGE_METERS);
        assertEquals(60, MonopolyRules.CLAIM_STAY_SECONDS);
        assertEquals(30, MonopolyRules.ARRIVAL_STAY_SECONDS);
        assertEquals(24, MonopolyRules.CLAIM_PROTECT_HOURS);
        assertEquals(600, MonopolyRules.DEFEND_WINDOW_SECONDS);
        assertEquals(1800, MonopolyRules.AI_GLOBAL_INTERVAL_SECONDS);
        assertEquals(3600, MonopolyRules.AI_PER_SHOP_INTERVAL_SECONDS);
        assertEquals(24, MonopolyRules.OFFER_TTL_HOURS);
        assertEquals(60, MonopolyRules.SHIELD_PRICE);
        assertEquals(12, MonopolyRules.SHIELD_HOURS);
        assertEquals(2, MonopolyRules.CHANCE_DAILY_DRAWS);
        assertEquals(15, MonopolyRules.CHANCE_REWARD);
        assertEquals(28, MonopolyRules.SEASON_DAYS);
        assertEquals(5, MonopolyRules.SEASON_GOAL_SHOPS);
        assertEquals(1, MonopolyRules.SEASON_GOAL_SETS);
        assertEquals(3, MonopolyRules.SEASON_GOAL_REP_LEVEL);
        assertEquals(500, MonopolyRules.SEASON_PRIZE_COINS);
        assertEquals("街区之王", MonopolyRules.SEASON_PRIZE_TITLE);
    }
}
