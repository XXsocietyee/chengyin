package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.support.ClubEventZone;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.ZoneId;

/**
 * 俱乐部活动时区写入的总闸 {@code feature.flag.clubEventTimezone}(无此行 / 读失败 / 非 "true"/"1" = 关),
 * 与 /api/config/features 下发的 clubEventTimezone 同口径。App 只在开时发送 timezone。
 *
 * <ul>
 *   <li>系列(create / update-future)带 timezone 而闸关:拒绝 TIMEZONE_NOT_AVAILABLE —— 绝不能悄悄按中国时间读,
 *       否则场次会差出好几个小时。</li>
 *   <li>单场活动(系列之外)带 timezone 而闸关:忽略(不校验、不保存),它的 startDate 本来就是中国时间。</li>
 *   <li>路线(place-country 的 placeTimezone):闸关带值同样拒绝;闸开时,中国以外的路线没有时区不能发布。</li>
 *   <li>读侧(日历 sessions 的 startAt/endAt/timezone、回复、签到)不受此闸影响。</li>
 * </ul>
 */
@Component
public class ClubEventTimezoneFeatureGate {
    static final String CONFIG_KEY = "feature.flag.clubEventTimezone";

    @Autowired
    private ISysConfigService configService;

    public boolean isEnabled() {
        try {
            String value = configService == null ? null : configService.selectConfigByKey(CONFIG_KEY);
            if (value == null) return false;
            String v = value.trim();
            return "true".equalsIgnoreCase(v) || "1".equals(v);
        } catch (RuntimeException unreadable) {
            return false;
        }
    }

    /** 系列请求里的 timezone:没传 → null;闸关 → TIMEZONE_NOT_AVAILABLE;闸开 → 校验(TIMEZONE_INVALID)。 */
    public ZoneId seriesZone(String raw) {
        if (raw == null || raw.isBlank()) return null;
        if (!isEnabled()) throw ClubEventZone.notAvailable();
        return ClubEventZone.requested(raw);
    }

    /** 单场活动的 timezone:闸关时整字段忽略(返回 null,不校验);闸开时校验。 */
    public ZoneId singleEventZone(Object raw) {
        if (raw == null || (raw instanceof String && ((String) raw).isBlank())) return null;
        if (!isEnabled()) return null;
        return ClubEventZone.requested(raw);
    }

    /** 不经 Spring 装配时(单测/手工构造)闸视为关。 */
    public static boolean enabled(ClubEventTimezoneFeatureGate gate) {
        return gate != null && gate.isEnabled();
    }

    public static ZoneId singleEventZone(ClubEventTimezoneFeatureGate gate, Object raw) {
        return gate == null ? null : gate.singleEventZone(raw);
    }

    public static ZoneId seriesZone(ClubEventTimezoneFeatureGate gate, String raw) {
        if (raw == null || raw.isBlank()) return null;
        if (gate == null) throw ClubEventZone.notAvailable();
        return gate.seriesZone(raw);
    }
}
