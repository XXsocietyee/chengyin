package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.externalgame.ExternalGameService;
import com.chengyinhub.business.service.support.externalgame.ExternalGameSessionService;
import com.chengyinhub.common.exception.ServiceException;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ApiExternalGameSessionControllerTest {
    private final ExternalGameSessionService sessions = mock(ExternalGameSessionService.class);
    private final ExternalGameSessionService.StartRequest start =
            new ExternalGameSessionService.StartRequest("demo.walk", null, null, null);

    private ApiExternalGameController controller(Long member) {
        return new ApiExternalGameController(mock(ExternalGameService.class), sessions) {
            @Override public Long getAppUserId() { return member; }
        };
    }

    @Test void anonymousRequestsNeverReachSessionStorage() {
        ApiExternalGameController guest = controller(null);
        assertEquals(401, guest.startSession(start).get("code"));
        assertEquals(401, guest.sessionResult("s1", null).get("code"));
        verifyNoInteractions(sessions);
    }

    @Test void usesAuthenticatedMemberForBothCallsAndPreservesRefusals() {
        ApiExternalGameController player = controller(7L);
        Map<String, Object> ticket = Map.of("sessionId", "s1", "gameId", start.gameId());
        when(sessions.start(7L, start)).thenReturn(ticket);
        assertEquals(ticket, player.startSession(start).get("data"));
        var result = new ExternalGameSessionService.ResultRequest("n", true, 10L, 8000L, "d", "s");
        when(sessions.result(7L, "s1", result)).thenThrow(new ServiceException("结果冲突", 409));
        assertEquals(409, player.sessionResult("s1", result).get("code"));
        verify(sessions).result(7L, "s1", result);
    }
}
