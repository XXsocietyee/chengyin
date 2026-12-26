package com.chengyinhub.business.service.impl;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImMessagePin;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.service.IImGroupExtrasService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.support.ImGroupAdminPolicy;
import com.chengyinhub.common.exception.ServiceException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 业主 12-19 决定 #47 群聊扩展的逐条规则测试：编辑、撤回、置顶、搜索、慢速模式设置。
 * 约定：群会话 200（club_7），会员 1 是普通成员，会员 9 是管理员，消息 500 由会员 1 发出。
 */
class ImGroupExtrasServiceImplTest {
    private static final long GROUP = 200L, MEMBER = 1L, OTHER = 3L, ADMIN = 9L, MSG = 500L;

    private IImService im;
    private ImConversationMapper conversations;
    private ImMessageMapper messages;
    private ImGroupExtrasMapper extras;
    private ImGroupAdminPolicy admins;
    private IWxContentSecurityService safety;
    private ImGroupExtrasServiceImpl service;
    private ImGroupExtrasFeatureGate gate;

    @BeforeEach
    void setUp() {
        im = mock(IImService.class);
        conversations = mock(ImConversationMapper.class);
        messages = mock(ImMessageMapper.class);
        extras = mock(ImGroupExtrasMapper.class);
        admins = mock(ImGroupAdminPolicy.class);
        safety = mock(IWxContentSecurityService.class);
        service = new ImGroupExtrasServiceImpl();
        ReflectionTestUtils.setField(service, "imService", im);
        ReflectionTestUtils.setField(service, "conversationMapper", conversations);
        ReflectionTestUtils.setField(service, "messageMapper", messages);
        ReflectionTestUtils.setField(service, "extrasMapper", extras);
        ReflectionTestUtils.setField(service, "groupAdminPolicy", admins);
        ReflectionTestUtils.setField(service, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(service, "wxContentSecurityService", safety);
        when(conversations.selectImConversationByIdForUpdate(GROUP)).thenReturn(group());
        when(conversations.selectImConversationById(GROUP)).thenReturn(group());
        when(admins.isAdmin(any(), eq(ADMIN))).thenReturn(true);
        // 本类其余用例都在开关(feature.flag.imGroupExtras)打开时验证规则;关着的行为见「开关」一节。
        gate = mock(ImGroupExtrasFeatureGate.class);
        when(gate.isEnabled()).thenReturn(true);
        ReflectionTestUtils.setField(service, "featureGate", gate);
    }

    // ===== 开关(feature.flag.imGroupExtras,默认关)=====

    /** 关着时八个入口一律 404 IM_GROUP_EXTRAS_OFF,且是第一步:不审文本、不查/锁会话、不读写消息与置顶。 */
    @Test
    void switchOffRefusesAllEightEntriesBeforeAnyCheckOrWrite() {
        when(gate.isEnabled()).thenReturn(false);
        assertAllEightOff();
    }

    @Test
    void missingGateCountsAsOff() {
        ReflectionTestUtils.setField(service, "featureGate", null);
        assertAllEightOff();
    }

    @Test
    void switchOnRunsTheNormalRulesAgain() {
        when(gate.isEnabled()).thenReturn(false);
        assertCode(IImGroupExtrasService.ERR_GROUP_EXTRAS_OFF, 404, () -> service.edit(MEMBER, MSG, "改过的"));
        when(gate.isEnabled()).thenReturn(true);
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        when(messages.updateEditedText(eq(MSG), eq(MEMBER), eq("改过的"), anyString(),
                eq(IImGroupExtrasService.EDIT_WINDOW_SECONDS))).thenReturn(1);
        service.edit(MEMBER, MSG, "改过的");
        verify(safety).checkText(eq("改过的"), any());
        verify(extras).insertRevision(MSG, GROUP, MEMBER, "EDIT", "SENDER", "原文", null, "改过的");
    }

    private void assertAllEightOff() {
        List<Executable> calls = Arrays.asList(
                () -> service.edit(MEMBER, MSG, "改过的"),
                () -> service.recall(MEMBER, MSG),
                () -> service.pin(ADMIN, MSG),
                () -> service.unpin(ADMIN, MSG),
                () -> service.listPins(MEMBER, GROUP),
                () -> service.search(MEMBER, GROUP, "骑车", null, null, null, null, null),
                () -> service.setSlowMode(ADMIN, GROUP, 30),
                () -> service.settings(MEMBER, GROUP));
        for (Executable call : calls) {
            assertCode(IImGroupExtrasService.ERR_GROUP_EXTRAS_OFF, 404, call);
        }
        org.mockito.Mockito.verifyNoInteractions(im, messages, extras, safety, admins);
        verify(conversations, never()).selectImConversationByIdForUpdate(anyLong());
        verify(conversations, never()).selectImConversationById(anyLong());
    }

    // ===== 编辑 =====

    @Test
    void senderEditsTextWithinWindowWithEditedMarkerAndAuditRow() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        when(messages.updateEditedText(eq(MSG), eq(MEMBER), eq("改过的"), anyString(),
                eq(IImGroupExtrasService.EDIT_WINDOW_SECONDS))).thenReturn(1);

        service.edit(MEMBER, MSG, "  改过的 ");

        ArgumentCaptor<String> extra = ArgumentCaptor.forClass(String.class);
        verify(messages).updateEditedText(eq(MSG), eq(MEMBER), eq("改过的"), extra.capture(), anyInt());
        JSONObject marker = JSON.parseObject(extra.getValue());
        assertEquals(Boolean.TRUE, marker.getBoolean("edited"));
        assertEquals(1, marker.getIntValue("editCount"));
        assertTrue(marker.containsKey("editedAt"));
        verify(extras).insertRevision(MSG, GROUP, MEMBER, "EDIT", "SENDER", "原文", null, "改过的");
        verify(im).requireActiveGroupMembership(MEMBER, GROUP);
    }

    @Test
    void editAfterTheWindowIsRejectedWithoutAudit() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        assertCode(IImGroupExtrasService.ERR_EDIT_WINDOW, 409, () -> service.edit(MEMBER, MSG, "晚了"));
        verify(extras, never()).insertRevision(anyLong(), anyLong(), anyLong(), anyString(), anyString(), any(), any(), any());
    }

    @Test
    void onlyTheSenderEditsAndOnlyText() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        assertCode(IImGroupExtrasService.ERR_NOT_SENDER, 403, () -> service.edit(ADMIN, MSG, "管理员也不能改别人的话"));
        stubMessage(message(ImMessage.MSG_IMAGE, ImMessage.STATUS_NORMAL, MEMBER));
        assertCode(IImGroupExtrasService.ERR_EDIT_TEXT_ONLY, 400, () -> service.edit(MEMBER, MSG, "x"));
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_RECALLED, MEMBER));
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, 409, () -> service.edit(MEMBER, MSG, "x"));
        verify(messages, never()).updateEditedText(anyLong(), anyLong(), anyString(), anyString(), anyInt());
    }

    @Test
    void editedTextPassesContentSecurity() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        when(safety.checkText(eq("违规"), any())).thenReturn("内容含违规信息");
        assertCode(IImGroupExtrasService.ERR_CONTENT_REJECTED, 400, () -> service.edit(MEMBER, MSG, "违规"));
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.edit(MEMBER, MSG, "   "));
        verify(messages, never()).updateEditedText(anyLong(), anyLong(), anyString(), anyString(), anyInt());
    }

    @Test
    void extrasOnlyApplyToGroupConversations() {
        ImMessage dm = message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER);
        dm.setConversationId(100L);
        when(messages.selectImMessageById(MSG)).thenReturn(dm);
        ImConversation single = new ImConversation();
        single.setId(100L); single.setType(ImConversation.TYPE_SINGLE);
        when(conversations.selectImConversationByIdForUpdate(100L)).thenReturn(single);
        assertCode(IImGroupExtrasService.ERR_NOT_GROUP, 400, () -> service.edit(MEMBER, MSG, "x"));
        assertCode(IImGroupExtrasService.ERR_NOT_GROUP, 400, () -> service.recall(MEMBER, MSG));
        assertCode(IImGroupExtrasService.ERR_NOT_GROUP, 400, () -> service.pin(ADMIN, MSG));
    }

    @Test
    void formerMembersCannotUseAnyExtra() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        doThrow(new ServiceException("已退出群聊", 403)).when(im).requireActiveGroupMembership(MEMBER, GROUP);
        assertThrows(ServiceException.class, () -> service.edit(MEMBER, MSG, "x"));
        assertThrows(ServiceException.class, () -> service.recall(MEMBER, MSG));
        assertThrows(ServiceException.class, () -> service.listPins(MEMBER, GROUP));
        assertThrows(ServiceException.class, () -> service.search(MEMBER, GROUP, "x", null, null, null, null, null));
        assertThrows(ServiceException.class, () -> service.settings(MEMBER, GROUP));
        verify(messages, never()).updateEditedText(anyLong(), anyLong(), anyString(), anyString(), anyInt());
        verify(messages, never()).recallBySender(anyLong(), anyLong(), anyString(), anyInt());
    }

    @Test
    void unknownMessageIs404() {
        assertCode(IImGroupExtrasService.ERR_NOT_FOUND, 404, () -> service.recall(MEMBER, 404L));
    }

    // ===== 撤回 =====

    @Test
    void senderRecallsWithinWindowAndPinIsRemoved() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        when(messages.recallBySender(eq(MSG), eq(MEMBER), anyString(), eq(IImGroupExtrasService.RECALL_WINDOW_SECONDS)))
                .thenReturn(1);

        service.recall(MEMBER, MSG);

        verify(extras).insertRevision(MSG, GROUP, MEMBER, "RECALL", "SENDER", "原文", null, null);
        verify(extras).deletePin(GROUP, MSG);
        verify(messages, never()).recallByAdmin(anyLong(), anyLong(), anyString());
    }

    @Test
    void senderRecallAfterWindowIsRejected() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        assertCode(IImGroupExtrasService.ERR_RECALL_WINDOW, 409, () -> service.recall(MEMBER, MSG));
        verify(extras, never()).deletePin(anyLong(), anyLong());
    }

    @Test
    void adminRecallsAnyMessageAnyTime() {
        stubMessage(message(ImMessage.MSG_IMAGE, ImMessage.STATUS_NORMAL, MEMBER));
        when(messages.recallByAdmin(eq(MSG), eq(GROUP), anyString())).thenReturn(1);

        service.recall(ADMIN, MSG);

        ArgumentCaptor<String> extra = ArgumentCaptor.forClass(String.class);
        verify(messages).recallByAdmin(eq(MSG), eq(GROUP), extra.capture());
        assertEquals("ADMIN", JSON.parseObject(extra.getValue()).getString("recalledBy"));
        verify(extras).insertRevision(MSG, GROUP, ADMIN, "RECALL", "ADMIN", "原文", null, null);
        verify(messages, never()).recallBySender(anyLong(), anyLong(), anyString(), anyInt());
    }

    @Test
    void membersCannotRecallOthersOrSystemMessages() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        assertCode(IImGroupExtrasService.ERR_NOT_SENDER, 403, () -> service.recall(OTHER, MSG));
        stubMessage(message(ImMessage.MSG_CARD, ImMessage.STATUS_NORMAL, 0L));
        assertCode(IImGroupExtrasService.ERR_NOT_SENDER, 403, () -> service.recall(ADMIN, MSG));
    }

    @Test
    void repeatRecallReturnsTheTerminalStateWithoutASecondAuditRow() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_RECALLED, MEMBER));
        assertEquals(Integer.valueOf(ImMessage.STATUS_RECALLED), service.recall(MEMBER, MSG).getStatus());
        verify(extras, never()).insertRevision(anyLong(), anyLong(), anyLong(), anyString(), anyString(), any(), any(), any());
    }

    @Test
    void pendingImagesCannotBeRecalledUntilModerationFinishes() {
        // 审核回调「消息 → 会话」加锁并给收件人加未读；撤回在锁会话后改消息会与它成环、撤回后还会被重新计未读。
        ImMessage pending = message(ImMessage.MSG_IMAGE, ImMessage.STATUS_NORMAL, MEMBER);
        pending.setCheckStatus(0);
        stubMessage(pending);
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, 409, () -> service.recall(MEMBER, MSG));
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, 409, () -> service.recall(ADMIN, MSG));
        verify(messages, never()).recallBySender(anyLong(), anyLong(), anyString(), anyInt());
        verify(messages, never()).recallByAdmin(anyLong(), anyLong(), anyString());
    }

    @Test
    void reviewedImagesAndPollsCanBeRecalledAndLoseTheirPayload() {
        stubMessage(message(ImMessage.MSG_IMAGE, ImMessage.STATUS_NORMAL, MEMBER));
        when(messages.recallBySender(eq(MSG), eq(MEMBER), anyString(), anyInt())).thenReturn(1);
        service.recall(MEMBER, MSG);
        ImMessage poll = message(ImMessage.MSG_POLL, ImMessage.STATUS_NORMAL, MEMBER);
        poll.setExtraJson("{\"pollId\":9,\"cardType\":\"poll\"}");
        stubMessage(poll);
        service.recall(MEMBER, MSG);
        ArgumentCaptor<String> extra = ArgumentCaptor.forClass(String.class);
        verify(messages, org.mockito.Mockito.times(2)).recallBySender(eq(MSG), eq(MEMBER), extra.capture(), anyInt());
        assertFalse(extra.getValue().contains("pollId"), "撤回后的消息不再带投票卡片");
    }

    @Test
    void decisionsUseTheMessageAsReReadInsideTheLock() {
        // 锁前观察到正常，锁内重读已被并发撤回：置顶必须拒绝，不能按锁前的旧状态放行。
        ImMessage before = message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER);
        ImMessage after = message(ImMessage.MSG_TEXT, ImMessage.STATUS_RECALLED, MEMBER);
        when(messages.selectImMessageById(MSG)).thenReturn(before);
        when(messages.selectImMessageByIdLatest(MSG)).thenReturn(after);
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, 409, () -> service.pin(ADMIN, MSG));
        verify(extras, never()).insertPin(any());

        // 编辑留痕记的是锁内重读到的当前文本，不是锁前的旧快照。
        ImMessage concurrentEdit = message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER);
        concurrentEdit.setContent("别人刚提交的版本");
        when(messages.selectImMessageByIdLatest(MSG)).thenReturn(concurrentEdit);
        when(messages.updateEditedText(eq(MSG), eq(MEMBER), eq("新"), anyString(), anyInt())).thenReturn(1);
        service.edit(MEMBER, MSG, "新");
        verify(extras).insertRevision(MSG, GROUP, MEMBER, "EDIT", "SENDER", "别人刚提交的版本", null, "新");
    }

    @Test
    void moderatedMessagesCannotBeRecalled() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_BLOCKED, MEMBER));
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, 409, () -> service.recall(ADMIN, MSG));
    }

    // ===== 置顶 =====

    @Test
    void adminPinsAMessageOnce() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        ImMessagePin stored = new ImMessagePin();
        stored.setConversationId(GROUP); stored.setMessageId(MSG); stored.setPinnedBy(ADMIN);
        when(extras.selectPin(GROUP, MSG)).thenReturn(null, stored);

        ImMessagePin pin = service.pin(ADMIN, MSG);

        assertEquals(Long.valueOf(ADMIN), pin.getPinnedBy());
        verify(extras).insertPin(any(ImMessagePin.class));
    }

    @Test
    void pinningIsIdempotent() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        when(extras.selectPin(GROUP, MSG)).thenReturn(new ImMessagePin());
        service.pin(ADMIN, MSG);
        verify(extras, never()).insertPin(any());
        verify(extras, never()).countPins(anyLong());
    }

    @Test
    void onlyAdminsPinOrUnpin() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        assertCode(IImGroupExtrasService.ERR_ADMIN_REQUIRED, 403, () -> service.pin(MEMBER, MSG));
        assertCode(IImGroupExtrasService.ERR_ADMIN_REQUIRED, 403, () -> service.unpin(MEMBER, MSG));
        verify(extras, never()).insertPin(any());
        verify(extras, never()).deletePin(anyLong(), anyLong());
        service.unpin(ADMIN, MSG);
        verify(extras).deletePin(GROUP, MSG);
    }

    @Test
    void pinLimitIsEnforced() {
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER));
        when(extras.countPins(GROUP)).thenReturn(IImGroupExtrasService.MAX_PINS);
        assertCode(IImGroupExtrasService.ERR_PIN_LIMIT, 409, () -> service.pin(ADMIN, MSG));
        verify(extras, never()).insertPin(any());
    }

    @Test
    void pendingImagesAndRecalledMessagesCannotBePinned() {
        ImMessage pending = message(ImMessage.MSG_IMAGE, ImMessage.STATUS_NORMAL, MEMBER);
        pending.setCheckStatus(0);
        stubMessage(pending);
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, 409, () -> service.pin(ADMIN, MSG));
        stubMessage(message(ImMessage.MSG_TEXT, ImMessage.STATUS_RECALLED, MEMBER));
        assertCode(IImGroupExtrasService.ERR_MESSAGE_STATE, 409, () -> service.pin(ADMIN, MSG));
    }

    @Test
    void pinListSkipsRecalledOrForeignMessages() {
        ImMessagePin live = pin(1L), recalled = pin(2L), foreign = pin(3L);
        when(extras.selectPins(GROUP, IImGroupExtrasService.MAX_PINS)).thenReturn(Arrays.asList(live, recalled, foreign));
        ImMessage ok = message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER); ok.setId(1L);
        ImMessage gone = message(ImMessage.MSG_TEXT, ImMessage.STATUS_RECALLED, MEMBER); gone.setId(2L);
        ImMessage elsewhere = message(ImMessage.MSG_TEXT, ImMessage.STATUS_NORMAL, MEMBER); elsewhere.setId(3L);
        elsewhere.setConversationId(999L);
        when(messages.selectImMessageById(1L)).thenReturn(ok);
        when(messages.selectImMessageById(2L)).thenReturn(gone);
        when(messages.selectImMessageById(3L)).thenReturn(elsewhere);

        List<ImMessagePin> pins = service.listPins(MEMBER, GROUP);

        assertEquals(1, pins.size());
        assertEquals(Long.valueOf(1L), pins.get(0).getMessage().getId());
    }

    // ===== 搜索 =====

    @Test
    void searchRequiresAtLeastOneFilter() {
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.search(MEMBER, GROUP, "  ", null, null, null, null, null));
        verify(messages, never()).searchGroupMessages(anyLong(), anyLong(), any(), any(), any(), any(), any(), anyInt());
    }

    @Test
    void searchEscapesLikeWildcardsAndUsesInclusiveDates() {
        when(messages.searchGroupMessages(anyLong(), anyLong(), any(), any(), any(), any(), any(), anyInt()))
                .thenReturn(new ArrayList<>());
        service.search(MEMBER, GROUP, "50%_off!", 7L, "2026-12-01", "2026-12-19", 88L, 10);
        verify(messages).searchGroupMessages(GROUP, MEMBER, "50!%!_off!!", 7L,
                "2026-12-01 00:00:00", "2026-12-20 00:00:00", 88L, 11);
    }

    @Test
    void searchBySenderOrDateAloneAndPaginates() {
        List<ImMessage> rows = new ArrayList<>();
        for (long id = 30; id > 9; id--) { ImMessage m = message(ImMessage.MSG_TEXT, 0, MEMBER); m.setId(id); rows.add(m); }
        when(messages.searchGroupMessages(eq(GROUP), eq(MEMBER), isNull(), eq(MEMBER), isNull(), isNull(), isNull(), eq(21)))
                .thenReturn(rows);
        Map<String, Object> page = service.search(MEMBER, GROUP, null, MEMBER, null, null, null, null);
        assertEquals(20, ((List<?>) page.get("list")).size());
        assertEquals(Boolean.TRUE, page.get("hasMore"));
        assertEquals(11L, page.get("nextCursor"));
    }

    @Test
    void searchRejectsBadDatesAndOverlongKeywords() {
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.search(MEMBER, GROUP, null, null, "12/01/2026", null, null, null));
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.search(MEMBER, GROUP, null, null, "2026-12-19", "2026-12-01", null, null));
        String longKeyword = new String(new char[IImGroupExtrasService.MAX_KEYWORD_LENGTH + 1]).replace('\0', 'a');
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.search(MEMBER, GROUP, longKeyword, null, null, null, null, null));
    }

    // ===== 慢速模式 =====

    @Test
    void onlyAdminsSetSlowModeWithinRange() {
        assertCode(IImGroupExtrasService.ERR_ADMIN_REQUIRED, 403, () -> service.setSlowMode(MEMBER, GROUP, 30));
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.setSlowMode(ADMIN, GROUP, -1));
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.setSlowMode(ADMIN, GROUP, 3601));
        assertCode(IImGroupExtrasService.ERR_BAD_REQUEST, 400, () -> service.setSlowMode(ADMIN, GROUP, null));
        verify(extras, never()).upsertSlowMode(anyLong(), anyInt(), anyLong());

        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(30);
        Map<String, Object> settings = service.setSlowMode(ADMIN, GROUP, 30);
        verify(extras).upsertSlowMode(GROUP, 30, ADMIN);
        assertEquals(30, settings.get("slowModeSeconds"));
        assertEquals(Boolean.TRUE, settings.get("viewerIsAdmin"));
    }

    @Test
    void settingsTellMembersHowLongToWait() {
        when(extras.selectSlowModeSeconds(GROUP)).thenReturn(60);
        when(messages.selectSlowModeRetryAfter(GROUP, MEMBER, 60)).thenReturn(42L);
        Map<String, Object> settings = service.settings(MEMBER, GROUP);
        assertEquals(42L, settings.get("viewerRetryAfterSeconds"));
        assertEquals(Boolean.FALSE, settings.get("viewerIsAdmin"));
        assertEquals(IImGroupExtrasService.EDIT_WINDOW_SECONDS, settings.get("editWindowSeconds"));
    }

    @Test
    void escapeLikeHandlesEscapeCharacterFirst() {
        assertEquals("a!!b!%c!_", ImGroupExtrasServiceImpl.escapeLike("a!b%c_"));
    }

    // ===== helpers =====

    /** 锁前观察与锁内重读看到同一状态（没有并发变化）。 */
    private void stubMessage(ImMessage message) {
        when(messages.selectImMessageById(MSG)).thenReturn(message);
        when(messages.selectImMessageByIdLatest(MSG)).thenReturn(message);
    }

    private static ImMessage message(int type, int status, long sender) {
        ImMessage m = new ImMessage();
        m.setId(MSG); m.setConversationId(GROUP); m.setSenderId(sender); m.setMsgType(type);
        m.setStatus(status); m.setCheckStatus(1); m.setContent("原文");
        return m;
    }

    private static ImMessagePin pin(long messageId) {
        ImMessagePin p = new ImMessagePin();
        p.setConversationId(GROUP); p.setMessageId(messageId); p.setPinnedBy(ADMIN);
        return p;
    }

    private static ImConversation group() {
        ImConversation c = new ImConversation();
        c.setId(GROUP); c.setType(ImConversation.TYPE_GROUP); c.setBizKey("club_7"); c.setStatus(0);
        return c;
    }

    private static void assertCode(String errorCode, int httpCode, Executable call) {
        ServiceException e = assertThrows(ServiceException.class, call);
        assertEquals(errorCode, e.getDetailMessage());
        assertEquals(Integer.valueOf(httpCode), e.getCode());
    }
}
