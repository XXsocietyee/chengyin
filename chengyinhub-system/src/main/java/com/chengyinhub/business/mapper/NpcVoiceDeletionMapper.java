package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;
import java.util.Map;

import org.apache.ibatis.annotations.Param;

import com.chengyinhub.business.domain.NpcVoiceDeletion;

/** The only writer of npc_voice_deletion (the waiting list of voices to delete at the provider). */
public interface NpcVoiceDeletionMapper
{
    /** New WAITING row; an existing row for the same voice (any state) stays as it is. */
    int listVoice(@Param("voiceHash") String voiceHash, @Param("voiceId") String voiceId,
                  @Param("intentId") Long intentId, @Param("reason") String reason, @Param("now") Date now);

    /** An enrollment without a known voice id yet; one row per enrollment. */
    int awaitIntent(@Param("intentId") Long intentId, @Param("reason") String reason, @Param("now") Date now);

    /** The id of an AWAITING_ID enrollment became known: the row turns WAITING. */
    int fillAwaiting(@Param("intentId") Long intentId, @Param("voiceHash") String voiceHash,
                     @Param("voiceId") String voiceId, @Param("now") Date now);

    int countVoice(@Param("voiceHash") String voiceHash);

    int countIntent(@Param("intentId") Long intentId);

    List<String> selectListedHashes(@Param("hashes") List<String> hashes);

    int claimDue(@Param("token") String token, @Param("now") Date now, @Param("leaseUntil") Date leaseUntil,
                 @Param("limit") int limit);

    List<NpcVoiceDeletion> selectClaimed(@Param("token") String token);

    int markDeleted(@Param("id") Long id, @Param("token") String token, @Param("now") Date now,
                    @Param("reasonCode") String reasonCode);

    int markRetry(@Param("id") Long id, @Param("token") String token, @Param("now") Date now,
                  @Param("next") Date next, @Param("reasonCode") String reasonCode);

    List<NpcVoiceDeletion> selectSamplesToQueue(@Param("limit") int limit);

    int markSampleQueued(@Param("id") Long id, @Param("now") Date now);

    /** waiting, oldestRequestedAt, awaitingId */
    Map<String, Object> summary();

    /** Voices on characters whose recorder is not known (older than the enrollment table) and not listed. */
    int countUnknownRecorderVoices();

    /** Newest voice consent event of the member: AGREE / REVOKE / null. */
    String latestVoiceConsentEvent(@Param("memberId") Long memberId);
}
