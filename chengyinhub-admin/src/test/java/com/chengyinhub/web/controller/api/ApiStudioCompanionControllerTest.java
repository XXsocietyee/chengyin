package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.chengyinhub.business.service.support.StudioCompanionService;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class ApiStudioCompanionControllerTest {
    private final StudioCompanionService service = mock(StudioCompanionService.class);
    private final MockHttpServletResponse response = new MockHttpServletResponse();
    private ApiStudioCompanionController controller(Long member) {
        return new ApiStudioCompanionController(service) {
            @Override public Long getAppUserId() { return member; }
        };
    }
    private Object post(String input) {
        var request = new MockHttpServletRequest();
        request.setContent(input.getBytes(StandardCharsets.UTF_8));
        return controller(42L).act(request, response).get("code");
    }

    @Test void deniesGuestBeforeReadingBodyAndRejectsCoordinatesAliasesAndFractionalCells() {
        assertEquals(401, controller(null).act(null, response).get("code"));
        assertEquals(401, controller(null).state(1L, UUID.randomUUID(), 2, response).get("code"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        for (String body : List.of("{\"memberId\":2}", "{\"latitude\":3.29}", "{\"cell\":{\"row\":1.2}}",
                "{\"slot\":2,\"slot\":3}", "{\"feature\":1}", "{} {}"))
            assertEquals(400, post(body));
        assertEquals(413, post("x".repeat(1025)));
        verifyNoInteractions(service);
    }

    @Test void usesOnlySessionMemberAndPreservesConflict() {
        UUID room = UUID.randomUUID();
        when(service.act(eq(42L), any())).thenThrow(new ServiceException("刷新", 409));
        String json = """
                {"teamId":7,"roomId":"%s","slot":2,"scope":"%s","expectedRevision":8,
                 "feature":"AREA","action":"MARK","cell":{"row":11,"column":77}}
                """.formatted(room, "a".repeat(64));
        assertEquals(409, post(json));
        verify(service).act(42L, new StudioCompanionService.Command(7L, room, 2, "a".repeat(64), 8,
                StudioCompanionService.Feature.AREA, StudioCompanionService.Action.MARK,
                new StudioCompanionService.Cell(11, 77)));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
    }
}
