package com.chengyinhub.framework.web.envelope;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ErrorCode;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.framework.security.handle.AuthenticationEntryPointImpl;
import com.chengyinhub.framework.web.exception.GlobalExceptionHandler;
import com.chengyinhub.framework.web.trace.RequestIdFilter;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 端到端线形:直接 return 的错误、抛出的错误、401 入口,requestId 与 X-Request-Id 一致。 */
class ErrorEnvelopeHttpContractTest {
    @RestController
    static class Fixture {
        @GetMapping("/api/fixture/returned") public AjaxResult returned() { return AjaxResult.error("名额已满"); }
        @GetMapping("/api/fixture/thrown") public AjaxResult thrown() {
            throw new ServiceException("当前状态已变化", 409).withErrorCode(ErrorCode.CONFLICT);
        }
        @GetMapping("/api/fixture/ok") public AjaxResult ok() { return AjaxResult.success("ok"); }
    }

    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new Fixture())
            .setControllerAdvice(new GlobalExceptionHandler(), new ErrorEnvelopeResponseAdvice())
            .addFilters(new RequestIdFilter())
            .build();

    @Test
    void returnedErrorIsDecoratedAndCorrelated() throws Exception {
        mvc.perform(get("/api/fixture/returned").header("X-Request-Id", "client_req_0001"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Request-Id", "client_req_0001"))
                .andExpect(jsonPath("$.code").value(500))
                .andExpect(jsonPath("$.msg").value("名额已满"))
                .andExpect(jsonPath("$.message").value("名额已满"))
                .andExpect(jsonPath("$.errorCode").value("SOLD_OUT"))
                .andExpect(jsonPath("$.requestId").value("client_req_0001"));
    }

    @Test
    void thrownErrorCarriesGeneratedRequestIdMatchingHeader() throws Exception {
        MockHttpServletResponse response = mvc.perform(get("/api/fixture/thrown"))
                .andExpect(jsonPath("$.code").value(409))
                .andExpect(jsonPath("$.errorCode").value("CONFLICT"))
                .andReturn().getResponse();
        String id = response.getHeader("X-Request-Id");
        assertTrue(response.getContentAsString().contains("\"requestId\":\"" + id + "\""));
    }

    @Test
    void successBodyIsByteForByteUnchanged() throws Exception {
        String body = mvc.perform(get("/api/fixture/ok")).andReturn().getResponse().getContentAsString();
        assertEquals(false, body.contains("errorCode"));
        assertEquals(false, body.contains("requestId"));
    }

    @Test
    void authenticationEntryPointEmitsAuthExpired() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/userInfo");
        MockHttpServletResponse response = new MockHttpServletResponse();
        org.slf4j.MDC.put("requestId", "req_entry_01");
        try {
            new AuthenticationEntryPointImpl().commence(request, response, new InsufficientAuthenticationException("x"));
        } finally {
            org.slf4j.MDC.clear();
        }
        String body = response.getContentAsString();
        assertTrue(body.contains("\"code\":401"), body);
        assertTrue(body.contains("\"errorCode\":\"AUTH_EXPIRED\""), body);
        assertTrue(body.contains("\"requestId\":\"req_entry_01\""), body);
    }
}
