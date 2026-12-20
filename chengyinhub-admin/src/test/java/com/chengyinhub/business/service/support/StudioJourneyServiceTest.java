package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper.Measure;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.StudioJourneyController;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudioJourneyServiceTest {
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final StudioChannelService channel = mock(StudioChannelService.class);
    private final StudioReleaseRunMapper runs = mock(StudioReleaseRunMapper.class);
    private final StudioJourneyService service = new StudioJourneyService(teams, channel, runs);
    private final UUID id = UUID.randomUUID();
    private final String version = UUID.randomUUID().toString();

    private StudioJourneyService.Report report(String kind, Boolean consent) {
        return new StudioJourneyService.Report(5L, id, 9, 3, kind, consent);
    }

    @Test void missingConsentOrUnsupportedKindsNeverQueryTheRoom() {
        for (var input : List.of(report("EXIT", false), report("EXIT", null), report("ANSWER", true),
                report("HINT_3", true), report("SOLVE", true))) {
            assertEquals(400, assertThrows(ServiceException.class, () -> service.report(8L, input)).getCode());
        }
        assertEquals(401, assertThrows(ServiceException.class, () -> service.report(null, report("EXIT", true))).getCode());
        verifyNoInteractions(teams, channel, runs);
    }

    @Test void unavailableStaleAndUninstrumentedRoomsNeverCreateObservations() {
        when(teams.selectPlayTeamByIdForUpdate(5L)).thenReturn(new PlayTeam());
        when(channel.state(7L, 5L)).thenThrow(new ServiceException("频道试局不可用", 404));
        var view = mock(StudioChannelService.View.class);
        when(channel.state(8L, 5L)).thenReturn(view);
        var action = report("EXIT", true);
        assertEquals(404, assertThrows(ServiceException.class, () -> service.report(7L, action)).getCode());
        when(view.roomId()).thenReturn(id.toString());
        when(view.scene()).thenReturn(3);
        when(view.revision()).thenReturn(9);
        assertEquals(409, assertThrows(ServiceException.class, () -> service.report(8L, action)).getCode());
        when(view.releaseId()).thenReturn(version);
        for (var stale : List.of(new StudioJourneyService.Report(5L, UUID.randomUUID(), 9, 3, "EXIT", true),
                new StudioJourneyService.Report(5L, id, 8, 3, "EXIT", true),
                new StudioJourneyService.Report(5L, id, 9, 4, "EXIT", true))) {
            assertEquals(409, assertThrows(ServiceException.class, () -> service.report(8L, stale)).getCode());
        }
        verifyNoInteractions(runs);
        when(runs.observedStage(version, id.toString(), 3)).thenReturn(null, 3);
        assertEquals(409, assertThrows(ServiceException.class, () -> service.report(8L, action)).getCode());
        verify(runs, never()).report(anyString(), anyString(), anyInt(), anyInt(), anyInt());
        var controller = new StudioJourneyController(service) {
            @Override public Long getAppUserId() { return 8L; }
        };
        var response = new MockHttpServletResponse();
        var receipt = controller.report(action, response);
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        assertEquals(new StudioJourneyService.Receipt(id, 9, 3, "EXIT"), receipt.get("data"));
        verify(runs).report(version, id.toString(), 3, 0, 1);
        assertEquals("HINT_2", service.report(8L, report("HINT_2", true)).kind());
        verify(runs).report(version, id.toString(), 3, 2, 0);
        String edition = UUID.randomUUID().toString(), work = UUID.randomUUID().toString();
        when(view.releaseId()).thenReturn(edition);
        when(view.publication()).thenReturn(new StudioChannelService.Reference(work, 3, 11, 12, 13L));
        assertEquals(409, assertThrows(ServiceException.class, () -> service.report(8L, action)).getCode());
        when(runs.publishedRelease(id.toString(), work, 3, edition)).thenReturn(version);
        var published = service.report(8L, report("HINT_1", true));
        assertEquals(new StudioJourneyService.Receipt(id, 9, 3, "HINT_1"), published);
        verify(runs).report(version, id.toString(), 3, 1, 0);
        verify(runs, never()).report(eq(edition), anyString(), anyInt(), anyInt(), anyInt());
        when(view.finished()).thenReturn(true);
        assertEquals(409, assertThrows(ServiceException.class, () -> service.report(8L, action)).getCode());
        verify(runs, never()).finish(anyString());
    }

    @Test void noSkippedScenesPrivateInputsOrRepeatedAttemptInflationInProof() {
        var json = new ObjectMapper();
        var room = json.createObjectNode().put("openedAt", 100L).put("index", 0);
        var scenes = room.putObject("story").putArray("scenes");
        scenes.addObject().put("game","quiz").put("items","correct\nwrong").put("route","both");
        scenes.addObject().put("game","shake").put("route","first");
        scenes.addObject().put("game","shake").put("route","second");
        assertFalse(StudioJourneyFacts.wrong(room, "1:a", "fingerprint", "wrong"));
        StudioJourneyFacts.begin(room);
        assertFalse(StudioJourneyFacts.wrong(room, "1:a", "fingerprint", "invented"));
        assertTrue(StudioJourneyFacts.wrong(room, "1:a", "fingerprint", "wrong"));
        assertFalse(StudioJourneyFacts.wrong(room, "1:a", "fingerprint", "wrong"));
        assertEquals(409, assertThrows(ServiceException.class, () ->
                StudioJourneyFacts.checkRetry(room, "1:a", "different")).getCode());
        assertEquals(422, assertThrows(ServiceException.class, () ->
                StudioJourneyFacts.checkRetry(room, "1:a", "fingerprint")).getCode());
        assertTrue(StudioJourneyFacts.wrong(room, "1:b", "fingerprint", "wrong"));
        assertTrue(StudioJourneyFacts.wrong(room, "1:c", "fingerprint", "wrong"));
        assertFalse(StudioJourneyFacts.wrong(room, "1:d", "fingerprint", "wrong"));
        room.put("index", 2).put("route", "second");
        StudioJourneyFacts.advanced(room, 0, 120100L);
        var proof = StudioReleaseJournal.proof(room);
        assertEquals(List.of(new Measure(1, 3, 2), new Measure(3, null, null)), proof.measures());
        String facts = json.valueToTree(proof).toString();
        for (String privateText : List.of("wrong", "fingerprint", "correct", "1:a", "rejected"))
            assertFalse(facts.contains(privateText));
        assertFalse(StudioJourneyFacts.valid(proof.measures(), List.of(1), 2));
        assertFalse(StudioJourneyFacts.valid(List.of(new Measure(1, 4, null)), List.of(), 1));
        assertFalse(StudioJourneyFacts.valid(List.of(new Measure(1, 1, 1)), List.of(), 1));
    }
}
