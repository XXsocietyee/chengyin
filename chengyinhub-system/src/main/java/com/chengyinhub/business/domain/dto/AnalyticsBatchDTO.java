package com.chengyinhub.business.domain.dto;

import java.util.List;

/**
 * P3 行为事件批量上报请求。
 */
public class AnalyticsBatchDTO {
    private List<AnalyticsEventDTO> events;

    public List<AnalyticsEventDTO> getEvents() {
        return events;
    }

    public void setEvents(List<AnalyticsEventDTO> events) {
        this.events = events;
    }

    // be-platform B06 归因字段(可选;feature.flag.platformMetrics 打开时才落库)。
    /** 客户端平台 ios/android/wechat_mp/web,整批共用 */
    private String platform;
    /** 客户端版本号,整批共用 */
    private String appVersion;
    /** 发行区域 ISO 3166-1 alpha-2(CN/US),整批共用 */
    private String region;
    /** 整批默认入口渠道码;单条事件可覆盖 */
    private String entryChannel;
    /** 客户端自报测试包(TestFlight/开发版);只能把事件标为测试,不能把测试账号洗白 */
    private Boolean testBuild;

    public String getPlatform() {
        return platform;
    }

    public void setPlatform(String platform) {
        this.platform = platform;
    }

    public String getAppVersion() {
        return appVersion;
    }

    public void setAppVersion(String appVersion) {
        this.appVersion = appVersion;
    }

    public String getRegion() {
        return region;
    }

    public void setRegion(String region) {
        this.region = region;
    }

    public String getEntryChannel() {
        return entryChannel;
    }

    public void setEntryChannel(String entryChannel) {
        this.entryChannel = entryChannel;
    }

    public Boolean getTestBuild() {
        return testBuild;
    }

    public void setTestBuild(Boolean testBuild) {
        this.testBuild = testBuild;
    }
}
