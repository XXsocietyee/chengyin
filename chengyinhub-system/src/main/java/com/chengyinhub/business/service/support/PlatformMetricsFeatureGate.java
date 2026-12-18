package com.chengyinhub.business.service.support;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * be-platform B06 总开关 {@code feature.flag.platformMetrics}:开=事件写归因列、后台指标读口可用。
 * 配置缺失、读失败或非严格 true 时一律关闭。
 */
@Component
public class PlatformMetricsFeatureGate {
    public static final String CONFIG_KEY = "feature.flag.platformMetrics";

    @Autowired
    private ISysConfigService configService;

    public boolean isEnabled() {
        try {
            String value = configService.selectConfigByKey(CONFIG_KEY);
            return value != null && "true".equalsIgnoreCase(value.trim());
        } catch (RuntimeException ignored) {
            return false;
        }
    }
}
