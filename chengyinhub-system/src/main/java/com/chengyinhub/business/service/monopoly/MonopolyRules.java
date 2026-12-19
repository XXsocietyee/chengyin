package com.chengyinhub.business.service.monopoly;

import java.util.List;
import java.util.Locale;

/**
 * 城市大富翁规则常量与纯计算(无 IO,单测直接覆盖)。
 *
 * <p>数值来源:chein-app handoff/CITY-MONOPOLY-PLAN-1204.md §2.4 / §4(业主 2026-12-04 拍板保持)
 * 与 2026-12-19 决策 #60 的后端任务单。标注 {@code PROPOSED} 的值规划里没有给出,
 * 是后端为了让规则可执行而取的默认值,须业主确认后再改。
 */
public final class MonopolyRules
{
    private MonopolyRules()
    {
    }

    // ── 距离与停留 ──
    /** 打卡 / 到店 / 攻防的有效范围(米)。§2.4 Check-in range。 */
    public static final double RANGE_METERS = 40d;
    /** 上报精度上限(米):精度比这个差就不判定(与 /api/play/arrive 精度闸同口径的严格版)。 */
    public static final double MAX_ACCURACY_METERS = 50d;
    /** 圈下空店:先免费打卡,再在门口停留 60 秒。 */
    public static final long CLAIM_STAY_SECONDS = 60;
    /** 自己的店:范围内停留约 30 秒算到店,刷新风化时钟。 */
    public static final long ARRIVAL_STAY_SECONDS = 30;
    /** 到店/圈店会话的有效期:超过这个时间没确认就要重新开始。 */
    public static final long PRESENCE_TTL_SECONDS = 15 * 60;

    // ── 价格 ──
    /** 圈店价按档:小店 / 咖啡·酒吧·书店·烘焙·餐厅 / 公园·里弄 / 地标。 */
    private static final int[] CLAIM_PRICE = {60, 120, 240, 400};
    /** 基础租金按档。 */
    private static final int[] BASE_RENT = {3, 5, 8, 12};
    /** 等级倍率:插旗、前哨、据点、地标旗。 */
    private static final double[] LEVEL_MULT = {1.0, 1.4, 1.8, 2.4};
    public static final int MAX_LEVEL = 4;
    /** 圈下后保护期(小时)。 */
    public static final long CLAIM_PROTECT_HOURS = 24;
    /** 护盾:✦60 / 12 小时。 */
    public static final int SHIELD_PRICE = 60;
    public static final long SHIELD_HOURS = 12;

    // ── 风化 ──
    public static final long WEATHER_DAYS = 7;
    public static final long FADE_DAYS = 15;
    /** 褪色后原持有人半价收回的窗口;过了就释放为空店。 */
    public static final long RECLAIM_DAYS = 7;

    // ── 声望 ──
    public static final int REP_CHECKIN = 3;
    public static final int REP_FIRST_VISIT_BONUS = 2;
    /** 第 3 次起是常客,租金减半。 */
    public static final int REGULAR_FROM_VISIT = 3;
    /** 声望等级门槛:Lv1..Lv6。 */
    private static final int[] REP_THRESHOLDS = {0, 10, 30, 60, 100, 160};

    /** 声望解锁项(等级 → 能力)。 */
    public enum Unlock
    {
        TEXT_NOTE(1), PHOTO_POST(2), PIN_3D(3), DICE_PLUS_ONE(4), BUYOUT_OFFER(5), START_TEAM(6);

        public final int level;

        Unlock(int level)
        {
            this.level = level;
        }
    }

    // ── 攻防 ──
    public static final int DICE_SIDES = 20;
    /** 守方赶到并掷骰的窗口:10 分钟(§4.3,不显示秒级倒计时)。 */
    public static final long DEFEND_WINDOW_SECONDS = 600;
    /** AI 全局最多每 1800 游戏秒一次。 */
    public static final long AI_GLOBAL_INTERVAL_SECONDS = 1800;
    /** AI 同一家店最多每 3600 游戏秒一次。 */
    public static final long AI_PER_SHOP_INTERVAL_SECONDS = 3600;
    /** 加注:押金翻倍。 */
    public static final int RAISE_MULTIPLIER = 2;

    // ── 收购 ──
    public static final double BUYOUT_MULTIPLIER = 1.6;
    public static final long OFFER_TTL_HOURS = 24;

    // ── 机会卡 ──
    public static final int CHANCE_DAILY_DRAWS = 2;
    public static final int CHANCE_REWARD = 15;
    public static final int ROUTE_SHOPS = 3;
    /** 今日路线的步行范围(米)。PROPOSED。 */
    public static final double ROUTE_RADIUS_METERS = 1500d;

    // ── 赛季 ──
    public static final int SEASON_DAYS = 28;
    public static final int SEASON_GOAL_SHOPS = 5;
    public static final int SEASON_GOAL_SETS = 1;
    public static final int SEASON_GOAL_REP_LEVEL = 3;
    public static final int SEASON_PRIZE_COINS = 500;
    public static final String SEASON_PRIZE_TITLE = "街区之王";

    // ── PROPOSED:规划没给数值,后端默认 ──
    /** PROPOSED 新玩家开局城币。 */
    public static final int STARTING_COINS = 200;
    /** PROPOSED 抢夺押金 = 圈店价 × 25%。 */
    public static final double TAKEOVER_FEE_RATIO = 0.25;
    /** PROPOSED 每周城市局过路费 = 每家店一次「基础租金 × 等级倍率」。 */
    public static final int CITY_TOLL_RENTS_PER_WEEK = 1;
    /** 反小号:同一设备 30 天内最多绑定的账号数。 */
    public static final int MAX_ACCOUNTS_PER_DEVICE = 2;
    public static final long DEVICE_WINDOW_DAYS = 30;

    /** 九种店型(颜色只表示店型)。 */
    public enum Category
    {
        RESTAURANT("餐厅", 2), CAFE("咖啡", 2), BAKERY("烘焙", 2), BAR("酒吧", 2), BOOKSTORE("书店", 2),
        STORE("小店", 1), LANDMARK("地标", 4), PARK("公园", 3), LANE("里弄", 3);

        public final String label;
        public final int tier;

        Category(String label, int tier)
        {
            this.label = label;
            this.tier = tier;
        }

        public static Category parse(String code)
        {
            if (code == null) return STORE;
            try {
                return Category.valueOf(code.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                return STORE;
            }
        }
    }

    public static int tierOf(String category)
    {
        return Category.parse(category).tier;
    }

    public static int claimPrice(int tier)
    {
        return CLAIM_PRICE[clampTier(tier) - 1];
    }

    public static int reclaimPrice(int tier)
    {
        return ceil(claimPrice(tier) / 2d);
    }

    public static int baseRent(int tier)
    {
        return BASE_RENT[clampTier(tier) - 1];
    }

    public static double levelMultiplier(int level)
    {
        int l = Math.max(1, Math.min(MAX_LEVEL, level));
        return LEVEL_MULT[l - 1];
    }

    /** 店的价值 = 圈店价 × 等级倍率(收购报价基数)。 */
    public static int shopValue(int tier, int level)
    {
        return ceil(claimPrice(tier) * levelMultiplier(level));
    }

    public static int buyoutPrice(int tier, int level)
    {
        return ceil(shopValue(tier, level) * BUYOUT_MULTIPLIER);
    }

    public static int takeoverFee(int tier, boolean raised)
    {
        int fee = ceil(claimPrice(tier) * TAKEOVER_FEE_RATIO);
        return raised ? fee * RAISE_MULTIPLIER : fee;
    }

    /** 每周城市局过路费(按持有的店逐家累计)。 */
    public static int weeklyToll(int tier, int level)
    {
        return ceil(baseRent(tier) * levelMultiplier(level)) * CITY_TOLL_RENTS_PER_WEEK;
    }

    /** 先四舍到 1e-6 再向上取整,避免 5×1.4=7.000000000000001 被取成 8。 */
    static int ceil(double x)
    {
        return (int) Math.ceil(Math.round(x * 1_000_000d) / 1_000_000d);
    }

    private static int clampTier(int tier)
    {
        return Math.max(1, Math.min(4, tier));
    }

    // ── 风化状态 ──
    public enum Weather
    {
        FRESH, WEATHERED, FADED, RELEASED
    }

    /**
     * @param sinceTendedSeconds 距上次「照看」(圈下或本人到店)的秒数
     */
    public static Weather weatherOf(long sinceTendedSeconds)
    {
        long day = 86_400L;
        if (sinceTendedSeconds >= (FADE_DAYS + RECLAIM_DAYS) * day) return Weather.RELEASED;
        if (sinceTendedSeconds >= FADE_DAYS * day) return Weather.FADED;
        if (sinceTendedSeconds >= WEATHER_DAYS * day) return Weather.WEATHERED;
        return Weather.FRESH;
    }

    // ── 色组 ──
    /**
     * 色组倍率:同一街区同一店型全部持有(且该店型在街区至少 2 家)→ ×2;
     * 持有街区一半及以上的店 → ×1.2;两者都满足取乘积。
     */
    public static double setMultiplier(boolean fullCategorySet, boolean halfDistrict)
    {
        double m = 1d;
        if (fullCategorySet) m *= 2d;
        if (halfDistrict) m *= 1.2d;
        return m;
    }

    public static boolean isFullSet(int ownedOfCategoryInDistrict, int totalOfCategoryInDistrict)
    {
        return totalOfCategoryInDistrict >= 2 && ownedOfCategoryInDistrict >= totalOfCategoryInDistrict;
    }

    public static boolean isHalfDistrict(int ownedInDistrict, int totalInDistrict)
    {
        return totalInDistrict > 0 && ownedInDistrict * 2 >= totalInDistrict;
    }

    /**
     * 本次打卡要付的租金(整数城币,向上取整,至少 1;褪色店为 0)。
     *
     * @param visitNo 本次是该玩家在这家店的第几次打卡(从 1 起)
     */
    public static int rent(int tier, int level, double setMultiplier, Weather weather, int visitNo)
    {
        if (weather == Weather.FADED || weather == Weather.RELEASED) return 0;
        double r = baseRent(tier) * levelMultiplier(level) * setMultiplier;
        if (weather == Weather.WEATHERED) r /= 2d;
        if (visitNo >= REGULAR_FROM_VISIT) r /= 2d;
        return Math.max(1, ceil(r));
    }

    public static int reputationGain(int visitNo)
    {
        return REP_CHECKIN + (visitNo == 1 ? REP_FIRST_VISIT_BONUS : 0);
    }

    public static int reputationLevel(long reputation)
    {
        int level = 1;
        for (int i = 0; i < REP_THRESHOLDS.length; i++) {
            if (reputation >= REP_THRESHOLDS[i]) level = i + 1;
        }
        return level;
    }

    /** 下一级门槛;已满级返回 -1。 */
    public static int nextLevelThreshold(long reputation)
    {
        for (int t : REP_THRESHOLDS) {
            if (reputation < t) return t;
        }
        return -1;
    }

    public static boolean unlocked(long reputation, Unlock unlock)
    {
        return reputationLevel(reputation) >= unlock.level;
    }

    public static List<String> unlocks(long reputation)
    {
        int level = reputationLevel(reputation);
        java.util.ArrayList<String> out = new java.util.ArrayList<>();
        for (Unlock u : Unlock.values()) {
            if (level >= u.level) out.add(u.name());
        }
        return out;
    }

    /** d20 修正:声望达到 DICE_PLUS_ONE 解锁 +1。 */
    public static int diceModifier(long reputation)
    {
        return unlocked(reputation, Unlock.DICE_PLUS_ONE) ? 1 : 0;
    }

    /** 攻方总点数严格大于守方才算抢下,平局守方赢。 */
    public static boolean attackerWins(int attackTotal, int defendTotal)
    {
        return attackTotal > defendTotal;
    }
}
