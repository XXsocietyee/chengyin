package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.CmsActivityMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.ZoneId;
import java.util.Map;

/**
 * 按活动 id 回答「这场活动的时区」:读 cms_activity.timezone 与所属系列的 club_event_series.timezone,
 * 交给 {@link ClubEventZone#resolve(String, String)}(活动列,否则系列,否则 null)。
 * 读失败(如迁移还没落、列不存在)按「没有时区」处理并记日志,调用方照旧按中国时间 / UTC 工作。
 */
@Component
public class ClubEventTimezoneResolver {
    private static final Logger log = LoggerFactory.getLogger(ClubEventTimezoneResolver.class);

    private final CmsActivityMapper activityMapper;

    public ClubEventTimezoneResolver(CmsActivityMapper activityMapper) {
        this.activityMapper = activityMapper;
    }

    public ZoneId zoneOf(Long activityId) {
        if (activityId == null || activityId <= 0) return null;
        try {
            Map<String, Object> row = activityMapper.selectClubEventZones(activityId);
            if (row == null) return null;
            return ClubEventZone.resolve(text(row.get("eventTimezone")), text(row.get("seriesTimezone")));
        } catch (RuntimeException unreadable) {
            log.warn("活动时区读取失败,按未声明处理 activityId={}: {}", activityId, unreadable.toString());
            return null;
        }
    }

    public String zoneIdOf(Long activityId) {
        ZoneId zone = zoneOf(activityId);
        return zone == null ? null : zone.getId();
    }

    private static String text(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
