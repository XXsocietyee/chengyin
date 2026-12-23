package com.chengyinhub.business.task;

import java.lang.reflect.Field;
import java.util.Date;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.ChatRevisionRetentionService;
import com.chengyinhub.business.service.impl.ChatRevisionRetentionService.StepReport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ChatRevisionRetentionTaskTest
{
    private ChatRevisionRetentionService service;
    private AlarmService alarms;
    private ChatRevisionRetentionTask task;

    @BeforeEach
    void setUp()
    {
        service = mock(ChatRevisionRetentionService.class);
        alarms = mock(AlarmService.class);
        when(service.clearText(any(), any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("revision_text"));
        when(service.deleteRows(any(), any(), anyBoolean(), anyInt(), anyInt())).thenReturn(new StepReport("revision_row"));
        task = new ChatRevisionRetentionTask();
        task.service = service;
        task.alarmService = alarms;
    }

    /** 配置键的默认值:每步都关、开了也只计数,期限 90 / 180。 */
    @Test
    void everySwitchDefaultsToOffAndCountOnly() throws Exception
    {
        assertEquals("false", defaultOf("textEnabled"));
        assertEquals("true", defaultOf("textCountOnly"));
        assertEquals("90", defaultOf("textDays"));
        assertEquals("false", defaultOf("rowEnabled"));
        assertEquals("true", defaultOf("rowCountOnly"));
        assertEquals("180", defaultOf("rowDays"));
        assertEquals("false", defaultOf("deletedAccountCountEnabled"));
        assertFalse(task.textEnabled);
        assertTrue(task.textCountOnly);
        assertTrue(task.rowCountOnly);

        task.run();

        verifyNoInteractions(service);
    }

    @Test
    void aRowPeriodBelow180RefusesTheRowStep()
    {
        task.rowEnabled = true;
        task.rowCountOnly = false;
        task.rowDays = 179;
        task.run();
        verify(service, never()).deleteRows(any(), any(), anyBoolean(), anyInt(), anyInt());

        task.rowDays = 180;
        task.run();
        verify(service).deleteRows(any(Date.class), any(Date.class), eq(false), eq(500), eq(200));
    }

    @Test
    void aTextPeriodLongerThanTheRowPeriodRefusesTheTextStep()
    {
        task.textEnabled = true;
        task.textDays = 181;
        task.run();
        verify(service, never()).clearText(any(), any(), anyBoolean(), anyInt(), anyInt());

        task.textDays = 180;
        task.run();
        verify(service).clearText(any(Date.class), any(Date.class), eq(true), eq(500), eq(200));
    }

    @Test
    void theTextCutoffIsTheConfiguredDaysBeforeNow()
    {
        task.textEnabled = true;
        long before = System.currentTimeMillis();
        task.run();
        org.mockito.ArgumentCaptor<Date> cutoff = org.mockito.ArgumentCaptor.forClass(Date.class);
        verify(service).clearText(any(Date.class), cutoff.capture(), eq(true), anyInt(), anyInt());
        long expected = before - 90L * 24 * 60 * 60 * 1000;
        assertTrue(Math.abs(cutoff.getValue().getTime() - expected) < 5_000);
    }

    @Test
    void aFailingStepDoesNotStopTheOthersAndTheRunFails()
    {
        task.textEnabled = true;
        task.rowEnabled = true;
        when(service.clearText(any(), any(), anyBoolean(), anyInt(), anyInt())).thenThrow(new IllegalStateException("boom"));

        assertThrows(IllegalStateException.class, task::run);

        verify(service).deleteRows(any(), any(), anyBoolean(), anyInt(), anyInt());
        verify(alarms).alarmThrottled(eq("job.chat_revision_retention.failed"), anyString(), anyString());
    }

    private static String defaultOf(String field) throws Exception
    {
        Field f = ChatRevisionRetentionTask.class.getDeclaredField(field);
        String expression = f.getAnnotation(Value.class).value();
        return expression.substring(expression.lastIndexOf(':') + 1, expression.length() - 1);
    }
}
