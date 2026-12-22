package com.chengyinhub.business.service.album;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.stereotype.Component;

/** 活动相册总开关 sys_config['feature.flag.meetupAlbum'];默认关,只认 true / 1,读失败按关。 */
@Component
public class MeetupAlbumFeatureGate {
    public static final String KEY = "feature.flag.meetupAlbum";

    private final ISysConfigService configService;

    public MeetupAlbumFeatureGate(ISysConfigService configService) {
        this.configService = configService;
    }

    public boolean on() {
        try {
            String value = configService.selectConfigByKey(KEY);
            // 与 NpcFeatureFlags.flagOn(/api/config/features 下发值)逐字同口径,防「入口显示但端点 404」
            return "true".equalsIgnoreCase(value) || "1".equals(value);
        } catch (RuntimeException e) {
            return false;
        }
    }
}
