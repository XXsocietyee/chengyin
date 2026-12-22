package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IClubEventRsvpService;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/** 来宾回复:开关关着时请求体一个字节都不读;开着时读小体量 JSON,超限拒绝。 */
class ApiClubEventRsvpControllerGuestTest {
    private static final String TOKEN = "AbCdEfGhIjKlMnOpQrStUv";

    @Test
    void whenGuestRepliesAreOffTheBodyIsNeverRead() throws Exception {
        IClubEventRsvpService service = mock(IClubEventRsvpService.class);
        doThrow(new ServiceException("off", 409)).when(service).requireGuestReplyOpen();
        HttpServletRequest request = mock(HttpServletRequest.class);

        assertThrows(ServiceException.class, () -> new ApiClubEventRsvpController(service).guestRsvp(TOKEN, request));

        verifyNoInteractions(request);
        verify(service, never()).guestRsvp(any(), any(), any(), any(), any());
    }

    @Test
    void whenOnTheBodyIsPassedThroughAndOversizedBodiesAreRefused() {
        IClubEventRsvpService service = mock(IClubEventRsvpService.class);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/club/event/invite/" + TOKEN + "/rsvp");
        request.setContent("{\"response\":\"GOING\",\"name\":\"小鹿\",\"contactType\":\"PHONE\",\"contact\":\"+8613800000000\"}"
                .getBytes(StandardCharsets.UTF_8));
        new ApiClubEventRsvpController(service).guestRsvp(TOKEN, request);
        verify(service).guestRsvp(TOKEN, "GOING", "小鹿", "PHONE", "+8613800000000");

        MockHttpServletRequest big = new MockHttpServletRequest("POST", "/x");
        big.setContent(("{\"name\":\"" + "a".repeat(ApiClubEventRsvpController.GUEST_BODY_LIMIT) + "\"}")
                .getBytes(StandardCharsets.UTF_8));
        ServiceException tooBig = assertThrows(ServiceException.class, () -> ApiClubEventRsvpController.readBody(big));
        assertEquals("BODY_INVALID", ((Map<?, ?>) tooBig.getData()).get("reason"));
    }
}
