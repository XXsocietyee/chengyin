package com.chengyinhub.business.service;

import com.chengyinhub.business.service.support.SeatTicketPricing;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** owner 批准的多人票价格规则：list × 折扣率后取不低于它、个位为 9 的最小整元，封顶 list（2026-11-30 整元）。 */
class SeatTicketPricingTest {

    private static BigDecimal price(String single, int seats) {
        return SeatTicketPricing.price(new BigDecimal(single), seats);
    }

    @Test
    void ownerExamples() {
        assertEquals(new BigDecimal("49.00"), price("29.00", 2));   // list 58.00 × 0.83 = 48.14 → 49
        assertEquals(new BigDecimal("89.00"), price("29.00", 4));   // list 116.00 × 0.75 = 87.00 → 89
        assertEquals(new BigDecimal("69.00"), price("39.00", 2));   // list 78.00 × 0.83 = 64.74 → 69
        assertEquals(new BigDecimal("119.00"), price("39.00", 4));  // list 156.00 × 0.75 = 117.00 → 119
        assertEquals(5800L, SeatTicketPricing.listCents(new BigDecimal("29.00"), 2));
        assertEquals(11600L, SeatTicketPricing.listCents(new BigDecimal("29.00"), 4));
    }

    @Test
    void oldNinetyCentRuleIsGone() {
        // 负控：旧规则会给出 49.90 / 89.90；整元规则绝不出现角分。
        assertNotEquals(new BigDecimal("49.90"), price("29.00", 2));
        assertNotEquals(new BigDecimal("89.90"), price("29.00", 4));
        assertEquals(new BigDecimal("59.00"), price("29.90", 2));   // list 59.80 × 0.83 = 49.634 → 59
        assertEquals(new BigDecimal("99.00"), price("29.90", 4));   // list 119.60 × 0.75 = 89.70 → 99
    }

    @Test
    void wholeYuanEndingInNineStays() {
        // 13.00 × 4 = 52.00；× 0.75 = 39.00 恰好是个位 9 的整元，不再上调。
        assertEquals(new BigDecimal("39.00"), price("13.00", 4));
        // 29.30 × 4 = 117.20；× 0.75 = 87.90 → 89。
        assertEquals(new BigDecimal("89.00"), price("29.30", 4));
    }

    @Test
    void justAboveNineRollsToNextNine() {
        // 16.34 × 4 = 65.36；× 0.75 = 49.02 → 不低于它的最小个位 9 整元是 59。
        assertEquals(new BigDecimal("59.00"), price("16.34", 4));
        // 19.97 × 4 = 79.88；× 0.75 = 59.91 → 69。
        assertEquals(new BigDecimal("69.00"), price("19.97", 4));
    }

    @Test
    void cappedAtList() {
        // 0.40 × 2 = 0.80；× 0.83 = 0.664 → 9.00 超过票面 → 封顶 0.80（不打折，但绝不高于票面）。
        assertEquals(new BigDecimal("0.80"), price("0.40", 2));
        // 0.97 × 4 = 3.88 → 封顶 3.88。
        assertEquals(new BigDecimal("3.88"), price("0.97", 4));
        // 7.00 × 2 = 14.00；× 0.83 = 11.62 → 19 超过票面 → 14.00。
        assertEquals(new BigDecimal("14.00"), price("7.00", 2));
    }

    @Test
    void verySmallPrices() {
        assertEquals(new BigDecimal("0.02"), price("0.01", 2));
        assertEquals(new BigDecimal("0.04"), price("0.01", 4));
        assertEquals(new BigDecimal("2.40"), price("1.20", 2));
    }

    @Test
    void largePriceKeepsWholeYuan() {
        // list 1999.98 × 0.83 = 1659.9834 → 1669。
        assertEquals(new BigDecimal("1669.00"), price("999.99", 2));
        // list 3999.96 × 0.75 = 2999.97 → 3009。
        assertEquals(new BigDecimal("3009.00"), price("999.99", 4));
    }

    @Test
    void invariantsHoldForEveryCentUpTo300Yuan() {
        for (long cents = 1; cents <= 30000; cents++) {
            BigDecimal single = BigDecimal.valueOf(cents, 2);
            for (int seats : SeatTicketPricing.SEAT_COUNTS) {
                long list = cents * seats;
                long rate = SeatTicketPricing.ratePercent(seats);
                long priced = SeatTicketPricing.priceCents(single, seats);
                assertTrue(priced <= list, "不得高于票面 " + single + "×" + seats);
                assertTrue(priced > 0, "必须为正 " + single);
                if (priced < list) {
                    assertEquals(0L, priced % 100, "未封顶时必须是整元 " + single + "×" + seats);
                    assertEquals(9L, (priced / 100) % 10, "未封顶时个位必须是 9 " + single + "×" + seats);
                    assertTrue(priced * 100 >= list * rate, "不得低于 list × 折扣率 " + single + "×" + seats);
                    assertTrue((priced - 1000) * 100 < list * rate, "必须是满足条件的最小个位 9 整元 " + single + "×" + seats);
                } else {
                    // 封顶：不低于折扣价的最小个位 9 整元超过了票面。
                    long target = (list * rate + 99) / 100;
                    long yuan = (target + 99) / 100;
                    long endingNine = (yuan + Math.floorMod(9 - yuan, 10L)) * 100;
                    assertTrue(endingNine >= list, "只有个位 9 整元超过票面时才封顶 " + single + "×" + seats);
                }
                assertEquals(BigDecimal.valueOf(priced, 2), SeatTicketPricing.price(single, seats));
            }
        }
    }

    @Test
    void rejectsMissingOrFractionalCentPricesAndOtherSeatCounts() {
        assertThrows(IllegalArgumentException.class, () -> SeatTicketPricing.price(null, 2));
        assertThrows(IllegalArgumentException.class, () -> price("0", 2));
        assertThrows(IllegalArgumentException.class, () -> price("-1.00", 2));
        assertThrows(IllegalArgumentException.class, () -> price("29.905", 2));
        assertThrows(IllegalArgumentException.class, () -> price("29.90", 3));
        assertThrows(IllegalArgumentException.class, () -> price("29.90", 1));
        assertEquals(new BigDecimal("49.00"), price("29", 2));
        assertEquals(new BigDecimal("49.00"), price("29.0000", 2));
    }
}
