package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.PlayCrewService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.Method;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ApiPlayCrewControllerTest {
    private static final long MEMBER = 77;
    private final PlayCrewService crews = mock(PlayCrewService.class);
    private final ApiPlayCrewController controller = spy(new ApiPlayCrewController(crews));

    @Test void routesKeepTheirNamesAndEveryCallIsRateLimitedPerMember() throws Exception {
        assertArrayEquals(new String[]{"/api/play/crew"},
                ApiPlayCrewController.class.getAnnotation(RequestMapping.class).value());
        Map<String, String> routes = Map.of("create", "/create", "join", "/join", "leave", "/leave");
        for (Method method : ApiPlayCrewController.class.getDeclaredMethods()) {
            if (routes.containsKey(method.getName())) {
                assertArrayEquals(new String[]{routes.get(method.getName())}, method.getAnnotation(PostMapping.class).path());
            } else if ("status".equals(method.getName())) {
                assertArrayEquals(new String[]{"/status"}, method.getAnnotation(GetMapping.class).value());
            } else continue;
            RateLimiter limit = method.getAnnotation(RateLimiter.class);
            assertNotNull(limit, method.getName());
            assertEquals(LimitType.MEMBER, limit.limitType());
        }
    }

    @Test void successIsTheUsualEnvelopeAndNeverCached() {
        doReturn(MEMBER).when(controller).getAppUserId();
        UUID request = UUID.randomUUID();
        var view = new PlayCrewService.View(5, 6, true, 1, "23ABCDEFGH", 1234L);
        when(crews.create(MEMBER, request)).thenReturn(view);
        var response = new MockHttpServletResponse();
        AjaxResult answer = controller.create(new ApiPlayCrewController.Create(request), response);
        assertEquals(200, answer.get(AjaxResult.CODE_TAG));
        assertSame(view, answer.get(AjaxResult.DATA_TAG));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
        when(crews.leave(MEMBER, 5L)).thenReturn(Map.of("left", true));
        assertEquals(Map.of("left", true), controller.leave(new ApiPlayCrewController.Leave(5L), response).get(AjaxResult.DATA_TAG));
    }

    @Test void refusalsCarryTheHttpCodeAndErrorCodeForTheApp() {
        doReturn(MEMBER).when(controller).getAppUserId();
        Object[][] cases = {
                {PlayCrewService.GONE, 404}, {PlayCrewService.FULL, 409}, {PlayCrewService.ALREADY_IN, 409},
                {PlayCrewService.CHANGED, 409}, {PlayCrewService.BAD_REQUEST, 400}, {PlayCrewService.OFF, 404}};
        for (Object[] row : cases) {
            doThrow(new ServiceException("队伍不存在或已结束", (Integer) row[1]).setDetailMessage((String) row[0]))
                    .when(crews).join(MEMBER, "23ABCDEFGH");
            var response = new MockHttpServletResponse();
            AjaxResult answer = controller.join(new ApiPlayCrewController.Join("23ABCDEFGH"), response);
            assertEquals(row[1], answer.get(AjaxResult.CODE_TAG));
            assertEquals(row[0], answer.get("errorCode"));
            assertEquals("private, no-store", response.getHeader("Cache-Control"));
        }
        doThrow(new ServiceException("请先登录", 401)).when(crews).status(MEMBER, 0L);
        AjaxResult unauthenticated = controller.status(0L, new MockHttpServletResponse());
        assertEquals(401, unauthenticated.get(AjaxResult.CODE_TAG));
        assertNull(unauthenticated.get("errorCode"));
        // 缺请求体 = 参数错,交给服务端同一处判定
        controller.create(null, new MockHttpServletResponse());
        verify(crews).create(MEMBER, null);
    }

    @Test void phraseRoutesSitNextToTheOthersWithTheirOwnMemberLimit() throws Exception {
        Method list = ApiPlayCrewController.class.getMethod("phrases", jakarta.servlet.http.HttpServletResponse.class);
        assertArrayEquals(new String[]{"/phrases"}, list.getAnnotation(GetMapping.class).value());
        assertEquals(LimitType.MEMBER, list.getAnnotation(RateLimiter.class).limitType());
        Method send = ApiPlayCrewController.class.getMethod("sendPhrase", ApiPlayCrewController.SendPhrase.class,
                jakarta.servlet.http.HttpServletResponse.class);
        assertArrayEquals(new String[]{"/phrases/send"}, send.getAnnotation(PostMapping.class).path());
        assertEquals(LimitType.MEMBER, send.getAnnotation(RateLimiter.class).limitType());
        assertTrue(send.getAnnotation(RateLimiter.class).count() >= PlayCrewService.PHRASES_PER_MINUTE,
                "外闸不能比短句限流更紧,否则重试拿不到 429 PHRASE_TOO_FAST 而是通用限流");
    }

    @Test void extraTextFieldsInTheBodyAreDroppedEvenByAStrictMapper() throws Exception {
        ObjectMapper strict = new ObjectMapper().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        UUID request = UUID.randomUUID();
        var body = strict.readValue("{\"teamId\":5,\"conversationId\":6,\"phraseId\":\"READY\",\"requestId\":\""
                + request + "\",\"text\":\"随便写\",\"content\":\"随便写\",\"zh\":\"x\"}", ApiPlayCrewController.SendPhrase.class);
        assertEquals(new ApiPlayCrewController.SendPhrase(5L, 6L, "READY", request), body);
        doReturn(MEMBER).when(controller).getAppUserId();
        when(crews.sendPhrase(MEMBER, 5L, 6L, "READY", request)).thenReturn(new PlayCrewService.Sent(9, 10));
        var response = new MockHttpServletResponse();
        AjaxResult answer = controller.sendPhrase(body, response);
        assertEquals(new PlayCrewService.Sent(9, 10), answer.get(AjaxResult.DATA_TAG));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
    }

    @Test void phraseListGoesOutWithTheFieldNamesTheAppReads() throws Exception {
        doReturn(MEMBER).when(controller).getAppUserId();
        when(crews.phrases()).thenReturn(Map.of("phrases", java.util.List.of(
                new PlayCrewService.Phrase("READY", "准备好了", "I'm ready"))));
        AjaxResult answer = controller.phrases(new MockHttpServletResponse());
        assertEquals("{\"phrases\":[{\"phraseId\":\"READY\",\"text\":\"准备好了\",\"textEn\":\"I'm ready\"}]}",
                new ObjectMapper().writeValueAsString(answer.get(AjaxResult.DATA_TAG)));
    }

    @Test void phraseRefusalsCarryTheirErrorCode() {
        doReturn(MEMBER).when(controller).getAppUserId();
        Object[][] cases = {{PlayCrewService.PHRASE_UNKNOWN, 400}, {PlayCrewService.PHRASE_TOO_FAST, 429},
                {PlayCrewService.GONE, 404}, {PlayCrewService.OFF, 404}};
        for (Object[] row : cases) {
            doThrow(new ServiceException("x", (Integer) row[1]).setDetailMessage((String) row[0]))
                    .when(crews).sendPhrase(MEMBER, 5L, 6L, "READY", null);
            AjaxResult answer = controller.sendPhrase(new ApiPlayCrewController.SendPhrase(5L, 6L, "READY", null),
                    new MockHttpServletResponse());
            assertEquals(row[1], answer.get(AjaxResult.CODE_TAG));
            assertEquals(row[0], answer.get("errorCode"));
        }
        doThrow(new ServiceException("一起玩暂未开放", 404).setDetailMessage(PlayCrewService.OFF)).when(crews).phrases();
        assertEquals(PlayCrewService.OFF, controller.phrases(new MockHttpServletResponse()).get("errorCode"));
        // 普通发送路径的拒绝(如平台禁言)原样透出,不带 errorCode
        doThrow(new ServiceException("账号已被限制发言")).when(crews).sendPhrase(MEMBER, null, null, null, null);
        AjaxResult muted = controller.sendPhrase(null, new MockHttpServletResponse());
        assertEquals("账号已被限制发言", muted.get(AjaxResult.MSG_TAG));
        assertNull(muted.get("errorCode"));
    }
}
