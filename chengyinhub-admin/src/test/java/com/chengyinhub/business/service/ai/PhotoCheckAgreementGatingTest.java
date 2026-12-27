package com.chengyinhub.business.service.ai;

import com.chengyinhub.business.service.ConsentGuard;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/**
 * 532: 未真正调用 AI 审图时（通道未装配、总开关关、没配钥匙、地址未过准入闸）不再要求
 * photo_model_processing / object_photo 同意；真的会调 AI 时同意一步不能少。
 */
class PhotoCheckAgreementGatingTest {

    @Test
    void skipsAgreementWhenVisionClientNotCallable() {
        ConsentGuard consent = mock(ConsentGuard.class);
        PhotoCheckVisionService service = new PhotoCheckVisionService();
        ReflectionTestUtils.setField(service, "consentGuard", consent);

        // 通道未装配
        ReflectionTestUtils.setField(service, "visionClient", null);
        assertFalse(service.requiresAgreement());
        PhotoCheckVisionResult result = service.review(11L, "", "拍门口招牌");
        assertTrue(result.isDegraded());
        verify(consent, never()).requireCurrentAgreement(11L, "photo_model_processing", "object_photo");

        // 总开关关
        OpenAiCompatibleLlmClient disabled = new OpenAiCompatibleLlmClient(
                "vision", "https://dashscope.aliyuncs.com/compatible-mode/v1", "sk-test", "qwen-vl", false, 5000);
        ReflectionTestUtils.setField(service, "visionClient", disabled);
        assertFalse(service.requiresAgreement());

        // 没配钥匙
        OpenAiCompatibleLlmClient noKey = new OpenAiCompatibleLlmClient(
                "vision", "https://dashscope.aliyuncs.com/compatible-mode/v1", "  ", "qwen-vl", true, 5000);
        ReflectionTestUtils.setField(service, "visionClient", noKey);
        assertFalse(service.requiresAgreement());

        // 路由/地址未过准入闸（默认 closed）
        OpenAiCompatibleLlmClient blockedRoute = new OpenAiCompatibleLlmClient(
                "vision", "https://api.example-us.invalid/v1", "sk-test", "gpt-4o-mini", true, 5000,
                AiHttpAdmission.closed());
        ReflectionTestUtils.setField(service, "visionClient", blockedRoute);
        assertFalse(service.requiresAgreement());
    }

    @Test
    void requiresAgreementWhenVisionClientIsReady() {
        ConsentGuard consent = mock(ConsentGuard.class);
        doThrow(new ServiceException("请先单独同意照片发送第三方模型处理", 400))
                .when(consent).requireCurrentAgreement(11L, "photo_model_processing", "object_photo");

        PhotoCheckVisionService service = new PhotoCheckVisionService();
        ReflectionTestUtils.setField(service, "consentGuard", consent);
        LlmClient ready = mock(LlmClient.class);
        ReflectionTestUtils.setField(service, "visionClient", ready);

        assertTrue(service.requiresAgreement());
        ServiceException ex = assertThrows(ServiceException.class,
                () -> service.review(11L, "media-asset:1", "拍门口招牌"));
        assertEquals(400, ex.getCode());
        verify(consent).requireCurrentAgreement(11L, "photo_model_processing", "object_photo");
    }
}
