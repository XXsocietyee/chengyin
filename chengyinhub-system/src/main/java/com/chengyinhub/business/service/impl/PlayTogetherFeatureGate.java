package com.chengyinhub.business.service.impl;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 「一起玩」总开关 sys_config feature.flag.playTogether。默认关;缺行、读失败或不是 true/1 都算关
 * (与 ApiConfigController / NpcFeatureFlags.flagOn 同一判据)。并行 PR feature/play-crew-1222 共用此键。
 */
@Component
public class PlayTogetherFeatureGate
{
    public static final String CONFIG_KEY = "feature.flag.playTogether";

    @Autowired
    private ISysConfigService configService;

    public PlayTogetherFeatureGate()
    {
    }

    PlayTogetherFeatureGate(ISysConfigService configService)
    {
        this.configService = configService;
    }

    public boolean isEnabled()
    {
        try
        {
            String value = configService.selectConfigByKey(CONFIG_KEY);
            return value != null && ("true".equalsIgnoreCase(value.trim()) || "1".equals(value.trim()));
        }
        catch (Exception ignored)
        {
            return false;
        }
    }
}
