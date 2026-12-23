package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.service.ai.NpcVoiceWithdrawalService;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** REVOKE of the voice agreement stops the voices in the same call; other events and documents do not. */
class ConsentVoiceWithdrawalTest {
    private final ConsentRecordMapper mapper = mock(ConsentRecordMapper.class);
    private final NpcVoiceWithdrawalService voices = mock(NpcVoiceWithdrawalService.class);
    private final ConsentRecordServiceImpl service = new ConsentRecordServiceImpl();

    ConsentVoiceWithdrawalTest() {
        ReflectionTestUtils.setField(service, "consentRecordMapper", mapper);
        ReflectionTestUtils.setField(service, "voiceWithdrawal", voices);
        when(mapper.insertConsentRecord(any())).thenReturn(1);
    }

    @Test
    void voiceRevokeStopsTheVoices() {
        service.record(7L, "voice_clone_processing", "v1.1", "merchant_voice", "REVOKE", "r-1", null);
        verify(voices).withdraw(7L);
    }

    @Test
    void agreeAndOtherDocumentsDoNotTouchVoices() {
        service.record(7L, "voice_clone_processing", "v1.1", "merchant_voice", "AGREE", "r-2", null);
        service.record(7L, "photo_model_processing", "v1", "object_photo", "REVOKE", "r-3", null);
        verifyNoInteractions(voices);
    }

    @Test
    void aFailingRemovalFailsTheWithdrawal() {
        doThrow(new IllegalStateException("db down")).when(voices).withdraw(7L);
        assertThrows(IllegalStateException.class,
                () -> service.record(7L, "voice_clone_processing", "v1.1", "merchant_voice", "REVOKE", "r-4", null));
    }

    @Test
    void aReplayedWithdrawalRunsTheIdempotentStopAgain() {
        when(mapper.insertConsentRecord(any())).thenThrow(new DuplicateKeyException("dup"));
        ConsentRecord original = new ConsentRecord();
        original.setMemberId(7L); original.setDocType("voice_clone_processing"); original.setDocVersion("v1.1");
        original.setScene("merchant_voice"); original.setEventType("REVOKE");
        when(mapper.selectByRequestIdForShare("r-5")).thenReturn(original);
        assertEquals(0, service.record(7L, "voice_clone_processing", "v1.1", "merchant_voice", "REVOKE", "r-5", null));
        verify(voices).withdraw(7L);
    }
}
