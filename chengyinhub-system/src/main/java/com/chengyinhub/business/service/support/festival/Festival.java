package com.chengyinhub.business.service.support.festival;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 一条节日覆盖层(不可变)。窗口 {@code [startAt, endAt)};cities 含 {@code *} = 全部城市;
 * topicIds 为空 = 覆盖城市内全部路线。lines 只是节日旁白条,不进路线正文(D5)。
 */
public final class Festival {
    public static final String ALL_CITIES = "*";
    public static final List<String> LINE_SLOTS = Collections.unmodifiableList(
            java.util.Arrays.asList("enter", "checkin_success", "finish"));

    private final String key;
    private final String name;
    private final Instant startAt;
    private final Instant endAt;
    private final List<String> cities;
    private final List<Long> topicIds;
    private final Map<String, List<String>> lines;
    private final String badgeSet;

    public Festival(String key, String name, Instant startAt, Instant endAt, List<String> cities,
                    List<Long> topicIds, Map<String, List<String>> lines, String badgeSet) {
        this.key = key;
        this.name = name;
        this.startAt = startAt;
        this.endAt = endAt;
        this.cities = cities == null || cities.isEmpty()
                ? Collections.singletonList(ALL_CITIES) : Collections.unmodifiableList(new ArrayList<String>(cities));
        this.topicIds = topicIds == null ? Collections.<Long>emptyList()
                : Collections.unmodifiableList(new ArrayList<Long>(topicIds));
        Map<String, List<String>> normalized = new LinkedHashMap<String, List<String>>();
        for (String slot : LINE_SLOTS) {
            List<String> given = lines == null ? null : lines.get(slot);
            normalized.put(slot, given == null ? Collections.<String>emptyList()
                    : Collections.unmodifiableList(new ArrayList<String>(given)));
        }
        this.lines = Collections.unmodifiableMap(normalized);
        this.badgeSet = badgeSet;
    }

    public String getKey() { return key; }
    public String getName() { return name; }
    public Instant getStartAt() { return startAt; }
    public Instant getEndAt() { return endAt; }
    public List<String> getCities() { return cities; }
    public List<Long> getTopicIds() { return topicIds; }
    public Map<String, List<String>> getLines() { return lines; }
    public String getBadgeSet() { return badgeSet; }

    /** now 落在 {@code [startAt, endAt)} 内。 */
    public boolean isActiveAt(Instant now) {
        return now != null && !now.isBefore(startAt) && now.isBefore(endAt);
    }
}
