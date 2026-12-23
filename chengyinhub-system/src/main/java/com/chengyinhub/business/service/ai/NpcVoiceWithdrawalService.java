package com.chengyinhub.business.service.ai;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chengyinhub.business.domain.NpcProfile;
import com.chengyinhub.business.domain.NpcVoiceEnrollment;
import com.chengyinhub.business.mapper.NpcProfileMapper;

/**
 * Stops cloned voices on the server, with no extra switch:
 * <ul>
 *   <li>withdrawal of the voice agreement and account deletion stop every voice the person recorded, on all
 *       characters that use it, and every enrollment of theirs that is still running or has an unknown result;</li>
 *   <li>clear and replace list the old voice when no other live character still uses it;</li>
 *   <li>support stops one voice everywhere without the merchant.</li>
 * </ul>
 * Deleting the voice at the provider is a separate job behind {@code ai.voice.provider-delete.enabled}.
 */
@Service
public class NpcVoiceWithdrawalService
{
    private static final Set<String> UNRESOLVED = Set.of("PREPARED", "IN_FLIGHT", "UNKNOWN");

    private final NpcVoiceEnrollmentService enrollments;
    private final NpcVoiceRetirement retirement;
    private final NpcProfileMapper profiles;

    public NpcVoiceWithdrawalService(NpcVoiceEnrollmentService enrollments, NpcVoiceRetirement retirement,
            NpcProfileMapper profiles)
    {
        this.enrollments = enrollments;
        this.retirement = retirement;
        this.profiles = profiles;
    }

    /** REVOKE of voice_clone_processing / merchant_voice; same transaction as the consent record. */
    public int withdraw(Long memberId)
    {
        return stopRecorder(memberId, NpcVoiceRetirement.WITHDRAWN);
    }

    /** Inside the existing account deletion transaction. */
    public int eraseForDeregistration(Long memberId)
    {
        return stopRecorder(memberId, NpcVoiceRetirement.ACCOUNT_DELETED);
    }

    private int stopRecorder(Long memberId, String reason)
    {
        List<NpcVoiceEnrollment> rows = enrollments.lockRecorderEnrollments(memberId);
        Map<String, Long> voices = new LinkedHashMap<>();
        int changed = 0;
        for (NpcVoiceEnrollment row : rows)
        {
            if (row.getVoiceId() != null && !row.getVoiceId().isBlank())
            {
                voices.putIfAbsent(row.getVoiceId(), row.getId());
            }
            else if (UNRESOLVED.contains(row.getState()))
            {
                retirement.awaitIntent(row.getId(), reason);
                changed += profiles.retirePendingSample(row.getNpcId(), row.getSampleReference());
            }
        }
        return changed + retirement.retire(voices, reason);
    }

    /**
     * Support: the person whose voice was recorded asks to stop. Removes the voice of this character (shop or
     * route stop) from every character that uses it and lists it as SUPPORT_REQUEST. Returns false when the
     * character has no voice.
     */
    @Transactional(rollbackFor = Exception.class)
    public boolean supportRemove(Long npcId)
    {
        if (npcId == null || npcId <= 0) throw new IllegalArgumentException("请选择角色");
        NpcProfile profile = profiles.lockVoiceProfile(npcId);
        if (profile == null) throw new IllegalArgumentException("角色不存在");
        String voiceId = profile.getVoiceId();
        if (voiceId == null || voiceId.isBlank()) return false;
        NpcVoiceEnrollment recorded = enrollments.recorderOf(voiceId);
        Map<String, Long> one = new LinkedHashMap<>();
        one.put(voiceId, recorded == null ? null : recorded.getId());
        retirement.retire(one, NpcVoiceRetirement.SUPPORT_REQUEST);
        return true;
    }

    /** Existing clear functions (/npc/voice/reset), after the voice was removed from this character. */
    public void afterCleared(String oldVoiceId)
    {
        if (oldVoiceId == null || oldVoiceId.isBlank()) return;
        NpcVoiceEnrollment recorded = enrollments.recorderOf(oldVoiceId);
        retirement.releaseIfUnused(oldVoiceId, recorded == null ? null : recorded.getId());
    }

    /** Shop clear, moved into one transaction with the waiting-list entry. Returns rows changed (1 or 0). */
    @Transactional(rollbackFor = Exception.class)
    public int clearMerchantVoice(NpcProfile mine, Long merchantId)
    {
        NpcProfile upd = new NpcProfile();
        upd.setId(mine.getId());
        upd.setScopeId(merchantId);
        upd.setVoiceVersion(mine.getVoiceVersion());
        upd.setVoiceId(null);
        upd.setVoiceStatus(0);
        int rows = profiles.updateMerchantNpcVoice(upd);
        if (rows == 1) afterCleared(mine.getVoiceId());
        return rows;
    }

    public boolean isRetired(String voiceId)
    {
        return retirement.isRetired(voiceId);
    }

    /** Read-only figure: waiting, since when the oldest, ids not yet known, voices of unknown recorder. */
    public Map<String, Object> summary()
    {
        return retirement.summary();
    }
}
