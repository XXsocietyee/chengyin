package com.chengyinhub.business.service.impl;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImDmRequest;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImSendClearance;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImDmRequestMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.service.IImSendPolicyService;
import com.chengyinhub.business.service.IMinorProtectionService;
import com.chengyinhub.business.service.minor.AgeBand;
import com.chengyinhub.business.service.support.ImGroupAdminPolicy;
import com.chengyinhub.common.exception.ServiceException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 业主 12-19 决定 #46 私信规则 + #47 慢速模式的逐条规则测试。每条都断言拒绝码与「零副作用」。
 * 约定：会员 1 发给会员 2，单聊会话 100；群会话 200。
 */
class ImSendPolicyServiceImplTest {
    private static final long SENDER = 1L, RECEIVER = 2L, CONV = 100L, GROUP = 200L;

    private ImDmRequestMapper requests;
    private ImGroupExtrasMapper extras;
    private ImMessageMapper messages;
    private ImConversationMapper conversations;
    private ImConversationMemberMapper members;
    private ImBlockMapper blocks;
    private IMinorProtectionService minors;
    private ImGroupAdminPolicy admins;
    private ImMessageRequestFeatureGate gate;
    private ImGroupExtrasFeatureGate groupGate;
    private ImSendPolicyServiceImpl policy;

    @BeforeEach
    void setUp() {
        requests = mock(ImDmRequestMapper.class);
        extras = mock(ImGroupExtrasMapper.class);
        messages = mock(ImMessageMapper.class);
        conversations = mock(ImConversationMapper.class);
        members = mock(ImConversationMemberMapper.class);
        blocks = mock(ImBlockMapper.class);
        minors = mock(IMinorProtectionService.class);
        admins = mock(ImGroupAdminPolicy.class);
        when(minors.ageBand(anyLong())).thenReturn(AgeBand.ADULT);
        policy = new ImSendPolicyServiceImpl();
        ReflectionTestUtils.setField(policy, "requestMapper", requests);
        ReflectionTestUtils.setField(policy, "extrasMapper", extras);
        ReflectionTestUtils.setField(policy, "messageMapper", messages);
        ReflectionTestUtils.setField(policy, "conversationMapper", conversations);
        ReflectionTestUtils.setField(policy, "memberMapper", members);
        ReflectionTestUtils.setField(policy, "blockMapper", blocks);
        ReflectionTestUtils.setField(policy, "minorProtectionService", minors);
        ReflectionTestUtils.setField(policy, "groupAdminPolicy", admins);
        // 本类其余用例验证「开关打开」时的规则；开关关闭的行为在下面「开关」一节单独验证。
        gate = mock(ImMessageRequestFeatureGate.class);
        when(gate.isEnabled()).thenReturn(true);
        ReflectionTestUtils.setField(policy, "messageRequestGate", gate);
        // 群聊扩展开关(feature.flag.imGroupExtras)同样默认开着跑本类用例;关着的行为在「群聊扩展开关」一节验证。
        groupGate = mock(ImGroupExtrasFeatureGate.class);
        when(groupGate.isEnabled()).thenReturn(true);
        ReflectionTestUtils.setField(policy, "groupExtrasGate", groupGate);
    }

    // ===== 开关（feature.flag.imMessageRequests，默认关）=====

    @Test
    void switchOffStrangersSendAnythingLikeMasterAndNoRequestIsWritten() {
        when(gate.isEnabled()).thenReturn(false);
        assertEquals(ImSendClearance.FREE, sendText("你好"));
        assertEquals(ImSendClearance.FREE, policy.checkSend(single(), SENDER, RECEIVER, ImMessage.MSG_IMAGE, "https://cdn/x.jpg"));
        assertEquals(ImSendClearance.FREE, sendText("看这个 https://example.com"));
        policy.afterSend(ImSendClearance.FREE, sent());
        verify(requests, never()).insertRequest(any());
        verify(requests, never()).selectByConversationForUpdate(anyLong());
        verify(requests, never()).countRecentByRequester(anyLong(), anyInt());
    }

    @Test
    void switchOffMinorsReceiveLikeOnMaster() {
        when(gate.isEnabled()).thenReturn(false);
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.AGE_8_15);
        assertEquals(ImSendClearance.FREE, sendText("hi"));
        policy.checkStartSingle(SENDER, RECEIVER);
        assertFalse(policy.appearsBlocked(SENDER, RECEIVER));
        assertEquals("FREE", policy.permission(SENDER, RECEIVER).get("mode"));
        verify(minors, never()).ageBand(anyLong());
    }

    @Test
    void switchOffAnExistingPendingRequestStopsNobody() {
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_PENDING));
        when(requests.selectByConversation(CONV)).thenReturn(request(ImDmRequest.STATUS_PENDING));
        when(conversations.selectByTypeAndBizKey(ImConversation.TYPE_SINGLE, "1_2")).thenReturn(single());
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_ACCEPTED, 409, () -> sendText("在吗"));

        when(gate.isEnabled()).thenReturn(false);
        assertEquals(ImSendClearance.FREE, sendText("在吗"), "请求方照常发");
        assertEquals(ImSendClearance.FREE,
                policy.checkSend(single(), RECEIVER, SENDER, ImMessage.MSG_TEXT, "你好"), "收件人不用先接受");
        assertEquals("FREE", policy.permission(SENDER, RECEIVER).get("mode"));
        assertEquals("FREE", policy.permission(RECEIVER, SENDER).get("mode"));
        assertNull(policy.describeConversation(SENDER, CONV));
        assertNull(policy.describeConversation(RECEIVER, CONV));
        assertTrue(policy.describeConversations(RECEIVER, Collections.singletonList(CONV)).isEmpty());
        assertTrue(policy.listRequests(RECEIVER, "incoming").isEmpty());
        assertTrue(policy.listRequests(SENDER, "outgoing").isEmpty());
        verify(requests, never()).transition(anyLong(), anyList(), anyString(), anyLong(), anyString());
    }

    @Test
    void switchOffPermissionIsFreeOrBlockedOnly() {
        when(gate.isEnabled()).thenReturn(false);
        Map<String, Object> free = policy.permission(SENDER, RECEIVER);
        assertEquals("FREE", free.get("mode"));
        assertEquals(true, free.get("canSend"));
        assertNull(free.get("errorCode"));
        assertFalse(free.containsKey("requestLimits"));
        when(blocks.existsBetween(SENDER, RECEIVER)).thenReturn(1);
        assertEquals("BLOCKED", policy.permission(SENDER, RECEIVER).get("mode"));
    }

    @Test
    void switchOffAcceptAndDeclineAnswerNotFoundAndWriteNothing() {
        when(gate.isEnabled()).thenReturn(false);
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_PENDING));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_FOUND, 404, () -> policy.accept(RECEIVER, CONV));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_FOUND, 404, () -> policy.decline(RECEIVER, CONV));
        verify(requests, never()).transition(anyLong(), anyList(), anyString(), anyLong(), anyString());
        verify(members, never()).markDeleted(anyLong(), anyLong());
        verify(members, never()).addUnread(anyLong(), anyLong(), anyInt());
    }

    @Test
    void missingGateCountsAsOff() {
        ReflectionTestUtils.setField(policy, "messageRequestGate", null);
        assertEquals(ImSendClearance.FREE, sendText("你好"));
    }

    @Test
    void slowModeDoesNotDependOnTheSwitch() {
        when(gate.isEnabled()).thenReturn(false);
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        when(messages.selectSlowModeRetryAfter(GROUP, SENDER, 30)).thenReturn(12L);
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_SLOW_MODE, 429,
                () -> policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "again"));
    }

    // ===== 群聊扩展开关(feature.flag.imGroupExtras,默认关)=====

    @Test
    void savedSlowModeIsNotEnforcedWhileGroupExtrasAreOffAndAgainWhenOn() {
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        when(messages.selectSlowModeRetryAfter(GROUP, SENDER, 30)).thenReturn(12L);
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_SLOW_MODE, 429,
                () -> policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "on"));

        when(groupGate.isEnabled()).thenReturn(false);
        assertEquals(ImSendClearance.GROUP, policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "off"));
        verify(extras, times(1)).selectSlowModeSeconds(GROUP);   // 关着时连间隔都不读

        when(groupGate.isEnabled()).thenReturn(true);
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_SLOW_MODE, 429,
                () -> policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "on again"));
    }

    @Test
    void missingGroupExtrasGateCountsAsOff() {
        ReflectionTestUtils.setField(policy, "groupExtrasGate", null);
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        when(messages.selectSlowModeRetryAfter(GROUP, SENDER, 30)).thenReturn(12L);
        assertEquals(ImSendClearance.GROUP, policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "hi"));
    }

    @Test
    void groupExtrasSwitchDoesNotTouchMessageRequestRules() {
        // 群聊扩展关、私信请求开:陌生人第一条仍是消息请求
        when(groupGate.isEnabled()).thenReturn(false);
        assertEquals(ImSendClearance.MESSAGE_REQUEST, sendText("你好"));
        // 群聊扩展开、私信请求关:陌生人照发
        when(groupGate.isEnabled()).thenReturn(true);
        when(gate.isEnabled()).thenReturn(false);
        assertEquals(ImSendClearance.FREE, sendText("你好"));
        // 私信请求开关不影响慢速模式:请求关、扩展开时慢速模式照常
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        when(messages.selectSlowModeRetryAfter(GROUP, SENDER, 30)).thenReturn(12L);
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_SLOW_MODE, 429,
                () -> policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "again"));
    }

    // ===== 未成年与拉黑不可区分 =====

    /**
     * 陌生人不能借拒绝探出谁是未成年人：不同俱乐部的未成年收件人与拉黑在 /start、/send、/dm/permission
     * 三处的回答逐字段相同。负控：把 sameAsBlocked 换回带 IM_DM_MINOR_CLUB_ONLY 的 403 本用例即红。
     */
    @Test
    void minorRefusalIsFieldForFieldIdenticalToABlock() {
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.AGE_8_15);
        ServiceException minorSend = assertThrows(ServiceException.class, () -> sendText("hi"));
        ServiceException minorStart = assertThrows(ServiceException.class, () -> policy.checkStartSingle(SENDER, RECEIVER));
        Map<String, Object> minorPermission = policy.permission(SENDER, RECEIVER);
        assertTrue(policy.appearsBlocked(SENDER, RECEIVER), "会话页同样显示为不可联系");

        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.ADULT);
        when(blocks.existsBetween(SENDER, RECEIVER)).thenReturn(1);
        Map<String, Object> blockedPermission = policy.permission(SENDER, RECEIVER);
        // ImServiceImpl 对拉黑抛的就是这一个异常（/start 与 /send 同一句）。
        ServiceException blocked = new ServiceException("对方暂不可联系");

        for (ServiceException minor : Arrays.asList(minorSend, minorStart)) {
            assertEquals(blocked.getMessage(), minor.getMessage());
            assertEquals(blocked.getCode(), minor.getCode());
            assertEquals(blocked.getDetailMessage(), minor.getDetailMessage());
            assertEquals(blocked.getData(), minor.getData());
        }
        assertEquals(blockedPermission, minorPermission, "预检回答逐字段相同");
        assertEquals("BLOCKED", minorPermission.get("mode"));
        assertEquals(IImSendPolicyService.ERR_BLOCKED, minorPermission.get("errorCode"));
    }

    @Test
    void conversationPageShowsMinorRefusalAsBlocked() {
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.AGE_16_17);
        assertTrue(policy.appearsBlocked(SENDER, RECEIVER));
        when(requests.countSharedClub(SENDER, RECEIVER)).thenReturn(1);
        assertFalse(policy.appearsBlocked(SENDER, RECEIVER), "同俱乐部不受限");
        assertFalse(policy.appearsBlocked(RECEIVER, SENDER), "规则只约束未成年人收消息");
    }

    // ===== 自由关系 =====

    @Test
    void mutualFollowsMessageFreelyWithoutCreatingARequest() {
        when(requests.countMutualFollow(SENDER, RECEIVER)).thenReturn(1);
        assertEquals(ImSendClearance.FREE, sendText("你好"));
    }

    @Test
    void clubMatesMessageFreely() {
        when(requests.countSharedClub(SENDER, RECEIVER)).thenReturn(1);
        assertEquals(ImSendClearance.FREE, sendText("你好"));
    }

    @Test
    void teamMatesMessageFreely() {
        when(requests.countSharedTeam(SENDER, RECEIVER)).thenReturn(1);
        assertEquals(ImSendClearance.FREE, sendText("你好"));
    }

    @Test
    void existingConversationWithMemberMessagesStaysFreeEvenForStrangers() {
        when(messages.countUserMessages(CONV)).thenReturn(1);
        assertEquals(ImSendClearance.FREE, policy.checkSend(single(), SENDER, RECEIVER, ImMessage.MSG_IMAGE, "https://cdn/x.jpg"),
                "闸上线前已存在的会话（或曾经自由聊过的会话）继续自由发送，包括图片");
        verify(requests, never()).countRecentByRequester(anyLong(), anyInt());
    }

    @Test
    void acceptedRequestConversationIsFree() {
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_ACCEPTED));
        assertEquals(ImSendClearance.FREE, policy.checkSend(single(), SENDER, RECEIVER, ImMessage.MSG_IMAGE, "u"));
    }

    // ===== 陌生人：一条纯文本请求 =====

    @Test
    void strangerFirstTextBecomesAMessageRequestAndIsRegisteredAfterInsert() {
        assertEquals(ImSendClearance.MESSAGE_REQUEST, sendText("你好，周末一起骑车吗？"));
        ImMessage sent = new ImMessage();
        sent.setId(9L); sent.setConversationId(CONV); sent.setSenderId(SENDER); sent.setReceiverId(RECEIVER);
        when(requests.insertRequest(any())).thenReturn(1);

        policy.afterSend(ImSendClearance.MESSAGE_REQUEST, sent);

        ArgumentCaptor<ImDmRequest> row = ArgumentCaptor.forClass(ImDmRequest.class);
        verify(requests).insertRequest(row.capture());
        assertEquals(ImDmRequest.STATUS_PENDING, row.getValue().getStatus());
        assertEquals(Long.valueOf(SENDER), row.getValue().getRequesterId());
        assertEquals(Long.valueOf(RECEIVER), row.getValue().getRecipientId());
        assertEquals(Long.valueOf(9L), row.getValue().getFirstMessageId());
    }

    @Test
    void afterSendIsANoOpForFreeAndGroupClearances() {
        ImMessage sent = new ImMessage();
        sent.setId(9L);
        policy.afterSend(ImSendClearance.FREE, sent);
        policy.afterSend(ImSendClearance.GROUP, sent);
        policy.afterSend(null, sent);
        verify(requests, never()).insertRequest(any());
    }

    @Test
    void requestCannotCarryMedia() {
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_TEXT_ONLY, 403,
                () -> policy.checkSend(single(), SENDER, RECEIVER, ImMessage.MSG_IMAGE, "https://cdn/x.jpg"));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_TEXT_ONLY, 403,
                () -> policy.checkSend(single(), SENDER, RECEIVER, ImMessage.MSG_CARD, "{}"));
    }

    @Test
    void requestCannotCarryLinks() {
        for (String text : Arrays.asList("看 https://evil.example/x", "加我 abc.com", "t.cn/abc", "www.foo", "10.0.0.1:80")) {
            assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NO_LINKS, 403, () -> sendText(text));
        }
    }

    @Test
    void linkDetectorDoesNotFlagOrdinarySentences() {
        assertFalse(ImSendPolicyServiceImpl.containsLink("Nice to meet you. Me too"));
        assertFalse(ImSendPolicyServiceImpl.containsLink("价格 3.5 元，版本 1.2.3"));
        assertFalse(ImSendPolicyServiceImpl.containsLink(null));
        assertTrue(ImSendPolicyServiceImpl.containsLink("HTTP://X.Y"));
    }

    @Test
    void requestHasALengthCap() {
        String tooLong = new String(new char[ImSendPolicyServiceImpl.MAX_REQUEST_LENGTH + 1]).replace('\0', '好');
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_TOO_LONG, 400, () -> sendText(tooLong));
    }

    @Test
    void requestsAreRateLimitedPerSenderPerRollingDay() {
        when(requests.countRecentByRequester(SENDER, ImSendPolicyServiceImpl.REQUEST_WINDOW_HOURS))
                .thenReturn(ImSendPolicyServiceImpl.MAX_REQUESTS_PER_WINDOW);
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_RATE_LIMITED, 429, () -> sendText("你好"));
    }

    @Test
    void requesterCannotSendASecondMessageWhilePending() {
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_PENDING));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_ACCEPTED, 409, () -> sendText("在吗"));
    }

    @Test
    void declinedLooksExactlyLikePendingToTheRequester() {
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_DECLINED));
        ServiceException e = assertThrows(ServiceException.class, () -> sendText("在吗"));
        assertEquals(IImSendPolicyService.ERR_REQUEST_NOT_ACCEPTED, e.getDetailMessage(),
                "请求方不应从回答里得知被拒绝");
    }

    @Test
    void recipientMustAcceptBeforeReplying() {
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_PENDING));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NEEDS_ACCEPT, 409,
                () -> policy.checkSend(single(), RECEIVER, SENDER, ImMessage.MSG_TEXT, "hi"));
    }

    @Test
    void becomingMutualFollowsAfterARequestAutoAcceptsIt() {
        ImDmRequest pending = request(ImDmRequest.STATUS_PENDING);
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(pending);
        when(requests.countMutualFollow(SENDER, RECEIVER)).thenReturn(1);

        assertEquals(ImSendClearance.FREE, sendText("我们互关了"));
        verify(requests).transition(eq(pending.getId()), anyList(), eq(ImDmRequest.STATUS_ACCEPTED), eq(0L),
                eq(ImDmRequest.SOURCE_RELATION));
    }

    // ===== 未成年 =====

    @Test
    void minorsOnlyReceiveFromClubMatesEvenWhenMutualFollowsOrInAnExistingConversation() {
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.AGE_16_17);
        when(requests.countMutualFollow(SENDER, RECEIVER)).thenReturn(1);
        when(requests.countSharedTeam(SENDER, RECEIVER)).thenReturn(1);
        when(messages.countUserMessages(CONV)).thenReturn(5);
        assertBlockedLike(() -> sendText("hi"));
        verify(requests, never()).selectByConversationForUpdate(anyLong());
    }

    @Test
    void minorsCanReceiveFromClubMates() {
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.AGE_8_15);
        when(requests.countSharedClub(SENDER, RECEIVER)).thenReturn(1);
        assertEquals(ImSendClearance.FREE, sendText("社团活动见"));
    }

    @Test
    void unknownAgeIsNotTreatedAsMinor() {
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.UNKNOWN);
        assertEquals(ImSendClearance.MESSAGE_REQUEST, sendText("你好"));
    }

    @Test
    void minorSendingToAnAdultIsGovernedByTheAdultsRules() {
        when(minors.ageBand(SENDER)).thenReturn(AgeBand.AGE_16_17);
        assertEquals(ImSendClearance.MESSAGE_REQUEST, sendText("你好"), "规则约束的是未成年人「收」消息");
    }

    @Test
    void startSingleWithAMinorRequiresClubMembership() {
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.UNDER_8);
        assertBlockedLike(() -> policy.checkStartSingle(SENDER, RECEIVER));
        when(requests.countSharedClub(SENDER, RECEIVER)).thenReturn(1);
        policy.checkStartSingle(SENDER, RECEIVER);
    }

    // ===== 非单聊 =====

    @Test
    void systemAndCustomerServiceConversationsAreNotGated() {
        ImConversation system = new ImConversation();
        system.setId(5L); system.setType(ImConversation.TYPE_MERCHANT);
        assertEquals(ImSendClearance.FREE, policy.checkSend(system, SENDER, 0L, ImMessage.MSG_IMAGE, "x"));
        assertEquals(ImSendClearance.FREE, policy.checkSend(null, SENDER, RECEIVER, ImMessage.MSG_IMAGE, "x"));
    }

    // ===== 慢速模式 =====

    @Test
    void slowModeRejectsMembersInsideTheIntervalWithRetryAfter() {
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        when(messages.selectSlowModeRetryAfter(GROUP, SENDER, 30)).thenReturn(12L);
        ServiceException e = assertThrows(ServiceException.class,
                () -> policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "hi"));
        assertEquals(Integer.valueOf(429), e.getCode());
        assertEquals(IImSendPolicyService.ERR_SLOW_MODE, e.getDetailMessage());
        assertEquals(12L, ((Map<?, ?>) e.getData()).get("retryAfterSeconds"));
    }

    @Test
    void slowModeAllowsAfterTheIntervalOrForTheFirstMessage() {
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        when(messages.selectSlowModeRetryAfter(GROUP, SENDER, 30)).thenReturn(0L);
        assertEquals(ImSendClearance.GROUP, policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "hi"));
        when(messages.selectSlowModeRetryAfter(GROUP, SENDER, 30)).thenReturn(null);
        assertEquals(ImSendClearance.GROUP, policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "hi"));
    }

    @Test
    void groupAdminsAreExemptFromSlowMode() {
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        when(admins.isAdmin(any(), eq(SENDER))).thenReturn(true);
        assertEquals(ImSendClearance.GROUP, policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_TEXT, "hi"));
        verify(messages, never()).selectSlowModeRetryAfter(anyLong(), anyLong(), anyInt());
    }

    @Test
    void groupsWithoutSlowModeNeverQueryTheLastMessage() {
        assertEquals(ImSendClearance.GROUP, policy.checkSend(group(), SENDER, 0L, ImMessage.MSG_IMAGE, "x"));
        verify(messages, never()).selectSlowModeRetryAfter(anyLong(), anyLong(), anyInt());
        verify(requests, never()).selectByConversationForUpdate(anyLong());
    }

    // ===== 接受 / 拒绝 =====

    @Test
    void recipientAcceptsAndConversationReappearsInTheirList() {
        ImDmRequest declined = request(ImDmRequest.STATUS_DECLINED);
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(declined);
        when(requests.transition(eq(declined.getId()), anyList(), eq(ImDmRequest.STATUS_ACCEPTED), eq(RECEIVER),
                eq(ImDmRequest.SOURCE_RECIPIENT))).thenReturn(1);

        policy.accept(RECEIVER, CONV);

        verify(conversations).selectImConversationByIdForUpdate(CONV);
        verify(members).addUnread(CONV, RECEIVER, 0);
    }

    @Test
    void onlyTheRecipientCanAcceptOrDecline() {
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_PENDING));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_FOUND, 404, () -> policy.accept(SENDER, CONV));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_FOUND, 404, () -> policy.decline(3L, CONV));
        verify(requests, never()).transition(anyLong(), anyList(), anyString(), anyLong(), anyString());
    }

    /** 发起人注销而收尾的请求:与「没有请求」同一回答,不能再被接受,不恢复会话。 */
    @Test
    void aRequestClosedBecauseTheRequesterDeletedTheAccountCannotBeAccepted() {
        ImDmRequest closed = request(ImDmRequest.STATUS_DECLINED);
        closed.setDecidedBy(0L);
        closed.setDecisionSource(ImDmRequest.SOURCE_ACCOUNT_DELETED);
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(closed);

        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_FOUND, 404, () -> policy.accept(RECEIVER, CONV));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_NOT_FOUND, 404, () -> policy.decline(RECEIVER, CONV));
        verify(requests, never()).transition(anyLong(), anyList(), anyString(), anyLong(), anyString());
        verify(members, never()).addUnread(anyLong(), anyLong(), anyInt());
    }

    @Test
    void declineHidesTheConversationForTheRecipient() {
        ImDmRequest pending = request(ImDmRequest.STATUS_PENDING);
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(pending);
        when(requests.transition(eq(pending.getId()), eq(Collections.singletonList(ImDmRequest.STATUS_PENDING)),
                eq(ImDmRequest.STATUS_DECLINED), eq(RECEIVER), eq(ImDmRequest.SOURCE_RECIPIENT))).thenReturn(1);

        policy.decline(RECEIVER, CONV);

        verify(members).markDeleted(CONV, RECEIVER);
    }

    @Test
    void acceptedConversationsCannotBeDeclinedAndRepeatDecisionsAreIdempotent() {
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_ACCEPTED));
        assertCode(ImSendPolicyServiceImpl.class, IImSendPolicyService.ERR_REQUEST_FORBIDDEN, 409, () -> policy.decline(RECEIVER, CONV));
        policy.accept(RECEIVER, CONV);
        when(requests.selectByConversationForUpdate(CONV)).thenReturn(request(ImDmRequest.STATUS_DECLINED));
        policy.decline(RECEIVER, CONV);
        verify(requests, never()).transition(anyLong(), anyList(), anyString(), anyLong(), anyString());
    }

    // ===== 预检 / 投影 =====

    @Test
    void permissionReportsBlockFirst() {
        when(blocks.existsBetween(SENDER, RECEIVER)).thenReturn(1);
        when(requests.countMutualFollow(SENDER, RECEIVER)).thenReturn(1);
        Map<String, Object> p = policy.permission(SENDER, RECEIVER);
        assertEquals("BLOCKED", p.get("mode"));
        assertEquals(false, p.get("canSend"));
    }

    @Test
    void permissionListsFreeReasons() {
        when(requests.countMutualFollow(SENDER, RECEIVER)).thenReturn(1);
        when(requests.countSharedTeam(SENDER, RECEIVER)).thenReturn(1);
        Map<String, Object> p = policy.permission(SENDER, RECEIVER);
        assertEquals("FREE", p.get("mode"));
        assertEquals(Arrays.asList(IImSendPolicyService.REASON_MUTUAL_FOLLOW, IImSendPolicyService.REASON_SAME_TEAM), p.get("reasons"));
    }

    @Test
    void permissionForStrangersDescribesRequestLimits() {
        when(requests.countRecentByRequester(SENDER, 24)).thenReturn(3);
        Map<String, Object> p = policy.permission(SENDER, RECEIVER);
        assertEquals("REQUEST", p.get("mode"));
        assertEquals(true, p.get("canSend"));
        assertEquals(7, ((Map<?, ?>) p.get("requestLimits")).get("remainingInWindow"));
    }

    @Test
    void permissionShowsPendingAndNeedsAcceptPerSide() {
        ImConversation c = single();
        when(conversations.selectByTypeAndBizKey(ImConversation.TYPE_SINGLE, "1_2")).thenReturn(c);
        when(requests.selectByConversation(CONV)).thenReturn(request(ImDmRequest.STATUS_DECLINED));
        assertEquals("REQUEST_PENDING", policy.permission(SENDER, RECEIVER).get("mode"));
        assertEquals("NEEDS_ACCEPT", policy.permission(RECEIVER, SENDER).get("mode"));
    }

    @Test
    void permissionDeniesMinorRecipientsOutsideTheirClubs() {
        when(minors.ageBand(RECEIVER)).thenReturn(AgeBand.AGE_8_15);
        Map<String, Object> p = policy.permission(SENDER, RECEIVER);
        assertEquals("BLOCKED", p.get("mode"), "与拉黑同一回答，不暴露年龄");
        assertEquals(IImSendPolicyService.ERR_BLOCKED, p.get("errorCode"));
        assertEquals(false, p.get("canSend"));
    }

    @Test
    void describeMasksDeclinedForTheRequesterAndHidesAcceptedRows() {
        when(requests.selectByConversation(CONV)).thenReturn(request(ImDmRequest.STATUS_DECLINED));
        assertEquals("PENDING", policy.describeConversation(SENDER, CONV).get("status"));
        assertEquals("DECLINED", policy.describeConversation(RECEIVER, CONV).get("status"));
        assertNull(policy.describeConversation(3L, CONV), "第三方看不到请求");
        when(requests.selectByConversation(CONV)).thenReturn(request(ImDmRequest.STATUS_ACCEPTED));
        assertNull(policy.describeConversation(SENDER, CONV));
    }

    @Test
    void describeConversationsIsOneBatchQuery() {
        ImDmRequest a = request(ImDmRequest.STATUS_PENDING);
        when(requests.selectForViewer(RECEIVER, Arrays.asList(100L, 101L))).thenReturn(Collections.singletonList(a));
        Map<Long, Map<String, Object>> out = policy.describeConversations(RECEIVER, Arrays.asList(100L, 101L));
        assertEquals(1, out.size());
        assertEquals("RECIPIENT", out.get(CONV).get("role"));
        assertTrue(policy.describeConversations(RECEIVER, Collections.emptyList()).isEmpty());
    }

    @Test
    void outgoingRequestListNeverRevealsDeclines() {
        Map<String, Object> row = new HashMap<>();
        row.put("status", "DECLINED");
        when(requests.selectInbox(SENDER, false, ImSendPolicyServiceImpl.INBOX_LIMIT)).thenReturn(Collections.singletonList(row));
        List<Map<String, Object>> out = policy.listRequests(SENDER, "outgoing");
        assertEquals("PENDING", out.get(0).get("status"));
        assertEquals("REQUESTER", out.get(0).get("role"));
        assertCode(ImSendPolicyServiceImpl.class, "IM_BAD_REQUEST", 400, () -> policy.listRequests(SENDER, "all"));
    }

    // ===== helpers =====

    private ImSendClearance sendText(String text) {
        return policy.checkSend(single(), SENDER, RECEIVER, ImMessage.MSG_TEXT, text);
    }

    private static ImConversation single() {
        ImConversation c = new ImConversation();
        c.setId(CONV); c.setType(ImConversation.TYPE_SINGLE); c.setBizKey("1_2"); c.setStatus(0);
        return c;
    }

    private static ImConversation group() {
        ImConversation c = new ImConversation();
        c.setId(GROUP); c.setType(ImConversation.TYPE_GROUP); c.setBizKey("club_7"); c.setStatus(0);
        return c;
    }

    private static ImDmRequest request(String status) {
        ImDmRequest r = new ImDmRequest();
        r.setId(50L); r.setConversationId(CONV); r.setRequesterId(SENDER); r.setRecipientId(RECEIVER); r.setStatus(status);
        return r;
    }

    private static ImMessage sent() {
        ImMessage m = new ImMessage();
        m.setId(900L); m.setConversationId(CONV); m.setSenderId(SENDER); m.setReceiverId(RECEIVER);
        return m;
    }

    private static void assertBlockedLike(org.junit.jupiter.api.function.Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call);
        assertEquals("对方暂不可联系", e.getMessage());
        assertNull(e.getCode());
        assertNull(e.getDetailMessage());
    }

    private static void assertCode(Class<?> owner, String errorCode, int httpCode, org.junit.jupiter.api.function.Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call, owner.getSimpleName() + " 应拒绝");
        assertEquals(errorCode, e.getDetailMessage());
        assertEquals(Integer.valueOf(httpCode), e.getCode());
    }
}
