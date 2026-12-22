package com.chengyinhub.business.service.impl;

import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** be-clubs 俱乐部日历订阅源总闸;配置缺失、读失败或非 "true"/"1" 一律关(与 features 下发同口径)。 */
@Component
public class ClubCalendarFeedFeatureGate {
    static final String CONFIG_KEY = "feature.flag.clubCalendarFeed";

    @Autowired
    private ISysConfigService configService;

    public boolean isEnabled() {
        try {
            String value = configService.selectConfigByKey(CONFIG_KEY);
            if (value == null) return false;
            String v = value.trim();
            return "true".equalsIgnoreCase(v) || "1".equals(v);
        } catch (Exception ignored) {
            return false;
        }
    }

    public void requireEnabled() {
        if (!isEnabled()) {
            throw new ServiceException("俱乐部日历订阅暂未开放", HttpStatus.NOT_FOUND);
        }
    }
}
