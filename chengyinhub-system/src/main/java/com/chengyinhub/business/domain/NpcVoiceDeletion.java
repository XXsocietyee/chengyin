package com.chengyinhub.business.domain;

import java.util.Date;

/** One voice still to be deleted at the voice provider (npc_voice_deletion). One row per voice id. */
public class NpcVoiceDeletion
{
    private Long id;
    private String voiceHash;
    private String voiceId;
    private Long intentId;
    private String reason;
    private String state;
    private Date requestedAt;
    private Integer attempts;
    private Date lastAttemptAt;
    private Date nextAttemptAt;
    private String reasonCode;
    private Date sampleQueuedAt;
    private Date deletedAt;

    public Long getId() { return id; }
    public void setId(Long value) { id = value; }
    public String getVoiceHash() { return voiceHash; }
    public void setVoiceHash(String value) { voiceHash = value; }
    public String getVoiceId() { return voiceId; }
    public void setVoiceId(String value) { voiceId = value; }
    public Long getIntentId() { return intentId; }
    public void setIntentId(Long value) { intentId = value; }
    public String getReason() { return reason; }
    public void setReason(String value) { reason = value; }
    public String getState() { return state; }
    public void setState(String value) { state = value; }
    public Date getRequestedAt() { return requestedAt; }
    public void setRequestedAt(Date value) { requestedAt = value; }
    public Integer getAttempts() { return attempts; }
    public void setAttempts(Integer value) { attempts = value; }
    public Date getLastAttemptAt() { return lastAttemptAt; }
    public void setLastAttemptAt(Date value) { lastAttemptAt = value; }
    public Date getNextAttemptAt() { return nextAttemptAt; }
    public void setNextAttemptAt(Date value) { nextAttemptAt = value; }
    public String getReasonCode() { return reasonCode; }
    public void setReasonCode(String value) { reasonCode = value; }
    public Date getSampleQueuedAt() { return sampleQueuedAt; }
    public void setSampleQueuedAt(Date value) { sampleQueuedAt = value; }
    public Date getDeletedAt() { return deletedAt; }
    public void setDeletedAt(Date value) { deletedAt = value; }
}
