package com.chengyinhub.business.service.push;

import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import com.chengyinhub.business.service.ITeamGroupService;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.task.BeforeStartNotifyTask;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class StartReminderPushSweepTest
{
    AppPushOutboxMapper mapper;
    PushOutboxService outbox;
    StartReminderPushSweep sweep;
    final Date now = new Date(1_766_400_000_000L);
    final Date start = new Date(now.getTime() + 3_600_000);

    @BeforeEach
    void setUp()
    {
        mapper = mock(AppPushOutboxMapper.class);
        outbox = mock(PushOutboxService.class);
        when(outbox.enabled()).thenReturn(true);
        sweep = new StartReminderPushSweep();
        ReflectionTestUtils.setField(sweep, "mapper", mapper);
        ReflectionTestUtils.setField(sweep, "outbox", outbox);
    }

    Map<String, Object> ticket(long id, Long ownerType, Long ownerId)
    {
        Map<String, Object> t = new HashMap<>();
        t.put("ticketId", id);
        t.put("ownerType", ownerType);
        t.put("ownerId", ownerId);
        t.put("ticketName", "早鸟票");
        t.put("startTime", start);
        t.put("meetingPoint", "外滩观景台");
        return t;
    }

    Map<String, Object> signup(long id, long member, String title)
    {
        Map<String, Object> r = new HashMap<>();
        r.put("id", id);
        r.put("memberId", member);
        r.put("activityTitle", title);
        return r;
    }

    @Test
    void switchOffReadsNothing()
    {
        when(outbox.enabled()).thenReturn(false);
        sweep.run(now);
        verifyNoInteractions(mapper);
    }

    @Test
    void everyPaidSignupOfEveryTicketIsQueuedWithItsOwnTitle()
    {
        when(mapper.selectStartReminderTickets(eq(now), eq(new Date(now.getTime() + StartReminderPushSweep.WINDOW_MILLIS)),
                eq(0L), anyInt())).thenReturn(List.of(ticket(5, 2L, 11L), ticket(6, 1L, 40L)));
        when(mapper.selectPaidSignupsPage(eq(5L), eq(0L), anyInt())).thenReturn(List.of(signup(100, 9, "外滩夜行")));
        when(mapper.selectPaidSignupsPage(eq(6L), eq(0L), anyInt())).thenReturn(List.of(signup(101, 10, null)));

        StartReminderPushSweep.Result r = sweep.run(now);

        assertEquals(2, r.tickets());
        assertEquals(2, r.signups());
        verify(outbox).enqueueBeforeStart(5L, 2L, 11L, 9L, "外滩夜行", "早鸟票", start, "外滩观景台");
        verify(outbox).enqueueBeforeStart(6L, 1L, 40L, 10L, null, "早鸟票", start, "外滩观景台");
    }

    @Test
    void ticketsAndSignupsAreReadInBoundedPages()
    {
        List<Map<String, Object>> firstTickets = new ArrayList<>();
        for (long i = 1; i <= StartReminderPushSweep.TICKET_PAGE; i++) firstTickets.add(ticket(i, 2L, 11L));
        when(mapper.selectStartReminderTickets(any(), any(), eq(0L), eq(StartReminderPushSweep.TICKET_PAGE))).thenReturn(firstTickets);
        when(mapper.selectStartReminderTickets(any(), any(), eq((long) StartReminderPushSweep.TICKET_PAGE),
                eq(StartReminderPushSweep.TICKET_PAGE))).thenReturn(List.of(ticket(500, 2L, 11L)));
        List<Map<String, Object>> firstSignups = new ArrayList<>();
        for (long i = 1; i <= StartReminderPushSweep.SIGNUP_PAGE; i++) firstSignups.add(signup(i, 1000 + i, "外滩夜行"));
        when(mapper.selectPaidSignupsPage(eq(500L), eq(0L), anyInt())).thenReturn(firstSignups);
        when(mapper.selectPaidSignupsPage(eq(500L), eq((long) StartReminderPushSweep.SIGNUP_PAGE), anyInt()))
                .thenReturn(List.of(signup(900, 7, "外滩夜行")));
        when(mapper.selectPaidSignupsPage(longThat(id -> id != 500L), anyLong(), anyInt())).thenReturn(List.of());

        StartReminderPushSweep.Result r = sweep.run(now);

        assertEquals(StartReminderPushSweep.TICKET_PAGE + 1, r.tickets());
        assertEquals(StartReminderPushSweep.SIGNUP_PAGE + 1, r.signups());
        verify(mapper).selectStartReminderTickets(any(), any(), eq((long) StartReminderPushSweep.TICKET_PAGE), anyInt());
        verify(outbox).enqueueBeforeStart(eq(500L), any(), any(), eq(7L), any(), any(), any(), any());
    }

    @Test
    void oneBadRowDoesNotStopTheRest()
    {
        when(mapper.selectStartReminderTickets(any(), any(), eq(0L), anyInt()))
                .thenReturn(List.of(ticket(5, 2L, 11L), ticket(6, 2L, 12L), ticket(7, 2L, 13L)));
        when(mapper.selectPaidSignupsPage(eq(5L), eq(0L), anyInt())).thenReturn(List.of(signup(100, 9, "a"), signup(101, 10, "a")));
        when(mapper.selectPaidSignupsPage(eq(6L), eq(0L), anyInt())).thenThrow(new IllegalStateException("bad page"));
        when(mapper.selectPaidSignupsPage(eq(7L), eq(0L), anyInt())).thenReturn(List.of(signup(102, 11, "c")));
        doThrow(new IllegalStateException("bad row")).when(outbox)
                .enqueueBeforeStart(eq(5L), any(), any(), eq(9L), any(), any(), any(), any());

        StartReminderPushSweep.Result r = sweep.run(now);

        assertEquals(2, r.failed());
        verify(outbox).enqueueBeforeStart(eq(5L), any(), any(), eq(10L), any(), any(), any(), any());
        verify(outbox).enqueueBeforeStart(eq(7L), any(), any(), eq(11L), any(), any(), any(), any());
    }

    @Test
    void taskRunsThePushSweepEvenWhenTheWechatBatchFails()
    {
        BeforeStartNotifyTask task = new BeforeStartNotifyTask();
        ITeamGroupService teams = mock(ITeamGroupService.class);
        when(teams.notifyBeforeStartBatch()).thenThrow(new IllegalStateException("wx down"));
        StartReminderPushSweep push = mock(StartReminderPushSweep.class);
        ReflectionTestUtils.setField(task, "teamGroupService", teams);
        ReflectionTestUtils.setField(task, "alarmService", mock(AlarmService.class));
        ReflectionTestUtils.setField(task, "pushSweep", push);
        task.run();
        verify(push).run(any(Date.class));

        when(push.run(any())).thenThrow(new IllegalStateException("push down"));
        assertDoesNotThrow(task::run);
    }
}
