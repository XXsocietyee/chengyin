package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.ai.NpcVoiceWithdrawalService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Support stops one character's voice (shop or route stop) without the merchant; read-only figure for operators. */
class MerchantNpcVoiceSupportTest {
    private final CmsMerchantNpcController controller = new CmsMerchantNpcController();
    private final NpcVoiceWithdrawalService voices = mock(NpcVoiceWithdrawalService.class);

    MerchantNpcVoiceSupportTest() {
        ReflectionTestUtils.setField(controller, "voiceWithdrawal", voices);
    }

    @Test
    void supportRemoveUsesTheExistingEditPermissionAndLogsWithoutTheVoiceId() throws Exception {
        var method = CmsMerchantNpcController.class.getMethod("supportRemoveVoice", Map.class);
        assertEquals("@ss.hasPermi('business:merchantNpc:edit')", method.getAnnotation(PreAuthorize.class).value());
        Log log = method.getAnnotation(Log.class);
        assertNotNull(log);
        assertFalse(log.isSaveResponseData());
        when(voices.supportRemove(103L)).thenReturn(true);
        AjaxResult ok = controller.supportRemoveVoice(Map.of("id", 103));
        assertEquals(200, ok.get(AjaxResult.CODE_TAG));
        assertFalse(String.valueOf(ok).contains("voice-"));
        verify(voices).supportRemove(103L);
    }

    @Test
    void badIdsAreRefusedBeforeAnyChange() {
        assertEquals(500, controller.supportRemoveVoice(Map.of("id", "x")).get(AjaxResult.CODE_TAG));
        assertEquals(500, controller.supportRemoveVoice(null).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(voices);
    }

    @Test
    void summaryIsReadOnlyBehindTheListPermission() throws Exception {
        var method = CmsMerchantNpcController.class.getMethod("voiceDeletionSummary");
        assertEquals("@ss.hasPermi('business:merchantNpc:list')", method.getAnnotation(PreAuthorize.class).value());
        assertNull(method.getAnnotation(Log.class));
        when(voices.summary()).thenReturn(Map.of("waiting", 2L, "awaitingId", 0L, "unknownRecorder", 1));
        assertEquals(Map.of("waiting", 2L, "awaitingId", 0L, "unknownRecorder", 1), controller.voiceDeletionSummary().get(AjaxResult.DATA_TAG));
    }
}
