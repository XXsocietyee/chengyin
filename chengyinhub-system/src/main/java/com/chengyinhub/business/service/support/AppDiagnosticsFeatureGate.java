package com.chengyinhub.business.service.support;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** be-platform L09 开关 {@code feature.flag.appDiagnostics};配置缺失、读失败或非严格 true 时关闭。 */
@Component
public class AppDiagnosticsFeatureGate {
    public static final String CONFIG_KEY = "feature.flag.appDiagnostics";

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
