package com.chengyinhub.business.service.support;

import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.ZoneId;
import java.util.Date;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ClubEventZoneTest {
    private static final ZoneId LA = ZoneId.of("America/Los_Angeles");

    @Test
    void absentOrBlankMeansNotSent() {
        assertNull(ClubEventZone.requested((String) null));
        assertNull(ClubEventZone.requested("  "));
        assertNull(ClubEventZone.requested((Object) null));
    }

    @Test
    void onlyRegionNamesThatZoneIdKnowsAreAccepted() {
        assertEquals(LA, ClubEventZone.requested("America/Los_Angeles"));
        assertEquals(LA, ClubEventZone.requested(" America/Los_Angeles "));
        assertEquals(ZoneId.of("Asia/Shanghai"), ClubEventZone.requested("Asia/Shanghai"));
        assertEquals(ZoneId.of("UTC"), ClubEventZone.requested("UTC"));
        assertEquals(ZoneId.of("Europe/Berlin"), ClubEventZone.requested("Europe/Berlin"));
        for (String bad : new String[]{"+08:00", "-07:00", "Z", "UTC+8", "GMT+8", "GMT-03:00", "Etc/GMT-8", "UT+1",
                "Mars/Olympus", "america/los_angeles", "Los Angeles", "PST", "x".repeat(65)}) {
            ServiceException e = assertThrows(ServiceException.class, () -> ClubEventZone.requested(bad), bad);
            assertEquals(Integer.valueOf(400), e.getCode());
            assertEquals("TIMEZONE_INVALID", ((Map<?, ?>) e.getData()).get("errorCode"));
        }
        assertThrows(ServiceException.class, () -> ClubEventZone.requested((Object) 8));
    }

    @Test
    void zoneErrorsBecomeAnEnvelopeWithTheMachineCode() {
        AjaxResult result = ClubEventZone.toResult(ClubEventZone.invalid());
        assertEquals(400, result.get(AjaxResult.CODE_TAG));
        assertEquals("VALIDATION_FAILED", result.get("errorCode"));
        assertEquals("TIMEZONE_INVALID", ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("errorCode"));
        assertEquals("timezone", ((Map<?, ?>) result.get(AjaxResult.DATA_TAG)).get("field"));
        assertFalse(ClubEventZone.isZoneError(new ServiceException("x", 400)));
        assertTrue(ClubEventZone.isZoneError(ClubEventZone.mismatch()));
    }

    @Test
    void theEventColumnWinsThenTheSeriesThenNothing() {
        assertEquals("America/Los_Angeles", ClubEventZone.resolveId("America/Los_Angeles", "Asia/Shanghai"));
        assertEquals("Asia/Shanghai", ClubEventZone.resolveId(null, "Asia/Shanghai"));
        assertEquals("Asia/Shanghai", ClubEventZone.resolveId(" ", "Asia/Shanghai"));
        assertEquals("Asia/Shanghai", ClubEventZone.resolveId("Not/AZone", "Asia/Shanghai"), "坏的活动值退到系列");
        assertNull(ClubEventZone.resolveId(null, null));
        assertNull(ClubEventZone.resolveId("+08:00", "Not/AZone"));
    }

    @Test
    void chinaTimeTextIsUnchangedAndOtherZonesGetLocalTimeWithAShortName() {
        Date winter = Date.from(Instant.parse("2027-01-15T03:00:00Z"));
        Date summer = Date.from(Instant.parse("2027-07-15T02:00:00Z"));
        assertEquals("1月15日 11:00", ClubEventZone.label(winter, null, "M月d日 HH:mm"));
        assertEquals("1月15日 11:00", ClubEventZone.label(winter, ZoneId.of("Asia/Shanghai"), "M月d日 HH:mm"));
        assertEquals("1月15日 11:00", ClubEventZone.label(winter, ZoneId.of("Asia/Chongqing"), "M月d日 HH:mm"));
        assertEquals("1月14日 19:00 PST", ClubEventZone.label(winter, LA, "M月d日 HH:mm"));
        assertEquals("7月14日 19:00 PDT", ClubEventZone.label(summer, LA, "M月d日 HH:mm"));
        assertEquals("2027-07-14 19:00 PDT", ClubEventZone.label(summer, LA, "yyyy-MM-dd HH:mm"));
        assertNull(ClubEventZone.label((Date) null, LA, "HH:mm"));
    }

    @Test
    void chinaTimeCoversShanghaiAliasesOnly() {
        assertTrue(ClubEventZone.chinaTime(null));
        assertTrue(ClubEventZone.chinaTime(ZoneId.of("Asia/Shanghai")));
        assertTrue(ClubEventZone.chinaTime(ZoneId.of("PRC")));
        assertFalse(ClubEventZone.chinaTime(LA));
        assertFalse(ClubEventZone.chinaTime(ZoneId.of("Asia/Singapore")), "同为 +8 但历史规则不同");
        assertEquals("2027-12-01T03:00:00Z", ClubEventZone.isoUtc(Date.from(Instant.parse("2027-12-01T03:00:00.789Z"))));
    }
}
