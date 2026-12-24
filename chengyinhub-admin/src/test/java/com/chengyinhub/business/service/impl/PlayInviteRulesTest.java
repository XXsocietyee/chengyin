package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import java.time.LocalDate;
import com.chengyinhub.business.domain.PlayInvite;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import org.junit.jupiter.api.Test;

/** 邀请的纯规则:接受时重查两人、发起人看不到被拒、名单按钮。 */
class PlayInviteRulesTest
{
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 22);

    private static PlayPresenceCandidate row(long id, String band)
    {
        PlayPresenceCandidate row = new PlayPresenceCandidate();
        row.setMemberId(id);
        row.setStatus(1);
        row.setDelFlag(0);
        row.setDeregisterStatus("NORMAL");
        row.setAgeBand(band);
        row.setBlocked(0);
        row.setFriend(0);
        row.setEventOk(1);
        return row;
    }

    private static boolean allowed(PlayPresenceCandidate s, PlayPresenceCandidate r, boolean mates, boolean event)
    {
        return PlayInviteRules.pairAllowed(s, r, mates, event, TODAY, true);
    }

    @Test
    void twoActiveAdultStrangersMayPlay()
    {
        assertTrue(allowed(row(1, "ADULT"), row(2, "ADULT"), false, false));
    }

    @Test
    void anyBlockAnyInactiveAccountOrMissingRowIsRefused()
    {
        PlayPresenceCandidate blocked = row(2, "ADULT");
        blocked.setBlocked(1);
        assertFalse(allowed(row(1, "ADULT"), blocked, true, false));
        PlayPresenceCandidate disabled = row(1, "ADULT");
        disabled.setStatus(0);
        assertFalse(allowed(disabled, row(2, "ADULT"), true, false));
        PlayPresenceCandidate deleting = row(2, "ADULT");
        deleting.setDeregisterStatus("PENDING");
        assertFalse(allowed(row(1, "ADULT"), deleting, true, false));
        PlayPresenceCandidate deleted = row(2, "ADULT");
        deleted.setDelFlag(2);
        assertFalse(allowed(row(1, "ADULT"), deleted, true, false));
        assertFalse(allowed(null, row(2, "ADULT"), true, false));
        assertFalse(allowed(row(1, "ADULT"), null, true, false));
    }

    @Test
    void strangersNeedTwoConfirmedAdults_unreadableAgeIsNotAdult()
    {
        assertFalse(allowed(row(1, "ADULT"), row(2, "TEEN_LATE"), false, false));
        assertFalse(allowed(row(1, "TEEN_LATE"), row(2, "ADULT"), false, false));
        assertFalse(allowed(row(1, "ADULT"), row(2, "garbled"), false, false));
        assertFalse(allowed(row(1, "ADULT"), row(2, null), false, false), "开了青少年通道后未记录 = 不是成年");
        PlayPresenceCandidate badDate = row(2, "TEEN_LATE");
        badDate.setAdultFrom("not-a-date");
        assertFalse(allowed(row(1, "ADULT"), badDate, false, false));
    }

    @Test
    void friendsAndTeammatesAreNotLimitedByAge()
    {
        PlayPresenceCandidate friend = row(2, "TEEN_EARLY");
        friend.setFriend(1);
        assertTrue(allowed(row(1, "ADULT"), friend, false, false));
        assertTrue(allowed(row(1, "TEEN_LATE"), row(2, "TEEN_EARLY"), true, false));
    }

    @Test
    void eventNeedsBothRegistrations()
    {
        PlayPresenceCandidate noTicket = row(2, "ADULT");
        noTicket.setEventOk(0);
        assertFalse(allowed(row(1, "ADULT"), noTicket, false, true));
        PlayPresenceCandidate senderNoTicket = row(1, "ADULT");
        senderNoTicket.setEventOk(0);
        assertFalse(allowed(senderNoTicket, row(2, "ADULT"), false, true));
        assertTrue(allowed(row(1, "ADULT"), noTicket, false, false), "不是 EVENT 不看报名");
    }

    private static PlayInvite invite(String state, long expires)
    {
        PlayInvite invite = new PlayInvite();
        invite.setState(state);
        invite.setExpiresMs(expires);
        return invite;
    }

    @Test
    void senderNeverSeesADecline()
    {
        PlayInvite declined = invite(PlayInvite.DECLINED, 1_000);
        assertEquals("SENT", PlayInviteRules.visibleState(declined, true, 999));
        assertEquals("EXPIRED", PlayInviteRules.visibleState(declined, true, 1_000));
        assertEquals("DECLINED", PlayInviteRules.visibleState(declined, false, 999));
        PlayInvite ignored = invite(PlayInvite.SENT, 1_000);
        assertEquals(PlayInviteRules.visibleState(ignored, true, 999), PlayInviteRules.visibleState(declined, true, 999));
        assertEquals(PlayInviteRules.visibleState(ignored, true, 1_000), PlayInviteRules.visibleState(declined, true, 1_000));
        assertTrue(PlayInviteRules.openFor(declined, true, 999));
        assertFalse(PlayInviteRules.openFor(declined, false, 999));
        assertEquals("ACCEPTED", PlayInviteRules.visibleState(invite(PlayInvite.ACCEPTED, 1), true, 5));
        assertEquals("CANCELLED", PlayInviteRules.visibleState(invite(PlayInvite.CANCELLED, 1), false, 5));
    }

    @Test
    void personButton()
    {
        assertEquals("IN_YOUR_TEAM", PlayInviteRules.personState(true, true, true));
        assertEquals("SENT", PlayInviteRules.personState(false, true, true));
        assertEquals("UNAVAILABLE", PlayInviteRules.personState(false, false, true));
        assertEquals("CAN_INVITE", PlayInviteRules.personState(false, false, false));
    }
}
