package com.chengyinhub.business.service.support;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * 自玩多人票定价规则（owner 2026-11-24 批准折扣率；2026-11-30 改为整元，iOS 虚拟支付只收整元道具）。
 * 服务端唯一实现；迁移 {@code migration_20261201_whole_yuan_prices.sql} 用同样的分整数算式表达，并由
 * {@code SeatProductBackfillMySqlIT} 对照本类逐条核对。（20261124 两份回填迁移仍按当时的 .90 规则写库，
 * 已合并不改；之后由 Java 同步或 20261201 迁移收敛到本规则。）
 *
 * <p>票面 list = 单人自玩价 × 人数。售价 = 不低于 list × 折扣率、且个位为 9 的最小整元金额
 * （48.14 → 49.00，87.00 → 89.00，49.00 不变），再封顶为 list。折扣率：2 人 0.83，4 人 0.75。
 * 全程按分做整数运算，不用浮点。
 */
public final class SeatTicketPricing {

    /** 每个主题都提供的多人票人数，按展示顺序。 */
    public static final int[] SEAT_COUNTS = {2, 4};

    private SeatTicketPricing() {
    }

    /** 折扣率的百分数；不支持的人数抛 {@link IllegalArgumentException}。 */
    public static int ratePercent(int seats) {
        if (seats == 2) return 83;
        if (seats == 4) return 75;
        throw new IllegalArgumentException("不支持的多人票人数:" + seats);
    }

    /** 票面（分）= 单人价（分）× 人数。 */
    public static long listCents(BigDecimal singleSelfPlayPrice, int seats) {
        return Math.multiplyExact(singleCents(singleSelfPlayPrice), (long) seats);
    }

    /** 多人票售价（元，两位小数）。 */
    public static BigDecimal price(BigDecimal singleSelfPlayPrice, int seats) {
        return BigDecimal.valueOf(priceCents(singleSelfPlayPrice, seats), 2);
    }

    /** 多人票售价（分）。 */
    public static long priceCents(BigDecimal singleSelfPlayPrice, int seats) {
        int rate = ratePercent(seats);
        long list = listCents(singleSelfPlayPrice, seats);
        // 不低于 list × rate 的最小整分：ceil(list × rate / 100)，list、rate 都为正。
        long target = (Math.multiplyExact(list, (long) rate) + 99) / 100;
        return Math.min(wholeYuanEndingNineCents(target), list);
    }

    /** 不低于 {@code cents} 的、个位为 9 的最小整元金额（分）。 */
    static long wholeYuanEndingNineCents(long cents) {
        long yuan = (cents + 99) / 100;
        return (yuan + Math.floorMod(9 - yuan, 10L)) * 100;
    }

    private static long singleCents(BigDecimal singleSelfPlayPrice) {
        if (singleSelfPlayPrice == null || singleSelfPlayPrice.signum() <= 0) {
            throw new IllegalArgumentException("单人自玩价必须大于 0");
        }
        try {
            return singleSelfPlayPrice.movePointRight(2).setScale(0, RoundingMode.UNNECESSARY).longValueExact();
        } catch (ArithmeticException notWholeCents) {
            throw new IllegalArgumentException("单人自玩价必须精确到分:" + singleSelfPlayPrice.toPlainString());
        }
    }
}
