package com.chengyinhub.business.domain;

/**
 * Live Activity 推送令牌 app_live_activity_token。时间字段为 UTC。
 * PUSH_TO_START 行的 planKey / activityId 为空串。
 */
public class AppLiveActivityToken
{
    private Long id;
    private Long memberId;
    private String scope;
    private String attributesType;
    private String planKey;
    private String activityId;
    private String environment;
    private String bundleId;
    private String locale;
    private String token;
    private String status;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getScope() { return scope; }
    public void setScope(String scope) { this.scope = scope; }
    public String getAttributesType() { return attributesType; }
    public void setAttributesType(String attributesType) { this.attributesType = attributesType; }
    public String getPlanKey() { return planKey; }
    public void setPlanKey(String planKey) { this.planKey = planKey; }
    public String getActivityId() { return activityId; }
    public void setActivityId(String activityId) { this.activityId = activityId; }
    public String getEnvironment() { return environment; }
    public void setEnvironment(String environment) { this.environment = environment; }
    public String getBundleId() { return bundleId; }
    public void setBundleId(String bundleId) { this.bundleId = bundleId; }
    public String getLocale() { return locale; }
    public void setLocale(String locale) { this.locale = locale; }
    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
