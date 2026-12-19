package com.chengyinhub.business.service.passport;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PassportCodesTest {
    private static final String SECRET = "unit-test-secret";

    @Test
    void colourCodeRoundTripsAndBindsStationMemberAndExpiry() {
        String code = PassportCodes.colourCode(101L, 9L, 29_000_000L, SECRET);
        assertTrue(code.startsWith("CYP1-"));
        PassportCodes.ColourCode parsed = PassportCodes.parseColourCode(code.toLowerCase(), SECRET);
        assertNotNull(parsed, "大小写不敏感");
        assertEquals(101L, parsed.stationId());
        assertEquals(9L, parsed.memberId());
        assertFalse(parsed.expired(29_000_000L * 60 - 1));
        assertTrue(parsed.expired(29_000_000L * 60));
    }

    @Test
    void tamperedOrForeignCodesAreRejected() {
        String code = PassportCodes.colourCode(101L, 9L, 29_000_000L, SECRET);
        String[] parts = code.split("-");
        String otherMember = parts[0] + "-" + parts[1] + "-" + PassportCodes.encode(10L) + "-" + parts[3] + "-" + parts[4];
        assertNull(PassportCodes.parseColourCode(otherMember, SECRET), "换会员 id 签名必须失效");
        assertNull(PassportCodes.parseColourCode(code, "other-secret"));
        assertNull(PassportCodes.parseColourCode("CYP1-B-B-B", SECRET));
        assertNull(PassportCodes.parseColourCode(null, SECRET));
        assertNull(PassportCodes.parseColourCode("XXXX-B-B-B-AAAAAAAAAA", SECRET));
    }

    @Test
    void plateCodeComparesNormalizedSha256() {
        String stored = PassportCodes.sha256Hex("YY-7Q2K");
        assertTrue(PassportCodes.plateMatches(" yy-7q2k ", stored));
        assertTrue(PassportCodes.plateMatches("YY-7Q2K", stored.toUpperCase()));
        assertFalse(PassportCodes.plateMatches("YY-7Q2X", stored));
        assertFalse(PassportCodes.plateMatches("", PassportCodes.sha256Hex("")), "空码恒不通过");
        assertFalse(PassportCodes.plateMatches(null, stored));
    }

    @Test
    void pickupCodesAreSixDigits() {
        for (int i = 0; i < 50; i++) assertTrue(PassportCodes.randomPickupCode().matches("[0-9]{6}"));
        assertEquals("739201", PassportCodes.normalizePickupCode("739 201"));
        assertNull(PassportCodes.normalizePickupCode("73920"));
        assertNull(PassportCodes.normalizePickupCode("abc123"));
    }

    @Test
    void base32EncodingRoundTrips() {
        for (long v : new long[] {1L, 31L, 32L, 1_000_003L, Long.MAX_VALUE / 64}) {
            assertEquals(v, PassportCodes.decode(PassportCodes.encode(v)));
        }
    }
}
