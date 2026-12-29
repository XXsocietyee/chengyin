package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IAdvancedGameRuntimeService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 掷骰一局的十五个接口:只做登录、参数和转发,成功一律回服务层给的整份状态。 */
class ApiPlayDiceRunTest {
    private static final long MEMBER = 7L, TOPIC = 10L;
    private final ITopicRouteRuntimeService service = mock(ITopicRouteRuntimeService.class);
    private final ApiPlayCheckController controller = spy(new ApiPlayCheckController());
    private final ObjectNode view = new ObjectMapper().createObjectNode().put("v", 1).put("enabled", true);
    private MockMvc http;

    @BeforeEach
    void setUp() {
        doReturn(MEMBER).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "topicRouteRuntimeService", service);
        http = MockMvcBuilders.standaloneSetup(controller).build();
        when(service.diceRunState(any(), any(), any(), any(), any())).thenReturn(view);
        when(service.diceRunAct(any(), any(), any(), any(), any(), any())).thenReturn(view);
    }

    @Test
    void everyPathReachesItsOwnStepWithItsOwnParameters() throws Exception {
        String[][] steps = {
                {"start", "pet=douya", "{\"pet\":\"douya\"}"},
                {"points", "hp=5&sta=8&luck=1", "{\"hp\":5,\"sta\":8,\"luck\":1}"},
                {"roll", "at=mid", "{\"at\":\"mid\"}"},
                {"reroll", "at=end&seq=1", "{\"at\":\"end\",\"seq\":1}"},
                {"nudge", "at=mid&seq=2", "{\"at\":\"mid\",\"seq\":2}"},
                {"touch", "stop=3", "{\"stop\":3}"},
                {"take", "stop=3&id=coin&name=x&img=y&part=coin", "{\"stop\":3}"},
                {"accept", "at=end", "{\"at\":\"end\"}"},
                {"heal", "what=hp&seq=0", "{\"what\":\"hp\",\"seq\":0}"},
                {"deed", "stop=2", "{\"stop\":2}"},
                {"side", "seq=1&payload=[]", "{\"seq\":1,\"payload\":\"[]\"}"},
                {"check", "stop=5&seq=2&payload=[]", "{\"stop\":5,\"seq\":2,\"payload\":\"[]\"}"},
                {"hint", "stop=4&seq=0", "{\"stop\":4,\"seq\":0}"},
                {"item", "do=use&stop=3", "{\"do\":\"use\",\"stop\":3}"},
                {"ask", "stop=2&i=1", "{\"stop\":2,\"i\":1}"},
        };
        for (String[] step : steps) {
            http.perform(form(post("/api/play/check/run/" + step[0]), step[1]).param("topicId", "10").param("sessionId", "99"))
                    .andExpect(status().isOk());
            ArgumentCaptor<ObjectNode> args = ArgumentCaptor.forClass(ObjectNode.class);
            verify(service).diceRunAct(eq(MEMBER), eq(TOPIC), eq(null), eq(99L), eq(step[0]), args.capture());
            assertEquals(step[2], args.getValue().toString(), step[0]);
        }
        http.perform(form(post("/api/play/check/run/heal"), "what=sta&seq=1&ball=1").param("topicId", "10").param("sessionId", "97"))
                .andExpect(status().isOk());
        verify(service).diceRunAct(MEMBER, TOPIC, null, 97L, "heal", JsonNodeFactory.instance.objectNode().put("what", "sta").put("seq", 1).put("ball", 1));
        http.perform(form(post("/api/play/check/run/item"), "do=drop&stop=2&from=ask").param("topicId", "10").param("sessionId", "98"))
                .andExpect(status().isOk());
        verify(service).diceRunAct(MEMBER, TOPIC, null, 98L, "item", JsonNodeFactory.instance.objectNode().put("do", "drop").put("stop", 2).put("from", "ask"));
        http.perform(get("/api/play/check/run/state").param("topicId", "10").param("activityId", "3").param("pet", "mian"))
                .andExpect(status().isOk());
        verify(service).diceRunState(MEMBER, TOPIC, 3L, null, "mian");
    }

    @Test
    void healAcceptsOnlyTheTwoDocumentedBallModesWhenSupplied() {
        for (String ball : new String[]{"", "x", "0", "3", "-1"}) {
            AjaxResult reply = controller.runHeal("10", null, "99", "hp", "0", ball);
            assertEquals(400, reply.get(AjaxResult.CODE_TAG));
            assertEquals("DR_BAD_REQUEST", reply.get("errorCode"));
        }
        verifyNoInteractions(service);
        assertSame(view, controller.runHeal("10", null, "99", "hp", "0", "2").get(AjaxResult.DATA_TAG));
        verify(service).diceRunAct(MEMBER, TOPIC, null, 99L, "heal",
                JsonNodeFactory.instance.objectNode().put("what", "hp").put("seq", 0).put("ball", 2));
    }

    @Test
    void forwardsWhichRollThePlayerSaw() throws Exception {
        http.perform(form(post("/api/play/check/run/nudge"), "at=mid&seq=0&rerolls=2").param("topicId", "10").param("sessionId", "99"))
                .andExpect(status().isOk());
        verify(service).diceRunAct(MEMBER, TOPIC, null, 99L, "nudge", JsonNodeFactory.instance.objectNode().put("at", "mid").put("seq", 0).put("rerolls", 2));
        http.perform(form(post("/api/play/check/run/accept"), "at=end&rerolls=0").param("topicId", "10").param("sessionId", "99"))
                .andExpect(status().isOk());
        verify(service).diceRunAct(MEMBER, TOPIC, null, 99L, "accept", JsonNodeFactory.instance.objectNode().put("at", "end").put("rerolls", 0));
    }

    @Test
    void theWholeStateIsReturnedAsItIs() {
        assertSame(view, controller.runState("10", null, null, null, null).get(AjaxResult.DATA_TAG));
        assertSame(view, controller.runRoll("10", null, null, "end").get(AjaxResult.DATA_TAG));
    }

    @Test
    void refusalsKeepTheirCodeAndErrorCode() {
        when(service.diceRunAct(any(), any(), any(), any(), eq("reroll"), any()))
                .thenThrow(new ServiceException("没有体力可以再掷了", 409).setDetailMessage("DR_NO_STA"));
        AjaxResult result = controller.runReroll("10", null, "99", "end", null);
        assertEquals(409, result.get(AjaxResult.CODE_TAG));
        assertEquals("DR_NO_STA", result.get("errorCode"));
        assertEquals("没有体力可以再掷了", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void aGameWithoutDiceIsJudgedByItsStation() throws Exception {
        IAdvancedGameRuntimeService games = mock(IAdvancedGameRuntimeService.class);
        ReflectionTestUtils.setField(controller, "advancedGameRuntimeService", games);
        // 有骰子的局不能绕到这条路上来
        assertEquals("DR_BAD_REQUEST", controller.runCheck("10", "3", null, null, "9004", "1", "{}").get("errorCode"));
        assertSame(view, controller.runState("10", "3", null, null, "9004").get(AjaxResult.DATA_TAG));
        verifyNoInteractions(games);

        ObjectNode off = new ObjectMapper().createObjectNode().put("v", 1).put("enabled", false);
        ObjectNode judged = off.deepCopy().put("judged", true);
        when(service.diceRunState(any(), any(), any(), any(), any())).thenReturn(off);
        when(games.checkStep(MEMBER, 3L, TOPIC, 9004L, 1, "{}")).thenReturn(judged);
        when(games.stepChecks(MEMBER, 3L, TOPIC, 9004L)).thenReturn(judged);
        http.perform(form(post("/api/play/check/run/check"), "topicId=10&activityId=3&nodeId=9004&seq=1&payload={}")).andExpect(status().isOk());
        verify(games).checkStep(MEMBER, 3L, TOPIC, 9004L, 1, "{}");
        assertSame(judged, controller.runState("10", "3", null, null, "9004").get(AjaxResult.DATA_TAG));
        assertSame(off, controller.runState("10", "3", null, null, null).get(AjaxResult.DATA_TAG));
        verify(service, never()).diceRunAct(any(), any(), any(), any(), any(), any());

        when(games.checkStep(MEMBER, 3L, TOPIC, 9004L, 2, "{}")).thenThrow(
                new ServiceException("再等 3 秒", 409).setDetailMessage("DR_WAIT").setData(java.util.Collections.singletonMap("wait", 3)));
        AjaxResult wait = controller.runCheck("10", "3", null, null, "9004", "2", "{}");
        assertEquals("DR_WAIT", wait.get("errorCode"));
        assertEquals("{wait=3}", String.valueOf(wait.get(AjaxResult.DATA_TAG)));
        assertEquals("DR_BAD_REQUEST", controller.runCheck("10", "3", null, null, "x", "2", "{}").get("errorCode"));
    }

    @Test
    void sixtyChecksInTenSecondsPerMember() {
        RateLimiter limit = java.util.Arrays.stream(ApiPlayCheckController.class.getDeclaredMethods())
                .filter(method -> "runCheck".equals(method.getName()) && method.isAnnotationPresent(RateLimiter.class))
                .findFirst().orElseThrow().getAnnotation(RateLimiter.class);
        assertEquals("10 60 MEMBER", limit.time() + " " + limit.count() + " " + limit.limitType());
    }

    @Test
    void notLoggedInIsTurnedAwayFirst() {
        doReturn(0L).when(controller).getAppUserId();
        assertEquals("DR_LOGIN", controller.runState("10", null, null, null, null).get("errorCode"));
        AjaxResult result = controller.runStart("10", null, null, null);
        assertEquals(401, result.get(AjaxResult.CODE_TAG));
        assertEquals("DR_LOGIN", result.get("errorCode"));
        verifyNoInteractions(service);
    }

    @Test
    void anIdThatIsNotANumberIsNotGuessed() {
        for (String bad : new String[]{"abc", "-1", "1.5", "1e3", "99999999999999999999"}) {
            assertEquals("DR_BAD_REQUEST", controller.runRoll("10", null, bad, "end").get("errorCode"), bad);
        }
        verifyNoInteractions(service);
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder form(
            org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String pairs) {
        for (String pair : pairs.split("&")) request.param(pair.substring(0, pair.indexOf('=')), pair.substring(pair.indexOf('=') + 1));
        return request;
    }
}
