package com.chengyinhub.business.service.impl;

import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** 俱乐部聚会到场签到 / 亲临现场印章 / 勋章功能闸;配置缺失、异常或非严格 true 时都关闭(关闭即 404)。 */
@Component
public class ClubMeetupCheckinFeatureGate {
    static final String CONFIG_KEY = "feature.flag.clubMeetupCheckin";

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
            throw new ServiceException("到场签到功能暂未开放", HttpStatus.NOT_FOUND);
        }
    }
}
