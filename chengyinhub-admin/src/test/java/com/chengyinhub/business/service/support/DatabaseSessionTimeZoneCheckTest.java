package com.chengyinhub.business.service.support;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Instant;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** r17 L23 / c7-P2-14:数据库会话时区与 JVM 不一致时必须报出来。 */
class DatabaseSessionTimeZoneCheckTest {
    @Test
    void flagsUtcSessionAgainstShanghaiJvm() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        DatabaseSessionTimeZoneCheck check = new DatabaseSessionTimeZoneCheck(jdbc);
        ZoneId shanghai = ZoneId.of("Asia/Shanghai");
        Instant now = Instant.parse("2026-12-22T08:00:00Z");

        when(jdbc.queryForObject(DatabaseSessionTimeZoneCheck.OFFSET_SQL, Integer.class)).thenReturn(480);
        assertTrue(check.check(shanghai, now));

        when(jdbc.queryForObject(DatabaseSessionTimeZoneCheck.OFFSET_SQL, Integer.class)).thenReturn(0);
        assertFalse(check.check(shanghai, now));
    }
}
