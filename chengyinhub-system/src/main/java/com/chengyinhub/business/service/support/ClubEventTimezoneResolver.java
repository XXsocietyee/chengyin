package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.domain.vo.TopicContentRevisionView;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.ZoneId;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * 按活动 id 回答「这场活动的时区」:读 cms_activity.timezone 与所属系列的 club_event_series.timezone,
 * 交给 {@link ClubEventZone#resolve(String, String)}(活动列,否则系列,否则 null)。
 * 读失败(如迁移还没落、列不存在)按「没有时区」处理并记日志,调用方照旧按中国时间 / UTC 工作。
 *
 * <p>也按主题 id 回答「已发布路线冻结的时区」({@link #routeZoneIdOf} / {@link #routeZoneIdsOf}):
 * 只取最新发布修订的 public manifest({@link TopicContentGeography#publishedTimezone}),不读草稿。
 */
@Component
public class ClubEventTimezoneResolver {
    private static final Logger log = LoggerFactory.getLogger(ClubEventTimezoneResolver.class);

    private final CmsActivityMapper activityMapper;

    private final CmsTopicMapper topicMapper;

    public ClubEventTimezoneResolver(CmsActivityMapper activityMapper) {
        this(activityMapper, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ClubEventTimezoneResolver(CmsActivityMapper activityMapper, CmsTopicMapper topicMapper) {
        this.activityMapper = activityMapper;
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

    /** 已发布路线冻结的时区名;没有修订、没有冻结时区或读失败 = null(不读草稿,不猜)。 */
    public String routeZoneIdOf(Long topicId) {
        if (topicId == null || topicId <= 0 || topicMapper == null) return null;
        try {
            return TopicContentGeography.publishedTimezone(topicMapper.selectLatestContentRevisionHeader(topicId));
        } catch (RuntimeException unreadable) {
            log.warn("路线时区读取失败,按未声明处理 topicId={}: {}", topicId, unreadable.toString());
            return null;
        }
    }

    /** 一页主题的已发布路线冻结时区,一次查询;没有声明的主题不在结果里。读失败按都未声明处理。 */
    public Map<Long, String> routeZoneIdsOf(Collection<Long> topicIds) {
        Map<Long, String> zones = new HashMap<>();
        if (topicIds == null || topicMapper == null) return zones;
        Set<Long> ids = new LinkedHashSet<>();
        for (Long id : topicIds) if (id != null && id > 0) ids.add(id);
        if (ids.isEmpty()) return zones;
        try {
            java.util.List<TopicContentRevisionView> rows = topicMapper.selectLatestContentRevisionManifestsByTopicIds(ids);
            if (rows == null) return zones;
            for (TopicContentRevisionView row : rows) {
                String zone = TopicContentGeography.publishedTimezone(row);
                if (zone != null && row.getTopicId() != null) zones.put(row.getTopicId(), zone);
            }
            return zones;
        } catch (RuntimeException unreadable) {
            log.warn("路线时区批量读取失败,按未声明处理 count={}: {}", ids.size(), unreadable.toString());
            return new HashMap<>();
        }
    }

    /** 几个来源给出的时区:全部已声明且是同一个才算;没有来源、有一个未声明或互相矛盾 = null(不挑一个猜)。 */
    public static String agreed(Collection<String> zones) {
        if (zones == null || zones.isEmpty()) return null;
        Set<String> distinct = new LinkedHashSet<>();
        for (String zone : zones) {
            if (zone == null) return null;
            distinct.add(zone);
        }
        return distinct.size() == 1 ? distinct.iterator().next() : null;
    }

    private static String text(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
