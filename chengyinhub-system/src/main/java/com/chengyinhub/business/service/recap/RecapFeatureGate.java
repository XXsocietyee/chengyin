package com.chengyinhub.business.service.recap;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.stereotype.Component;

/**
 * feature.flag.recapStories 的唯一判定点,默认关;与 /api/config/features 下发的 recapStories 同一键。
 * 另读 feature.flag.passportSets:只有护照开着(其迁移必然已落)才去数 passport_stamp。
 */
@Component
public class RecapFeatureGate {
    public static final String KEY = "feature.flag.recapStories";
    public static final String PASSPORT_KEY = "feature.flag.passportSets";
    private final ISysConfigService config;

    public RecapFeatureGate(ISysConfigService config) {
        this.config = config;
    }

    public boolean on() {
        return flag(KEY);
    }

    public boolean passportOn() {
        return flag(PASSPORT_KEY);
    }

    public void require() {
        if (!on()) throw new RecapException("FEATURE_OFF", "功能未开放");
    }

    private boolean flag(String key) {
        String value = config.selectConfigByKey(key);
        return "true".equalsIgnoreCase(value) || "1".equals(value);
    }
}
