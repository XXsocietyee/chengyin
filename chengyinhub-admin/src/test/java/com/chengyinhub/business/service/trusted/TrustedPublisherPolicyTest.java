package com.chengyinhub.business.service.trusted;

import com.chengyinhub.business.service.support.TrustedPublisherPolicy;
import com.chengyinhub.business.service.support.TrustedPublisherPolicy.Denial;
import com.chengyinhub.business.service.support.TrustedPublisherPolicy.Facts;
import org.junit.jupiter.api.Test;

import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** 规则 2 的每一条单独拿掉 ⇒ 人工(各自的原因码);全部成立才放行。 */
class TrustedPublisherPolicyTest {

    static Facts allTrue() {
        Facts f = new Facts();
        f.featureEnabled = true;
        f.actorListed = true;
        f.actorIsOwner = true;
        f.orienteering = true;
        f.paidSelfPlay = true;
        return f;
    }

    private static void assertDenied(Denial expected, Consumer<Facts> breakOne) {
        Facts f = allTrue();
        breakOne.accept(f);
        assertEquals(expected, TrustedPublisherPolicy.check(f));
    }

    @Test void allConditionsMetIsAutomatic() { assertNull(TrustedPublisherPolicy.check(allTrue())); }
    @Test void nullFactsIsManual() { assertEquals(Denial.FEATURE_OFF, TrustedPublisherPolicy.check(null)); }
    @Test void emptyListIsManual() { assertDenied(Denial.FEATURE_OFF, f -> f.featureEnabled = false); }
    @Test void actorNotListedIsManual() { assertDenied(Denial.ACTOR_NOT_LISTED, f -> f.actorListed = false); }
    @Test void employeeActingForShopIsManual() { assertDenied(Denial.ACTOR_NOT_OWNER, f -> f.actorIsOwner = false); }
    @Test void otherProductTypeIsManual() { assertDenied(Denial.NOT_ORIENTEERING, f -> f.orienteering = false); }
    @Test void noPaidSelfPlayIsManual() { assertDenied(Denial.NO_PAID_SELF_PLAY, f -> f.paidSelfPlay = false); }
    @Test void merchantIsManual() { assertDenied(Denial.MERCHANT_INVOLVED, f -> f.merchantInvolved = true); }
    @Test void clubIsManual() { assertDenied(Denial.CLUB_INVOLVED, f -> f.clubInvolved = true); }
    @Test void cooperationIsManual() { assertDenied(Denial.COOPERATION_INVOLVED, f -> f.cooperationInvolved = true); }
    @Test void recruitingIsManual() { assertDenied(Denial.RECRUITING, f -> f.recruiting = true); }
    @Test void paidEventTicketsIsManual() { assertDenied(Denial.PAID_EVENT_TICKETS, f -> f.paidEventTickets = true); }
    @Test void contentSafetyHoldIsManual() { assertDenied(Denial.CONTENT_SAFETY_HOLD, f -> f.contentSafetyHold = true); }
    @Test void openReportIsManual() { assertDenied(Denial.OPEN_REPORT, f -> f.openReport = true); }
    @Test void textFlaggedIsManual() { assertDenied(Denial.TEXT_FLAGGED_FOR_CHECK, f -> f.textFlagged = true); }
}
