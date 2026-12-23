package com.chengyinhub.business.support;

/**
 * 报表与浏览数读 biz_event_log / tms_browse_record 时，是否要跳过「本人关掉了使用数据、还没删完」的旧行。
 *
 * <p>由 {@code UsageDataErasureService} 在启动时按 chengyin.analytics.erase-events-on-opt-out.enabled 设定；
 * 映射 XML 用 {@code <if test="@com.chengyinhub.business.support.UsageDataReadGuard@active()">} 加一句
 * {@code not exists (... member_analytics_preference.erase_events_before ...)}（各 XML 各写一份，不跨命名空间引用，
 * 只加载部分 XML 的测试也能建起来）。开关关着时为 false：读的 SQL 与今天完全一样，
 * 也不碰 migration_20261222_usage_data_erase 才加的列。
 */
public final class UsageDataReadGuard {
    private static volatile boolean active;

    private UsageDataReadGuard() {
    }

    public static boolean active() {
        return active;
    }

    /** 只给启动配置与测试用。 */
    public static void configure(boolean eraseEventsOnOptOut) {
        active = eraseEventsOnOptOut;
    }
}
