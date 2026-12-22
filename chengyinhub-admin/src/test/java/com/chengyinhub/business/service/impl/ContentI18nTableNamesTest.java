package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * 1222:ContentI18nServiceImpl 的 KINDS 与 ContentI18nMapper.xml 里的每个表名,都必须真有仓库 SQL 建过
 * (sql/base_schema_20260818.sql 或 chengyinhub-admin/sql/migration_*.sql),且有迁移给它加了 i18n 列。
 *
 * <p>病历:12-09 把 preset_route / preset_route_node / preset_theme_style 写成了 cms_preset_*,
 * 迁移第 6 条 ALTER 就报表不存在,服务端查英文时报错后按中文返回,建议路线的英文从来读不到。
 * 只靠假 mapper 的单测测不出来 —— 假 mapper 收什么表名都答应。
 */
class ContentI18nTableNamesTest
{
    private static final Pattern CREATE_TABLE = Pattern.compile(
            "CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?`?([A-Za-z0-9_]+)`?", Pattern.CASE_INSENSITIVE);
    private static final Pattern ADD_I18N = Pattern.compile(
            "ALTER\\s+TABLE\\s+`?([A-Za-z0-9_]+)`?\\s+ADD\\s+COLUMN\\s+`?i18n`?\\s", Pattern.CASE_INSENSITIVE);
    private static final Pattern XML_WHEN = Pattern.compile("table\\s*==\\s*'([A-Za-z0-9_]+)'");
    private static final Pattern XML_FROM = Pattern.compile("\\bfrom\\s+([A-Za-z0-9_]+)\\b", Pattern.CASE_INSENSITIVE);

    private static Path repoRoot()
    {
        Path p = Path.of("").toAbsolutePath();
        while (p != null && !Files.isDirectory(p.resolve("chengyinhub-admin/sql")))
        {
            p = p.getParent();
        }
        if (p == null) throw new IllegalStateException("找不到仓库根(chengyinhub-admin/sql)");
        return p;
    }

    private static List<Path> schemaSources(Path root) throws IOException
    {
        List<Path> out = new ArrayList<>();
        out.add(root.resolve("sql/base_schema_20260818.sql"));
        try (Stream<Path> s = Files.list(root.resolve("chengyinhub-admin/sql")))
        {
            s.filter(p -> p.getFileName().toString().startsWith("migration_") && p.toString().endsWith(".sql"))
                    .sorted().forEach(out::add);
        }
        return out;
    }

    private static Set<String> collect(Pattern pattern, List<Path> files) throws IOException
    {
        Set<String> out = new TreeSet<>();
        for (Path f : files)
        {
            Matcher m = pattern.matcher(Files.readString(f, StandardCharsets.UTF_8));
            while (m.find()) out.add(m.group(1).toLowerCase(Locale.ROOT));
        }
        return out;
    }

    static Set<String> createdTables() throws IOException
    {
        return collect(CREATE_TABLE, schemaSources(repoRoot()));
    }

    static Set<String> tablesWithI18nMigration() throws IOException
    {
        Path root = repoRoot();
        List<Path> migrations = new ArrayList<>(schemaSources(root));
        migrations.remove(0); // base schema 快照里没有 i18n 列,只算迁移
        return collect(ADD_I18N, migrations);
    }

    static Set<String> kindTables() throws Exception
    {
        Field f = ContentI18nServiceImpl.class.getDeclaredField("KINDS");
        f.setAccessible(true);
        Set<String> out = new TreeSet<>();
        for (Object kind : ((Map<?, ?>) f.get(null)).values())
        {
            out.add(((ContentI18nServiceImpl.Kind) kind).table);
        }
        return out;
    }

    static Set<String> mapperTables() throws IOException
    {
        String xml;
        try (InputStream in = ContentI18nTableNamesTest.class.getClassLoader()
                .getResourceAsStream("mapper/business/ContentI18nMapper.xml"))
        {
            if (in == null) throw new IllegalStateException("classpath 上没有 ContentI18nMapper.xml");
            xml = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        Set<String> out = new TreeSet<>();
        for (Pattern p : new Pattern[] {XML_WHEN, XML_FROM})
        {
            Matcher m = p.matcher(xml);
            while (m.find()) out.add(m.group(1).toLowerCase(Locale.ROOT));
        }
        out.remove("dual");
        return out;
    }

    /** 不在 created 里的名字;空 = 全部真实存在。 */
    static Set<String> missing(Set<String> names, Set<String> created)
    {
        Set<String> out = new TreeSet<>(names);
        out.removeAll(created);
        return out;
    }

    @Test
    void everyKindTableIsCreatedByRepoSqlAndGetsI18nColumn() throws Exception
    {
        Set<String> kinds = kindTables();
        assertEquals(8, kinds.size(), "8 张可译内容表: " + kinds);
        assertEquals(Set.of(), missing(kinds, createdTables()), "KINDS 里的表没有任何仓库 SQL 建过");
        assertEquals(Set.of(), missing(kinds, tablesWithI18nMigration()), "KINDS 里的表没有迁移加 i18n 列");
    }

    @Test
    void everyMapperTableIsCreatedByRepoSqlAndMatchesKinds() throws Exception
    {
        Set<String> mapper = mapperTables();
        assertEquals(Set.of(), missing(mapper, createdTables()), "ContentI18nMapper.xml 里的表没有任何仓库 SQL 建过");
        assertEquals(kindTables(), mapper, "Mapper 白名单与 KINDS 必须是同一组表");
    }

    /** 负控:12-09 的旧名字在这道检查下必须判红(仓库里没有任何 SQL 建过 cms_preset_*)。 */
    @Test
    void oldWrongNamesAreRejected() throws Exception
    {
        Set<String> created = createdTables();
        Set<String> old = Set.of("cms_preset_route", "cms_preset_route_node", "cms_preset_theme_style");
        assertEquals(old, missing(old, created));
        assertTrue(created.containsAll(Set.of("preset_route", "preset_route_node", "preset_theme_style")));
        assertFalse(missing(Set.of("cms_topic", "cms_preset_route"), created).isEmpty());
    }
}
