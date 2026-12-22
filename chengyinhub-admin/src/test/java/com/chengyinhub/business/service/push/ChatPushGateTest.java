package com.chengyinhub.business.service.push;

import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

/** 会话级排除:没有 im_dm_request 表时不排除;有表时 PENDING / DECLINED 不推,ACCEPTED 照推;判不清时抛出。 */
class ChatPushGateTest
{
    final AppPushOutboxMapper mapper = mock(AppPushOutboxMapper.class);
    final AtomicLong now = new AtomicLong(1_000_000L);

    ChatPushGate gate()
    {
        ChatPushGate g = new ChatPushGate();
        ReflectionTestUtils.setField(g, "outbox", mapper);
        ReflectionTestUtils.setField(g, "monotonicMillis", (LongSupplier) now::get);
        return g;
    }

    @Test
    void withoutTheRequestTableNothingIsExcludedAndTheTableIsNeverQueried()
    {
        when(mapper.countDmRequestTable()).thenReturn(0);
        ChatPushGate g = gate();
        assertFalse(g.conversationExcluded(55L));
        assertFalse(g.conversationExcluded(56L));
        verify(mapper, times(1)).countDmRequestTable();
        verify(mapper, never()).countDmRequestNotAccepted(anyLong());
        assertFalse(g.conversationExcluded(null));
    }

    @Test
    void pendingOrDeclinedRequestExcludesTheConversation()
    {
        when(mapper.countDmRequestTable()).thenReturn(1);
        when(mapper.countDmRequestNotAccepted(55L)).thenReturn(1);
        when(mapper.countDmRequestNotAccepted(56L)).thenReturn(0);
        ChatPushGate g = gate();
        assertTrue(g.conversationExcluded(55L));
        assertFalse(g.conversationExcluded(56L), "已接受或没有请求的会话照推");
    }

    @Test
    void tableCreatedLaterIsPickedUpWithinAMinute()
    {
        when(mapper.countDmRequestTable()).thenReturn(0, 1);
        when(mapper.countDmRequestNotAccepted(55L)).thenReturn(1);
        ChatPushGate g = gate();
        assertFalse(g.conversationExcluded(55L));
        now.addAndGet(ChatPushGate.ABSENT_RECHECK_MILLIS);
        assertTrue(g.conversationExcluded(55L));
    }

    @Test
    void queryFailureIsThrownNotTreatedAsAllowed()
    {
        when(mapper.countDmRequestTable()).thenReturn(1);
        when(mapper.countDmRequestNotAccepted(55L)).thenThrow(new IllegalStateException("db"));
        ChatPushGate g = gate();
        assertThrows(IllegalStateException.class, () -> g.conversationExcluded(55L));
        assertThrows(IllegalStateException.class, () -> g.conversationExcluded(55L));
        verify(mapper, times(2)).countDmRequestTable();
    }
}
