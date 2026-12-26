package com.chengyinhub.business.service.impl;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 私信消息请求闸（业主 12-19 决定 #46）的总开关：sys_config {@code feature.flag.imMessageRequests}。
 *
 * <p>关闭时单聊收发与 master 完全一致：不判消息请求、不写请求行、不判未成年只收同俱乐部。
 * 现网小程序没有接受/拒绝界面，所以默认关；配置缺失、读失败一律按关。取值口径与
 * /api/config/features 的 NpcFeatureFlags.flagOn 一致（"true" 不分大小写或 "1"），
 * 两端看到的开关状态不会漂移。群聊编辑/撤回/置顶/搜索/慢速模式不受此开关影响，
 * 它们由 {@link ImGroupExtrasFeatureGate}（{@code feature.flag.imGroupExtras}）单独控制。
 */
@Component
public class ImMessageRequestFeatureGate
{
    static final String CONFIG_KEY = "feature.flag.imMessageRequests";

    @Autowired
    private ISysConfigService configService;

    public boolean isEnabled()
    {
        try
        {
            String value = configService.selectConfigByKey(CONFIG_KEY);
            return "true".equalsIgnoreCase(value) || "1".equals(value);
        }
        catch (Exception ignored)
        {
            return false;
        }
    }
}
