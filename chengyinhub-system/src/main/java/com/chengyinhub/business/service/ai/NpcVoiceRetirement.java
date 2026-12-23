package com.chengyinhub.business.service.ai;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Date;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.chengyinhub.business.mapper.NpcProfileMapper;
import com.chengyinhub.business.mapper.NpcVoiceDeletionMapper;

/**
 * Stopping a cloned voice and putting it on the waiting list (npc_voice_deletion). Every method that writes runs
 * inside the caller's transaction, so a failure here rolls back the withdrawal, clear or account deletion as well.
 *
 * <p>A voice is stopped by the voice itself, not by the character it was recorded for: copied and reopened routes
 * carry the same voice id in other npc_profile rows. A listed voice is never used again, from npc_profile, from
 * an enrollment row or from a late provider result.
 */
@Component
public class NpcVoiceRetirement
{
    public static final String WITHDRAWN = "WITHDRAWN";
    public static final String CLEARED = "CLEARED";
    public static final String ACCOUNT_DELETED = "ACCOUNT_DELETED";
    public static final String SUPPORT_REQUEST = "SUPPORT_REQUEST";

    private final NpcProfileMapper profiles;
    private final NpcVoiceDeletionMapper list;

    public NpcVoiceRetirement(NpcProfileMapper profiles, NpcVoiceDeletionMapper list)
    {
        this.profiles = profiles;
        this.list = list;
    }

    /** Removes the voices from every character that uses them and lists each one. Returns characters changed. */
    public int retire(Map<String, Long> voiceToIntent, String reason)
    {
        requireTransaction();
        if (voiceToIntent == null || voiceToIntent.isEmpty()) return 0;
        List<String> voices = new ArrayList<>(voiceToIntent.keySet());
        profiles.lockVoiceProfilesByVoiceIds(voices);
        int changed = profiles.retireVoices(voices);
        Date now = new Date();
        for (Map.Entry<String, Long> voice : voiceToIntent.entrySet())
        {
            list(voice.getKey(), voice.getValue(), reason, now);
        }
        return changed;
    }

    /** An enrollment that is running or has an unknown result: its voice goes on the list as soon as its id is known. */
    public void awaitIntent(Long intentId, String reason)
    {
        requireTransaction();
        list.awaitIntent(intentId, reason, new Date());
    }

    /** True when this enrollment or this voice was stopped; such a voice must not be attached or queried. */
    public boolean blocked(Long intentId, String voiceId)
    {
        return intentId != null && list.countIntent(intentId) > 0 || isRetired(voiceId);
    }

    /** A late provider result of a stopped enrollment: record its id on the list instead of attaching it. */
    public void lateVoice(Long intentId, String voiceId, String fallbackReason)
    {
        if (voiceId == null || voiceId.isBlank()) return;
        list(voiceId, intentId, fallbackReason, new Date());
    }

    /** Clear or replace: the old voice is listed only when no live character uses it any more. */
    public boolean releaseIfUnused(String voiceId, Long intentId)
    {
        requireTransaction();
        if (voiceId == null || voiceId.isBlank() || profiles.countLiveVoiceUsers(voiceId) > 0) return false;
        list(voiceId, intentId, CLEARED, new Date());
        return true;
    }

    public boolean isRetired(String voiceId)
    {
        return voiceId != null && !voiceId.isBlank() && list.countVoice(hash(voiceId)) > 0;
    }

    /** Fingerprints (of the given ones) that are on the list. */
    public Set<String> listedHashes(Collection<String> hashes)
    {
        if (hashes == null || hashes.isEmpty()) return Set.of();
        return new HashSet<>(list.selectListedHashes(new ArrayList<>(hashes)));
    }

    /** A new recording may only be claimed while the newest voice agreement event of the recorder is AGREE. */
    public boolean mayEnroll(Long actorMemberId)
    {
        return "AGREE".equals(list.latestVoiceConsentEvent(actorMemberId));
    }

    /** Read-only figure for the operators: no voice ids. */
    public Map<String, Object> summary()
    {
        Map<String, Object> raw = list.summary();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("waiting", number(raw == null ? null : raw.get("waiting")));
        out.put("oldestRequestedAt", raw == null ? null : raw.get("oldestRequestedAt"));
        out.put("awaitingId", number(raw == null ? null : raw.get("awaitingId")));
        out.put("unknownRecorder", list.countUnknownRecorderVoices());
        return out;
    }

    private void list(String voiceId, Long intentId, String reason, Date now)
    {
        if (voiceId == null || voiceId.isBlank() || voiceId.length() > 96) return;
        // An AWAITING_ID row of the same enrollment holds the intent key: fill it instead of a second row.
        if (intentId != null && list.fillAwaiting(intentId, hash(voiceId), voiceId, now) == 1) return;
        list.listVoice(hash(voiceId), voiceId, intentId, reason, now);
    }

    private static long number(Object value)
    {
        return value instanceof Number n ? n.longValue() : 0L;
    }

    public static String hash(String voiceId)
    {
        try
        {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(voiceId.getBytes(StandardCharsets.UTF_8)));
        }
        catch (NoSuchAlgorithmException impossible)
        {
            throw new IllegalStateException(impossible);
        }
    }

    private static void requireTransaction()
    {
        if (!TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("停用声音必须在业务事务内");
    }
}
