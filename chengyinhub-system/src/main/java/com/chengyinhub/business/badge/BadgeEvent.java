package com.chengyinhub.business.badge;

import java.time.Instant;

/** 徽章规则 v2 求值用的一条事实:发生时刻 + 数值(sum 用)+ 去重键(distinct_count 用)。不可变。 */
public final class BadgeEvent {
    private final Instant occurredAt;
    private final long value;
    private final String key;

    public BadgeEvent(Instant occurredAt, long value, String key) {
        this.occurredAt = occurredAt;
        this.value = value;
        this.key = key;
    }

    public static BadgeEvent of(Instant occurredAt, String key) {
        return new BadgeEvent(occurredAt, 1L, key);
    }

    public Instant getOccurredAt() { return occurredAt; }
    public long getValue() { return value; }
    public String getKey() { return key; }
}
