package com.chengyinhub.business.service.support.festival;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * r17-L16 §1 城市节日日历 + 节日覆盖层。
 *
 * <ul>
 *   <li>内置日历是 Java 常量;sys_config {@value #CONFIG_KEY} 可选 JSON 覆盖(按 key 合并,{@code enabled:false} 删除)。
 *       配置缺失 / 读失败 / JSON 坏 → 原样用内置;单条不合法 → 只跳过那一条。不新建表(D6)。</li>
 *   <li>时间一律按服务器时钟(可注入 {@link Clock})、{@code Asia/Shanghai} 计算,不信客户端时间。</li>
 *   <li>圣诞退役时刻固定取内置 xmas2026 的 endAt,sys_config 改不动,任何配置都不能提前关闭 carol。</li>
 * </ul>
 */
@Service
public class FestivalCalendarService {
    private static final Logger log = LoggerFactory.getLogger(FestivalCalendarService.class);

    public static final String CONFIG_KEY = "chengyin.festival.calendar";
    public static final String XMAS_KEY = "xmas2026";
    public static final String NONE = "none";
    public static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    /** 节日 key 同时是 ENV_IN festival 的取值,须与 StoryVocabulary 的环境取值同形。 */
    public static final Pattern KEY_PATTERN = Pattern.compile("^[a-z][a-z0-9_]{0,23}$");
    public static final int MAX_FESTIVALS = 64;
    public static final int MAX_LINES_PER_SLOT = 20;
    public static final int MAX_LINE_LENGTH = 200;

    private static final DateTimeFormatter OUT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssXXX");
    private static final ObjectMapper JSON = new ObjectMapper();

    public static final List<Festival> BUILT_IN = Collections.unmodifiableList(Arrays.asList(
            builtIn(XMAS_KEY, "圣诞", "2026-12-01T00:00:00+08:00", "2027-01-04T00:00:00+08:00"),
            builtIn("yuanxiao2027", "元宵", "2027-02-17T00:00:00+08:00", "2027-02-22T00:00:00+08:00"),
            builtIn("qixi2027", "七夕", "2027-08-06T00:00:00+08:00", "2027-08-09T00:00:00+08:00"),
            builtIn("zhongyuan2027", "中元", "2027-08-14T00:00:00+08:00", "2027-08-17T00:00:00+08:00"),
            builtIn("zhongqiu2027", "中秋", "2027-09-12T00:00:00+08:00", "2027-09-16T00:00:00+08:00")));
    /** 圣诞退役时刻 = 内置 xmas2026 的 endAt(2027-01-04T00:00+08:00)。 */
    public static final Instant XMAS_ENDS_AT = BUILT_IN.get(0).getEndAt();

    private final ISysConfigService configService;
    private final Clock clock;
    /** 上一次解析的 (原文, 结果),同一份配置不重复解析;一个不可变对象,读写无撕裂。 */
    private volatile Parsed cached;

    @Autowired
    public FestivalCalendarService(ISysConfigService configService) {
        this(configService, Clock.systemUTC());
    }

    public FestivalCalendarService(ISysConfigService configService, Clock clock) {
        this.configService = configService;
        this.clock = clock == null ? Clock.systemUTC() : clock;
    }

    public Instant now() {
        return clock.instant();
    }

    // ==================== 日历 ====================

    /** 生效日历(内置 + 覆盖),按 startAt 升序。 */
    public List<Festival> calendar() {
        String raw = null;
        try {
            raw = configService == null ? null : configService.selectConfigByKey(CONFIG_KEY);
        } catch (RuntimeException configDown) {
            log.warn("festival calendar config read failed, using built-in: {}", configDown.toString());
            return BUILT_IN;
        }
        if (raw == null || raw.trim().isEmpty()) return BUILT_IN;
        Parsed hit = cached;
        if (hit != null && raw.equals(hit.raw)) return hit.calendar;
        List<Festival> parsed = merge(BUILT_IN, raw);
        cached = new Parsed(raw, parsed);
        return parsed;
    }

    /** 覆盖 JSON:数组,或 {@code {"festivals":[...]}};坏 JSON 整体回落内置。 */
    static List<Festival> merge(List<Festival> base, String raw) {
        JsonNode root;
        try {
            root = JSON.readTree(raw);
        } catch (Exception bad) {
            log.warn("festival calendar override is not valid JSON, using built-in");
            return base;
        }
        JsonNode rows = root != null && root.isObject() ? root.get("festivals") : root;
        if (rows == null || !rows.isArray()) {
            log.warn("festival calendar override must be an array, using built-in");
            return base;
        }
        Map<String, Festival> byKey = new LinkedHashMap<String, Festival>();
        for (Festival f : base) byKey.put(f.getKey(), f);
        for (JsonNode row : rows) {
            if (!row.isObject()) continue;
            String key = row.path("key").asText("");
            if (!KEY_PATTERN.matcher(key).matches()) {
                log.warn("festival override entry skipped: bad key");
                continue;
            }
            if (row.has("enabled") && !row.path("enabled").asBoolean(true)) {
                byKey.remove(key);
                continue;
            }
            Festival parsed = parseEntry(key, row);
            if (parsed == null) {
                log.warn("festival override entry skipped: {}", key);
                continue;
            }
            byKey.put(key, parsed);
            if (byKey.size() > MAX_FESTIVALS) break;
        }
        List<Festival> out = new ArrayList<Festival>(byKey.values());
        out.sort(Comparator.comparing(Festival::getStartAt));
        return Collections.unmodifiableList(out);
    }

    private static Festival parseEntry(String key, JsonNode row) {
        String name = row.path("name").asText("").trim();
        if (name.isEmpty() || name.length() > 20) return null;
        Instant start;
        Instant end;
        try {
            start = OffsetDateTime.parse(row.path("startAt").asText("")).toInstant();
            end = OffsetDateTime.parse(row.path("endAt").asText("")).toInstant();
        } catch (RuntimeException badTime) {
            return null;
        }
        if (!start.isBefore(end)) return null;
        List<String> cities = new ArrayList<String>();
        JsonNode cityRows = row.get("cities");
        if (cityRows != null && !cityRows.isNull()) {
            if (!cityRows.isArray()) return null;
            for (JsonNode c : cityRows) {
                String city = c.asText("").trim();
                if (!c.isTextual() || city.isEmpty()) return null;
                cities.add(city);
            }
        }
        List<Long> topicIds = new ArrayList<Long>();
        JsonNode topicRows = row.get("topicIds");
        if (topicRows != null && !topicRows.isNull()) {
            if (!topicRows.isArray()) return null;
            for (JsonNode t : topicRows) {
                if (!t.canConvertToLong() || t.asLong() <= 0) return null;
                topicIds.add(t.asLong());
            }
        }
        Map<String, List<String>> lines = new LinkedHashMap<String, List<String>>();
        JsonNode lineRows = row.get("lines");
        if (lineRows != null && lineRows.isObject()) {
            for (String slot : Festival.LINE_SLOTS) {
                List<String> slotLines = new ArrayList<String>();
                for (JsonNode line : lineRows.path(slot)) {
                    String text = line.asText("").trim();
                    if (!line.isTextual() || text.isEmpty() || text.length() > MAX_LINE_LENGTH) continue;
                    if (slotLines.size() < MAX_LINES_PER_SLOT) slotLines.add(text);
                }
                lines.put(slot, slotLines);
            }
        }
        String badgeSet = row.hasNonNull("badgeSet") ? row.get("badgeSet").asText() : "festival:" + key;
        return new Festival(key, name, start, end, cities, topicIds, lines, badgeSet);
    }

    private static Festival builtIn(String key, String name, String start, String end) {
        return new Festival(key, name, OffsetDateTime.parse(start).toInstant(), OffsetDateTime.parse(end).toInstant(),
                Collections.singletonList(Festival.ALL_CITIES), Collections.<Long>emptyList(), null, "festival:" + key);
    }

    // ==================== 匹配 ====================

    /** 城市层面覆盖:{@code *} = 全部;否则规范化后(去「市」)相等,或主题地点以该城市名开头。 */
    static boolean coversCity(Festival f, String city, boolean strict) {
        if (f.getCities().contains(Festival.ALL_CITIES)) return true;
        String c = normalizeCity(city);
        if (c.isEmpty()) return !strict;
        for (String listed : f.getCities()) {
            String l = normalizeCity(listed);
            if (!l.isEmpty() && (c.equals(l) || c.startsWith(l))) return true;
        }
        return false;
    }

    static boolean coversTopic(Festival f, Long topicId) {
        return f.getTopicIds().isEmpty() || (topicId != null && f.getTopicIds().contains(topicId));
    }

    static String normalizeCity(String city) {
        String c = city == null ? "" : city.trim();
        if (c.endsWith("市") && c.length() > 1) c = c.substring(0, c.length() - 1);
        return c;
    }

    /** 主题城市:与天气环境键同源(addressName),缺省再取发现页派生的 cityName。 */
    public static String topicCity(CmsTopic topic) {
        if (topic == null) return null;
        String address = topic.getAddressName();
        if (address != null && !address.trim().isEmpty()) return address.trim();
        String cityName = topic.getCityName();
        return cityName == null || cityName.trim().isEmpty() ? null : cityName.trim();
    }

    /** 某时刻覆盖该路线(城市 + topicId)的生效节日;没有返回 null。城市未知时只有全城市节日生效。 */
    public Festival activeFor(String city, Long topicId, Instant now) {
        for (Festival f : calendar()) {
            if (f.isActiveAt(now) && coversCity(f, city, true) && coversTopic(f, topicId)) return f;
        }
        return null;
    }

    /** 环境键 festival 的取值:覆盖本主题的生效节日 key,否则 {@value #NONE}。 */
    public String festivalEnvValue(CmsTopic topic, Instant now) {
        Festival f = activeFor(topicCity(topic), topic == null ? null : topic.getId(), now);
        return f == null ? NONE : f.getKey();
    }

    public boolean xmasRetired(Instant now) {
        return now != null && !now.isBefore(XMAS_ENDS_AT);
    }

    public boolean xmasRetired() {
        return xmasRetired(now());
    }

    // ==================== 视图(/api/festival) ====================

    /** GET /api/festival/calendar?city= 的 data。city 为空 = 不按城市过滤。 */
    public Map<String, Object> calendarView(String city) {
        Instant now = now();
        Festival active = null;
        List<Map<String, Object>> upcoming = new ArrayList<Map<String, Object>>();
        for (Festival f : calendar()) {
            if (!coversCity(f, city, false)) continue;
            if (active == null && f.isActiveAt(now)) active = f;
            else if (f.getStartAt().isAfter(now)) upcoming.add(brief(f));
        }
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("now", format(now));
        out.put("active", active == null ? null : activeView(active, now));
        out.put("upcoming", upcoming);
        out.put("xmasRetired", xmasRetired(now));
        out.put("xmasEndsAt", format(XMAS_ENDS_AT));
        return out;
    }

    /**
     * GET /api/festival/overlay?topicId=&city= 的 data。给了 topicId 时城市取路线所在城市(topic 为 null =
     * 不是可公开的路线 → active=null);没给 topicId 才用 city 参数。
     */
    public Map<String, Object> overlayView(Long topicId, CmsTopic topic, String city) {
        Instant now = now();
        Festival active = null;
        if (topicId == null) {
            active = activeFor(city, null, now);
        } else if (topic != null) {
            String topicCity = topicCity(topic);
            active = activeFor(topicCity != null ? topicCity : city, topicId, now);
        }
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("active", active == null ? null : activeView(active, now));
        Map<String, List<String>> lines = active == null ? emptyLines() : active.getLines();
        out.put("lines", lines);
        return out;
    }

    private static Map<String, List<String>> emptyLines() {
        Map<String, List<String>> out = new LinkedHashMap<String, List<String>>();
        for (String slot : Festival.LINE_SLOTS) out.put(slot, Collections.<String>emptyList());
        return out;
    }

    private static Map<String, Object> brief(Festival f) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("key", f.getKey());
        out.put("name", f.getName());
        out.put("startAt", format(f.getStartAt()));
        out.put("endAt", format(f.getEndAt()));
        return out;
    }

    private static Map<String, Object> activeView(Festival f, Instant now) {
        Map<String, Object> out = brief(f);
        out.put("endsInSec", Math.max(0L, Duration.between(now, f.getEndAt()).getSeconds()));
        return out;
    }

    public static String format(Instant instant) {
        return instant == null ? null : OUT.format(instant.atZone(ZONE).toOffsetDateTime());
    }

    private static final class Parsed {
        private final String raw;
        private final List<Festival> calendar;
        private Parsed(String raw, List<Festival> calendar) { this.raw = raw; this.calendar = calendar; }
    }
}
