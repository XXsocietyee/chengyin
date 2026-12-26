package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 摘要期望值不是由本类算出的:按 App ClubBadgeManagementRoute.sourceHash 的规则用 shell 现算
 * (h(){ printf '%s' "$1" | sha256sum | cut -d' ' -f1; },各段以 $'\x1f' 相连)。
 */
class ClubBadgeSourceHashTest {
    private static final String ID = "3f2c8a1e-5b7d-4c9e-8a21-0d6f4b3c2e10";
    // CLUB_BADGE_V1␟CREATE␟7␟h(到场勋章)␟h()
    private static final String CREATE_NO_DESC = "6e7ba818fffc3b1a4d7fc63fb6dcb47e5351675f2895290cf6dfb574257a852f";
    // CLUB_BADGE_V1␟CREATE␟7␟h(Trail badge)␟h(Synthetic club badge)
    private static final String CREATE_DESC = "be350a26d24034757bc96c6c4bf8326fcba8a9686c6b6f1ccad830c93c2f024f";
    // CLUB_BADGE_V1␟GRANT␟7␟42␟h(CLUB7_FIXTURE)
    private static final String GRANT = "9cbcfe1cff4c08d14f0bc9d3e3a8b20e31b5909b6909dc8f88ec61613b6165d5";
    // CLUB_BADGE_V1␟CREATE␟12␟h(🏅 夜行)␟h(第二行)
    private static final String CREATE_EMOJI = "fa18df5ccd0b705451acdc6083ba3d0caa71a0bbbd37314c26fa4fe95d7b3a19";

    @Test
    void hashesMatchValuesComputedOutsideJava() {
        assertEquals(CREATE_NO_DESC, ClubBadgeSourceHash.write("CREATE", ID, CREATE_NO_DESC, create(7, "到场勋章", null)).sourceSha256());
        assertEquals(CREATE_DESC, ClubBadgeSourceHash.write("CREATE", ID, CREATE_DESC, create(7, "Trail badge", "Synthetic club badge")).sourceSha256());
        assertEquals(GRANT, ClubBadgeSourceHash.write("GRANT", ID, GRANT, grant(7, 42, "CLUB7_FIXTURE")).sourceSha256());
        assertEquals(CREATE_EMOJI, ClubBadgeSourceHash.write("CREATE", ID, CREATE_EMOJI, create(12, "🏅 夜行", "第二行")).sourceSha256());
        assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", ClubBadgeSourceHash.digest(""));
    }

    @Test
    void absentAndEmptyDescriptionHashTheSameButNullIsRefused() {
        Map<String, Object> empty = create(7, "到场勋章", null);
        empty.put("badgeDesc", "");
        assertEquals(CREATE_NO_DESC, ClubBadgeSourceHash.write("CREATE", ID, CREATE_NO_DESC, empty).sourceSha256());
        Map<String, Object> nulled = create(7, "到场勋章", null);
        nulled.put("badgeDesc", null);
        assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, CREATE_NO_DESC, nulled));
    }

    @Test
    void wrongHashOrChangedBodyIsRefused() {
        assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, CREATE_DESC, create(7, "到场勋章", null)));
        assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, CREATE_NO_DESC, create(8, "到场勋章", null)));
        assertRefused(() -> ClubBadgeSourceHash.write("GRANT", ID, GRANT, grant(7, 43, "CLUB7_FIXTURE")));
        assertRefused(() -> ClubBadgeSourceHash.write("GRANT", ID, CREATE_NO_DESC, grant(7, 42, "CLUB7_FIXTURE")));
    }

    @Test
    void headersBothAbsentMeanOldClientOneOrMalformedIsRefused() {
        assertFalse(ClubBadgeSourceHash.present(null, null));
        assertTrue(ClubBadgeSourceHash.present(ID, GRANT));
        assertRefused(() -> ClubBadgeSourceHash.present(ID, null));
        assertRefused(() -> ClubBadgeSourceHash.present(null, GRANT));
        assertRefused(() -> ClubBadgeSourceHash.present(ID.toUpperCase(), GRANT));
        assertRefused(() -> ClubBadgeSourceHash.present("3f2c8a1e5b7d4c9e8a210d6f4b3c2e10", GRANT));
        assertRefused(() -> ClubBadgeSourceHash.present(ID, GRANT.toUpperCase()));
        assertRefused(() -> ClubBadgeSourceHash.present(ID, GRANT.substring(1)));
        assertRefused(() -> ClubBadgeSourceHash.present("", ""));
    }

    @Test
    void fieldsTheHashDoesNotCoverAreRefused() {
        Map<String, Object> icon = create(7, "到场勋章", null);
        icon.put("iconUrl", "media-asset:9");
        assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, CREATE_NO_DESC, icon));
        Map<String, Object> extra = grant(7, 42, "CLUB7_FIXTURE");
        extra.put("note", "x");
        assertRefused(() -> ClubBadgeSourceHash.write("GRANT", ID, GRANT, extra));
    }

    @Test
    void sameValueRulesAsTheApp() {
        String any = ClubBadgeSourceHash.digest("x");
        for (Object club : new Object[] {"7", 7.0, true, 0, -1, null}) {
            Map<String, Object> body = create(7, "到场勋章", null);
            body.put("clubId", club);
            assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, any, body));
        }
        for (String name : new String[] {"", " 前空格", "后空格 ", "\u00a0不换行空格", "换行\n", "\u3000全角空格", "x".repeat(121)}) {
            assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, any, create(7, name, null)));
        }
        assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, any, create(7, "落单\ud83c", null)));
        assertRefused(() -> ClubBadgeSourceHash.write("CREATE", ID, any, create(7, "名", "x".repeat(256))));
        for (String code : new String[] {"", " CODE", "CO\u0000DE", "CO\u200bDE", "x".repeat(256), "码".repeat(86)}) {
            assertRefused(() -> ClubBadgeSourceHash.write("GRANT", ID, any, grant(7, 42, code)));
        }
        // 120 个 UTF-16 单元恰好允许;一个表情占两个单元
        String name = "🏅".repeat(60);
        Map<String, Object> body = create(7, name, null);
        String expected = ClubBadgeSourceHash.hash(new ClubBadgeSourceHash.Request(ID, null, "CREATE", 7L, name, null, null, null));
        assertEquals(expected, ClubBadgeSourceHash.write("CREATE", ID, expected, body).sourceSha256());
    }

    @Test
    void receiptBodyNeedsExactlyTheFourFields() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("clubId", 7);
        body.put("requestId", ID);
        body.put("operation", "GRANT");
        body.put("sourceSHA256", GRANT);
        ClubBadgeSourceHash.Request request = ClubBadgeSourceHash.receipt(body);
        assertEquals(7L, request.clubId());
        assertEquals("GRANT", request.operation());
        Map<String, Object> extra = new HashMap<>(body);
        extra.put("memberId", 42);
        assertRefused(() -> ClubBadgeSourceHash.receipt(extra));
        Map<String, Object> op = new HashMap<>(body);
        op.put("operation", "DELETE");
        assertRefused(() -> ClubBadgeSourceHash.receipt(op));
        Map<String, Object> upper = new HashMap<>(body);
        upper.put("requestId", ID.toUpperCase());
        assertRefused(() -> ClubBadgeSourceHash.receipt(upper));
        Map<String, Object> missing = new HashMap<>(body);
        missing.remove("sourceSHA256");
        assertRefused(() -> ClubBadgeSourceHash.receipt(missing));
    }

    static Map<String, Object> create(long club, String name, String desc) {
        Map<String, Object> body = new HashMap<>();
        body.put("clubId", (int) club);
        body.put("badgeName", name);
        if (desc != null) body.put("badgeDesc", desc);
        return body;
    }

    static Map<String, Object> grant(long club, long member, String code) {
        Map<String, Object> body = new HashMap<>();
        body.put("clubId", (int) club);
        body.put("memberId", (int) member);
        body.put("badgeCode", code);
        return body;
    }

    private static void assertRefused(org.junit.jupiter.api.function.Executable call) {
        assertEquals(400, assertThrows(ServiceException.class, call).getCode());
    }
}
