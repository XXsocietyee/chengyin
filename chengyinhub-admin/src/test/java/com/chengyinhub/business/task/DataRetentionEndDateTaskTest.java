package com.chengyinhub.business.task;

import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.DataRetentionEndDateService;
import com.chengyinhub.business.service.impl.DataRetentionEndDateService.StepReport;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class DataRetentionEndDateTaskTest {

    private static final long DAY = 24L * 60 * 60 * 1000;

    private static DataRetentionEndDateTask task(DataRetentionEndDateService service, AlarmService alarm) {
        DataRetentionEndDateTask task = new DataRetentionEndDateTask();
        task.service = service;
        task.alarmService = alarm;
        return task;
    }

    @Test
    void defaultsAreOffAndCountOnlyWithThreeYearAndHalfYearPeriods() {
        DataRetentionEndDateTask task = new DataRetentionEndDateTask();
        assertFalse(task.playerPaymentEnabled);
        assertFalse(task.payoutEnabled);
        assertFalse(task.consentEnabled);
        assertFalse(task.ticketEnabled);
        assertTrue(task.playerPaymentCountOnly);
        assertTrue(task.payoutCountOnly);
        assertTrue(task.consentCountOnly);
        assertTrue(task.ticketCountOnly);
        assertEquals(1096, task.playerPaymentDays);
        assertEquals(1096, task.payoutDays);
        assertEquals(1096, task.consentDays);
        assertEquals(180, task.ticketDays);
        assertEquals(90, task.ticketInactiveDays);
    }

    @Test
    void everythingOffNeverCallsTheService() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        AlarmService alarm = mock(AlarmService.class);
        task(service, alarm).run();
        verifyNoInteractions(service, alarm);
    }

    @Test
    void enablingAStepKeepsCountOnlyUntilThatIsSwitchedOffToo() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        when(service.clearPlayerPaymentOpenids(any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("player_payment_openid"));
        when(service.clearPayoutOpenids(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("payout_openid"));
        when(service.clearConsentIps(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("consent_ip"));
        when(service.clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("support_ticket"));
        DataRetentionEndDateTask task = task(service, null);
        task.playerPaymentEnabled = true;
        task.payoutEnabled = true;
        task.consentEnabled = true;
        task.ticketEnabled = true;
        task.run();
        verify(service).clearPlayerPaymentOpenids(any(), eq(true), eq(500), eq(200));
        verify(service).clearPayoutOpenids(any(), eq(true), eq(500), eq(200));
        verify(service).clearConsentIps(any(), eq(true), eq(500), eq(200));
        verify(service).clearSupportTicketContacts(any(), any(), any(), eq(true), eq(500), eq(200));
    }

    @Test
    void playerPaymentStepOnNeverRunsThePayoutStep() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        when(service.clearPlayerPaymentOpenids(any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("player_payment_openid"));
        DataRetentionEndDateTask task = task(service, null);
        task.playerPaymentEnabled = true;
        task.playerPaymentCountOnly = false;
        task.run();
        verify(service).clearPlayerPaymentOpenids(any(), eq(false), anyInt(), anyInt());
        verify(service, never()).clearPayoutOpenids(any(), anyBoolean(), anyInt(), anyInt());
    }

    @Test
    void payoutStepOnNeverRunsThePlayerPaymentStep() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        when(service.clearPayoutOpenids(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("payout_openid"));
        DataRetentionEndDateTask task = task(service, null);
        task.payoutEnabled = true;
        task.payoutCountOnly = false;
        task.run();
        verify(service).clearPayoutOpenids(any(), eq(false), anyInt(), anyInt());
        verify(service, never()).clearPlayerPaymentOpenids(any(), anyBoolean(), anyInt(), anyInt());
    }

    @Test
    void cutoffsFollowTheConfiguredPeriods() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        when(service.clearPayoutOpenids(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("payout_openid"));
        when(service.clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("support_ticket"));
        DataRetentionEndDateTask task = task(service, null);
        task.payoutEnabled = true;
        task.payoutDays = 1200;
        task.ticketEnabled = true;
        long before = System.currentTimeMillis();
        task.run();
        long after = System.currentTimeMillis();
        ArgumentCaptor<Date> payment = ArgumentCaptor.forClass(Date.class);
        verify(service).clearPayoutOpenids(payment.capture(), anyBoolean(), anyInt(), anyInt());
        assertBetween(before - 1200 * DAY, after - 1200 * DAY, payment.getValue());
        ArgumentCaptor<Date> closed = ArgumentCaptor.forClass(Date.class);
        ArgumentCaptor<Date> inactive = ArgumentCaptor.forClass(Date.class);
        verify(service).clearSupportTicketContacts(any(), closed.capture(), inactive.capture(), anyBoolean(), anyInt(), anyInt());
        assertBetween(before - 180 * DAY, after - 180 * DAY, closed.getValue());
        assertBetween(before - 90 * DAY, after - 90 * DAY, inactive.getValue());
    }

    @Test
    void periodsBelowTheMinimumAreRefusedNotRaised() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        DataRetentionEndDateTask task = task(service, null);
        task.payoutEnabled = true;
        task.payoutCountOnly = false;
        task.payoutDays = 1095;
        task.playerPaymentEnabled = true;
        task.playerPaymentCountOnly = false;
        task.playerPaymentDays = 1000;
        task.consentEnabled = true;
        task.consentCountOnly = false;
        task.consentDays = 365;
        task.ticketEnabled = true;
        task.ticketCountOnly = false;
        task.ticketDays = 179;
        task.run();
        task.ticketDays = 180;
        task.ticketInactiveDays = 89;
        task.run();
        verifyNoInteractions(service);
    }

    @Test
    void oneFailingStepDoesNotStopTheOthersAndTheRunFailsWithAnAlarm() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        AlarmService alarm = mock(AlarmService.class);
        IllegalStateException failure = new IllegalStateException("db down");
        when(service.clearPayoutOpenids(any(), anyBoolean(), anyInt(), anyInt())).thenThrow(failure);
        when(service.clearConsentIps(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("consent_ip"));
        when(service.clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("support_ticket"));
        DataRetentionEndDateTask task = task(service, alarm);
        task.payoutEnabled = true;
        task.consentEnabled = true;
        task.ticketEnabled = true;
        IllegalStateException thrown = assertThrows(IllegalStateException.class, task::run);
        assertSame(failure, thrown.getCause());
        assertTrue(thrown.getMessage().contains("payout_openid"));
        verify(service).clearConsentIps(any(), anyBoolean(), anyInt(), anyInt());
        verify(service).clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt());
        verify(alarm).alarmThrottled(eq("job.data_retention_end_date.failed"), anyString(), contains("payout_openid"));
    }

    private static void assertBetween(long low, long high, Date actual) {
        assertTrue(actual.getTime() >= low && actual.getTime() <= high, "cutoff out of range: " + actual);
    }
}
