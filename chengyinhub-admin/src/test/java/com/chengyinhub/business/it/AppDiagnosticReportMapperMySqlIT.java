package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.AppDiagnosticReport;
import com.chengyinhub.business.mapper.AppDiagnosticReportMapper;
import com.chengyinhub.business.service.support.MetricKitEnvelopeParser;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * be-platform L09:真迁移 + 真 mapper。payload_sha256 唯一键幂等、UTC 墙钟原样落库、
 * MEDIUMTEXT 能装下 256KB payload、留存删除按 create_time 分批,迁移重复执行幂等且开关默认关。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AppDiagnosticReportMapperMySqlIT {
    private JdbcTemplate db;
    private AppDiagnosticReportMapper mapper;

    @BeforeAll
    void schema() throws Exception {
        String host = System.getenv("CHENGYIN_MYBATIS_IT_HOST");
        assertNotNull(host, "必须由已批准测试环境显式配置 MySQL host");
        assertTrue("127.0.0.1".equals(host) || "localhost".equals(host), "只允许隔离的回环测试实例");
        DriverManagerDataSource source = new DriverManagerDataSource(MybatisItDatabase.url("app_diagnostics"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
        Path root = Files.exists(Paths.get("sql/base_schema_20260818.sql")) ? Paths.get("") : Paths.get("..");
        String base = Files.readString(root.resolve("sql/base_schema_20260818.sql"));
        int from = base.indexOf("CREATE TABLE `sys_config` (");
        int close = base.indexOf("\n) ENGINE", from);
        db.execute(base.substring(from, base.indexOf(';', close)));
        try (Connection connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_20261219_platform_diagnostics.sql");
        }
        // 重复执行:建表 IF NOT EXISTS、配置行 NOT EXISTS,不得报错或重复。
        db.execute("INSERT INTO app_diagnostic_report(payload_sha256, platform, payload_bytes, payload_json,"
                + " received_at_utc, create_time) VALUES(REPEAT('0', 64), 'ios', 2, '{}', UTC_TIMESTAMP(3), NOW())");
        String again = Files.readString(Paths.get("sql/migration_20261219_platform_diagnostics.sql"))
                .lines().filter(l -> !l.trim().startsWith("--")).reduce("", (x, y) -> x + y + "\n");
        for (String sql : ItSchema.splitStatements(again)) {
            db.execute(sql);
        }
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM app_diagnostic_report", Integer.class).intValue(),
                "重复执行迁移不得清表");
        db.update("DELETE FROM app_diagnostic_report");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/AppDiagnosticReportMapper.xml"));
        mapper = new SqlSessionTemplate(factory.getObject()).getMapper(AppDiagnosticReportMapper.class);
    }

    private static String body(String blob) {
        return "{\"platform\":\"ios\",\"appVersion\":\"1.4.0\",\"region\":\"CN\",\"payloads\":[{"
                + "\"timeStampBegin\":\"2026-12-17 00:00:00\",\"crashDiagnostics\":[{\"blob\":\"" + blob + "\"}]}]}";
    }

    @Test
    void insertIsIdempotentAndStoresUtcWallClockAndLargePayloads() {
        AppDiagnosticReport row = MetricKitEnvelopeParser.parse(body("x".repeat(200_000)),
                Instant.parse("2026-12-18T04:00:00.123Z")).get(0);
        assertEquals(1, mapper.insertIgnore(row));
        assertEquals(0, mapper.insertIgnore(row), "同一 payload 第二次 INSERT IGNORE 返回 0");
        Map<String, Object> stored = db.queryForMap("SELECT platform, region, crash_count, payload_bytes,"
                + " CHAR_LENGTH(payload_json) AS chars, DATE_FORMAT(time_begin_utc, '%Y-%m-%d %H:%i:%s') AS begin_utc,"
                + " DATE_FORMAT(received_at_utc, '%Y-%m-%d %H:%i:%s.%f') AS received_utc, create_time"
                + " FROM app_diagnostic_report WHERE payload_sha256 = ?", row.getPayloadSha256());
        assertEquals("ios", stored.get("platform"));
        assertEquals("CN", stored.get("region"));
        assertEquals(1, ((Number) stored.get("crash_count")).intValue());
        assertEquals(row.getPayloadBytes().longValue(), ((Number) stored.get("chars")).longValue());
        assertEquals("2026-12-17 00:00:00", stored.get("begin_utc"));
        assertEquals("2026-12-18 04:00:00.123000", stored.get("received_utc"));
        assertNotNull(stored.get("create_time"));
    }

    @Test
    void retentionDeletesOnlyOldRowsInBatches() {
        db.update("DELETE FROM app_diagnostic_report");
        for (int i = 0; i < 5; i++) {
            db.update("INSERT INTO app_diagnostic_report(payload_sha256, platform, payload_bytes, payload_json,"
                    + " received_at_utc, create_time) VALUES(?, 'ios', 2, '{}', UTC_TIMESTAMP(3), NOW() - INTERVAL 100 DAY)",
                    String.format("%064d", i + 1));
        }
        db.update("INSERT INTO app_diagnostic_report(payload_sha256, platform, payload_bytes, payload_json,"
                + " received_at_utc, create_time) VALUES(REPEAT('f', 64), 'ios', 2, '{}', UTC_TIMESTAMP(3), NOW())");
        Date cutoff = new Date(System.currentTimeMillis() - 90L * 24 * 60 * 60 * 1000);
        assertEquals(2, mapper.deleteReportsBefore(cutoff, 2));
        assertEquals(2, mapper.deleteReportsBefore(cutoff, 2));
        assertEquals(1, mapper.deleteReportsBefore(cutoff, 2));
        assertEquals(0, mapper.deleteReportsBefore(cutoff, 2));
        assertEquals(List.of("f".repeat(64)), db.queryForList("SELECT payload_sha256 FROM app_diagnostic_report",
                String.class));
        assertEquals(List.of("false"), db.queryForList("SELECT config_value FROM sys_config"
                + " WHERE config_key = 'feature.flag.appDiagnostics'", String.class));
    }
}
