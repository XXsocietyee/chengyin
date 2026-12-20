package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.service.support.StudioChannelService;
import com.chengyinhub.business.service.support.StudioPreviewService;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class ApiStudioChannelControllerTest {
    private final StudioChannelService games = mock(StudioChannelService.class);
    private final MockHttpServletResponse response = new MockHttpServletResponse();

    private ApiStudioChannelController controller(Long member) {
        return new ApiStudioChannelController(games) {
            @Override public Long getAppUserId() { return member; }
        };
    }

    @Test void authenticationPrecedesReadingTheDraftAndPrivateStateIsNeverCached() {
        var guest = controller(null);
        assertEquals(401, guest.start(2L, UUID.randomUUID(), null, response).get("code"));
        assertEquals(401, guest.answer(null, response).get("code"));
        assertEquals(401, guest.state(2L, response).get("code"));
        assertEquals(401, guest.signal(null, response).get("code"));
        assertEquals(401, guest.mute(null, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        verifyNoInteractions(games);
    }

    @Test void directedInteractionUsesOnlyTheAuthenticatedMemberAndPreservesConflictCodes() {
        var input = new StudioChannelService.Signal(2L, UUID.randomUUID(), 4, UUID.randomUUID(), 1, "thanks");
        when(games.signal(7L, input)).thenThrow(new ServiceException("试局状态已变化，请刷新", 409));
        assertEquals(409, controller(7L).signal(input, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        verify(games).signal(7L, input);
    }

    @Test void hiddenLengthUploadIsBoundedAndStateUsesTheSignedInViewer() {
        var api = controller(7L);
        var request = new MockHttpServletRequest() {
            @Override public long getContentLengthLong() { return -1; }
        };
        request.setContent(new byte[StudioPreviewService.MAX_BYTES + 1]);
        assertEquals(413, api.start(2L, UUID.randomUUID(), request, response).get("code"));
        verifyNoInteractions(games);
        response.reset();
        when(games.state(7L, 2L)).thenThrow(new ServiceException("频道试局不可用", 404));
        assertEquals(404, api.state(2L, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        verify(games).state(7L, 2L);
    }
}
