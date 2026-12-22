package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PushOutboxServiceTest
{
    AppPushOutboxMapper mapper;
    AppDevicePushTokenMapper tokens;
    ISysConfigService config;
    PushOutboxService service;

    @BeforeEach
    void setUp()
    {
        mapper = mock(AppPushOutboxMapper.class);
        tokens = mock(AppDevicePushTokenMapper.class);
        config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(PushOutboxService.FLAG_KEY)).thenReturn("true");
        service = new PushOutboxService();
        ReflectionTestUtils.setField(service, "mapper", mapper);
        ReflectionTestUtils.setField(service, "tokenMapper", tokens);
        ReflectionTestUtils.setField(service, "configService", config);
    }

    @Test
    void switchOffWritesNothing()
    {
        when(config.selectConfigByKey(PushOutboxService.FLAG_KEY)).thenReturn("false");
        service.enqueueRefund(7L, 9L, "12.50");
        service.enqueueSignupSuccess(8L, 9L, "城市漫游");
        verifyNoInteractions(mapper);
    }

    @Test
    void sameEventAlwaysUsesTheSameKey()
    {
        service.enqueueRefund(7L, 9L, "12.50");
        service.enqueueRefund(7L, 9L, "12.50");
        ArgumentCaptor<AppPushOutbox> rows = ArgumentCaptor.forClass(AppPushOutbox.class);
        verify(mapper, times(2)).insertIgnore(rows.capture(), eq(PushOutboxService.ORDER_TTL_SECONDS));
        assertEquals("refund:7", rows.getAllValues().get(0).getEventKey());
        assertEquals("refund:7", rows.getAllValues().get(1).getEventKey(), "唯一键在库里挡住第二次(见 MySQL IT)");
        assertEquals(PushOutboxService.TYPE_ORDER, rows.getValue().getPushType());
        assertEquals(PushOutboxService.ORDER_PAGE, rows.getValue().getPage());
    }

    @Test
    void outboxFailureIsSwallowed()
    {
        when(mapper.insertIgnore(any(), anyLong())).thenThrow(new IllegalStateException("table missing"));
        assertDoesNotThrow(() -> service.enqueueRefund(7L, 9L, "12.50"));
        when(config.selectConfigByKey(any())).thenThrow(new IllegalStateException("redis down"));
        assertDoesNotThrow(() -> service.enqueueRefund(7L, 9L, "12.50"));
    }

    @Test
    void startReminderExpiresAtTheStartAndIsNotWrittenAfterIt()
    {
        Date start = new Date(System.currentTimeMillis() + 3_600_000);
        service.enqueueBeforeStart(3L, 11L, 9L, "城市漫游", start, "外滩观景台");
        ArgumentCaptor<Long> ttl = ArgumentCaptor.forClass(Long.class);
        ArgumentCaptor<AppPushOutbox> row = ArgumentCaptor.forClass(AppPushOutbox.class);
        verify(mapper).insertIgnore(row.capture(), ttl.capture());
        assertTrue(ttl.getValue() > 3590 && ttl.getValue() <= 3600);
        assertEquals("before-start:3:9", row.getValue().getEventKey());
        assertEquals(PushOutboxService.TYPE_EVENT, row.getValue().getPushType());
        assertEquals("城市漫游", row.getValue().getTitle(), "标题 = 活动名");
        assertEquals("", row.getValue().getBody(), "正文发送时才算");
        assertEquals(11L, row.getValue().getActivityId());
        assertEquals(3L, row.getValue().getTicketId());
        assertEquals(start.getTime(), row.getValue().getStartsAtMs());
        assertEquals("外滩观景台", row.getValue().getPlaceName());

        reset(mapper);
        service.enqueueBeforeStart(3L, 11L, 9L, "城市漫游", new Date(System.currentTimeMillis() - 1000), "外滩观景台");
        verifyNoInteractions(mapper);
    }

    @Test
    void waitlistOfferLinksToTheOriginalSignupEntry()
    {
        Date deadline = new Date(System.currentTimeMillis() + 1_800_000);
        service.enqueueWaitlistOffer(5L, 9L, 11L, 12L, "候补名额通知", "你已获得活动候补名额，请在候补截止时间前完成报名。", deadline);
        ArgumentCaptor<AppPushOutbox> row = ArgumentCaptor.forClass(AppPushOutbox.class);
        verify(mapper).insertIgnore(row.capture(), anyLong());
        assertEquals("waitlist-offer:5:" + deadline.getTime() / 1000, row.getValue().getEventKey());
        assertEquals("pages/activity/baoming/baoming?activityId=11&ticketId=12", row.getValue().getPage());
    }

    @Test
    void chatRowsCarryNoMessageTextAndUseTheQuietWindow()
    {
        ImConversationMember a = new ImConversationMember(); a.setMemberId(1L);
        ImConversationMember b = new ImConversationMember(); b.setMemberId(2L);
        service.enqueueChat(ChatPushPlanner.plan(1L, 55L, 77L, false, List.of(a, b), true, id -> false, "小王"));
        ArgumentCaptor<AppPushOutbox> row = ArgumentCaptor.forClass(AppPushOutbox.class);
        verify(mapper).insertChatIfQuiet(row.capture(), eq(PushOutboxService.CHAT_TTL_SECONDS),
                eq(PushOutboxService.CHAT_QUIET_SECONDS));
        assertEquals(2L, row.getValue().getMemberId());
        assertEquals("im:77:2", row.getValue().getEventKey());
        assertEquals("im-55", row.getValue().getCollapseId());
        assertEquals("小王发来一条消息", row.getValue().getBody());
        assertEquals("", row.getValue().getTitle());
    }

    @Test
    void preferencesDefaultOnAndPartialUpdate()
    {
        assertEquals(Map.of("eventReminders", true, "orders", true, "chat", true), service.preferences(9L));
        when(mapper.selectPreference(9L)).thenReturn(Map.of("eventEnabled", 1, "orderEnabled", 1, "chatEnabled", 0));
        Map<String, Object> body = new HashMap<>();
        body.put("chat", false);
        service.updatePreferences(9L, body);
        verify(mapper).upsertPreference(9L, true, true, false);
        assertFalse(service.allows(9L, PushOutboxService.TYPE_CHAT));
        assertTrue(service.allows(9L, PushOutboxService.TYPE_EVENT));
    }

    @Test
    void preferencesRejectUnknownKeysAndNonBooleans()
    {
        for (Map<String, Object> bad : List.<Map<String, Object>>of(Map.of(), Map.of("memberId", 2L),
                Map.of("chat", "false"), Map.of("chat", true, "sms", true)))
        {
            DevicePushTokenService.Rejected r = assertThrows(DevicePushTokenService.Rejected.class,
                    () -> service.updatePreferences(9L, bad));
            assertEquals("INVALID_BODY", r.getReasonCode());
        }
        verify(mapper, never()).upsertPreference(anyLong(), anyBoolean(), anyBoolean(), anyBoolean());
    }

    @Test
    void accountDeletionErasesTokensRowsAndSwitches()
    {
        service.eraseMember(9L);
        verify(tokens).deleteByMember(9L);
        verify(mapper).deleteByMember(9L);
        verify(mapper).deletePreference(9L);
    }
}
