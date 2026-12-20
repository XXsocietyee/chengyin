package com.chengyinhub.business.service.impl;

import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** 找队友(pick-up teams)功能闸;配置缺失、异常或非严格 true 时都关闭,端点按 404 处理。 */
@Component
public class PlayTeamPickupFeatureGate {
    static final String CONFIG_KEY = "feature.flag.pickupTeams";

    @Autowired private ISysConfigService configService;

    public boolean isEnabled() {
        try {
            String value = configService.selectConfigByKey(CONFIG_KEY);
            return value != null && "true".equalsIgnoreCase(value.trim());
        } catch (Exception ignored) {
            return false;
        }
    }

    public void requireEnabled() {
        if (!isEnabled()) {
            throw new ServiceException("找队友功能暂未开放", HttpStatus.NOT_FOUND);
        }
    }
}
