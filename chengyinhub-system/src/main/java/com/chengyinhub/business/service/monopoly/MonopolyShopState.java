package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyShop;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 店铺状态的纯计算:风化推进、色组判定。无 IO;风化任务与每次读写都用同一份逻辑,
 * 所以即使定时任务停了,玩家看到和付的租金也是对的。
 */
public final class MonopolyShopState
{
    public static final String EMPTY = "EMPTY";
    public static final String HELD = "HELD";
    public static final String WEATHERED = "WEATHERED";
    public static final String FADED = "FADED";

    private MonopolyShopState()
    {
    }

    /**
     * 按当前时间推进风化:7 天没照看 → WEATHERED(租金减半);15 天 → FADED(无人持有、不收租,
     * 原持有人 7 天内可半价收回);再过 7 天 → EMPTY(释放)。
     *
     * @return 状态是否有变化(调用方据此写回)
     */
    public static boolean advance(MonopolyShop shop, LocalDateTime now)
    {
        String before = shop.getState() + "|" + shop.getHolderMemberId();
        if (shop.getHolderMemberId() != null) {
            LocalDateTime tended = shop.getTendedAt() != null ? shop.getTendedAt() : shop.getClaimedAt();
            if (tended == null) tended = now;
            long seconds = Math.max(0, Duration.between(tended, now).getSeconds());
            MonopolyRules.Weather w = MonopolyRules.weatherOf(seconds);
            switch (w) {
                case FRESH -> shop.setState(HELD);
                case WEATHERED -> shop.setState(WEATHERED);
                case FADED, RELEASED -> {
                    shop.setFadedHolderMemberId(shop.getHolderMemberId());
                    shop.setHolderMemberId(null);
                    shop.setFadedAt(tended.plusDays(MonopolyRules.FADE_DAYS));
                    shop.setReclaimUntil(tended.plusDays(MonopolyRules.FADE_DAYS + MonopolyRules.RECLAIM_DAYS));
                    shop.setProtectedUntil(null);
                    shop.setShieldUntil(null);
                    shop.setState(FADED);
                }
            }
        }
        if (FADED.equals(shop.getState()) && shop.getHolderMemberId() == null
                && (shop.getReclaimUntil() == null || !now.isBefore(shop.getReclaimUntil()))) {
            release(shop);
        }
        return !before.equals(shop.getState() + "|" + shop.getHolderMemberId());
    }

    public static void release(MonopolyShop shop)
    {
        shop.setHolderMemberId(null);
        shop.setFadedHolderMemberId(null);
        shop.setFadedAt(null);
        shop.setReclaimUntil(null);
        shop.setProtectedUntil(null);
        shop.setShieldUntil(null);
        shop.setClaimedAt(null);
        shop.setTendedAt(null);
        shop.setLevel(1);
        shop.setState(EMPTY);
    }

    /** 新持有人接手(圈下 / 收回 / 抢下 / 收购):24h 保护,风化时钟从现在起算。 */
    public static void takeOver(MonopolyShop shop, Long memberId, int level, LocalDateTime now)
    {
        shop.setHolderMemberId(memberId);
        shop.setLevel(Math.max(1, Math.min(MonopolyRules.MAX_LEVEL, level)));
        shop.setState(HELD);
        shop.setClaimedAt(now);
        shop.setTendedAt(now);
        shop.setProtectedUntil(now.plusHours(MonopolyRules.CLAIM_PROTECT_HOURS));
        shop.setShieldUntil(null);
        shop.setFadedAt(null);
        shop.setFadedHolderMemberId(null);
        shop.setReclaimUntil(null);
    }

    public static MonopolyRules.Weather weatherFor(MonopolyShop shop)
    {
        return switch (shop.getState() == null ? EMPTY : shop.getState()) {
            case WEATHERED -> MonopolyRules.Weather.WEATHERED;
            case FADED -> MonopolyRules.Weather.FADED;
            default -> MonopolyRules.Weather.FRESH;
        };
    }

    public static boolean isHeld(MonopolyShop shop)
    {
        return shop.getHolderMemberId() != null;
    }

    /** 色组结果:该持有人在本街区是否集齐了这家店的店型、是否持有半个街区。 */
    public record SetStatus(boolean fullCategorySet, boolean halfDistrict)
    {
        public double multiplier()
        {
            return MonopolyRules.setMultiplier(fullCategorySet, halfDistrict);
        }
    }

    public static SetStatus setStatus(List<MonopolyShop> districtShops, Long holderId, String category)
    {
        if (holderId == null) return new SetStatus(false, false);
        int total = 0, owned = 0, catTotal = 0, catOwned = 0;
        for (MonopolyShop s : districtShops) {
            total++;
            boolean mine = holderId.equals(s.getHolderMemberId());
            if (mine) owned++;
            if (category.equals(s.getCategory())) {
                catTotal++;
                if (mine) catOwned++;
            }
        }
        return new SetStatus(MonopolyRules.isFullSet(catOwned, catTotal), MonopolyRules.isHalfDistrict(owned, total));
    }

    /** 持有人在一个街区里集齐的店型数(赛季目标「完成 1 个色组」)。 */
    public static int completedSets(List<MonopolyShop> districtShops, Long holderId)
    {
        Map<String, int[]> byCategory = new HashMap<>();
        for (MonopolyShop s : districtShops) {
            int[] c = byCategory.computeIfAbsent(s.getCategory(), k -> new int[2]);
            c[0]++;
            if (holderId.equals(s.getHolderMemberId())) c[1]++;
        }
        int sets = 0;
        for (int[] c : byCategory.values()) {
            if (MonopolyRules.isFullSet(c[1], c[0])) sets++;
        }
        return sets;
    }
}
