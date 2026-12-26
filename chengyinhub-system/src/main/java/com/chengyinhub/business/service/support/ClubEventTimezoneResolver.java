package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.CmsActivityMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.ZoneId;
import java.util.Collection;
import java.util.HashMap;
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

    /** 已发布路线冻结时区的批量读;未装配时路线一律未声明。 */
    private com.chengyinhub.business.mapper.CmsTopicMapper topicMapper;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setTopicMapper(com.chengyinhub.business.mapper.CmsTopicMapper topicMapper) {
        this.topicMapper = topicMapper;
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

    /** 一页活动的时区名,一次查询;没有声明的活动不在结果里。读失败同 {@link #zoneOf}:按都未声明处理。 */
    public Map<Long, String> zoneIdsOf(Collection<Long> activityIds) {
        Map<Long, String> zones = new HashMap<>();
        if (activityIds == null || activityIds.isEmpty()) return zones;
        try {
            for (Map<String, Object> row : activityMapper.selectClubEventZonesByIds(activityIds)) {
                String zone = ClubEventZone.resolveId(text(row.get("eventTimezone")), text(row.get("seriesTimezone")));
                if (zone != null && row.get("activityId") instanceof Number) {
                    zones.put(((Number) row.get("activityId")).longValue(), zone);
                }
            }
            return zones;
        } catch (RuntimeException unreadable) {
            log.warn("活动时区批量读取失败,按未声明处理 count={}: {}", activityIds.size(), unreadable.toString());
            return new HashMap<>();
        }
    }

    /**
     * 一页路线(主题)已发布版本冻结的时区,一次查询:只读每个主题最新修订的公共 manifest
     * ({@link TopicContentGeography#publishedTimezone},不读草稿)。没有声明的主题不在结果里;读失败按都未声明处理。
     */
    public Map<Long, String> routeZoneIdsOf(Collection<Long> topicIds) {
        Map<Long, String> zones = new HashMap<>();
        if (topicIds == null || topicIds.isEmpty() || topicMapper == null) return zones;
        try {
            java.util.List<com.chengyinhub.business.domain.vo.TopicContentRevisionView> rows =
                    topicMapper.selectLatestContentRevisionManifestsByTopicIds(topicIds);
            if (rows == null) return zones;
            for (com.chengyinhub.business.domain.vo.TopicContentRevisionView row : rows) {
                String zone = TopicContentGeography.publishedTimezone(row);
                if (zone != null && row.getTopicId() != null) zones.put(row.getTopicId(), zone);
            }
            return zones;
        } catch (RuntimeException unreadable) {
            log.warn("路线时区批量读取失败,按未声明处理 count={}: {}", topicIds.size(), unreadable.toString());
            return new HashMap<>();
        }
    }

    private static String text(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
