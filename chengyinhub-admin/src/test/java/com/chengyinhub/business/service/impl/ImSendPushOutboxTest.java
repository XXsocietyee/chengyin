package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.*;
import com.chengyinhub.business.service.push.ChatPushPlanner;
import com.chengyinhub.business.service.push.PushOutboxService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** ImServiceImpl.send → 发件箱:喂给 ChatPushPlanner 的数据对、正文不外泄、推送失败不影响发送。 */
class ImSendPushOutboxTest
{
    static final String TEXT = "今晚八点外滩见，带上身份证";

    ImConversationMemberMapper memberMapper;
    ImMessageMapper messageMapper;
    ImBlockMapper blockMapper;
    ImConversationMapper conversationMapper;
    IUmsMemberService members;
    IWxContentSecurityService contentSecurity;
    IWxContentCallbackInboxService inbox;
    PushOutboxService push;
    ImServiceImpl service;

    static ImConversationMember part(long id, int muted, int deleted)
    {
        ImConversationMember m = new ImConversationMember();
        m.setConversationId(100L);
        m.setMemberId(id);
        m.setMuted(muted);
        m.setDeleted(deleted);
        return m;
    }

    @BeforeEach
    void setUp()
    {
        conversationMapper = mock(ImConversationMapper.class);
        memberMapper = mock(ImConversationMemberMapper.class);
        messageMapper = mock(ImMessageMapper.class);
        blockMapper = mock(ImBlockMapper.class);
        members = mock(IUmsMemberService.class);
        contentSecurity = mock(IWxContentSecurityService.class);
        inbox = mock(IWxContentCallbackInboxService.class);
        push = mock(PushOutboxService.class);
        when(push.enabled()).thenReturn(true);
        service = new ImServiceImpl();
        ReflectionTestUtils.setField(service, "conversationMapper", conversationMapper);
        ReflectionTestUtils.setField(service, "memberMapper", memberMapper);
        ReflectionTestUtils.setField(service, "messageMapper", messageMapper);
        ReflectionTestUtils.setField(service, "blockMapper", blockMapper);
        ReflectionTestUtils.setField(service, "umsMemberService", members);
        ReflectionTestUtils.setField(service, "wxContentSecurityService", contentSecurity);
        ReflectionTestUtils.setField(service, "wxContentCallbackInboxService", inbox);
        ReflectionTestUtils.setField(service, "cmsTopicMapper", mock(CmsTopicMapper.class));
        ReflectionTestUtils.setField(service, "clubMapper", mock(ClubMapper.class));
        ReflectionTestUtils.setField(service, "clubMemberMapper", mock(ClubMemberMapper.class));
        ReflectionTestUtils.setField(service, "playTeamMapper", mock(PlayTeamMapper.class));
        ReflectionTestUtils.setField(service, "clubParticipationGuard", mock(IClubParticipationGuard.class));
        ReflectionTestUtils.setField(service, "auditTaskService", mock(IAuditTaskService.class));
        ReflectionTestUtils.setField(service, "pushOutbox", push);

        ImConversation single = new ImConversation();
        single.setId(100L);
        single.setType(ImConversation.TYPE_SINGLE);
        single.setStatus(0);
        when(conversationMapper.selectImConversationById(100L)).thenReturn(single);
        when(conversationMapper.selectImConversationByIdForUpdate(100L)).thenReturn(single);
        when(memberMapper.selectByConvAndMember(100L, 1L)).thenReturn(part(1, 0, 0));
        when(memberMapper.selectByConvAndMemberForUpdate(100L, 1L)).thenReturn(part(1, 0, 0));
        when(messageMapper.insertImMessage(any())).thenAnswer(call -> {
            call.getArgument(0, ImMessage.class).setId(77L);
            return 1;
        });
        UmsMember sender = new UmsMember();
        sender.setNickname("小王");
        when(members.selectUmsMemberById(1L)).thenReturn(sender);
    }

    @Test
    void visibleTextMessageQueuesNameOnlyPushForTheOtherSide()
    {
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(part(1, 0, 0), part(2, 0, 0)));

        service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null);

        ArgumentCaptor<ChatPushPlanner.Plan> plan = ArgumentCaptor.forClass(ChatPushPlanner.Plan.class);
        verify(push).enqueueChat(plan.capture());
        assertEquals(java.util.List.of(2L), plan.getValue().recipients());
        assertEquals("小王发来一条消息", plan.getValue().lockScreenText());
        assertEquals(77L, plan.getValue().messageId());
        assertFalse(plan.getValue().toString().contains(TEXT), "消息正文不进发件箱");
    }

    @Test
    void mutedOrDeletedReceiverGetsNothing()
    {
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(part(1, 0, 0), part(2, 1, 0)));
        service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null);
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(part(1, 0, 0), part(2, 0, 1)));
        service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null);
        ArgumentCaptor<ChatPushPlanner.Plan> plan = ArgumentCaptor.forClass(ChatPushPlanner.Plan.class);
        verify(push, times(2)).enqueueChat(plan.capture());
        assertTrue(plan.getAllValues().stream().allMatch(p -> p.recipients().isEmpty()));
    }

    @Test
    void imageAwaitingContentCheckIsNotPushed()
    {
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(part(1, 0, 0), part(2, 0, 0)));
        when(contentSecurity.checkMediaAsync(anyString(), any())).thenReturn("trace-1");
        when(inbox.register(eq("trace-1"), eq(IWxContentSecurityService.BIZ_TYPE_IM_MESSAGE), eq(77L), anyString()))
                .thenReturn(true);

        service.send(1L, 100L, null, ImMessage.MSG_IMAGE, "https://o/p.jpg", null);

        verify(push, never()).enqueueChat(any());
    }

    @Test
    void pushFailureNeverBreaksSending()
    {
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(part(1, 0, 0), part(2, 0, 0)));
        doThrow(new IllegalStateException("outbox down")).when(push).enqueueChat(any());
        ImMessage sent = assertDoesNotThrow(() -> service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null));
        assertEquals(77L, sent.getId());
        when(push.enabled()).thenThrow(new IllegalStateException("config down"));
        assertDoesNotThrow(() -> service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null));
    }

    @Test
    void switchOffSkipsAllPushWork()
    {
        when(push.enabled()).thenReturn(false);
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(part(1, 0, 0), part(2, 0, 0)));
        service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null);
        verify(push, never()).enqueueChat(any());
    }

    @Test
    void conversationExcludedByTheChatPushGateQueuesNobody()
    {
        com.chengyinhub.business.service.push.ChatPushGate gate = mock(com.chengyinhub.business.service.push.ChatPushGate.class);
        when(gate.conversationExcluded(100L)).thenReturn(true);
        ReflectionTestUtils.setField(service, "chatPushGate", gate);
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(part(1, 0, 0), part(2, 0, 0)));

        service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null);

        ArgumentCaptor<ChatPushPlanner.Plan> plan = ArgumentCaptor.forClass(ChatPushPlanner.Plan.class);
        verify(push).enqueueChat(plan.capture());
        assertTrue(plan.getValue().recipients().isEmpty(), "私信请求未接受的会话不推");

        // 判不清(查询失败)也不推,发送照常成功。
        when(gate.conversationExcluded(100L)).thenThrow(new IllegalStateException("db"));
        assertDoesNotThrow(() -> service.send(1L, 100L, null, ImMessage.MSG_TEXT, TEXT, null));
        verify(push, times(1)).enqueueChat(any());
    }
}
