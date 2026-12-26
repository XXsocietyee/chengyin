package com.chengyinhub.business.service.impl;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.test.util.ReflectionTestUtils;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImSendClearance;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper.ConversationSummary;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IClubParticipationGuard;
import com.chengyinhub.business.service.IImSendPolicyService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentCallbackInboxService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.support.CanonicalDigest;
import com.chengyinhub.common.exception.ServiceException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * ImServiceImpl 与 12-19 发送权限闸的接线：闸在拉黑之后、重试回读之后、内容审核与落库之前；
 * 被闸拒绝零副作用；消息请求在落库后登记；会话列表/消息页带出请求投影与撤回摘要。
 */
class ImServiceSendPolicyWiringTest {
    private ImConversationMapper conversationMapper;
    private ImConversationMemberMapper memberMapper;
    private ImMessageMapper messageMapper;
    private ImBlockMapper blockMapper;
    private IWxContentSecurityService safety;
    private IImSendPolicyService policy;
    private ImServiceImpl service;

    @BeforeEach
    void setUp() {
        conversationMapper = mock(ImConversationMapper.class);
        memberMapper = mock(ImConversationMemberMapper.class);
        messageMapper = mock(ImMessageMapper.class);
        blockMapper = mock(ImBlockMapper.class);
        safety = mock(IWxContentSecurityService.class);
        policy = mock(IImSendPolicyService.class);
        service = new ImServiceImpl();
        ReflectionTestUtils.setField(service, "conversationMapper", conversationMapper);
        ReflectionTestUtils.setField(service, "memberMapper", memberMapper);
        ReflectionTestUtils.setField(service, "messageMapper", messageMapper);
        ReflectionTestUtils.setField(service, "blockMapper", blockMapper);
        ReflectionTestUtils.setField(service, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(service, "wxContentSecurityService", safety);
        ReflectionTestUtils.setField(service, "wxContentCallbackInboxService", mock(IWxContentCallbackInboxService.class));
        ReflectionTestUtils.setField(service, "cmsTopicMapper", mock(CmsTopicMapper.class));
        ReflectionTestUtils.setField(service, "clubMapper", mock(ClubMapper.class));
        ReflectionTestUtils.setField(service, "clubMemberMapper", mock(ClubMemberMapper.class));
        ReflectionTestUtils.setField(service, "playTeamMapper", mock(PlayTeamMapper.class));
        ReflectionTestUtils.setField(service, "clubParticipationGuard", mock(IClubParticipationGuard.class));
        ReflectionTestUtils.setField(service, "auditTaskService", mock(IAuditTaskService.class));
        ReflectionTestUtils.setField(service, "sendPolicy", policy);

        ImConversation single = single();
        when(conversationMapper.selectImConversationById(100L)).thenReturn(single);
        when(conversationMapper.selectImConversationByIdForUpdate(100L)).thenReturn(single);
        when(memberMapper.selectByConvAndMember(100L, 1L)).thenReturn(member(1L));
        when(memberMapper.selectByConvAndMemberForUpdate(100L, 1L)).thenReturn(member(1L));
        when(memberMapper.selectByConversation(100L)).thenReturn(Arrays.asList(member(1L), member(2L)));
    }

    @Test
    void policyRunsBeforeContentSafetyAndRequestIsRegisteredAfterInsert() {
        when(policy.checkSend(any(), eq(1L), eq(2L), eq(ImMessage.MSG_TEXT), eq("你好")))
                .thenReturn(ImSendClearance.MESSAGE_REQUEST);

        ImMessage sent = service.send(1L, 100L, null, ImMessage.MSG_TEXT, "你好", null);

        InOrder order = inOrder(policy, safety, messageMapper);
        order.verify(policy).checkSend(any(), eq(1L), eq(2L), eq(ImMessage.MSG_TEXT), eq("你好"));
        order.verify(safety).checkText(eq("你好"), any());
        order.verify(messageMapper).insertImMessage(any());
        order.verify(policy).afterSend(eq(ImSendClearance.MESSAGE_REQUEST), any(ImMessage.class));
        assertEquals(Long.valueOf(2L), sent.getReceiverId());
    }

    @Test
    void policyRejectionHasNoSideEffects() {
        when(policy.checkSend(any(), anyLong(), anyLong(), anyInt(), any()))
                .thenThrow(new ServiceException("对方接受你的消息请求后才能继续发送", 409)
                        .setDetailMessage(IImSendPolicyService.ERR_REQUEST_NOT_ACCEPTED));

        assertThrows(ServiceException.class, () -> service.send(1L, 100L, null, ImMessage.MSG_TEXT, "在吗", null));

        verify(safety, never()).checkText(anyString(), any());
        verify(messageMapper, never()).insertImMessage(any());
        verify(memberMapper, never()).addUnread(anyLong(), anyLong(), anyInt());
        verify(conversationMapper, never()).updateLastMessage(anyLong(), anyInt(), any(), any());
        verify(policy, never()).afterSend(any(), any());
    }

    @Test
    void blockAlwaysWinsBeforeThePolicyIsConsulted() {
        when(blockMapper.existsBetween(1L, 2L)).thenReturn(1);
        assertThrows(ServiceException.class, () -> service.send(1L, 100L, null, ImMessage.MSG_TEXT, "hi", null));
        assertThrows(ServiceException.class, () -> service.startSingle(1L, 2L));
        verify(policy, never()).checkSend(any(), anyLong(), anyLong(), anyInt(), any());
        verify(policy, never()).checkStartSingle(anyLong(), anyLong());
    }

    @Test
    void responseLossRetryOfARequestReturnsTheOriginalWithoutReEvaluatingThePolicy() {
        String key = "send_0123456789012345";
        ImMessage original = new ImMessage();
        original.setId(61L);
        original.setStatus(ImMessage.STATUS_NORMAL);
        original.setRequestHash(CanonicalDigest.sha256Hex(
                com.alibaba.fastjson2.JSON.toJSONString(Arrays.asList(1, "你好", null))));
        when(messageMapper.selectByClientMessageIdForUpdate(100L, 1L, key)).thenReturn(original);

        assertEquals(Long.valueOf(61L), service.send(1L, 100L, null, ImMessage.MSG_TEXT, "你好", null, key).getId());
        verify(policy, never()).checkSend(any(), anyLong(), anyLong(), anyInt(), any());
    }

    @Test
    void startSingleConsultsTheMinorGateBeforeCreatingAConversation() {
        org.mockito.Mockito.doThrow(new ServiceException("对方只接收同俱乐部成员的消息", 403))
                .when(policy).checkStartSingle(1L, 2L);
        assertThrows(ServiceException.class, () -> service.startSingle(1L, 2L));
        verify(conversationMapper, never()).insertImConversation(any());
        verify(memberMapper, never()).insertImConversationMember(any());
    }

    @Test
    void conversationListCarriesRequestProjectionAndRecalledSummary() {
        ImConversation c = single();
        ImMessage recalled = new ImMessage();
        recalled.setId(9L); recalled.setMsgType(ImMessage.MSG_TEXT); recalled.setStatus(ImMessage.STATUS_RECALLED);
        recalled.setContent("");
        ConversationSummary row = new ConversationSummary();
        row.setConversationId(100L); row.setMemberId(1L); row.setConversation(c); row.setLatest(recalled);
        row.setCounterpartyId(2L);
        when(memberMapper.selectMyConversationSummaries(1L)).thenReturn(Collections.singletonList(row));
        Map<String, Object> projection = new HashMap<>();
        projection.put("status", "PENDING");
        Map<Long, Map<String, Object>> byConversation = new HashMap<>();
        byConversation.put(100L, projection);
        when(policy.describeConversations(1L, Collections.singletonList(100L))).thenReturn(byConversation);

        List<Map<String, Object>> rows = service.listConversations(1L);

        assertEquals(ImServiceImpl.RECALLED_SUMMARY, rows.get(0).get("lastMsgText"));
        assertSame(projection, rows.get(0).get("dmRequest"));
    }

    @Test
    void singleChatMessagePageCarriesRequestProjection() {
        Map<String, Object> projection = new HashMap<>();
        when(policy.describeConversation(1L, 100L)).thenReturn(projection);
        when(messageMapper.selectVisiblePage(eq(100L), eq(1L), any(), anyInt())).thenReturn(new java.util.ArrayList<>());

        assertSame(projection, service.listMessages(1L, 100L, 0L, 20).get("dmRequest"));

        verify(policy).describeConversation(1L, 100L);
    }

    private static ImConversation single() {
        ImConversation c = new ImConversation();
        c.setId(100L); c.setType(ImConversation.TYPE_SINGLE); c.setBizKey("1_2"); c.setStatus(0);
        return c;
    }

    private static ImConversationMember member(long memberId) {
        ImConversationMember m = new ImConversationMember();
        m.setConversationId(100L);
        m.setMemberId(memberId);
        m.setDeleted(0);
        return m;
    }
}
