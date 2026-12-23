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
        assertFalse(task.paymentEnabled);
        assertFalse(task.consentEnabled);
        assertFalse(task.ticketEnabled);
        assertTrue(task.paymentCountOnly);
        assertTrue(task.consentCountOnly);
        assertTrue(task.ticketCountOnly);
        assertEquals(1096, task.paymentDays);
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
        when(service.clearPaymentOpenids(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("payment_openid"));
        when(service.clearConsentIps(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("consent_ip"));
        when(service.clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("support_ticket"));
        DataRetentionEndDateTask task = task(service, null);
        task.paymentEnabled = true;
        task.consentEnabled = true;
        task.ticketEnabled = true;
        task.run();
        verify(service).clearPaymentOpenids(any(), eq(true), eq(500), eq(200));
        verify(service).clearConsentIps(any(), eq(true), eq(500), eq(200));
        verify(service).clearSupportTicketContacts(any(), any(), any(), eq(true), eq(500), eq(200));
    }

    @Test
    void cutoffsFollowTheConfiguredPeriods() {
        DataRetentionEndDateService service = mock(DataRetentionEndDateService.class);
        when(service.clearPaymentOpenids(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("payment_openid"));
        when(service.clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("support_ticket"));
        DataRetentionEndDateTask task = task(service, null);
        task.paymentEnabled = true;
        task.paymentDays = 1200;
        task.ticketEnabled = true;
        long before = System.currentTimeMillis();
        task.run();
        long after = System.currentTimeMillis();
        ArgumentCaptor<Date> payment = ArgumentCaptor.forClass(Date.class);
        verify(service).clearPaymentOpenids(payment.capture(), anyBoolean(), anyInt(), anyInt());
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
        task.paymentEnabled = true;
        task.paymentCountOnly = false;
        task.paymentDays = 1095;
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
        when(service.clearPaymentOpenids(any(), anyBoolean(), anyInt(), anyInt())).thenThrow(failure);
        when(service.clearConsentIps(any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("consent_ip"));
        when(service.clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new StepReport("support_ticket"));
        DataRetentionEndDateTask task = task(service, alarm);
        task.paymentEnabled = true;
        task.consentEnabled = true;
        task.ticketEnabled = true;
        IllegalStateException thrown = assertThrows(IllegalStateException.class, task::run);
        assertSame(failure, thrown.getCause());
        assertTrue(thrown.getMessage().contains("payment_openid"));
        verify(service).clearConsentIps(any(), anyBoolean(), anyInt(), anyInt());
        verify(service).clearSupportTicketContacts(any(), any(), any(), anyBoolean(), anyInt(), anyInt());
        verify(alarm).alarmThrottled(eq("job.data_retention_end_date.failed"), anyString(), contains("payment_openid"));
    }

    private static void assertBetween(long low, long high, Date actual) {
        assertTrue(actual.getTime() >= low && actual.getTime() <= high, "cutoff out of range: " + actual);
    }
}
