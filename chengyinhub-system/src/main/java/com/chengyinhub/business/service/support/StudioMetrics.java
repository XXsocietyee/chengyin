package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioMetricsSnapshotMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

/** TEST publisher reports. Caller must authorize the subject before reading any sealed week. */
public final class StudioMetrics {
    private static final int MINIMUM = 5;
    private static final ObjectMapper JSON = new ObjectMapper();

    public enum Band { NONE, PENDING, FIVE, TEN, TWENTY_FIVE, HUNDRED }
    public enum Share { NONE, PENDING, ZERO, LOW, MEDIUM, HIGH }
    public enum Stars { NONE, PENDING, UNDER_THREE, THREE_TO_FOUR, FOUR_PLUS }

    private StudioMetrics() {}

    static Band band(long people) {
        if (people == 0) return Band.NONE;
        if (people < MINIMUM) return Band.PENDING;
        if (people < 10) return Band.FIVE;
        if (people < 25) return Band.TEN;
        return people < 100 ? Band.TWENTY_FIVE : Band.HUNDRED;
    }

    // Only independent people/rooms. Never report two subtractable counts or an exact fraction.
    static Share share(long yes, long total) {
        if (total == 0) return Share.NONE;
        if (total < MINIMUM) return Share.PENDING;
        if (yes == 0) return Share.ZERO;
        if (yes < MINIMUM || total - yes < MINIMUM) return Share.PENDING;
        double fraction = (double) yes / total;
        return fraction < 0.4 ? Share.LOW : fraction < 0.7 ? Share.MEDIUM : Share.HIGH;
    }

    static Stars stars(long reviewers, Double average) {
        if (reviewers == 0) return Stars.NONE;
        if (reviewers < MINIMUM || average == null) return Stars.PENDING;
        return average < 3 ? Stars.UNDER_THREE : average < 4 ? Stars.THREE_TO_FOUR : Stars.FOUR_PLUS;
    }

    record Window(LocalDate monday) {
        long start() { return monday.atStartOfDay().toEpochSecond(ZoneOffset.UTC); }
        long end() { return start() + 7L * 86400; }
        String label() { return monday.toString(); }
    }

    // No caller-selected boundaries or cumulative totals. No refresh, TTL or revision key that
    // would let an author reveal a delta by changing a listing or editing a topic.
    static <T> List<T> closedWeeks(StudioMetricsSnapshotMapper snapshots, long owner, String key,
                                   Class<T> type, Function<Window, T> calculate) {
        return closedWeeks(snapshots, owner, key, type, () -> {}, calculate);
    }

    static <T> List<T> closedWeeks(StudioMetricsSnapshotMapper snapshots, long owner, String key,
                                   Class<T> type, Runnable beforeFirstSeal, Function<Window, T> calculate) {
        boolean settled = false;
        LocalDate monday = LocalDate.now(ZoneOffset.UTC).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        List<T> weeks = new ArrayList<>();
        for (int offset = 1; offset <= 4; offset++) {
            LocalDate week = monday.minusWeeks(offset);
            String payload = snapshots.read(owner, key, week);
            try {
                if (payload == null) {
                    if (!settled) {
                        beforeFirstSeal.run();
                        settled = true;
                    }
                    snapshots.seal(owner, key, week, JSON.writeValueAsString(calculate.apply(new Window(week))));
                    payload = snapshots.read(owner, key, week);
                }
                if (payload == null) throw new ServiceException("周报暂不可用", 503);
                weeks.add(JSON.readValue(payload, type));
            } catch (JsonProcessingException invalid) {
                throw new ServiceException("周报暂不可用", 503);
            }
        }
        return List.copyOf(weeks);
    }
}
