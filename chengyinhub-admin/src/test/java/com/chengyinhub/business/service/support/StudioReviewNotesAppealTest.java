package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.mapper.StudioReviewAppealMapper;
import com.chengyinhub.business.mapper.StudioReviewAppealMapper.Appeal;
import com.chengyinhub.business.mapper.StudioReviewAppealMapper.Source;
import com.chengyinhub.business.mapper.StudioReviewAppealMapper.Version;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService.Decision;
import com.chengyinhub.business.service.support.StudioSubmissionReviewService.NoteInput;
import com.chengyinhub.common.exception.ServiceException;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class StudioReviewNotesAppealTest {
    static final String SCENE_A = "f57944c7-2846-5543-9f6b-1a1572b724a6", SCENE_B = "0b8f4f7e-3f6c-4c47-9a54-2a5f8d1f0e11";
    static final String DOCUMENT = """
            {"format":"chein.studio/1","story":{"title":"t","style":"paper","scenes":[
            {"id":"%s","game":"quiz","route":"both","prompt":"A😀B第二句。","items":"x\\ny","payoff":"p","hint":"","clueA":"","clueB":""},
            {"id":"%s","game":"quiz","route":"both","prompt":"甲乙丙","items":"x\\ny","payoff":"p","hint":"h","clueA":"","clueB":""}]}}
            """.formatted(SCENE_A, SCENE_B);
    private static final long OWNER = 11, RETURNER = 21, OTHER = 22;

    // ---------- notes ----------

    @Test void offsetsCountCodePointsSoAnEmojiIsOneCharacter() {
        var notes = StudioSubmissionReviewService.anchor(DOCUMENT, List.of(
                new NoteInput(SCENE_B, "prompt", 1, 2, "  乙丙  "),
                new NoteInput(SCENE_A, "prompt", 1, 2, "表情后一字")));
        assertEquals(SCENE_A, notes.get(0).sceneId(), "result is in scene order");
        assertEquals("😀B", notes.get(0).quote());
        assertEquals("表情后一字", notes.get(0).note());
        assertEquals("乙丙", notes.get(1).quote());
        assertEquals("乙丙", notes.get(1).note(), "note text is stripped");
        // "A😀B第二句。" is 7 code points (8 UTF-16 units). The last one is index 6.
        assertEquals("。", StudioSubmissionReviewService.anchor(DOCUMENT,
                List.of(new NoteInput(SCENE_A, "prompt", 6, 1, "n"))).getFirst().quote());
    }

    @Test void aRangeOutsideTheTextIsRefused() {
        for (var bad : List.of(new NoteInput(SCENE_A, "prompt", 6, 2, "n"),     // ends one past the text
                new NoteInput(SCENE_A, "prompt", 7, 1, "n"),                       // starts at the end
                new NoteInput(SCENE_A, "prompt", Integer.MAX_VALUE, 200, "n"),     // overflow
                new NoteInput(SCENE_A, "hint", 0, 1, "n"))) {                      // empty field
            var e = assertThrows(ServiceException.class, () -> StudioSubmissionReviewService.anchor(DOCUMENT, List.of(bad)));
            assertEquals("批注范围超出该段原文", e.getMessage(), bad.toString());
        }
    }

    @Test void theChapterMustExistInTheReviewedVersion() {
        var e = assertThrows(ServiceException.class, () -> StudioSubmissionReviewService.anchor(DOCUMENT,
                List.of(new NoteInput(UUID.randomUUID().toString(), "prompt", 0, 1, "n"))));
        assertEquals("批注场景不存在于该版本", e.getMessage());
    }

    @Test void malformedNotesAreRefused() {
        for (var bad : List.of(new NoteInput(SCENE_A, "title", 0, 1, "n"),
                new NoteInput(SCENE_A, "prompt", -1, 1, "n"),
                new NoteInput(SCENE_A, "prompt", 0, 0, "n"),
                new NoteInput(SCENE_A, "prompt", 0, 201, "n"),
                new NoteInput(SCENE_A, "prompt", 0, 1, " "),
                new NoteInput(SCENE_A, "prompt", 0, 1, "x".repeat(301)),
                new NoteInput(SCENE_A, "prompt", 0, 1, "a\u0007b"),
                new NoteInput("not-a-uuid", "prompt", 0, 1, "n"),
                new NoteInput(SCENE_A, "prompt", null, 1, "n"))) {
            assertEquals("审核批注无效", assertThrows(ServiceException.class,
                    () -> StudioSubmissionReviewService.anchor(DOCUMENT, List.of(bad))).getMessage(), bad.toString());
        }
        assertEquals("审核批注无效", assertThrows(ServiceException.class, () -> StudioSubmissionReviewService.anchor(DOCUMENT,
                List.of(new NoteInput(SCENE_A, "prompt", 0, 1, "a"), new NoteInput(SCENE_A, "items", 0, 1, "b"))))
                .getMessage(), "one note per chapter");
        assertEquals(300, "😀".repeat(300).codePointCount(0, 600));
        assertDoesNotThrow(() -> StudioSubmissionReviewService.anchor(DOCUMENT,
                List.of(new NoteInput(SCENE_A, "prompt", 0, 1, "😀".repeat(300)))), "300 emoji are 300 code points");
    }

    @Test void decideStoresNotesOnlyWhenReturning() {
        var mapper = mock(StudioSubmissionReviewMapper.class);
        var service = new StudioSubmissionReviewService(mapper, mock(StudioAdaptationOrigin.class));
        String submission = UUID.randomUUID().toString(), request = UUID.randomUUID().toString();
        String digest = CanonicalDigest.sha256Hex(DOCUMENT);
        when(mapper.pending(submission, true)).thenReturn(new StudioSubmissionReviewMapper.Detail(
                submission, 1, null, digest, DOCUMENT, OWNER));
        when(mapper.decide(anyLong(), anyString(), anyString(), anyString(), anyString(), any())).thenReturn(1);
        when(mapper.insertNote(anyLong(), anyLong(), anyString(), anyString(), any())).thenReturn(1);
        var note = List.of(new NoteInput(SCENE_A, "prompt", 1, 1, "这里"));
        assertEquals("只有退回时可以附批注", assertThrows(ServiceException.class, () -> service.decide(RETURNER,
                new Decision(submission, digest, request, "APPROVED", null, note))).getMessage());
        service.decide(RETURNER, new Decision(submission, digest, request, "REJECTED", "请修改", note));
        verify(mapper).insertNote(eq(OWNER), eq(RETURNER), eq(request), eq(submission),
                eq(new StudioSubmissionReviewMapper.Note(SCENE_A, "prompt", 1, 1, "😀", "这里")));
    }

    @Test void oldClientsWithoutNotesKeepWorking() {
        var mapper = mock(StudioSubmissionReviewMapper.class);
        var service = new StudioSubmissionReviewService(mapper, mock(StudioAdaptationOrigin.class));
        String submission = UUID.randomUUID().toString(), request = UUID.randomUUID().toString();
        String digest = CanonicalDigest.sha256Hex(DOCUMENT);
        when(mapper.pending(submission, true)).thenReturn(new StudioSubmissionReviewMapper.Detail(
                submission, 1, null, digest, DOCUMENT, OWNER));
        when(mapper.decide(anyLong(), anyString(), anyString(), anyString(), anyString(), any())).thenReturn(1);
        var receipt = service.decide(RETURNER, new Decision(submission, digest, request, "REJECTED", "请修改"));
        assertEquals("请修改", receipt.feedback());
        verify(mapper, never()).insertNote(anyLong(), anyLong(), anyString(), anyString(), any());
        verify(mapper, never()).notes(anyString(), anyString());
    }

    @Test void aStaleRetryCannotReturnAVersionAReviewerAppealReopened() {
        var mapper = mock(StudioSubmissionReviewMapper.class);
        var service = new StudioSubmissionReviewService(mapper, mock(StudioAdaptationOrigin.class));
        String submission = UUID.randomUUID().toString(), request = UUID.randomUUID().toString();
        String digest = CanonicalDigest.sha256Hex(DOCUMENT);
        when(mapper.pending(submission, true)).thenReturn(new StudioSubmissionReviewMapper.Detail(
                submission, 1, null, digest, DOCUMENT, OWNER));
        when(mapper.reopened(RETURNER, request)).thenReturn(true);
        assertEquals(409, assertThrows(ServiceException.class, () -> service.decide(RETURNER,
                new Decision(submission, digest, request, "REJECTED", "请修改"))).getCode());
        verify(mapper, never()).decide(anyLong(), anyString(), anyString(), anyString(), anyString(), any());
    }

    @Test void theReturningReviewerCannotDecideAVersionReopenedByAnAcceptedAppeal() {
        var mapper = mock(StudioSubmissionReviewMapper.class);
        var service = new StudioSubmissionReviewService(mapper, mock(StudioAdaptationOrigin.class));
        String submission = UUID.randomUUID().toString();
        String digest = CanonicalDigest.sha256Hex(DOCUMENT);
        when(mapper.pending(submission, true)).thenReturn(new StudioSubmissionReviewMapper.Detail(
                submission, 1, null, digest, DOCUMENT, OWNER));
        when(mapper.reopenedBy(submission)).thenReturn(RETURNER);
        when(mapper.decide(anyLong(), anyString(), anyString(), anyString(), anyString(), any())).thenReturn(1);
        for (String status : new String[] {"REJECTED", "APPROVED"}) {
            var e = assertThrows(ServiceException.class, () -> service.decide(RETURNER,
                    new Decision(submission, digest, UUID.randomUUID().toString(), status, "REJECTED".equals(status) ? "再退" : null)));
            assertEquals(StudioSubmissionReviewService.REOPENED_BY_ME, e.getCode());
            assertEquals("该版本申诉已通过，请由另一位审核员处理", e.getMessage());
        }
        verify(mapper, never()).decide(eq(RETURNER), anyString(), anyString(), anyString(), anyString(), any());
        // The row lock is taken before the rule is read, inside the same call.
        var order = inOrder(mapper);
        order.verify(mapper).pending(submission, true);
        order.verify(mapper).reopenedBy(submission);
        assertEquals("APPROVED", service.decide(OTHER, new Decision(submission, digest, UUID.randomUUID().toString(),
                "APPROVED", null)).status());
    }

    @Test void theQueueSaysWhichReopenedVersionIsNotTheCallers() {
        var mapper = mock(StudioSubmissionReviewMapper.class);
        var service = new StudioSubmissionReviewService(mapper, mock(StudioAdaptationOrigin.class));
        String a = UUID.randomUUID().toString(), b = UUID.randomUUID().toString();
        when(mapper.queue(null, 21)).thenReturn(List.of(new StudioSubmissionReviewMapper.Entry(2, a, 1, null),
                new StudioSubmissionReviewMapper.Entry(1, b, 1, null)));
        when(mapper.reopenedIn(List.of(a, b))).thenReturn(List.of(new StudioSubmissionReviewMapper.Returned(a, RETURNER)));
        var mine = service.queue(RETURNER, null).items();
        assertTrue(mine.get(0).reopened() && mine.get(0).returnedByMe());
        assertFalse(mine.get(1).reopened() || mine.get(1).returnedByMe());
        var theirs = service.queue(OTHER, null).items();
        assertTrue(theirs.get(0).reopened() && !theirs.get(0).returnedByMe());
    }

    // ---------- appeal ----------

    private final StudioReviewAppealMapper appeals = mock(StudioReviewAppealMapper.class);
    private final StudioSubmissionReviewMapper reviews = mock(StudioSubmissionReviewMapper.class);
    private final StudioReviewAppealService service = new StudioReviewAppealService(appeals, reviews);
    private final String submission = UUID.randomUUID().toString(), appealId = UUID.randomUUID().toString();
    private final String returned = UUID.randomUUID().toString();

    private Appeal appeal(String status) {
        return new Appeal(1, appealId, submission, OWNER, UUID.randomUUID().toString(), "请再看一次", status,
                RETURNER, returned, null, null, null, null, new Date(), null);
    }

    private void pendingAppeal() {
        when(appeals.byId(eq(appealId), anyBoolean())).thenReturn(appeal("PENDING"));
        when(appeals.source(eq(submission), anyBoolean())).thenReturn(new Source(submission, 1, "REJECTED", "fb",
                CanonicalDigest.sha256Hex(DOCUMENT), DOCUMENT, RETURNER, returned));
    }

    @Test void theReviewerWhoReturnedTheVersionCannotDecideItsAppeal() {
        pendingAppeal();
        for (String outcome : new String[] {"ACCEPTED", "DECLINED"}) {
            var e = assertThrows(ServiceException.class, () -> service.decide(RETURNER,
                    new StudioReviewAppealService.Decision(appealId, UUID.randomUUID().toString(), outcome, "理由")));
            assertEquals(403, e.getCode());
            assertEquals("退回该版本的审核员不能处理此申诉", e.getMessage());
        }
        verify(appeals, never()).reopen(anyString(), anyLong(), anyString());
        verify(appeals, never()).decide(anyString(), anyLong(), anyString(), anyString(), anyString());
    }

    @Test void anAcceptedAppealPutsTheVersionBackIntoReviewOnly() {
        pendingAppeal();
        when(appeals.reopen(submission, RETURNER, returned)).thenReturn(1);
        when(appeals.decide(eq(appealId), eq(OTHER), anyString(), eq("ACCEPTED"), eq("理由"))).thenReturn(1);
        service.decide(OTHER, new StudioReviewAppealService.Decision(appealId, UUID.randomUUID().toString(), "ACCEPTED", " 理由 "));
        verify(appeals).reopen(submission, RETURNER, returned);
        verifyNoInteractions(reviews);
    }

    @Test void aDeclinedAppealLeavesTheVersionReturned() {
        pendingAppeal();
        when(appeals.decide(eq(appealId), eq(OTHER), anyString(), eq("DECLINED"), eq("理由"))).thenReturn(1);
        service.decide(OTHER, new StudioReviewAppealService.Decision(appealId, UUID.randomUUID().toString(), "DECLINED", "理由"));
        verify(appeals, never()).reopen(anyString(), anyLong(), anyString());
    }

    @Test void onlyAReturnedVersionCanBeAppealedAndOnlyOnce() {
        when(appeals.lockMember(OWNER)).thenReturn(OWNER);
        var input = new StudioReviewAppealService.Submit(UUID.fromString(submission), UUID.randomUUID(), "请再看一次");
        when(appeals.ownVersion(OWNER, submission, true)).thenReturn(new Version(submission, 2, "PENDING", null, null, null));
        assertEquals("只有被退回的版本可以申诉", assertThrows(ServiceException.class, () -> service.submit(OWNER, input)).getMessage());
        when(appeals.ownVersion(OWNER, submission, true)).thenReturn(new Version(submission, 2, "REJECTED", "fb", RETURNER, returned));
        when(appeals.bySubmission(submission, false)).thenReturn(appeal("WITHDRAWN"));
        assertEquals("该版本已申诉过", assertThrows(ServiceException.class, () -> service.submit(OWNER, input)).getMessage());
        verify(appeals, never()).insert(anyString(), anyLong(), anyString(), anyString(), anyString(), anyLong(), anyString());
    }

    @Test void aDecidedAppealCannotBeWithdrawn() {
        when(appeals.lockMember(OWNER)).thenReturn(OWNER);
        when(appeals.ownVersion(OWNER, submission, false)).thenReturn(new Version(submission, 2, "REJECTED", "fb", RETURNER, returned));
        when(appeals.bySubmission(submission, true)).thenReturn(appeal("DECLINED"));
        var e = assertThrows(ServiceException.class, () -> service.withdraw(OWNER,
                new StudioReviewAppealService.Withdraw(UUID.fromString(submission), UUID.randomUUID())));
        assertEquals("申诉已有结论，无法撤回", e.getMessage());
    }

    @Test void theAuthorReadsNotesWithTheResult() {
        when(appeals.ownVersion(OWNER, submission, false)).thenReturn(new Version(submission, 2, "REJECTED", "fb", RETURNER, returned));
        when(reviews.notes(submission, returned)).thenReturn(List.of(
                new StudioSubmissionReviewMapper.Note(SCENE_A, "prompt", 1, 1, "😀", "这里")));
        var result = service.review(OWNER, UUID.fromString(submission));
        assertEquals("REJECTED", result.status());
        assertEquals("fb", result.feedback());
        assertEquals("😀", result.notes().getFirst().quote());
        assertNull(result.appeal());
        when(appeals.ownVersion(12L, submission, false)).thenReturn(null);
        assertEquals(404, assertThrows(ServiceException.class, () -> service.review(12L, UUID.fromString(submission))).getCode());
    }
}
