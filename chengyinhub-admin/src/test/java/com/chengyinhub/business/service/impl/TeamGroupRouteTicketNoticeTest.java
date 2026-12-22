package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.RegistrationSeatInvitationMapper;
import com.chengyinhub.business.service.support.CommittedOfficialNoticeService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;

import java.time.Instant;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 停售 / 快到期两条通知:谁收、说什么、同一张票的意图键固定。 */
class TeamGroupRouteTicketNoticeTest {

    private static final Instant NOON = Instant.parse("2026-12-22T04:00:00Z");       // 上海 12 点
    private static final Date EXPIRES = Date.from(Instant.parse("2026-12-28T16:00:00Z")); // 上海 12-29 零点 = 可玩至 12-28

    private final CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
    private final RegistrationSeatInvitationMapper seats = mock(RegistrationSeatInvitationMapper.class);
    private final com.chengyinhub.business.service.IMarketingGiftPlayEligibility gifts =
            mock(com.chengyinhub.business.service.IMarketingGiftPlayEligibility.class);
    private final CommittedOfficialNoticeService notices = mock(CommittedOfficialNoticeService.class);
    private final AlarmService alarm = mock(AlarmService.class);
    private final TeamGroupServiceImpl service = new TeamGroupServiceImpl();

    @BeforeEach
    void wire() {
        ReflectionTestUtils.setField(service, "cmsRegistrationMapper", registrations);
        ReflectionTestUtils.setField(service, "seatInvitationMapper", seats);
        ReflectionTestUtils.setField(service, "officialNotices", notices);
        ReflectionTestUtils.setField(service, "giftPlayEligibility", gifts);
        ReflectionTestUtils.setField(service, "alarmService", alarm);
        ReflectionTestUtils.setField(service, "cancellationTransactions", transactions());
    }

    private static AbstractPlatformTransactionManager transactions() {
        return new AbstractPlatformTransactionManager() {
            @Override protected Object doGetTransaction() { return new Object(); }
            @Override protected void doBegin(Object tx, org.springframework.transaction.TransactionDefinition d) { }
            @Override protected void doCommit(DefaultTransactionStatus status) { }
            @Override protected void doRollback(DefaultTransactionStatus status) { }
        };
    }

    private static CmsRegistration ticket(long id, long member) {
        CmsRegistration row = new CmsRegistration();
        row.setId(id);
        row.setMemberId(member);
        row.setOwnerId(41L);
        row.setActivityTitle("七封信");
        row.setExpiresAt(EXPIRES);
        return row;
    }

    @Test
    void delistingTellsEveryHolderTheTicketStillWorks() {
        when(registrations.selectUnexpiredPaidRoutePasses(41L)).thenReturn(Arrays.asList(ticket(7, 51), ticket(8, 52)));

        service.notifyRouteDelisted(41L);

        verify(notices).enqueueOfficial("route-delisted:7", 51L, "你买的路线已停止售卖",
                "「七封信」不再对外售卖，你的票在有效期内仍可使用。");
        verify(notices).enqueueOfficial(eq("route-delisted:8"), eq(52L), anyString(), anyString());
        verifyNoInteractions(alarm);
    }

    @Test
    void failedDelistNoticeAlarmsInsteadOfBreakingTheDelisting() {
        when(registrations.selectUnexpiredPaidRoutePasses(41L)).thenThrow(new IllegalStateException("db"));

        service.notifyRouteDelisted(41L);

        verify(alarm).alarm(anyString(), anyString());
    }

    /** x1222-L2:停售只发生一次,一张票登记失败不能让后面的人都收不到。 */
    @Test
    void oneFailedDelistNoticeDoesNotStopTheRest() {
        when(registrations.selectUnexpiredPaidRoutePasses(41L)).thenReturn(Arrays.asList(ticket(7, 51), ticket(8, 52)));
        when(notices.enqueueOfficial(any(), eq(51L), any(), any())).thenThrow(new IllegalStateException("db"));

        service.notifyRouteDelisted(41L);

        verify(notices).enqueueOfficial(eq("route-delisted:8"), eq(52L), anyString(), anyString());
        verify(alarm).alarm(anyString(), anyString());
    }

    /** x1222-L2:票买来送人了,买家自己不能用,不该对买家说「你的票仍可使用」「你还没开始」。 */
    @Test
    void ticketGivenAwayAsAGiftSendsTheBuyerNothing() {
        com.chengyinhub.business.domain.GiftPlayFact gift = new com.chengyinhub.business.domain.GiftPlayFact();
        gift.setRegistrationId(7L);
        gift.setStatus(com.chengyinhub.business.domain.GiftPlayFact.STATUS_CLAIMED);
        gift.setClaimedMemberId(99L);
        when(gifts.playFacts(51L, 1L, 41L)).thenReturn(Collections.singletonList(gift));
        when(registrations.selectUnexpiredPaidRoutePasses(41L)).thenReturn(Arrays.asList(ticket(7, 51), ticket(8, 52)));
        when(registrations.selectPaidRoutePassesExpiringBetween(any(), any(), anyInt()))
                .thenReturn(Arrays.asList(ticket(7, 51), ticket(8, 52)));

        service.notifyRouteDelisted(41L);
        assertEquals(1, service.remindExpiringRouteTickets(NOON));

        verify(notices, never()).enqueueOfficial(any(), eq(51L), any(), any());
    }

    @Test
    void remindsOnlyHoldersWhoHaveNotStarted() {
        when(registrations.selectPaidRoutePassesExpiringBetween(any(), any(), eq(7)))
                .thenReturn(Arrays.asList(ticket(7, 51), ticket(8, 52)));
        when(seats.hasOrderStarted(8L)).thenReturn(true);

        assertEquals(1, service.remindExpiringRouteTickets(NOON));

        verify(registrations).selectPaidRoutePassesExpiringBetween(Date.from(NOON),
                Date.from(NOON.plusSeconds(7 * 86400L)), 7);
        verify(notices).enqueueOfficial("route-expiring:7:" + EXPIRES.getTime(), 51L, "路线票快到期了",
                "「七封信」可玩至12月28日，你还没开始。");
        verify(notices, never()).enqueueOfficial(any(), eq(52L), any(), any());
    }

    @Test
    void oneFailedReminderDoesNotStopTheRest() {
        when(registrations.selectPaidRoutePassesExpiringBetween(any(), any(), anyInt()))
                .thenReturn(Arrays.asList(ticket(7, 51), ticket(8, 52)));
        when(notices.enqueueOfficial(any(), eq(51L), any(), any())).thenThrow(new IllegalStateException("db"));

        assertEquals(1, service.remindExpiringRouteTickets(NOON));

        verify(alarm).alarm(anyString(), anyString());
    }

    @Test
    void neverRemindsAtNight() {
        assertEquals(0, service.remindExpiringRouteTickets(Instant.parse("2026-12-22T01:59:00Z")));  // 上海 9:59
        assertEquals(0, service.remindExpiringRouteTickets(Instant.parse("2026-12-22T12:00:00Z")));  // 上海 20:00
        verifyNoInteractions(registrations, notices);
        when(registrations.selectPaidRoutePassesExpiringBetween(any(), any(), anyInt())).thenReturn(Collections.emptyList());
        assertEquals(0, service.remindExpiringRouteTickets(Instant.parse("2026-12-22T02:00:00Z")));  // 上海 10:00
        verify(registrations).selectPaidRoutePassesExpiringBetween(any(), any(), anyInt());
    }
}
