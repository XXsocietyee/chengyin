package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsComment;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.CommentPublicationService;
import com.chengyinhub.business.service.IUmsCommentService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.*;

/**
 * E-B13 / 1226:评论提交带 request_id 时,同一会员同一 ID 只落一条,无论重发多晚。
 * 事实在库里(唯一键 member_id + request_id),不靠会过期的 Redis 记忆;真唯一键并发见 CommentRequestReplayMySqlIT。
 */
class ApiCommentRequestDedupTest {
    private static final String RID = "req_1700000000000_abcd1234";

    private final CommentPublicationService publication = mock(CommentPublicationService.class);
    private final IWxContentSecurityService security = mock(IWxContentSecurityService.class);
    private final IUmsCommentService comments = mock(IUmsCommentService.class);

    private ApiCommentController controller() {
        ApiCommentController controller = spy(new ApiCommentController());
        doReturn(8L).when(controller).getAppUserId();
        IUmsMemberService members = mock(IUmsMemberService.class);
        UmsMember member = new UmsMember();
        member.setWxOpenId("openid-8");
        when(members.selectUmsMemberById(8L)).thenReturn(member);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "commentPublicationService", publication);
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", security);
        ReflectionTestUtils.setField(controller, "umsCommentService", comments);
        return controller;
    }

    private static UmsComment stored(String contents, int status, int delFlag) {
        UmsComment row = new UmsComment();
        row.setId(77L);
        row.setMemberId(8L);
        row.setOwnerType(1L);
        row.setOwnerId(3L);
        row.setRating(5L);
        row.setReplyId(0L);
        row.setContents(contents);
        row.setStatus(status);
        row.setDelFlag(delFlag);
        row.setRequestId(RID);
        return row;
    }

    @Test
    void requestIdOnlyForWellFormedIds() {
        assertEquals(RID, ApiCommentController.commentRequestId(8L, " " + RID + " "));
        assertNull(ApiCommentController.commentRequestId(8L, "short"));
        assertNull(ApiCommentController.commentRequestId(null, RID));
        assertNull(ApiCommentController.commentRequestId(8L, null));
    }

    @Test
    void firstSubmissionStoresTheRequestIdOnTheRow() {
        when(publication.publish(any())).thenAnswer(call -> {
            ((UmsComment) call.getArgument(0)).setId(77L);
            return null;
        });

        AjaxResult first = controller().addComment("1", "3", "5", "好玩", "0", null, " " + RID + " ");

        assertEquals(200, first.get("code"));
        ArgumentCaptor<UmsComment> written = ArgumentCaptor.forClass(UmsComment.class);
        verify(publication).publish(written.capture());
        assertEquals(RID, written.getValue().getRequestId());
        verify(comments).selectUmsCommentByMemberRequest(8L, RID);
    }

    @Test
    void lateResendLongAfterAnyShortMemoryReturnsTheOriginalRowWithoutWritingAgain() {
        // 没有 Redis 也没有任何短期记忆:原评论只在库里。
        UmsComment original = stored("好玩", 1, 0);
        when(comments.selectUmsCommentByMemberRequest(8L, RID)).thenReturn(original);

        AjaxResult retry = controller().addComment("1", "3", "5", "好玩", "0", null, RID);

        assertEquals(200, retry.get("code"));
        assertSame(original, retry.get("data"));
        verify(publication, never()).publish(any());
        verifyNoInteractions(security);
    }

    @Test
    void sameRequestIdWithDifferentTextIsRefused() {
        when(comments.selectUmsCommentByMemberRequest(8L, RID)).thenReturn(stored("好玩", 1, 0));

        AjaxResult result = controller().addComment("1", "3", "5", "改过的正文", "0", null, RID);

        assertEquals(500, result.get("code"));
        assertEquals("request_id 已用于其他评论", result.get("msg"));
        verify(publication, never()).publish(any());
    }

    @Test
    void sameRequestIdOnAnotherTargetIsRefused() {
        when(comments.selectUmsCommentByMemberRequest(8L, RID)).thenReturn(stored("好玩", 1, 0));

        AjaxResult result = controller().addComment("1", "4", "5", "好玩", "0", null, RID);

        assertEquals(500, result.get("code"));
        verify(publication, never()).publish(any());
    }

    @Test
    void deletedOriginalIsNotRecreated() {
        when(comments.selectUmsCommentByMemberRequest(8L, RID)).thenReturn(stored("好玩", 1, 2));

        AjaxResult result = controller().addComment("1", "3", "5", "好玩", "0", null, RID);

        assertEquals(500, result.get("code"));
        assertEquals("原评论已删除或已隐藏，不会重新发布", result.get("msg"));
        verify(publication, never()).publish(any());
    }

    @Test
    void hiddenOriginalIsNotRecreated() {
        when(comments.selectUmsCommentByMemberRequest(8L, RID)).thenReturn(stored("好玩", 2, 0));

        AjaxResult result = controller().addComment("1", "3", "5", "好玩", "0", null, RID);

        assertEquals(500, result.get("code"));
        verify(publication, never()).publish(any());
    }

    @Test
    void simultaneousResendThatLosesOnTheUniqueKeyAnswersWithTheWinner() {
        UmsComment winner = stored("好玩", 1, 0);
        when(comments.selectUmsCommentByMemberRequest(8L, RID)).thenReturn(null, winner);
        when(publication.publish(any())).thenThrow(new DuplicateKeyException("uk_ums_comment_member_request"));

        AjaxResult result = controller().addComment("1", "3", "5", "好玩", "0", null, RID);

        assertEquals(200, result.get("code"));
        assertSame(winner, result.get("data"));
        verify(security, never()).submitMediaCheck(anyInt(), any(), any(), any());
    }

    @Test
    void duplicateKeyWithoutAnyOriginalIsNotSwallowed() {
        when(comments.selectUmsCommentByMemberRequest(8L, RID)).thenReturn(null);
        when(publication.publish(any())).thenThrow(new DuplicateKeyException("other"));

        assertThrows(DuplicateKeyException.class,
                () -> controller().addComment("1", "3", "5", "好玩", "0", null, RID));
    }

    @Test
    void withoutRequestIdBehaviourIsUnchanged() {
        when(publication.publish(any())).thenReturn(null);

        AjaxResult result = controller().addComment("1", "3", "5", "好玩", "0", null);

        assertEquals(200, result.get("code"));
        ArgumentCaptor<UmsComment> written = ArgumentCaptor.forClass(UmsComment.class);
        verify(publication).publish(written.capture());
        assertNull(written.getValue().getRequestId());
        verifyNoInteractions(comments);
    }

    @Test
    void malformedRequestIdBehavesLikeNoRequestId() {
        when(publication.publish(any())).thenReturn(null);

        AjaxResult result = controller().addComment("1", "3", "5", "好玩", "0", null, "short");

        assertEquals(200, result.get("code"));
        verifyNoInteractions(comments);
    }
}
