package com.chengyinhub.business.service.privacy;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * 从仓库 DDL 读出一张表「现在应有」的全部列：基线快照 sql/base_schema_20260818.sql 的 CREATE TABLE，
 * 加上 chengyinhub-admin/sql/migration_*.sql 里该表的 CREATE TABLE 与 ALTER TABLE … ADD [COLUMN]
 * （含写在 PREPARE 字符串里的 ALTER）。只认列名与类型，用来判「有没有人决定过这一列」。
 */
final class RepoSchemaColumns {
    private static final Pattern TYPE = Pattern.compile(
            "(?i)((?:tiny|small|medium|big)?int|varchar|char|(?:medium|long|tiny)?text|datetime|date|timestamp|decimal"
                    + "|json|double|float|varbinary|binary|(?:medium|long)?blob|enum|bit|time|year)\\b(\\([^)]*\\))?");
    private static final List<String> NOT_COLUMNS = List.of("primary", "unique", "key", "index", "constraint",
            "foreign", "check", "fulltext", "spatial", "and", "or", "references");

    record Source(String name, String text) {}

    private RepoSchemaColumns() {
    }

    static Path repoRoot() {
        return Files.exists(Paths.get("sql/base_schema_20260818.sql")) ? Paths.get("") : Paths.get("..");
    }

    static List<Source> repoSources() throws IOException {
        Path root = repoRoot();
        List<Source> sources = new ArrayList<>();
        sources.add(new Source("base_schema_20260818.sql",
                Files.readString(root.resolve("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8)));
        try (Stream<Path> files = Files.list(root.resolve("chengyinhub-admin/sql"))) {
            files.filter(p -> p.getFileName().toString().matches("migration_.*\\.sql")).sorted().forEach(p -> {
                try {
                    sources.add(new Source(p.getFileName().toString(), Files.readString(p, StandardCharsets.UTF_8)));
                } catch (IOException e) {
                    throw new IllegalStateException(e);
                }
            });
        }
        return sources;
    }

    /** 列名 → 类型（第一次出现的定义）。 */
    static Map<String, String> columns(List<Source> sources, String table) {
        Map<String, String> columns = new LinkedHashMap<>();
        Pattern create = Pattern.compile("(?is)CREATE TABLE (?:IF NOT EXISTS )?`?" + table + "`?\\s*\\((.*?)\\n\\)\\s*ENGINE");
        Pattern alter = Pattern.compile("(?is)ALTER TABLE `?" + table + "`?\\s(.*?)(?:;|'\\s*\\))");
        Pattern add = Pattern.compile("(?i)\\bADD\\s+(?:COLUMN\\s+)?(?:IF NOT EXISTS\\s+)?`?([a-z_][a-z0-9_]*)`?\\s+");
        for (Source source : sources) {
            String text = source.text().replaceAll("(?m)^\\s*--.*$", "");
            Matcher c = create.matcher(text);
            while (c.find()) {
                for (String line : c.group(1).split("\n")) {
                    Matcher m = Pattern.compile("^\\s*`?([a-zA-Z_][a-zA-Z0-9_]*)`?\\s+(.*)$").matcher(line);
                    if (!m.find()) continue;
                    String name = m.group(1).toLowerCase(Locale.ROOT);
                    Matcher type = TYPE.matcher(m.group(2));
                    if (NOT_COLUMNS.contains(name) || !type.lookingAt()) continue;
                    columns.putIfAbsent(name, type.group(0));
                }
            }
            Matcher a = alter.matcher(source.text());
            while (a.find()) {
                Matcher m = add.matcher(a.group(1));
                while (m.find()) {
                    String name = m.group(1).toLowerCase(Locale.ROOT);
                    Matcher type = TYPE.matcher(a.group(1).substring(m.end()));
                    if (NOT_COLUMNS.contains(name) || !type.lookingAt()) continue;
                    columns.putIfAbsent(name, type.group(0));
                }
            }
        }
        return columns;
    }
}
