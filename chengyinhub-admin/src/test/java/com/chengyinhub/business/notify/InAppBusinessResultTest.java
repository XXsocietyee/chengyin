package com.chengyinhub.business.notify;

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.service.IImService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class InAppBusinessResultTest {
    @Test
    void officialResultActuallyPersistsInTheSpecifiedSystemConversation() {
        IImService im = mock(IImService.class);
        InAppNotifyChannel channel = new InAppNotifyChannel();
        ReflectionTestUtils.setField(channel, "imService", im);
        com.chengyinhub.business.service.impl.AlarmService alarm = mock(com.chengyinhub.business.service.impl.AlarmService.class);
        ReflectionTestUtils.setField(channel, "alarmService", alarm);
        when(im.sendSystem(101L, ImMessage.MSG_TEXT, "审批结果\n本期名额已满", null)).thenReturn(201L);
        NotifyMessage notice = NotifyMessage.of(NotifyEvent.OFFICIAL_BROADCAST, 101L)
                .with("title", "审批结果").with("sub", "本期名额已满");
        assertTrue(channel.send(notice));
        verify(im).sendSystem(101L, ImMessage.MSG_TEXT, "审批结果\n本期名额已满", null);
        verifyNoInteractions(alarm);
        when(im.sendSystem(101L, ImMessage.MSG_TEXT, "审批结果\n本期名额已满", null)).thenReturn(null);
        assertFalse(channel.send(notice));
        verify(alarm).alarm(eq("业务结果站内信未送达"), eq("event=OFFICIAL_BROADCAST memberId=101 type=NO_MESSAGE_ID"));
        when(im.sendSystem(101L, ImMessage.MSG_TEXT, "审批结果\n本期名额已满", null)).thenReturn(0L);
        assertFalse(channel.send(notice));
        when(im.sendSystem(101L, ImMessage.MSG_TEXT, "审批结果\n本期名额已满", null))
                .thenThrow(new IllegalStateException("must not leak message content"));
        assertFalse(channel.send(notice));
        verify(alarm).alarm(eq("业务结果站内信未送达"), eq("event=OFFICIAL_BROADCAST memberId=101 type=IllegalStateException"));
    }
    // 1226 #3:队伍卡补 title / sub(队伍名) / teamId,原 cardType、teamTitle、statusText、content 不变。
    @Test
    void teamStatusCardCarriesTitleTeamNameAndTeamIdBesideTheOldKeys() throws Exception {
        IImService im = mock(IImService.class);
        InAppNotifyChannel channel = new InAppNotifyChannel();
        ReflectionTestUtils.setField(channel, "imService", im);
        when(im.sendSystem(eq(101L), eq(ImMessage.MSG_CARD), eq("入队申请已通过"), anyString())).thenReturn(301L);
        assertTrue(channel.send(NotifyMessage.of(NotifyEvent.TEAM_STATUS, 101L)
                .with("teamId", "31").with("teamTitle", "周末夜跑队").with("statusText", "入队申请已通过")));
        org.mockito.ArgumentCaptor<String> extra = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(im).sendSystem(eq(101L), eq(ImMessage.MSG_CARD), eq("入队申请已通过"), extra.capture());
        com.fasterxml.jackson.databind.JsonNode card = new com.fasterxml.jackson.databind.ObjectMapper().readTree(extra.getValue());
        assertEquals("teamStatus", card.path("cardType").asText());
        assertEquals("周末夜跑队", card.path("teamTitle").asText());
        assertEquals("入队申请已通过", card.path("statusText").asText());
        assertEquals("入队申请已通过", card.path("title").asText());
        assertEquals("周末夜跑队", card.path("sub").asText());
        assertEquals(31L, card.path("teamId").asLong());
        assertTrue(card.path("teamId").isIntegralNumber());
    }

    @Test
    void removedOrDisbandedTeamCardHasWordsButNoTeamId() throws Exception {
        IImService im = mock(IImService.class);
        InAppNotifyChannel channel = new InAppNotifyChannel();
        ReflectionTestUtils.setField(channel, "imService", im);
        when(im.sendSystem(eq(101L), eq(ImMessage.MSG_CARD), eq("队伍已解散"), anyString())).thenReturn(302L);
        assertTrue(channel.send(NotifyMessage.of(NotifyEvent.TEAM_STATUS, 101L)
                .with("teamTitle", "周末夜跑队").with("statusText", "队伍已解散")));
        org.mockito.ArgumentCaptor<String> extra = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(im).sendSystem(eq(101L), eq(ImMessage.MSG_CARD), eq("队伍已解散"), extra.capture());
        com.fasterxml.jackson.databind.JsonNode card = new com.fasterxml.jackson.databind.ObjectMapper().readTree(extra.getValue());
        assertEquals("队伍已解散", card.path("title").asText());
        assertEquals("周末夜跑队", card.path("sub").asText());
        assertFalse(card.has("teamId"));
        assertEquals("teamStatus", card.path("cardType").asText());
    }
}
