package com.chengyinhub.business.service.impl;

import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * be-clubs 活动回复 / 分享落地页 / 照片墙总闸。配置缺失、读失败或非 "true"/"1" 一律关;
 * 与 /api/config/features 下发的 clubRsvp 同口径(NpcFeatureFlags.flagOn)。
 */
@Component
public class ClubRsvpFeatureGate {
    static final String CONFIG_KEY = "feature.flag.clubRsvp";
    /** 来宾(免登录)回复的单独开关;不进 /api/config/features,无此行 = 关。 */
    static final String GUEST_REPLY_KEY = "feature.flag.clubGuestReply";

    @Autowired
    private ISysConfigService configService;

    public boolean isEnabled() {
        return on(CONFIG_KEY);
    }

    /** 只看来宾开关本身;总闸 clubRsvp 由调用方先判。 */
    public boolean guestReplyEnabled() {
        return on(GUEST_REPLY_KEY);
    }

    private boolean on(String key) {
        try {
            String value = configService.selectConfigByKey(key);
            if (value == null) return false;
            String v = value.trim();
            return "true".equalsIgnoreCase(v) || "1".equals(v);
        } catch (Exception ignored) {
            return false;
        }
    }

    public void requireEnabled() {
        if (!isEnabled()) {
            throw new ServiceException("活动回复功能暂未开放", HttpStatus.NOT_FOUND);
        }
    }
}
