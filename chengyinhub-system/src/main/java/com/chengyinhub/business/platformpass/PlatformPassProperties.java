package com.chengyinhub.business.platformpass;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 通行证开关。全部默认关闭：
 * <ul>
 *   <li>{@code platform-pass.enabled}：总开关。关闭时不出售、不报 ¥0、不领取，既有自玩票报价/下单结果完全不变。</li>
 *   <li>{@code platform-pass.jsapi-enabled}：安卓 / 开发者工具走微信支付 JSAPI（平台商户号）。</li>
 *   <li>{@code platform-pass.xpay.enabled}：iOS 走小程序虚拟支付（道具直购）。</li>
 *   <li>{@code platform-pass.apple.enabled}：App 内经 Apple 内购售卖。与总开关互不影响，不会打开小程序售卖。</li>
 * </ul>
 * AppKey 是密钥，只能由部署环境变量注入（见 application.yml 的占位），不得写进仓库。
 */
@Component
@ConfigurationProperties(prefix = "platform-pass")
public class PlatformPassProperties {
    private boolean enabled;
    private boolean jsapiEnabled;
    /** 空集合默认覆盖全部已发布主题；非空时仅覆盖列出的主题 ID。 */
    private Set<Long> coverageTopicIds = Collections.emptySet();
    private final Xpay xpay = new Xpay();
    private final Apple apple = new Apple();

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean v) { enabled = v; }
    public boolean isJsapiEnabled() { return jsapiEnabled; }
    public void setJsapiEnabled(boolean v) { jsapiEnabled = v; }
    public Xpay getXpay() { return xpay; }
    public Apple getApple() { return apple; }
    public Set<Long> getCoverageTopicIds() { return coverageTopicIds; }
    public void setCoverageTopicIds(Set<Long> ids) {
        coverageTopicIds = ids == null || (ids.size() == 1 && ids.iterator().next() == null)
                ? Collections.emptySet() : Set.copyOf(ids);
    }
    public boolean coversTopic(Long topicId) {
        return topicId != null && topicId > 0 && (coverageTopicIds.isEmpty() || coverageTopicIds.contains(topicId));
    }

    /** Apple 内购（契约 docs/api/apple-pass.md）。证书只给本机文件路径，不进仓库。 */
    public static class Apple {
        private boolean enabled;
        /** 是否对所有人开卖。关闭时只有 sandboxMemberIds 里的会员看得到商品；交付、消息、退款、持有都不看它。 */
        private boolean open;
        private String bundleId;
        private Long appAppleId;
        private List<String> rootCertificatePaths = List.of();
        /** 套餐代码 → Apple 商品 ID。 */
        private Map<String, String> products = new LinkedHashMap<>();
        /** 允许售卖的 Apple 店面（三字母国家码）。 */
        private Set<String> storefronts = Set.of("USA");
        /** 可在正式环境使用沙箱购买的会员（审核账号、测试员）；未对所有人开卖时也只有他们看得到商品。 */
        private Set<Long> sandboxMemberIds = Collections.emptySet();

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean v) { enabled = v; }
        public boolean isOpen() { return open; }
        public void setOpen(boolean v) { open = v; }
        public String getBundleId() { return bundleId; }
        public void setBundleId(String v) { bundleId = v; }
        public Long getAppAppleId() { return appAppleId; }
        public void setAppAppleId(Long v) { appAppleId = v; }
        public List<String> getRootCertificatePaths() { return rootCertificatePaths; }
        public void setRootCertificatePaths(List<String> v) { rootCertificatePaths = v == null ? List.of() : v; }
        public Map<String, String> getProducts() { return products; }
        public void setProducts(Map<String, String> v) { products = v == null ? new LinkedHashMap<>() : v; }
        public Set<String> getStorefronts() { return storefronts; }
        public void setStorefronts(Set<String> v) { storefronts = v == null ? Collections.emptySet() : v; }
        public Set<Long> getSandboxMemberIds() { return sandboxMemberIds; }
        public void setSandboxMemberIds(Set<Long> v) { sandboxMemberIds = v == null ? Collections.emptySet() : v; }

        /** 已售出的通行证、退款消息只要求配置完整，不依赖售卖开关（与虚拟支付 T07 同一做法）。 */
        public boolean hasCredentials() {
            return bundleId != null && !bundleId.isBlank() && appAppleId != null && appAppleId > 0
                    && rootCertificatePaths.stream().anyMatch(p -> p != null && !p.isBlank());
        }

        public String planCodeOf(String productId) {
            if (productId == null || productId.isBlank()) return null;
            return products.entrySet().stream().filter(e -> productId.equals(e.getValue()))
                    .map(Map.Entry::getKey).findFirst().orElse(null);
        }
    }

    public static class Xpay {
        private boolean enabled;
        /** 虚拟支付后台「基本配置」里的 OfferID。 */
        private String offerId;
        /** 现网 AppKey 或沙箱 AppKey（与 env 对应）。密钥，只经环境变量注入。 */
        private String appKey;
        /** 0 = 现网，1 = 沙箱。默认沙箱，防止误配直接收真钱。 */
        private int env = 1;
        private String apiBase = "https://api.weixin.qq.com";

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean v) { enabled = v; }
        public String getOfferId() { return offerId; }
        public void setOfferId(String v) { offerId = v; }
        public String getAppKey() { return appKey; }
        public void setAppKey(String v) { appKey = v; }
        public int getEnv() { return env; }
        public void setEnv(int v) { env = v; }
        public String getApiBase() { return apiBase; }
        public void setApiBase(String v) { apiBase = v; }

        /** 已有订单的回查 / 发货确认 / 退款只需要凭据完整，不依赖「新售」开关（T07）。 */
        public boolean hasCredentials() {
            return offerId != null && !offerId.isBlank() && appKey != null && !appKey.isBlank()
                    && (env == 0 || env == 1);
        }

        public boolean isReady() {
            return enabled && offerId != null && !offerId.isBlank() && appKey != null && !appKey.isBlank()
                    && (env == 0 || env == 1);
        }
    }
}
