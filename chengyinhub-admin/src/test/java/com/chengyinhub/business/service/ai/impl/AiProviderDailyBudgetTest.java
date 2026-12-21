package com.chengyinhub.business.service.ai.impl;

import com.chengyinhub.business.domain.AiGenerationLog;
import com.chengyinhub.business.service.ai.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AiProviderDailyBudgetTest {
    private final AiNotSentGatewayFixture f = new AiNotSentGatewayFixture(7L);

    private AiGatewayResult shop() {
        return f.gateway.generateNpcShop(7L, 31L, "same-request", "system", "question");
    }

    private AiGenerationLog audit() {
        var entry = ArgumentCaptor.forClass(AiGenerationLog.class);
        verify(f.logs).insertAiGenerationLog(entry.capture());
        return entry.getValue();
    }

    @Test void outageAndUnconfirmedAdmissionNeverDispatchOrForfeitMemberAllowance() {
        for (boolean unavailable : new boolean[]{false, true}) {
            var local = new AiNotSentGatewayFixture(7L);
            @SuppressWarnings("unchecked")
            RedisTemplate<Object,Object> capacity = mock(RedisTemplate.class);
            var reserve = when(capacity.execute(any(RedisScript.class), anyList(),
                    eq(12), eq(3), anyInt(), anyString()));
            if (unavailable) reserve.thenThrow(new IllegalStateException("unreachable"));
            else reserve.thenReturn(null);
            ReflectionTestUtils.setField(local.gateway, "providerBudget", new AiProviderDailyBudget(capacity, 12, 3));
            var error = assertThrows(AiServiceException.class,
                    () -> local.gateway.generateNpcShop(7L,31L,"request","system","question"));
            assertEquals(AiServiceException.Reason.UPSTREAM_UNAVAILABLE, error.getReason());
            verify(local.model,never()).chat(anyString(),anyString());
            var receipt = local.originalReceipt(7L,"npc_shop_chat","gen");
            verify(local.recovery).requireRefund(receipt,"DIALOGUE_FAILURE");
        }
    }

    @Test void exhaustedTopicStopsBeforeModelAndDoesNotConsumeUserQuota() {
        when(f.redis.execute(any(RedisScript.class),anyList(),eq(12),eq(3),anyInt(),anyString())).thenReturn(0L);
        ReflectionTestUtils.setField(f.gateway,"providerBudget",new AiProviderDailyBudget(f.redis,12,3));
        assertEquals(AiServiceException.Reason.RATE_LIMITED, assertThrows(AiServiceException.class,this::shop).getReason());
        verify(f.model,never()).chat(anyString(),anyString());
        var receipt = f.originalReceipt(7L,"npc_shop_chat","gen");
        verify(f.recovery).requireRefund(receipt,"DIALOGUE_FAILURE");
    }

    @Test void modelTimeoutRetainsCapacityAndRecordsUnknownNotZeroWithVerifiedTopic() {
        var budget = mock(AiProviderDailyBudget.class);
        ReflectionTestUtils.setField(f.gateway,"providerBudget",budget);
        when(f.logs.hasTopicColumn()).thenReturn(true);
        when(f.model.chat(anyString(),anyString())).thenThrow(new IllegalStateException("private timeout"));
        assertThrows(AiProviderOutcomeUnknownException.class,this::shop);
        var entry = audit();
        assertEquals(31L,entry.getTopicId());
        assertEquals(7L,entry.getMemberId());
        assertNull(entry.getTokenOut());
        assertNull(entry.getTokenEst());
        assertEquals("PROVIDER_OUTCOME_UNKNOWN",entry.getOutputBrief());
        verify(budget).reserve(AiProviderDailyBudget.Attempt.model(7L,"same-request",
                entry.getTraceId(),"deepseek",31L));
        verify(budget,never()).releaseNotSent(any());
        var receipt = f.originalReceipt(7L,"npc_shop_chat","gen");
        verify(f.recovery).requireRefund(receipt,"DIALOGUE_FAILURE");
    }

    @Test void duplicateAsrHandoffCannotStartTheLlmOrRefundTheFirstWorker() {
        var original = new NpcAsrQuotaHandoff(7L,"same-request",21L,42L,
                "ai:gen:limit:gen:7:20261013|01234567890123456789012345678901");
        when(f.redis.execute(any(RedisScript.class),anyList(),eq(12),eq(3),anyInt(),anyString())).thenReturn(-1L);
        ReflectionTestUtils.setField(f.gateway,"providerBudget",new AiProviderDailyBudget(f.redis,12,3));
        assertThrows(AiProviderOutcomeUnknownException.class,
                () -> f.gateway.generateNpcAsrHandoff(original,31L,"system","question"));
        verify(f.recovery).requireNpcAsrHandoff(original);
        verify(f.model,never()).chat(anyString(),anyString());
        verify(f.recovery,never()).requireRefund(anyString(),anyString());
    }

    @Test void positiveNotSentReleasesOnlyTheOriginalAttempt() {
        var budget = mock(AiProviderDailyBudget.class);
        ReflectionTestUtils.setField(f.gateway,"providerBudget",budget);
        when(f.model.chat(anyString(),anyString())).thenThrow(new AiProviderNotSentException());
        assertThrows(AiServiceException.class,this::shop);
        var claim = ArgumentCaptor.forClass(AiProviderDailyBudget.Attempt.class);
        var calls = inOrder(budget, f.model);
        calls.verify(budget).reserve(claim.capture());
        calls.verify(f.model).chat("system","question");
        calls.verify(budget).releaseNotSent(claim.getValue());
    }

    @Test void oldSchemaStillWritesOriginalAuditAndNeverBypassesTopicAdmission() {
        when(f.model.chat(anyString(),anyString())).thenReturn("answer");
        when(f.logs.hasTopicColumn()).thenReturn(false);
        var response = shop();
        assertEquals("answer",response.getText());
        var entry = audit();
        assertNull(entry.getTopicId());
        assertEquals(response.getTraceId(),entry.getTraceId());
        var budget = (AiProviderDailyBudget) ReflectionTestUtils.getField(f.gateway,"providerBudget");
        verify(budget).reserve(AiProviderDailyBudget.Attempt.model(7L,"same-request",
                response.getTraceId(),"deepseek",31L));
    }

    @Test void shopCannotUseUnscopedPathOrAnInvalidTopic() {
        assertThrows(IllegalArgumentException.class,
                () -> f.gateway.generate(7L,"player","npc_shop_chat","system","question"));
        assertThrows(IllegalArgumentException.class,
                () -> f.gateway.generateNpcShop(7L,0L,"request","system","question"));
        verifyNoInteractions(f.recovery, f.redis, f.logs);
        verify(f.model,never()).chat(anyString(),anyString());
    }
}
