package com.chengyinhub.business.service.support;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.ZoneId;

/**
 * r17 L23 / c7-P2-14:约 500 处 SQL 用 now()/curdate() 和 Java 按上海时区算出的时刻比较。
 * JDBC URL 只给了 serverTimezone,没有强制会话时区;若数据库会话是 UTC,SQL 闸门与 Java 闸门差 8 小时。
 * 这里只读检查:启动后比较数据库会话 now() 与 JVM 时区的偏移,不一致就 ERROR 告警(不改连接、不改数据)。
 * 是否在 URL 加 forceConnectionTimeZoneToSession 需先核实线上库现有 now() 写入口径,见 r17 L23 交付文档。
 */
@Component
public class DatabaseSessionTimeZoneCheck {
    private static final Logger log = LoggerFactory.getLogger(DatabaseSessionTimeZoneCheck.class);
    static final String OFFSET_SQL = "select timestampdiff(minute, utc_timestamp(), now())";

    private final JdbcTemplate jdbc;

    public DatabaseSessionTimeZoneCheck(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onReady() {
        try {
            check(ZoneId.systemDefault(), Instant.now());
        } catch (RuntimeException failure) {
            log.warn("database session time zone check skipped failureType={}", failure.getClass().getSimpleName());
        }
    }

    /** @return true 表示数据库会话与 JVM 偏移一致。 */
    boolean check(ZoneId jvmZone, Instant now) {
        Integer dbMinutes = jdbc.queryForObject(OFFSET_SQL, Integer.class);
        int jvmMinutes = jvmZone.getRules().getOffset(now).getTotalSeconds() / 60;
        if (dbMinutes == null || dbMinutes != jvmMinutes) {
            log.error("数据库会话时区偏移 {} 分钟与 JVM {} ({} 分钟)不一致:SQL now()/curdate() 闸门会与 Java 时刻错位",
                    dbMinutes, jvmZone, jvmMinutes);
            return false;
        }
        return true;
    }
}
