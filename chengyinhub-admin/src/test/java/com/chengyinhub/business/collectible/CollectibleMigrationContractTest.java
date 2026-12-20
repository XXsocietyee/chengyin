package com.chengyinhub.business.collectible;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 迁移文本契约(真库行为由迁移 runner 的 assert 与 VPS 预检覆盖):只新增、可重复执行、开关默认关、
 * 每人每件一条 + 编号不重复的唯一键、时间列 UTC、坐标带 coord_system,注释与字面量里没有半角分号。
 */
class CollectibleMigrationContractTest {

    @Test
    void migrationIsAdditiveIdempotentAndDefaultsOff() throws Exception {
        String raw = new String(Files.readAllBytes(Paths.get("sql", "migration_20261219_collectible.sql")), StandardCharsets.UTF_8);
        String sql = raw.toLowerCase(Locale.ROOT);
        assertTrue(sql.contains("create table if not exists merchant_collectible_item"));
        assertTrue(sql.contains("create table if not exists merchant_collectible_find"));
        assertFalse(sql.contains("alter table"), "不改既有表");
        assertFalse(sql.contains("drop table if exists merchant") || sql.matches("(?s).*\\n\\s*drop table.*"), "不删表(回滚语句只在注释里)");
        assertTrue(sql.contains("unique key uk_collectible_find_member (member_id, item_id)"), "每人每件一条");
        assertTrue(sql.contains("unique key uk_collectible_find_no (item_id, collector_no)"), "收藏编号不重复");
        assertTrue(sql.contains("unique key uk_collectible_item_request (merchant_id, request_id)"), "创建幂等");
        assertTrue(sql.contains("'feature.flag.collectibles', 'false'"), "开关默认关");
        assertTrue(sql.contains("where not exists (select 1 from sys_config where config_key = 'feature.flag.collectibles')"));
        assertTrue(sql.contains("coord_system varchar(8)"), "坐标带坐标系");
        assertTrue(sql.contains("found_at_utc datetime not null") && sql.contains("created_at_utc datetime not null"), "时间列 UTC");
        assertTrue(sql.contains("-- runner: assert=scalar-true"));
        assertFalse(sql.contains("price") || sql.contains("transfer") || sql.contains("odds"), "没有价格、转让、概率字段");
        Matcher literal = Pattern.compile("'[^']*'").matcher(raw);
        while (literal.find()) {
            assertFalse(literal.group().contains(";"), "字面量里不许半角分号: " + literal.group());
        }
        for (String line : raw.split("\n")) {
            if (line.trim().startsWith("--")) assertFalse(line.contains(";"), "注释里不许半角分号: " + line);
        }
        assertEquals(1, Paths.get("sql").toFile().list((d, n) -> n.equals("migration_20261219_collectible.sql")).length);
    }
}
