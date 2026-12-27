package com.chengyinhub.business.service.impl;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 群聊扩展（业主 12-19 决定 #47：编辑 / 撤回 / 置顶 / 搜索 / 慢速模式）的总开关：sys_config {@code feature.flag.imGroupExtras}。
 *
 * <p>关闭时八个群聊扩展接口一律回 404 {@code IM_GROUP_EXTRAS_OFF}，发送时不判慢速模式（开着时存下的间隔也不生效）；
 * 开着时撤回 / 编辑过的消息照旧显示为已撤回 / 已编辑，变更流 {@code after_change_id} 与列表里的 {@code dmRequest} 不受影响。
 * 与私信消息请求的 {@link ImMessageRequestFeatureGate} 互不影响。配置缺失、读失败一律按关；取值口径与
 * /api/config/features 的 NpcFeatureFlags.flagOn 一致（"true" 不分大小写或 "1"）。
 */
@Component
public class ImGroupExtrasFeatureGate
{
    static final String CONFIG_KEY = "feature.flag.imGroupExtras";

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
