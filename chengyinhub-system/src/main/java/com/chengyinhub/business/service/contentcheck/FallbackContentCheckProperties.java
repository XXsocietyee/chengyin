package com.chengyinhub.business.service.contentcheck;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 第二审核通道(微信审不了的文本/图片)配置。只从环境变量或配置文件读,仓库里不放任何值。
 *
 * <p>默认全关:{@code enabled=false} 时一个字节都不发出去,行为与改动前完全一致(拒写)。
 * 密钥不直接写进配置,配置里只写「从哪个环境变量读」。
 */
@Component
@ConfigurationProperties(prefix = "chengyin.content-check.fallback")
public class FallbackContentCheckProperties
{
    /** 总开关;默认关。 */
    private boolean enabled;
    /** 图片是否也走第二通道;默认关,需单独打开。 */
    private boolean imagesEnabled;
    /** 选用的 provider 名称。 */
    private String provider = "aliyun";
    /** 接入点主机名(不含协议),如阿里云内容安全的地域接入点。 */
    private String endpoint;
    /** 地域 id。 */
    private String regionId;
    /** 存放 AccessKey ID 的环境变量名。 */
    private String accessKeyIdEnv = "CHENGYIN_CONTENT_CHECK_ACCESS_KEY_ID";
    /** 存放 AccessKey Secret 的环境变量名。 */
    private String accessKeySecretEnv = "CHENGYIN_CONTENT_CHECK_ACCESS_KEY_SECRET";
    /** 本部署服务的市场/地区;仓库没有会员级市场字段,先按部署全局生效。 */
    private String deploymentRegion;
    /** 允许使用第二通道的市场/地区列表(如 CN);不在列表里就不用,按原样拒写。 */
    private List<String> allowedRegions = new ArrayList<>();
    /** 文本审核 service code。 */
    private String textService = "comment_detection_pro";
    /** 图片审核 service code。 */
    private String imageService = "baselineCheck";
    /** 连接超时(毫秒),聊天要等这个结果,所以要短。 */
    private int connectTimeoutMillis = 800;
    /** 读超时(毫秒)。 */
    private int readTimeoutMillis = 1500;
    /** 超时/5xx 的重试次数,最多 1 次(大于 1 也按 1 算)。 */
    private int maxRetries = 1;
    /** 每天(Asia/Shanghai)最多调用次数;超过后 fail-closed 为 MSG_BUSY 并打告警日志。0 或负数 = 不调用。 */
    private long dailyLimit = 20000;
    /** 同一段文本在多少秒内不重复送检(复用上次结论)。 */
    private int dedupSeconds = 300;
    /** 一段文本最多切成几片;超过则 fail-closed。 */
    private int maxChunks = 20;
    /** 每人每天(Asia/Shanghai)最多交第二通道审几张发布图;超过 = 留给人工。0 或负数 = 不审。 */
    private long personDailyImageLimit = 100;
    /** 一次发布的图片同时审几张(固定小并发)。 */
    private int imageConcurrency = 3;
    /** 全服务器共用的审图线程数(所有发布一起);上限 64。队列有界,满了按无结论留给人工。 */
    private int imageServerConcurrency = 16;
    /** 一次发布整组图片的总时限(毫秒);到时没回答的按无结论,留给人工。 */
    private int imageBatchTimeoutMillis = 6000;

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean v) { enabled = v; }
    public boolean isImagesEnabled() { return imagesEnabled; }
    public void setImagesEnabled(boolean v) { imagesEnabled = v; }
    public String getProvider() { return provider; }
    public void setProvider(String v) { provider = v; }
    public String getEndpoint() { return endpoint; }
    public void setEndpoint(String v) { endpoint = v; }
    public String getRegionId() { return regionId; }
    public void setRegionId(String v) { regionId = v; }
    public String getAccessKeyIdEnv() { return accessKeyIdEnv; }
    public void setAccessKeyIdEnv(String v) { accessKeyIdEnv = v; }
    public String getAccessKeySecretEnv() { return accessKeySecretEnv; }
    public void setAccessKeySecretEnv(String v) { accessKeySecretEnv = v; }
    public String getDeploymentRegion() { return deploymentRegion; }
    public void setDeploymentRegion(String v) { deploymentRegion = v; }
    public List<String> getAllowedRegions() { return allowedRegions; }
    public void setAllowedRegions(List<String> v) { allowedRegions = v == null ? new ArrayList<>() : v; }
    public String getTextService() { return textService; }
    public void setTextService(String v) { textService = v; }
    public String getImageService() { return imageService; }
    public void setImageService(String v) { imageService = v; }
    public int getConnectTimeoutMillis() { return connectTimeoutMillis; }
    public void setConnectTimeoutMillis(int v) { connectTimeoutMillis = v; }
    public int getReadTimeoutMillis() { return readTimeoutMillis; }
    public void setReadTimeoutMillis(int v) { readTimeoutMillis = v; }
    public int getMaxRetries() { return maxRetries; }
    public void setMaxRetries(int v) { maxRetries = v; }
    public long getDailyLimit() { return dailyLimit; }
    public void setDailyLimit(long v) { dailyLimit = v; }
    public int getDedupSeconds() { return dedupSeconds; }
    public void setDedupSeconds(int v) { dedupSeconds = v; }
    public int getMaxChunks() { return maxChunks; }
    public void setMaxChunks(int v) { maxChunks = v; }
    public long getPersonDailyImageLimit() { return personDailyImageLimit; }
    public void setPersonDailyImageLimit(long v) { personDailyImageLimit = v; }
    public int getImageConcurrency() { return imageConcurrency; }
    public void setImageConcurrency(int v) { imageConcurrency = v; }
    public int getImageServerConcurrency() { return imageServerConcurrency; }
    public void setImageServerConcurrency(int v) { imageServerConcurrency = v; }
    public int getImageBatchTimeoutMillis() { return imageBatchTimeoutMillis; }
    public void setImageBatchTimeoutMillis(int v) { imageBatchTimeoutMillis = v; }
}
