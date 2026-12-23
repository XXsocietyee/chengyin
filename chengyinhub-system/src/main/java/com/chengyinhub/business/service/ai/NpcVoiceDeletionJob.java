package com.chengyinhub.business.service.ai;

import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.chengyinhub.business.domain.NpcVoiceDeletion;
import com.chengyinhub.business.domain.NpcVoiceEnrollment;
import com.chengyinhub.business.mapper.NpcProfileMapper;
import com.chengyinhub.business.mapper.NpcVoiceDeletionMapper;
import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.common.config.RestoreDispatchGuard;

/**
 * Deletes waiting voices at the provider, in small batches, until the provider confirms. Switch
 * {@code ai.voice.provider-delete.enabled}, default false: with the switch off nothing is ever sent and the
 * original recordings are not handed to the media deletion queue either.
 *
 * <p>DELETED and NOT_FOUND count as deleted: the voice id is cleared from the list row and from npc_profile
 * leftovers; only the fingerprint stays as proof. REFUSED and UNKNOWN stay on the list with an increasing pause.
 * Several servers at the same time are harmless: each claims different rows with one atomic UPDATE, an expired
 * claim may be taken over, and deleting a voice twice is answered with NOT_FOUND.
 */
@Component
public class NpcVoiceDeletionJob
{
    private static final Logger log = LoggerFactory.getLogger(NpcVoiceDeletionJob.class);
    static final int BATCH = 5;
    static final int SAMPLE_BATCH = 20;
    static final long LEASE_MILLIS = 10 * 60_000L;
    static final long FIRST_PAUSE_MILLIS = 5 * 60_000L;
    static final long MAX_PAUSE_MILLIS = 24 * 60 * 60_000L;
    static final String SAMPLE_SOURCE = "npc_voice_enrollment_intent.sample_reference";

    private final NpcVoiceDeletionMapper list;
    private final NpcProfileMapper profiles;
    private final VoiceDeletionClient provider;
    private final NpcVoiceEnrollmentService enrollments;
    private final AccountMediaErasureService media;
    private final TransactionTemplate transaction;
    private final AtomicBoolean running = new AtomicBoolean();

    @Value("${ai.voice.provider-delete.enabled:false}")
    private boolean enabled;

    public NpcVoiceDeletionJob(NpcVoiceDeletionMapper list, NpcProfileMapper profiles, VoiceDeletionClient provider,
            NpcVoiceEnrollmentService enrollments, AccountMediaErasureService media, PlatformTransactionManager manager)
    {
        this.list = list;
        this.profiles = profiles;
        this.provider = provider;
        this.enrollments = enrollments;
        this.media = media;
        this.transaction = new TransactionTemplate(manager);
    }

    @Scheduled(fixedDelayString = "${ai.voice.provider-delete.delay-ms:300000}",
               initialDelayString = "${ai.voice.provider-delete.delay-ms:300000}")
    public void scheduled()
    {
        if (!enabled || !running.compareAndSet(false, true)) return;
        try
        {
            runOnce();
        }
        catch (RuntimeException failure)
        {
            log.warn("[VoiceDeletion] round pending failureType={}", failure.getClass().getSimpleName());
        }
        finally
        {
            running.set(false);
        }
    }

    /** One round. Returns the number of voices confirmed deleted in this round. */
    public int runOnce()
    {
        if (!enabled || RestoreDispatchGuard.isRestoreMode()) return 0;
        String token = UUID.randomUUID().toString().replace("-", "");
        Date now = new Date();
        list.claimDue(token, now, new Date(now.getTime() + LEASE_MILLIS), BATCH);
        int deleted = 0;
        for (NpcVoiceDeletion row : list.selectClaimed(token))
        {
            VoiceDeletionClient.Result result;
            try
            {
                result = provider.deleteVoice(row.getVoiceId());
            }
            catch (RestoreDispatchGuard.Blocked paused)
            {
                throw paused;
            }
            catch (RuntimeException unknown)
            {
                result = VoiceDeletionClient.Result.UNKNOWN;
            }
            Date at = new Date();
            if (result == VoiceDeletionClient.Result.DELETED || result == VoiceDeletionClient.Result.NOT_FOUND)
            {
                String code = result == VoiceDeletionClient.Result.DELETED ? "VOICE_DELETED" : "VOICE_NOT_FOUND";
                Integer done = transaction.execute(status -> {
                    int marked = list.markDeleted(row.getId(), token, at, code);
                    if (marked == 1) profiles.retireVoices(List.of(row.getVoiceId()));
                    return marked;
                });
                if (done != null && done == 1) deleted++;
            }
            else
            {
                String code = result == VoiceDeletionClient.Result.REFUSED ? "VOICE_DELETE_REFUSED" : "VOICE_DELETE_UNKNOWN";
                list.markRetry(row.getId(), token, at, new Date(at.getTime() + pause(row.getAttempts())), code);
            }
        }
        queueSamples();
        return deleted;
    }

    /** The original recording goes through the existing media deletion queue, which still checks every use. */
    private void queueSamples()
    {
        for (NpcVoiceDeletion row : list.selectSamplesToQueue(SAMPLE_BATCH))
        {
            NpcVoiceEnrollment intent = enrollments.enrollmentById(row.getIntentId());
            Long asset = assetId(intent == null ? null : intent.getSampleReference());
            boolean handed = intent == null || asset == null
                    || media.queueVoiceSample(intent.getActorMemberId(), asset, SAMPLE_SOURCE);
            if (handed) list.markSampleQueued(row.getId(), new Date());
        }
    }

    static long pause(Integer attempts)
    {
        int n = attempts == null ? 0 : Math.max(0, Math.min(attempts, 20));
        long pause = FIRST_PAUSE_MILLIS << Math.min(n, 12);
        return Math.min(pause, MAX_PAUSE_MILLIS);
    }

    private static Long assetId(String reference)
    {
        if (reference == null || !reference.matches("media-asset:[1-9][0-9]{0,18}")) return null;
        try
        {
            return Long.valueOf(reference.substring("media-asset:".length()));
        }
        catch (NumberFormatException overflow)
        {
            return null;
        }
    }

    void setEnabled(boolean enabled)
    {
        this.enabled = enabled;
    }
}
