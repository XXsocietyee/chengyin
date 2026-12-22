package com.chengyinhub.business.service.support;

import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 对账建表语句:每个像是会存文件地址的列,要么登记到 file-address-columns.txt 的 [search] / [asset-id],
 * 要么在 [skip] 写明原因。漏掉一列,删除注销账号的照片时就可能误删别人正在用的文件。
 */
class FileAddressColumnsCoverageTest {
    private static final Path REPO = Files.isDirectory(Path.of("chengyinhub-admin/sql")) ? Path.of("") : Path.of("..");
    private static final Pattern CREATE = Pattern.compile("create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?`?(\\w+)`?\\s*\\(",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern ALTER = Pattern.compile("alter\\s+table\\s+`?(\\w+)`?\\s", Pattern.CASE_INSENSITIVE);
    private static final Pattern COLUMN = Pattern.compile("^\\s*(add\\s+|modify\\s+)?(?:column\\s+)?(?:if\\s+not\\s+exists\\s+)?`?(\\w+)`?\\s+"
            + "(varchar|char|tinytext|text|mediumtext|longtext|json|tinyblob|blob|mediumblob|longblob|bigint|int)\\b(?:\\s*\\(\\s*(\\d+)\\s*\\))?",
            Pattern.CASE_INSENSITIVE);

    private record Type(String name, long length, String file) {
    }

    @Test
    void everyColumnThatLooksLikeAFileAddressIsRegisteredOrExplained() throws IOException {
        Map<String, Type> schema = schema();
        assertTrue(schema.size() > 4500, "建表语句没有被正确解析:" + schema.size());
        Set<String> unclassified = new TreeSet<>();
        int candidates = 0;
        for (Map.Entry<String, Type> entry : schema.entrySet()) {
            String table = entry.getKey().substring(0, entry.getKey().indexOf('.'));
            String column = entry.getKey().substring(table.length() + 1);
            if (FileAddressColumns.isBackupTable(table)
                    || !FileAddressColumns.looksLikeFileAddress(column, entry.getValue().name(), entry.getValue().length())) continue;
            candidates++;
            if (!FileAddressColumns.isClassified(table, column)) unclassified.add(entry.getKey() + "@" + entry.getValue().file());
        }
        assertTrue(candidates > 400, "疑似文件地址列少得不正常:" + candidates);
        assertEquals(Set.of(), unclassified, "这些列可能存文件地址:登记到 media/file-address-columns.txt 的 [search],"
                + "确定不会存就在 [skip] 写明原因");
    }

    /** 清单里写错表名或列名,等于那一列没人查。 */
    @Test
    void everyRegisteredColumnExistsInTheSchema() throws IOException {
        Set<String> known = schema().keySet();
        Set<String> unknown = new TreeSet<>(FileAddressColumns.skipped().keySet());
        FileAddressColumns.searched().forEach((table, columns) -> columns.forEach(column -> unknown.add(table + "." + column)));
        unknown.removeAll(known);
        assertEquals(Set.of(), unknown);
    }

    /** 注销会清掉的照片列,在别人的行里就是「正在使用」,所以每个来源都必须登记。 */
    @Test
    void everySourceThatDeletionClearsIsRegistered() {
        Set<String> missing = new TreeSet<>();
        for (AccountMediaErasureService.Source source : AccountMediaErasureService.SOURCES) {
            for (String column : source.columns()) {
                if (!FileAddressColumns.isClassified(source.table(), column)) missing.add(source.table() + "." + column);
            }
        }
        assertEquals(Set.of(), missing);
    }

    /** 存量清理脚本是另一份手写 SQL:来源和认地址的规则必须与在线代码一致。 */
    @Test
    void theCleanupScriptUsesTheSameSourcesAndTheSamePattern() throws IOException {
        String script = Files.readString(REPO.resolve("chengyinhub-admin/sql/_deploy_deregister_footprint_cleanup_20261222.sql"),
                StandardCharsets.UTF_8);
        assertTrue(script.contains("''" + FileAddresses.KEY_REGEX + "''"), "脚本里的地址正则与 FileAddresses 不一致");
        Set<String> expected = new TreeSet<>(Set.of("app_media_asset.object_key",
                "community_post_media.object_key", "community_post_media.derived_object_key")); // 未挂帖的广场媒体由注销服务交来
        for (AccountMediaErasureService.Source source : AccountMediaErasureService.SOURCES) {
            for (String column : source.columns()) expected.add(source.table() + "." + column);
        }
        Set<String> scripted = new TreeSet<>();
        Matcher marker = Pattern.compile("(?m)^-- 照片来源: (\\w+\\.\\w+)").matcher(script);
        while (marker.find()) scripted.add(marker.group(1));
        assertEquals(expected, scripted);
        assertTrue(script.indexOf("-- 照片来源") > 0
                && script.lastIndexOf("-- 照片来源") < script.indexOf("第二部分:清理"), "必须先排队再清行");
    }

    @Test
    void theRuleCatchesTypicalNewColumnsAndIgnoresHashesAndShortCodes() {
        assertTrue(FileAddressColumns.looksLikeFileAddress("banner_url", "varchar", 255));
        assertTrue(FileAddressColumns.looksLikeFileAddress("anything", "json", 0));
        assertTrue(FileAddressColumns.looksLikeFileAddress("notes", "TEXT", 0));
        assertTrue(FileAddressColumns.looksLikeFileAddress("cover_asset_id", "bigint", 0));
        assertFalse(FileAddressColumns.looksLikeFileAddress("payload_hash", "char", 64));
        assertFalse(FileAddressColumns.looksLikeFileAddress("media_type", "varchar", 64));
        assertFalse(FileAddressColumns.looksLikeFileAddress("icon", "varchar", 16));
        assertFalse(FileAddressColumns.looksLikeFileAddress("member_id", "bigint", 0));
    }

    /** 表.列 → 类型;建表与后来加的列都算,同名取第一次出现。 */
    private static Map<String, Type> schema() throws IOException {
        Map<String, Type> found = new TreeMap<>();
        for (Path file : schemaFiles()) {
            String sql = Files.readString(file, StandardCharsets.UTF_8).replaceAll("(?m)^\\s*(--|#).*$", "");
            for (Pattern head : List.of(CREATE, ALTER)) {
                Matcher statement = head.matcher(sql);
                while (statement.find()) {
                    // 'ALTER TABLE …' 写在动态 SQL 字符串里时,里面的引号是两个单引号
                    boolean dynamic = statement.start() > 0 && sql.charAt(statement.start() - 1) == '\'';
                    for (String part : topLevelParts(sql, statement.end(), dynamic ? "''" : "'")) {
                        Matcher column = COLUMN.matcher(part);
                        if (!column.find() || head == ALTER && column.group(1) == null) continue;
                        found.putIfAbsent((statement.group(1) + "." + column.group(2)).toLowerCase(Locale.ROOT),
                                new Type(column.group(3), column.group(4) == null ? 0 : Long.parseLong(column.group(4)),
                                        file.getFileName().toString()));
                    }
                }
            }
        }
        return found;
    }

    /** 从 from 起按最外层逗号切开,直到语句或括号结束。 */
    private static List<String> topLevelParts(String sql, int from, String quote) {
        List<String> parts = new ArrayList<>();
        int depth = 0;
        int begin = from;
        int at = from;
        while (at < sql.length()) {
            if (sql.startsWith(quote, at)) {
                int end = sql.indexOf(quote, at + quote.length());
                if (end < 0) break;
                at = end + quote.length();
                continue;
            }
            char c = sql.charAt(at);
            if (c == '\'' || c == ';' && depth == 0 || c == ')' && depth == 0) break;
            if (c == '(') depth++;
            if (c == ')') depth--;
            if (c == ',' && depth == 0) {
                parts.add(sql.substring(begin, at));
                begin = at + 1;
            }
            at++;
        }
        parts.add(sql.substring(begin, Math.min(at, sql.length())));
        return parts;
    }

    private static List<Path> schemaFiles() throws IOException {
        List<Path> files = new ArrayList<>(List.of(REPO.resolve("sql/base_schema_20260818.sql"),
                REPO.resolve("sql/ry_20250522.sql"), REPO.resolve("sql/quartz.sql")));
        try (var migrations = Files.list(REPO.resolve("chengyinhub-admin/sql"))) {
            migrations.filter(file -> file.getFileName().toString().matches("migration_.*\\.sql")).sorted().forEach(files::add);
        }
        return files;
    }
}
