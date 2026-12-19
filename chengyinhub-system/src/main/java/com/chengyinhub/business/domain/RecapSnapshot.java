package com.chengyinhub.business.domain;

import java.time.LocalDateTime;

/** 回顾快照 recap_snapshot(GAME / WEEK / YEAR)。时间列均为 UTC。 */
public class RecapSnapshot {
    private Long id;
    private Long memberId;
    private String kind;
    private String periodKey;
    private Long sourceId;
    private String timeZone;
    private LocalDateTime periodStartUtc;
    private LocalDateTime periodEndUtc;
    private Integer schemaVersion;
    private String payloadJson;
    private String traceJson;
    private String photoChoiceJson;
    private LocalDateTime computedAtUtc;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }
    public String getPeriodKey() { return periodKey; }
    public void setPeriodKey(String periodKey) { this.periodKey = periodKey; }
    public Long getSourceId() { return sourceId; }
    public void setSourceId(Long sourceId) { this.sourceId = sourceId; }
    public String getTimeZone() { return timeZone; }
    public void setTimeZone(String timeZone) { this.timeZone = timeZone; }
    public LocalDateTime getPeriodStartUtc() { return periodStartUtc; }
    public void setPeriodStartUtc(LocalDateTime periodStartUtc) { this.periodStartUtc = periodStartUtc; }
    public LocalDateTime getPeriodEndUtc() { return periodEndUtc; }
    public void setPeriodEndUtc(LocalDateTime periodEndUtc) { this.periodEndUtc = periodEndUtc; }
    public Integer getSchemaVersion() { return schemaVersion; }
    public void setSchemaVersion(Integer schemaVersion) { this.schemaVersion = schemaVersion; }
    public String getPayloadJson() { return payloadJson; }
    public void setPayloadJson(String payloadJson) { this.payloadJson = payloadJson; }
    public String getTraceJson() { return traceJson; }
    public void setTraceJson(String traceJson) { this.traceJson = traceJson; }
    public String getPhotoChoiceJson() { return photoChoiceJson; }
    public void setPhotoChoiceJson(String photoChoiceJson) { this.photoChoiceJson = photoChoiceJson; }
    public LocalDateTime getComputedAtUtc() { return computedAtUtc; }
    public void setComputedAtUtc(LocalDateTime computedAtUtc) { this.computedAtUtc = computedAtUtc; }
}
