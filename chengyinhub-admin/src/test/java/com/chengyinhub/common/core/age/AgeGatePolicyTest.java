package com.chengyinhub.common.core.age;

import java.time.LocalDate;
import com.chengyinhub.common.enums.AgeBand;
import com.chengyinhub.common.enums.AgeGatedFeature;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 镜像 App 端 Tests/CoreTests/AgePolicyTests.swift 的门禁表。 */
class AgeGatePolicyTest
{
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 22);

    @Test
    void phaseOneAdultsAndUnrecordedAccountsAreUnaffected()
    {
        for (AgeGatedFeature feature : AgeGatedFeature.values())
        {
            assertTrue(AgeGatePolicy.allows(feature, "ADULT", null, TODAY, false));
            // 一期存量账号 age_band 为 NULL:客户端已做 18+ 确认,保持现状
            assertTrue(AgeGatePolicy.allows(feature, null, null, TODAY, false));
            assertTrue(AgeGatePolicy.allows(feature, "  ", null, TODAY, false));
        }
    }

    @Test
    void phaseOneDeniesEveryMinorBand()
    {
        for (AgeGatedFeature feature : AgeGatedFeature.values())
        {
            for (String band : new String[] { "UNKNOWN", "UNDER_MINIMUM", "TEEN_EARLY", "TEEN_LATE", "garbage" })
            {
                assertFalse(AgeGatePolicy.allows(feature, band, null, TODAY, false), feature + " " + band);
            }
        }
    }

    @Test
    void phaseTwoGates()
    {
        for (String band : new String[] { "TEEN_EARLY", "TEEN_LATE" })
        {
            assertTrue(AgeGatePolicy.allows(AgeGatedFeature.CLUB_JOIN, band, null, TODAY, true));
            assertTrue(AgeGatePolicy.allows(AgeGatedFeature.EVENT_REGISTRATION, band, null, TODAY, true));
            assertTrue(AgeGatePolicy.allows(AgeGatedFeature.PAID_ORDER, band, null, TODAY, true));
            assertFalse(AgeGatePolicy.allows(AgeGatedFeature.DM_NON_CONNECTION, band, null, TODAY, true));
            assertFalse(AgeGatePolicy.allows(AgeGatedFeature.PUBLIC_LOCATION, band, null, TODAY, true));
            assertFalse(AgeGatePolicy.allows(AgeGatedFeature.MERCHANT_SIDE, band, null, TODAY, true));
            assertFalse(AgeGatePolicy.allows(AgeGatedFeature.STUDIO_PUBLISH, band, null, TODAY, true));
        }
        for (AgeGatedFeature feature : AgeGatedFeature.values())
        {
            assertFalse(AgeGatePolicy.allows(feature, "UNDER_MINIMUM", null, TODAY, true));
            // 二期:未记录 = UNKNOWN = 按未成年处理
            assertFalse(AgeGatePolicy.allows(feature, null, null, TODAY, true));
            assertTrue(AgeGatePolicy.allows(feature, "ADULT", null, TODAY, true));
        }
    }

    @Test
    void adultFromEndsTheMinorBandOnTheEighteenthBirthday()
    {
        LocalDate adultFrom = LocalDate.of(2026, 12, 22);
        assertEquals(AgeBand.ADULT, AgeGatePolicy.effectiveBand("TEEN_LATE", adultFrom, TODAY, false));
        assertEquals(AgeBand.TEEN_LATE, AgeGatePolicy.effectiveBand("TEEN_LATE", adultFrom, TODAY.minusDays(1), false));
        assertTrue(AgeGatePolicy.allows(AgeGatedFeature.PAID_ORDER, "TEEN_LATE", adultFrom, TODAY, false));
        assertFalse(AgeGatePolicy.allows(AgeGatedFeature.PAID_ORDER, "TEEN_LATE", adultFrom, TODAY.minusDays(1), false));
    }

    @Test
    void wireValuesMatchTheApp()
    {
        assertEquals("UNKNOWN,UNDER_MINIMUM,TEEN_EARLY,TEEN_LATE,ADULT", join(AgeBand.values()));
        assertEquals("CLUB_JOIN,EVENT_REGISTRATION,DM_NON_CONNECTION,PUBLIC_LOCATION,PAID_ORDER,MERCHANT_SIDE,STUDIO_PUBLISH",
                join(AgeGatedFeature.values()));
    }

    private static String join(Enum<?>[] values)
    {
        StringBuilder out = new StringBuilder();
        for (Enum<?> value : values)
        {
            out.append(out.length() == 0 ? "" : ",").append(value.name());
        }
        return out.toString();
    }
}
