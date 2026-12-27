package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.service.IPlayInviteService;
import com.chengyinhub.business.service.IPlayInviteService.PlayInviteException;
import com.chengyinhub.business.service.support.PlayCrewService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class ApiPlayInviteControllerTest {
    private static final long MEMBER = 77;
    private static final Map<String, Object> SCOPE = Map.of("kind", "TOPIC", "id", "5");
    private final IPlayInviteService invites = mock(IPlayInviteService.class);
    private final ApiPlayInviteController controller = spy(new ApiPlayInviteController(invites));

    @Test void routesKeepTheirNamesAndEveryCallIsRateLimitedPerMember() {
        assertArrayEquals(new String[]{"/api/play"}, ApiPlayInviteController.class.getAnnotation(RequestMapping.class).value());
        Map<String, String> posts = Map.of("send", "/invites", "accept", "/invites/{inviteId}/accept",
                "decline", "/invites/{inviteId}/decline", "cancel", "/invites/{inviteId}/cancel",
                "block", "/people/{personRef}/block", "report", "/people/{personRef}/report");
        int seen = 0;
        for (Method method : ApiPlayInviteController.class.getDeclaredMethods()) {
            PostMapping post = method.getAnnotation(PostMapping.class);
            GetMapping get = method.getAnnotation(GetMapping.class);
            if (post == null && get == null) continue;
            seen++;
            if (post != null) {
                String[] paths = post.path().length > 0 ? post.path() : post.value();
                assertArrayEquals(new String[]{posts.get(method.getName())}, paths, method.getName());
            } else {
                assertEquals("open", method.getName());
                assertArrayEquals(new String[]{"/invites"}, get.value());
            }
            RateLimiter limit = method.getAnnotation(RateLimiter.class);
            assertNotNull(limit, method.getName());
            assertEquals(LimitType.MEMBER, limit.limitType());
            assertEquals(60, limit.time());
        }
        assertEquals(7, seen);
    }

    @Test void successIsTheUsualEnvelopeAndNeverCached() {
        doReturn(MEMBER).when(controller).getAppUserId();
        Map<String, Object> sent = Map.of("inviteId", "AAAAAAAAAAAAAAAAAAAAAA", "state", "SENT", "expiresAt", 1L);
        when(invites.send(eq(MEMBER), eq("r"), any(PlayPresenceScope.class), eq("pr1.x"))).thenReturn(sent);
        var response = new MockHttpServletResponse();
        AjaxResult answer = controller.send(Map.of("requestId", "r", "scope", SCOPE, "personRef", "pr1.x"), response);
        assertEquals(200, answer.get(AjaxResult.CODE_TAG));
        assertSame(sent, answer.get(AjaxResult.DATA_TAG));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        var view = new PlayCrewService.View(5, 6, false, 2, null, 9L);
        when(invites.accept(MEMBER, "abc")).thenReturn(view);
        assertSame(view, controller.accept("abc", new MockHttpServletResponse()).get(AjaxResult.DATA_TAG));
        when(invites.open(MEMBER)).thenReturn(Map.of("received", List.of(), "sent", List.of()));
        var listed = new MockHttpServletResponse();
        assertEquals(Map.of("received", List.of(), "sent", List.of()), controller.open(listed).get(AjaxResult.DATA_TAG));
        assertEquals("private, no-store", listed.getHeader("Cache-Control"));
    }

    @Test void refusalsCarryTheHttpCodeAndErrorCode() {
        doReturn(MEMBER).when(controller).getAppUserId();
        PlayInviteException[] cases = {PlayInviteException.gone(), PlayInviteException.teamFull(),
                PlayInviteException.alreadyInTeam(), PlayInviteException.limit(), PlayInviteException.personUnavailable(),
                PlayInviteException.badRequest(), PlayInviteException.off()};
        int[] codes = {404, 409, 409, 429, 404, 400, 404};
        for (int i = 0; i < cases.length; i++) {
            doThrow(cases[i]).when(invites).accept(MEMBER, "abc");
            var response = new MockHttpServletResponse();
            AjaxResult answer = controller.accept("abc", response);
            assertEquals(codes[i], answer.get(AjaxResult.CODE_TAG));
            assertEquals(cases[i].getErrorCode(), answer.get("errorCode"));
            assertEquals("private, no-store", response.getHeader("Cache-Control"));
        }
    }

    @Test void badBodiesAreRefusedBeforeTheService() {
        doReturn(MEMBER).when(controller).getAppUserId();
        assertEquals("INVITE_BAD_REQUEST", controller.send(null, new MockHttpServletResponse()).get("errorCode"));
        assertEquals("INVITE_BAD_REQUEST", controller.send(Map.of("requestId", "r", "scope", Map.of("kind", "NOPE", "id", "1"),
                "personRef", "x"), new MockHttpServletResponse()).get("errorCode"));
        assertEquals("INVITE_BAD_REQUEST", controller.send(Map.of("requestId", 5, "scope", SCOPE, "personRef", "x"),
                new MockHttpServletResponse()).get("errorCode"));
        assertEquals("INVITE_BAD_REQUEST", controller.block("x", null, new MockHttpServletResponse()).get("errorCode"));
        Map<String, Object> report = new HashMap<>(Map.of("scope", SCOPE, "reason", "SPAM", "note", 7));
        assertEquals("INVITE_BAD_REQUEST", controller.report("x", report, new MockHttpServletResponse()).get("errorCode"));
        verify(invites, never()).send(anyLong(), anyString(), any(), anyString());
        verify(invites, never()).block(anyLong(), any(), anyString());
        verify(invites, never()).report(anyLong(), any(), anyString(), anyString(), any());
    }

    @Test void notLoggedInIs401() {
        doReturn(null).when(controller).getAppUserId();
        assertEquals(401, controller.open(new MockHttpServletResponse()).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(invites);
    }
}
