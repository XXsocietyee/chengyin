package com.chengyinhub.business.domain.dto;

import java.util.Date;

/**
 * P3 行为事件上报项。
 */
public class AnalyticsEventDTO {
    private String eventName;
    private String anonymousId;
    private String sessionId;
    private String source;
    private String pagePath;
    private String bizType;
    private Long bizId;
    private String cityCode;
    private String propertiesJson;
    private String idempotencyKey;
    private String actorScope;
    private Date occurredAt;

    public String getEventName() {
        return eventName;
    }

    public void setEventName(String eventName) {
        this.eventName = eventName;
    }

    public String getAnonymousId() {
        return anonymousId;
    }

    public void setAnonymousId(String anonymousId) {
        this.anonymousId = anonymousId;
    }

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public String getPagePath() {
        return pagePath;
    }

    public void setPagePath(String pagePath) {
        this.pagePath = pagePath;
    }

    public String getBizType() {
        return bizType;
    }

    public void setBizType(String bizType) {
        this.bizType = bizType;
    }

    public Long getBizId() {
        return bizId;
    }

    public void setBizId(Long bizId) {
        this.bizId = bizId;
    }

    public String getCityCode() {
        return cityCode;
    }

    public void setCityCode(String cityCode) {
        this.cityCode = cityCode;
    }

    public String getPropertiesJson() {
        return propertiesJson;
    }

    public void setPropertiesJson(String propertiesJson) {
        this.propertiesJson = propertiesJson;
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public void setIdempotencyKey(String idempotencyKey) {
        this.idempotencyKey = idempotencyKey;
    }

    public String getActorScope() {
        return actorScope;
    }

    public void setActorScope(String actorScope) {
        this.actorScope = actorScope;
    }

    public Date getOccurredAt() {
        return occurredAt;
    }

    public void setOccurredAt(Date occurredAt) {
        this.occurredAt = occurredAt;
    }

    // be-platform B06 归因字段(可选;feature.flag.platformMetrics 打开时才落库)。
    /** 内容修订号(主题/模板发布修订) */
    private Integer revisionNo;
    /** 本条事件的入口渠道码,覆盖整批默认值 */
    private String entryChannel;

    public Integer getRevisionNo() {
        return revisionNo;
    }

    public void setRevisionNo(Integer revisionNo) {
        this.revisionNo = revisionNo;
    }

    public String getEntryChannel() {
        return entryChannel;
    }

    public void setEntryChannel(String entryChannel) {
        this.entryChannel = entryChannel;
    }
}
