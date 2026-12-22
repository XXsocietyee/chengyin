package com.chengyinhub.business.service.push;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * APNs 发送配置,全部按名字从配置读取,默认空。任何一项为空 = 不发送(发件箱行留到过期,过期计数进日志)。
 *
 * <ul>
 *   <li>{@code chengyin.push.apns.key-file}:.p8 私钥文件路径(PKCS#8,文件本身不进仓库)</li>
 *   <li>{@code chengyin.push.apns.key-id}:密钥 ID(10 位)</li>
 *   <li>{@code chengyin.push.apns.team-id}:团队 ID(10 位)</li>
 *   <li>{@code chengyin.push.apns.bundle-ids}:允许作为 apns-topic 的 bundle id,逗号分隔</li>
 * </ul>
 */
@Component
public class ApnsSettings
{
    public static final String PRODUCTION_URL = "https://api.push.apple.com";
    public static final String SANDBOX_URL = "https://api.sandbox.push.apple.com";

    @Value("${chengyin.push.apns.key-file:}")
    private String keyFile = "";
    @Value("${chengyin.push.apns.key-id:}")
    private String keyId = "";
    @Value("${chengyin.push.apns.team-id:}")
    private String teamId = "";
    @Value("${chengyin.push.apns.bundle-ids:}")
    private String bundleIds = "";
    /** 只给测试指向本机假服务;生产不要设。 */
    @Value("${chengyin.push.apns.production-url:" + PRODUCTION_URL + "}")
    private String productionUrl = PRODUCTION_URL;
    @Value("${chengyin.push.apns.sandbox-url:" + SANDBOX_URL + "}")
    private String sandboxUrl = SANDBOX_URL;

    public ApnsSettings() { }

    public ApnsSettings(String keyFile, String keyId, String teamId, String bundleIds,
                        String productionUrl, String sandboxUrl)
    {
        this.keyFile = keyFile;
        this.keyId = keyId;
        this.teamId = teamId;
        this.bundleIds = bundleIds;
        this.productionUrl = productionUrl;
        this.sandboxUrl = sandboxUrl;
    }

    /** 缺失项的配置名(不含值)。空列表 = 配置齐。 */
    public List<String> missing()
    {
        List<String> out = new ArrayList<>();
        if (blank(keyFile)) out.add("chengyin.push.apns.key-file");
        if (blank(keyId) || !keyId.trim().matches("[A-Z0-9]{10}")) out.add("chengyin.push.apns.key-id");
        if (blank(teamId) || !teamId.trim().matches("[A-Z0-9]{10}")) out.add("chengyin.push.apns.team-id");
        if (allowedBundles().isEmpty()) out.add("chengyin.push.apns.bundle-ids");
        return out;
    }

    public Set<String> allowedBundles()
    {
        if (blank(bundleIds)) return Set.of();
        return Arrays.stream(bundleIds.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    /** SANDBOX 令牌发往沙盒主机,PRODUCTION 发往正式主机;其他环境值不发。 */
    public String baseUrlFor(String environment)
    {
        if (DevicePushTokenService.PRODUCTION.equals(environment)) return productionUrl;
        if (DevicePushTokenService.SANDBOX.equals(environment)) return sandboxUrl;
        return null;
    }

    public String keyFile() { return keyFile == null ? "" : keyFile.trim(); }
    public String keyId() { return keyId == null ? "" : keyId.trim(); }
    public String teamId() { return teamId == null ? "" : teamId.trim(); }

    private static boolean blank(String s) { return s == null || s.trim().isEmpty(); }
}
