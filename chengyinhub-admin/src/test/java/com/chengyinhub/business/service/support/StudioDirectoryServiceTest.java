package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper.Row;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.service.support.StudioDirectoryService.Launch;
import com.chengyinhub.business.service.support.StudioDirectoryService.Listing;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioDirectoryController;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.stream.LongStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.mock.web.MockHttpServletResponse;

class StudioDirectoryServiceTest {
    private static final long OWNER = 81L, PLAYER = 90L, TEAM = 91L;
    private static final String DOCUMENT = """
            {"format":"chein.studio/1","story":{"title":"船灯","style":"paper","scenes":[
             {"id":"a793e114-8629-4f7b-a32e-f6b6a120e50c","game":"shake","items":"","route":"both",
              "prompt":"摇动船灯","payoff":"私有谜底","hint":"","clueA":"","clueB":""}]}}
            """;
    private static final String DIGEST = CanonicalDigest.sha256Hex(DOCUMENT);
    private final UUID work = UUID.randomUUID(), submission = UUID.randomUUID(), edition = UUID.randomUUID();
    private final StudioDirectoryMapper works = mock(StudioDirectoryMapper.class);
    private final StudioReleaseMapper releases = mock(StudioReleaseMapper.class);
    private final StudioPublisherService publisher = mock(StudioPublisherService.class);
    private final StudioPublicReviewService reviews = mock(StudioPublicReviewService.class);
    private final StudioCmsProjectionService cms = mock(StudioCmsProjectionService.class);
    private final StudioChannelService channels = mock(StudioChannelService.class);
    private final StudioDirectoryService service = new StudioDirectoryService(
            works, releases, publisher, reviews, cms, new StudioPreviewService(), channels, mock(StudioClipBinding.class));

    private Row row(int revision, int rollout, boolean listed) {
        return new Row(1L, work.toString(), OWNER, revision, edition.toString(), submission.toString(), DIGEST,
                2, 8, 11, rollout, "CN", "作者内部说明", 52, 72, listed, "船灯", 1);
    }

    private Launch request(List<String> capabilities) {
        return new Launch(work, 1, TEAM, UUID.randomUUID(), capabilities);
    }

    private void published() {
        when(channels.signingEnabled()).thenReturn(true);
        when(works.current(work.toString(), false)).thenReturn(row(1, 100, true));
        when(works.current(work.toString(), true)).thenReturn(row(1, 100, true));
        when(reviews.requireApprovedForUpdate(OWNER, submission, DIGEST, 8)).thenReturn(11L);
        when(reviews.approvedId(OWNER, submission, DIGEST, 8)).thenReturn(11L);
        when(releases.listedForUpdate(submission.toString())).thenReturn(new StudioReleaseMapper.Approved(DOCUMENT, DIGEST));
        var projection = new StudioCmsProjectionService.Projection(52L, 72L, List.of(135L));
        when(cms.read(OWNER, submission, DIGEST)).thenReturn(projection);
        when(cms.findVisible(OWNER, submission, DIGEST)).thenReturn(projection);
    }

    private static void denied(int code, Executable block) {
        assertEquals(code, assertThrows(ServiceException.class, block).getCode());
    }

    private void neverStarted() {
        verify(channels, never()).startPublic(anyLong(), anyLong(), any(), any(), any(), any());
    }

    @Test void signerRequiredForBrowsePublicationAndLaunchButNotTakingTheWorkDown() {
        when(works.owned(OWNER, submission.toString(), true))
                .thenReturn(new StudioDirectoryMapper.Work(1L, work.toString(), OWNER, 1));
        var input = new Listing(submission, DIGEST, 1, 11L, 100, "CN", "首次公开", UUID.randomUUID());
        denied(503, () -> service.change(OWNER, input));
        denied(503, () -> service.browse(PLAYER, null, "CN"));
        denied(503, () -> service.launch(PLAYER, request(List.of("shake@1"))));
        var order = inOrder(publisher, works);
        order.verify(publisher).lockOwner(OWNER);
        order.verify(works).prepare(eq(OWNER), eq(submission.toString()), anyString());
        neverStarted();
        verifyNoInteractions(cms, reviews);
        when(works.current(work.toString(), true)).thenReturn(row(1, 100, false));
        when(works.current(work.toString(), false)).thenReturn(row(2, 0, false));
        when(works.append(eq(OWNER), eq(work.toString()), anyString(), eq(8L), anyString(), any())).thenReturn(1);
        when(works.advance(OWNER, work.toString(), 1)).thenReturn(1);
        var off = service.change(OWNER, new Listing(submission, DIGEST, 1, 11L, 0, "CN", "主动下架", UUID.randomUUID()));
        assertFalse(off.visible());
        assertEquals(0, off.rollout());
        verify(publisher, never()).requireActiveForUpdate(OWNER);
    }

    @Test void launchNeedsEveryRequiredVersionAndBindsThePublicEditionToOrderedRealNodeIds() {
        published();
        denied(400, () -> service.launch(PLAYER, request(List.of("shake@1", "shake@1"))));
        denied(400, () -> service.launch(PLAYER, request(List.of("shake@2"))));
        denied(409, () -> service.launch(PLAYER, request(List.of())));
        denied(409, () -> service.launch(PLAYER, request(List.of("quiz@1"))));
        neverStarted();
        var input = request(List.of("quiz@1","shake@1"));
        service.launch(PLAYER, input);
        var body = ArgumentCaptor.forClass(byte[].class);
        verify(channels).startPublic(eq(PLAYER), eq(TEAM), eq(input.requestId()), body.capture(), eq(submission),
                eq(new StudioChannelService.PublicEdition(work.toString(), 1, edition.toString(), 52, 72, List.of(135L))));
        assertArrayEquals(DOCUMENT.getBytes(StandardCharsets.UTF_8), body.getValue());
    }

    @Test void delistedAndStaleRevisionsCannotOpenNewRoomsButAnExistingReceiptCanBeReadBack() {
        published();
        var input = request(List.of("shake@1"));
        var old = mock(StudioChannelService.View.class);
        when(channels.resumePublic(PLAYER, TEAM, input.requestId(), work, 1)).thenReturn(old);
        when(works.current(work.toString(), false)).thenReturn(row(2, 0, false), row(1, 100, false), row(1, 0, true));
        assertSame(old, service.launch(PLAYER, input));
        for (int i = 0; i < 3; i++) denied(404, () -> service.launch(PLAYER, request(List.of("shake@1"))));
        verifyNoInteractions(reviews, cms);
        neverStarted();
    }

    @Test void sameDigestNewReviewAndChangesBetweenInitialReadAndLockCannotReuseOldCard() {
        published();
        when(reviews.requireApprovedForUpdate(OWNER, submission, DIGEST, 8)).thenReturn(12L, 11L);
        denied(404, () -> service.launch(PLAYER, request(List.of("shake@1"))));
        when(works.current(work.toString(), true)).thenReturn(row(2, 100, true), row(1, 100, true));
        denied(409, () -> service.launch(PLAYER, request(List.of("shake@1"))));
        when(releases.listedForUpdate(submission.toString())).thenReturn(
                new StudioReleaseMapper.Approved(DOCUMENT + " ", DIGEST), new StudioReleaseMapper.Approved(DOCUMENT, DIGEST));
        denied(409, () -> service.launch(PLAYER, request(List.of("shake@1"))));
        when(cms.read(OWNER, submission, DIGEST)).thenReturn(new StudioCmsProjectionService.Projection(52L, 73L, List.of(135L)),
                new StudioCmsProjectionService.Projection(52L, 72L, List.of()));
        denied(404, () -> service.launch(PLAYER, request(List.of("shake@1"))));
        denied(404, () -> service.launch(PLAYER, request(List.of("shake@1"))));
        neverStarted();
    }

    @Test void batchIsStableMonotoneAndEnforcedOnDirectLaunchAsWellAsBrowsing() {
        published();
        var limited = row(1, 10, true);
        when(works.catalog(null, "CN")).thenReturn(List.of(limited));
        when(works.current(work.toString(), false)).thenReturn(limited);
        long outside = LongStream.rangeClosed(1, 1000)
                .filter(id -> !StudioDirectoryService.inBatch(work.toString(), id, 10)).findFirst().orElseThrow();
        assertTrue(service.browse(outside, null, "CN").items().isEmpty());
        denied(404, () -> service.launch(outside, request(List.of("shake@1"))));
        neverStarted();
        for (long id = 1; id <= 100; id++) {
            boolean included = false;
            for (int percentage : List.of(0, 1, 10, 25, 50, 100)) {
                boolean now = StudioDirectoryService.inBatch(work.toString(), id, percentage);
                if (included) assertTrue(now);
                if (percentage == 0) assertFalse(now);
                included = now;
            }
            assertTrue(included);
        }
    }

    @Test void filteredPageStillAdvancesAndCardsNeverLeakEditionInviteDigestOwnerOrAuthorNotes() {
        published();
        var rows = LongStream.rangeClosed(1, 21).mapToObj(i ->
                new Row(22-i, new UUID(31L, i).toString(), OWNER, 1, edition.toString(), submission.toString(),
                        DIGEST, 2, 8, 11, 100, "CN", "作者内部说明", 52, 72, true, "船灯", 1)).toList();
        when(works.catalog(null, "CN")).thenReturn(rows);
        when(works.catalog(2L, "CN")).thenReturn(List.of(rows.getLast()));
        when(reviews.approvedId(OWNER, submission, DIGEST, 8)).thenReturn(19L);
        var first = service.browse(PLAYER, null, "CN");
        assertTrue(first.items().isEmpty());
        assertEquals(2L, first.nextBeforeId());
        when(reviews.approvedId(OWNER, submission, DIGEST, 8)).thenReturn(11L);
        var page = service.browse(PLAYER, first.nextBeforeId(), "CN");
        assertNull(page.nextBeforeId());
        assertEquals(1, page.items().size());
        var wire = new ObjectMapper().valueToTree(page.items().getFirst());
        assertEquals(8, wire.size());
        assertEquals(rows.getLast().workId(), wire.path("workId").asText());
        for (String field : List.of("editionId", "document", "submissionId", "digest", "owner", "grantId", "reviewId", "reason"))
            assertFalse(wire.has(field));
        assertFalse(wire.toString().contains("作者内部说明"));
        var credit = new StudioAdaptationService.Credit(UUID.randomUUID(), 4, 3);
        when(reviews.credit(OWNER, submission.toString())).thenReturn(credit);
        var card = service.browse(PLAYER, first.nextBeforeId(), "CN").items().getFirst();
        assertEquals(credit, card.source());
        var linked = new ObjectMapper().valueToTree(card);
        assertEquals(9, linked.size());
        assertEquals(3, linked.path("source").size());
        assertEquals(credit.workId().toString(), linked.at("/source/workId").asText());
        assertFalse(linked.toString().contains(submission.toString()));
    }

    @Test void malformedPublicationAndForeignOwnershipDoNotReachDistribution() {
        denied(400, () -> service.browse(PLAYER, 0L, "CN"));
        denied(400, () -> service.browse(PLAYER, null, "CN-12"));
        denied(400, () -> service.history(OWNER, submission, 0));
        denied(404, () -> service.status(PLAYER, submission));
        denied(404, () -> service.history(PLAYER, submission, null));
        for (String reason : List.of(" ", "字".repeat(201), "https://example.invalid", "甲\n乙"))
            denied(400, () -> service.change(OWNER, new Listing(submission, DIGEST, 0, 11L, 100, "CN", reason, UUID.randomUUID())));
        denied(400, () -> service.change(OWNER, new Listing(submission, DIGEST, 0, 11L, 30, "CN", "试行", UUID.randomUUID())));
        verifyNoInteractions(channels, cms, reviews);
    }

    @Test void directoryEndpointsAuthenticateBeforeServingAndAreNeverPubliclyCached() {
        ApiStudioDirectoryController guest = new ApiStudioDirectoryController(service) {
            @Override public Long getAppUserId() { return null; }
        };
        var response = new MockHttpServletResponse();
        assertEquals(401, guest.signing(response).get("code"));
        assertEquals(401, guest.list(null, "CN", response).get("code"));
        assertEquals(401, guest.status(submission, response).get("code"));
        assertEquals(401, guest.history(submission, null, response).get("code"));
        assertEquals(401, guest.change(null, response).get("code"));
        assertEquals(401, guest.launch(null, response).get("code"));
        verifyNoInteractions(works, channels, publisher, reviews, releases, cms);
        ApiStudioDirectoryController member = new ApiStudioDirectoryController(service) {
            @Override public Long getAppUserId() { return PLAYER; }
        };
        when(channels.signingProof()).thenReturn("unsigned");
        assertEquals(new StudioDirectoryService.Signing("unsigned"), member.signing(response).get("data"));
        assertEquals(503, member.list(null, "CN", response).get("code"));
        assertEquals(404, member.status(submission, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        verify(releases).info(PLAYER, submission.toString());
        for (var type : List.of(StudioDirectoryService.class, ApiStudioDirectoryController.class)) {
            assertEquals("studio-test & !prod & !production", type.getAnnotation(Profile.class).value()[0]);
            assertEquals("chengyin.studio.preview-enabled", type.getAnnotation(ConditionalOnProperty.class).name()[0]);
        }
    }
}
