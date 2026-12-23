package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.mapper.MemberCashWithdrawMapper;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.business.service.impl.DataRetentionEndDateService.StepReport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Collections;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class DataRetentionEndDateServiceTest {

    private MemberCashWithdrawMapper withdraws;
    private ConsentRecordMapper consents;
    private ICmsSupportTicketService tickets;
    private DataRetentionEndDateService service;
    private final Date cutoff = new Date(1_000_000L);

    @BeforeEach
    void setUp() {
        withdraws = mock(MemberCashWithdrawMapper.class);
        consents = mock(ConsentRecordMapper.class);
        tickets = mock(ICmsSupportTicketService.class);
        service = new DataRetentionEndDateService();
        ReflectionTestUtils.setField(service, "memberCashWithdrawMapper", withdraws);
        ReflectionTestUtils.setField(service, "consentRecordMapper", consents);
        ReflectionTestUtils.setField(service, "supportTicketService", tickets);
        when(withdraws.fundFactTableExists()).thenReturn(1);
    }

    @Test
    void payoutCountOnlyReadsButNeverWrites() {
        when(withdraws.countOpenidRetentionCandidates(cutoff, 30)).thenReturn(7);
        when(withdraws.countOpenidRetentionNotFinished(cutoff, 30)).thenReturn(2);
        StepReport r = service.clearPayoutOpenids(cutoff, true, 10, 3);
        assertEquals(7, r.candidates);
        assertEquals(0, r.changed);
        assertEquals(7, r.skipped.get("count_only"));
        assertEquals(2, r.skipped.get("not_finished_or_open_items"));
        verify(withdraws, never()).clearFinishedOpenid(any(), anyInt());
    }

    @Test
    void payoutStopsAtTheBatchLimitAndReportsWhatIsLeft() {
        when(withdraws.countOpenidRetentionCandidates(cutoff, 20)).thenReturn(20, 5);
        when(withdraws.clearFinishedOpenid(cutoff, 10)).thenReturn(10);
        StepReport r = service.clearPayoutOpenids(cutoff, false, 10, 2);
        assertEquals(20, r.changed);
        assertEquals(5, r.skipped.get("batch_limit_next_run"));
        verify(withdraws, times(2)).clearFinishedOpenid(cutoff, 10);
    }

    @Test
    void payoutStopsWhenABatchIsShort() {
        when(withdraws.clearFinishedOpenid(cutoff, 10)).thenReturn(10, 3);
        StepReport r = service.clearPayoutOpenids(cutoff, false, 10, 50);
        assertEquals(13, r.changed);
        assertFalse(r.skipped.containsKey("batch_limit_next_run"));
        verify(withdraws, times(2)).clearFinishedOpenid(cutoff, 10);
    }

    @Test
    void payoutWithoutFundFactTableDoesNothing() {
        when(withdraws.fundFactTableExists()).thenReturn(0);
        StepReport r = service.clearPayoutOpenids(cutoff, false, 10, 2);
        assertEquals(1, r.skipped.get("fund_fact_table_missing"));
        verify(withdraws).fundFactTableExists();
        verifyNoMoreInteractions(withdraws);
    }

    @Test
    void playerPaymentStepNeverTouchesAnyTableAndSaysWhy() {
        StepReport r = service.clearPlayerPaymentOpenids(cutoff, false, 10, 2);
        assertEquals("player_payment_openid", r.step);
        assertEquals(0, r.changed);
        assertEquals(1, r.skipped.get("wx_pay_order_intent_left_out_request_hash_checked_again"));
        verifyNoInteractions(withdraws, consents, tickets);
    }

    @Test
    void consentCountOnlyPagesByIdAndNeverWrites() {
        when(consents.selectWithdrawnIpCandidateIds(cutoff, 0L, 2)).thenReturn(Arrays.asList(3L, 4L));
        when(consents.selectWithdrawnIpCandidateIds(cutoff, 4L, 2)).thenReturn(Collections.singletonList(9L));
        when(consents.selectDeletedAccountIpCandidateIds(any(), anyLong(), anyInt())).thenReturn(Collections.emptyList());
        when(consents.selectDeletedAccountUsageDataIds(cutoff, 0L, 2)).thenReturn(Collections.singletonList(5L));
        StepReport r = service.clearConsentIps(cutoff, true, 2, 10);
        assertEquals(4, r.candidates);
        assertEquals(3, r.detail.get("withdrawn_ip"));
        assertEquals(1, r.detail.get("usage_data_rows"));
        assertEquals(4, r.skipped.get("count_only"));
        verify(consents, never()).clearIpByIds(any());
        verify(consents, never()).deleteUsageDataByIds(any());
    }

    @Test
    void consentReportsRowsAnotherRunAlreadyChanged() {
        when(consents.selectWithdrawnIpCandidateIds(cutoff, 0L, 5)).thenReturn(Arrays.asList(1L, 2L));
        when(consents.selectDeletedAccountIpCandidateIds(any(), anyLong(), anyInt())).thenReturn(Collections.emptyList());
        when(consents.selectDeletedAccountUsageDataIds(any(), anyLong(), anyInt())).thenReturn(Collections.emptyList());
        when(consents.clearIpByIds(Arrays.asList(1L, 2L))).thenReturn(1);
        StepReport r = service.clearConsentIps(cutoff, false, 5, 10);
        assertEquals(1, r.changed);
        assertEquals(1, r.skipped.get("changed_by_another_run"));
    }

    @Test
    void consentStopsAtTheBatchLimit() {
        when(consents.selectWithdrawnIpCandidateIds(eq(cutoff), anyLong(), eq(1)))
                .thenReturn(Collections.singletonList(1L), Collections.singletonList(2L), Collections.singletonList(3L));
        when(consents.selectDeletedAccountIpCandidateIds(any(), anyLong(), anyInt())).thenReturn(Collections.emptyList());
        when(consents.selectDeletedAccountUsageDataIds(any(), anyLong(), anyInt())).thenReturn(Collections.emptyList());
        when(consents.clearIpByIds(any())).thenReturn(1);
        StepReport r = service.clearConsentIps(cutoff, false, 1, 2);
        assertEquals(2, r.changed);
        assertEquals(1, r.skipped.get("batch_limit_next_run"));
        verify(consents, times(2)).selectWithdrawnIpCandidateIds(eq(cutoff), anyLong(), eq(1));
    }

    @Test
    void ticketCountOnlyNeverClosesStampsOrClears() {
        Date now = new Date(5_000_000L);
        Date inactive = new Date(2_000_000L);
        when(tickets.countOpenInactive(inactive, null, 20)).thenReturn(4);
        when(tickets.countOpenInactive(inactive, DataRetentionEndDateService.SENSITIVE_TICKET_TYPES, 20)).thenReturn(1);
        when(tickets.countClosedWithoutTime(20)).thenReturn(2);
        when(tickets.countClosedContactCandidates(cutoff, 20)).thenReturn(6);
        StepReport r = service.clearSupportTicketContacts(now, cutoff, inactive, true, 10, 2);
        assertEquals(6, r.candidates);
        assertEquals(4, r.skipped.get("open_inactive_not_closed_by_job"));
        assertEquals(1, r.detail.get("open_inactive_refund_complaint_report"));
        assertEquals(2, r.skipped.get("closed_without_closing_time"));
        verify(tickets, never()).stampRetentionClosedTime(any(), anyInt());
        verify(tickets, never()).clearClosedContact(any(), anyInt());
    }

    @Test
    void ticketRecordsClosingTimesThenClearsExpiredOnes() {
        Date now = new Date(5_000_000L);
        when(tickets.stampRetentionClosedTime(now, 10)).thenReturn(10, 2);
        when(tickets.clearClosedContact(cutoff, 10)).thenReturn(3);
        StepReport r = service.clearSupportTicketContacts(now, cutoff, new Date(2_000_000L), false, 10, 5);
        assertEquals(12, r.detail.get("closing_time_recorded"));
        assertEquals(3, r.changed);
    }

    @Test
    void invalidArgumentsDoNothing() {
        assertEquals(1, service.clearPayoutOpenids(null, false, 10, 1).skipped.get("invalid_arguments"));
        assertEquals(1, service.clearConsentIps(cutoff, false, 0, 1).skipped.get("invalid_arguments"));
        assertEquals(1, service.clearSupportTicketContacts(new Date(), cutoff, null, false, 10, 1)
                .skipped.get("invalid_arguments"));
        verifyNoInteractions(withdraws, consents, tickets);
    }
}
