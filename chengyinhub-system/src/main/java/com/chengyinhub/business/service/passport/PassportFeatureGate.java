package com.chengyinhub.business.service.passport;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.stereotype.Component;

/** feature.flag.passportSets 的唯一判定点,默认关。与 /api/config/features 下发的 passportSets 同一 sys_config 键。 */
@Component
public class PassportFeatureGate {
    public static final String KEY = "feature.flag.passportSets";
    private final ISysConfigService config;

    public PassportFeatureGate(ISysConfigService config) {
        this.config = config;
    }

    public boolean on() {
        String value = config.selectConfigByKey(KEY);
        return "true".equalsIgnoreCase(value) || "1".equals(value);
    }

    public void require() {
        if (!on()) throw new PassportException("FEATURE_OFF", "功能未开放");
    }
}
