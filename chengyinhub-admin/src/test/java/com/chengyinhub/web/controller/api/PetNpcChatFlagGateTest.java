package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.chengyinhub.business.service.ai.PetReply;
import com.chengyinhub.business.service.impl.PetChatService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;

/** /api/ai/npc/pet-chat 的开关、登录和收发的样子。 */
class PetNpcChatFlagGateTest
{
    private final ISysConfigService config = mock(ISysConfigService.class);
    private final PetChatService pets = mock(PetChatService.class);
    private final NpcFeatureFlags flags = new NpcFeatureFlags();
    private ApiAiNpcController controller;
    private MockMvc mvc;

    @BeforeEach
    void setUp()
    {
        ReflectionTestUtils.setField(flags, "configService", config);
        controller = spy(new ApiAiNpcController());
        ReflectionTestUtils.setField(controller, "npcFeatureFlags", flags);
        ReflectionTestUtils.setField(controller, "petChatService", pets);
        doReturn(1001L).when(controller).getAppUserId();
        when(pets.say(any(), any(), any(), any(), anyLong())).thenReturn(PetReply.yes("在呢。", 12));
        mvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    private void flag(String key, String value) { when(config.selectConfigByKey("feature.flag." + key)).thenReturn(value); }

    @Test
    void closedUnlessThisVeryFlagIsOn() throws Exception
    {
        flag("roamNpcChat", "true");
        flag("shopNpcChat", "true");
        flag("merchantNpcChat", "true");
        for (String value : new String[]{null, "", "false"})
        {
            flag("petNpcChat", value);
            assertFalse(flags.petChatOn());
            mvc.perform(post("/api/ai/npc/pet-chat").contentType("application/json").content("{\"topicId\":10,\"text\":\"你好\"}"))
                    .andExpect(jsonPath("$.code").value(200))
                    .andExpect(jsonPath("$.data.ok").value(false))
                    .andExpect(jsonPath("$.data.why").value("off"));
        }
        verifyNoInteractions(pets);
    }

    @Test
    void openPassesTheLoginAndNeverThePetFromThePhone() throws Exception
    {
        flag("petNpcChat", "true");
        assertFalse(flags.chatOn(), "写死关着的那一条不受影响");
        mvc.perform(post("/api/ai/npc/pet-chat").contentType("application/json")
                        .content("{\"topicId\":10,\"text\":\"你好\",\"pet\":\"mian\",\"stop\":3,\"v\":1}"))
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.ok").value(true))
                .andExpect(jsonPath("$.data.line").value("在呢。"))
                .andExpect(jsonPath("$.data.ai").value(true))
                .andExpect(jsonPath("$.data.left").value(12));
        verify(pets).say(eq(1001L), eq("10"), eq("你好"), eq("3"), anyLong());
    }

    @Test
    void miniProgramFormUsesTheSameSwitchAndReply() throws Exception
    {
        String url = "/api/ai/npc/pet-chat";
        String form = "application/x-www-form-urlencoded;charset=UTF-8";
        mvc.perform(post(url).contentType(form).param("topicId", "10").param("text", "你好"))
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.why").value("off"));
        verifyNoInteractions(pets);

        flag("petNpcChat", "true");
        mvc.perform(post(url).contentType(form).param("topicId", "10").param("text", "你好")
                        .param("pet", "mian").param("stop", "3").param("v", "1"))
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.line").value("在呢。"))
                .andExpect(jsonPath("$.data.ai").value(true));
        verify(pets).say(eq(1001L), eq("10"), eq("你好"), eq("3"), anyLong());
    }

    @Test
    void withoutLoginNothingIsAsked()
    {
        flag("petNpcChat", "true");
        ApiAiNpcController bare = new ApiAiNpcController();
        ReflectionTestUtils.setField(bare, "npcFeatureFlags", flags);
        ReflectionTestUtils.setField(bare, "petChatService", pets);
        org.springframework.security.core.context.SecurityContextHolder.clearContext();
        ServiceException refused = assertThrows(ServiceException.class,
                () -> bare.petChat(new ApiAiNpcController.PetChatReq("10", "你好", null, "1", "1")));
        assertEquals(401, refused.getCode());
        verifyNoInteractions(pets);
    }

    @Test
    void fifteenAMinutePerPlayer() throws Exception
    {
        RateLimiter limit = ApiAiNpcController.class.getMethod("petChat", ApiAiNpcController.PetChatReq.class).getAnnotation(RateLimiter.class);
        assertEquals(60, limit.time());
        assertEquals(15, limit.count());
        assertTrue(limit.limitType() == LimitType.MEMBER);
    }
}
