package com.chengyinhub.business.domain;

import java.time.LocalDateTime;

/**
 * be-platform L09:一条 MetricKit 诊断 payload(app_diagnostic_report)。
 * 不含 member_id / openid / IP;时间列均为 UTC 墙钟(LocalDateTime 原样写入)。
 */
public class AppDiagnosticReport {
    private Long id;
    private String payloadSha256;
    private String platform;
    private String appVersion;
    private String osVersion;
    private String deviceModel;
    private String region;
    private Integer testBuild;
    private Integer crashCount;
    private Integer hangCount;
    private Integer cpuExceptionCount;
    private Integer diskWriteExceptionCount;
    private Integer appLaunchCount;
    private LocalDateTime timeBeginUtc;
    private LocalDateTime timeEndUtc;
    private Integer payloadBytes;
    private String payloadJson;
    private LocalDateTime receivedAtUtc;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getPayloadSha256() { return payloadSha256; }
    public void setPayloadSha256(String payloadSha256) { this.payloadSha256 = payloadSha256; }
    public String getPlatform() { return platform; }
    public void setPlatform(String platform) { this.platform = platform; }
    public String getAppVersion() { return appVersion; }
    public void setAppVersion(String appVersion) { this.appVersion = appVersion; }
    public String getOsVersion() { return osVersion; }
    public void setOsVersion(String osVersion) { this.osVersion = osVersion; }
    public String getDeviceModel() { return deviceModel; }
    public void setDeviceModel(String deviceModel) { this.deviceModel = deviceModel; }
    public String getRegion() { return region; }
    public void setRegion(String region) { this.region = region; }
    public Integer getTestBuild() { return testBuild; }
    public void setTestBuild(Integer testBuild) { this.testBuild = testBuild; }
    public Integer getCrashCount() { return crashCount; }
    public void setCrashCount(Integer crashCount) { this.crashCount = crashCount; }
    public Integer getHangCount() { return hangCount; }
    public void setHangCount(Integer hangCount) { this.hangCount = hangCount; }
    public Integer getCpuExceptionCount() { return cpuExceptionCount; }
    public void setCpuExceptionCount(Integer cpuExceptionCount) { this.cpuExceptionCount = cpuExceptionCount; }
    public Integer getDiskWriteExceptionCount() { return diskWriteExceptionCount; }
    public void setDiskWriteExceptionCount(Integer diskWriteExceptionCount) { this.diskWriteExceptionCount = diskWriteExceptionCount; }
    public Integer getAppLaunchCount() { return appLaunchCount; }
    public void setAppLaunchCount(Integer appLaunchCount) { this.appLaunchCount = appLaunchCount; }
    public LocalDateTime getTimeBeginUtc() { return timeBeginUtc; }
    public void setTimeBeginUtc(LocalDateTime timeBeginUtc) { this.timeBeginUtc = timeBeginUtc; }
    public LocalDateTime getTimeEndUtc() { return timeEndUtc; }
    public void setTimeEndUtc(LocalDateTime timeEndUtc) { this.timeEndUtc = timeEndUtc; }
    public Integer getPayloadBytes() { return payloadBytes; }
    public void setPayloadBytes(Integer payloadBytes) { this.payloadBytes = payloadBytes; }
    public String getPayloadJson() { return payloadJson; }
    public void setPayloadJson(String payloadJson) { this.payloadJson = payloadJson; }
    public LocalDateTime getReceivedAtUtc() { return receivedAtUtc; }
    public void setReceivedAtUtc(LocalDateTime receivedAtUtc) { this.receivedAtUtc = receivedAtUtc; }
}
