package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.framework.web.service.session.AppSessionDeviceService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

/** 路由与入参：会员与当前会话只取自已鉴权的会话；deviceId 支持 JSON 与表单。 */
class ApiSessionDeviceControllerTest {

    private AppSessionDeviceService service;
    private MockMvc mvc;
    private LoginAppUser current;

    @BeforeEach
    void setUp() {
        service = mock(AppSessionDeviceService.class);
        ApiSessionDeviceController controller = new ApiSessionDeviceController();
        ReflectionTestUtils.setField(controller, "appSessionDeviceService", service);
        mvc = MockMvcBuilders.standaloneSetup(controller).build();
        current = new LoginAppUser();
        current.setUserId(42L);
        current.setToken("current-session");
        when(service.revoke(any(), any())).thenReturn(AjaxResult.success());
        when(service.list(any())).thenReturn(AjaxResult.success());
        when(service.revokeOthers(any())).thenReturn(AjaxResult.success());
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private void signedIn() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(current, null, null));
    }

    @Test
    void revokeReadsDeviceIdFromJsonOrFormAndMemberOnlyFromTheSession() throws Exception {
        signedIn();
        mvc.perform(post("/api/session/devices/revoke").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"AAAAAAAAAAAAAAAAAAAAAA\",\"memberId\":7,\"userId\":7}"))
                .andExpect(jsonPath("$.code").value(200));
        verify(service).revoke(current, "AAAAAAAAAAAAAAAAAAAAAA");

        mvc.perform(post("/api/session/devices/revoke").param("deviceId", "BBBBBBBBBBBBBBBBBBBBBB").param("memberId", "7"))
                .andExpect(jsonPath("$.code").value(200));
        verify(service).revoke(current, "BBBBBBBBBBBBBBBBBBBBBB");

        mvc.perform(post("/api/session/devices/revoke").contentType(MediaType.APPLICATION_JSON).content("{\"deviceId\":5}"))
                .andExpect(jsonPath("$.code").value(200));
        verify(service).revoke(eq(current), isNull());
    }

    @Test
    void listAndRevokeOthersUseTheCurrentSession() throws Exception {
        signedIn();
        mvc.perform(post("/api/session/devices/list")).andExpect(jsonPath("$.code").value(200));
        mvc.perform(post("/api/session/devices/revoke-others")).andExpect(jsonPath("$.code").value(200));
        verify(service).list(current);
        verify(service).revokeOthers(current);
    }

    @Test
    void withoutAnAppSessionNothingIsCalled() throws Exception {
        mvc.perform(post("/api/session/devices/list")).andExpect(jsonPath("$.code").value(500));
        mvc.perform(post("/api/session/devices/revoke-others")).andExpect(jsonPath("$.code").value(500));
        mvc.perform(post("/api/session/devices/revoke").param("deviceId", "AAAAAAAAAAAAAAAAAAAAAA"))
                .andExpect(jsonPath("$.code").value(500));
        verify(service, never()).list(any());
        verify(service, never()).revokeOthers(any());
        verify(service, never()).revoke(any(), any());
    }
}
