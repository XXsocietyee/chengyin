package com.chengyinhub.business.service.ai;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.domain.NpcVoiceDeletion;
import com.chengyinhub.business.mapper.NpcProfileMapper;
import com.chengyinhub.business.mapper.NpcVoiceDeletionMapper;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.domain.NpcVoiceEnrollment;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Provider deletion job and answer classification; never calls the provider. */
class NpcVoiceDeletionJobTest {
    private final NpcVoiceDeletionMapper list = mock(NpcVoiceDeletionMapper.class);
    private final NpcProfileMapper profiles = mock(NpcProfileMapper.class);
    private final NpcVoiceEnrollmentService enrollments = mock(NpcVoiceEnrollmentService.class);
    private final AccountMediaErasureService media = mock(AccountMediaErasureService.class);
    private final PlatformTransactionManager manager = mock(PlatformTransactionManager.class);

    private NpcVoiceDeletionJob job(VoiceDeletionClient provider, boolean enabled) {
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        NpcVoiceDeletionJob job = new NpcVoiceDeletionJob(list, profiles, provider, enrollments, media, manager);
        job.setEnabled(enabled);
        return job;
    }

    @Test
    void switchOffSendsNothingAndTouchesNothing() {
        NpcVoiceDeletionJob off = job(voiceId -> fail("provider called with the switch off"), false);
        assertEquals(0, off.runOnce());
        off.scheduled();
        verifyNoInteractions(list, profiles, enrollments, media);
    }

    @Test
    void confirmedClearsLeftoversRefusedStaysAndRecordingIsHandedToTheMediaQueue() {
        NpcVoiceDeletion ok = row(1L, "voice-ok", 0, 21L), no = row(2L, "voice-no", 3, null);
        when(list.selectClaimed(anyString())).thenReturn(List.of(ok, no));
        when(list.markDeleted(eq(1L), anyString(), any(), eq("VOICE_DELETED"))).thenReturn(1);
        NpcVoiceDeletion sample = row(1L, null, 1, 21L);
        when(list.selectSamplesToQueue(anyInt())).thenReturn(List.of(sample));
        NpcVoiceEnrollment intent = new NpcVoiceEnrollment();
        intent.setActorMemberId(7L);
        intent.setSampleReference("media-asset:44");
        when(enrollments.enrollmentById(21L)).thenReturn(intent);
        when(media.queueVoiceSample(7L, 44L, NpcVoiceDeletionJob.SAMPLE_SOURCE)).thenReturn(true);

        int deleted = job(voiceId -> "voice-ok".equals(voiceId) ? VoiceDeletionClient.Result.DELETED : VoiceDeletionClient.Result.REFUSED, true).runOnce();

        assertEquals(1, deleted);
        verify(profiles).retireVoices(List.of("voice-ok"));
        verify(list).markRetry(eq(2L), anyString(), any(), any(), eq("VOICE_DELETE_REFUSED"));
        verify(media).queueVoiceSample(7L, 44L, NpcVoiceDeletionJob.SAMPLE_SOURCE);
        verify(list).markSampleQueued(eq(1L), any());
    }

    @Test
    void anUnknownAnswerStaysOnTheList() {
        when(list.selectClaimed(anyString())).thenReturn(List.of(row(3L, "voice-slow", 0, null)));
        job(voiceId -> { throw new RuntimeException("timeout"); }, true).runOnce();
        verify(list).markRetry(eq(3L), anyString(), any(), any(), eq("VOICE_DELETE_UNKNOWN"));
        verify(list, never()).markDeleted(anyLong(), anyString(), any(), anyString());
        verify(profiles, never()).retireVoices(any());
    }

    @Test
    void thePauseGrowsAndIsCapped() {
        long previous = 0;
        for (int attempts = 0; attempts < 15; attempts++) {
            long pause = NpcVoiceDeletionJob.pause(attempts);
            assertTrue(pause >= previous);
            previous = pause;
        }
        assertEquals(NpcVoiceDeletionJob.FIRST_PAUSE_MILLIS, NpcVoiceDeletionJob.pause(0));
        assertEquals(2 * NpcVoiceDeletionJob.FIRST_PAUSE_MILLIS, NpcVoiceDeletionJob.pause(1));
        assertEquals(NpcVoiceDeletionJob.MAX_PAUSE_MILLIS, NpcVoiceDeletionJob.pause(100));
    }

    /** Assumed reply format of delete_voice, marked in DashScopeVoiceClient: must be checked before switching on. */
    @Test
    void deleteAnswersAreClassifiedWithoutGuessingSuccess() {
        assertEquals(VoiceDeletionClient.Result.DELETED, DashScopeVoiceClient.classifyDeletion(JSON.parseObject("{\"output\":{},\"request_id\":\"r\"}")));
        assertEquals(VoiceDeletionClient.Result.NOT_FOUND, DashScopeVoiceClient.classifyDeletion(JSON.parseObject("{\"code\":\"VoiceNotFound\"}")));
        assertEquals(VoiceDeletionClient.Result.NOT_FOUND, DashScopeVoiceClient.classifyDeletion(JSON.parseObject("{\"code\":\"Voice.NotExist\"}")));
        assertEquals(VoiceDeletionClient.Result.REFUSED, DashScopeVoiceClient.classifyDeletion(JSON.parseObject("{\"code\":\"AccessDenied\"}")));
        assertEquals(VoiceDeletionClient.Result.UNKNOWN, DashScopeVoiceClient.classifyDeletion(JSON.parseObject("{\"request_id\":\"r\"}")));
        assertEquals(VoiceDeletionClient.Result.UNKNOWN, DashScopeVoiceClient.classifyDeletion(null));
    }

    @Test
    void unconfiguredClientNeverSends() {
        DashScopeVoiceClient client = new DashScopeVoiceClient();
        com.chengyinhub.common.config.AiVoiceConfig config = new com.chengyinhub.common.config.AiVoiceConfig();
        config.setEnabled(false);
        org.springframework.test.util.ReflectionTestUtils.setField(client, "config", config);
        assertEquals(VoiceDeletionClient.Result.UNKNOWN, client.deleteVoice("voice-any"));
    }

    private static NpcVoiceDeletion row(Long id, String voiceId, int attempts, Long intentId) {
        NpcVoiceDeletion row = new NpcVoiceDeletion();
        row.setId(id);
        row.setVoiceId(voiceId);
        row.setAttempts(attempts);
        row.setIntentId(intentId);
        return row;
    }
}
