package com.chengyinhub.business.collectible;

import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 扫码收藏品总开关 sys_config['feature.flag.collectibles'],默认关闭。
 * 配置缺失、读取异常或不是 true/1 时一律关闭:关闭态下 /api/collectible/* 与 /api/merchant/collectible/*
 * 返回 404 + COLLECTIBLE_DISABLED,不读写收藏品表;媒体审核回调也不碰收藏品表。
 * 与 /api/config/features 下发的 {@code collectibles} 同一个键。
 */
@Component
public class CollectibleFeatureGate {
    public static final String FLAG_KEY = "feature.flag.collectibles";

    @Autowired private ISysConfigService configService;

    public boolean enabled() {
        try {
            String value = configService.selectConfigByKey(FLAG_KEY);
            return value != null && ("true".equalsIgnoreCase(value.trim()) || "1".equals(value.trim()));
        } catch (RuntimeException e) {
            return false;
        }
    }

    public void require() {
        if (!enabled()) throw new CollectibleException(404, CollectibleException.DISABLED, "收藏品功能暂未开放");
    }
}
