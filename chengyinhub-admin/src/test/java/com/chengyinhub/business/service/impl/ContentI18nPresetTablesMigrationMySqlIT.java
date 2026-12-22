package com.chengyinhub.business.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.jdbc.datasource.init.ScriptException;
import com.chengyinhub.business.domain.CmsPresetRoute;
import com.chengyinhub.business.domain.CmsPresetRouteNode;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.ContentI18nMapper;
import com.chengyinhub.common.core.domain.AjaxResult;

/**
 * 1222 真库:migration_content_i18n_preset_tables_20261222.sql 在三种起点上都把 8 张表补齐 i18n 列,
 * 每种起点跑两遍不报错;之后经真 ContentI18nMapper.xml + ContentI18nServiceImpl 读出建议路线与站点的英文。
 *
 * <p>8 张表用 sql/base_schema_20260818.sql 里的生产 DDL 原文建。三种起点:
 * ① 旧 20261209 从没跑过;② 只加了前两列(中途停下);③ 真跑一遍旧 20261209 —— 它在第 6 条 ALTER
 * 报表不存在停下,前 5 列已在。由 ci/backend-test.sh 的 MYBATIS_ITS 点名执行。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ContentI18nPresetTablesMigrationMySqlIT
{
    private static final List<String> TABLES = List.of("cms_topic", "cms_topic_chapter", "cms_topic_node",
            "cms_member_template", "growth_badge", "preset_route", "preset_route_node", "preset_theme_style");
    private static final String OLD = "chengyinhub-admin/sql/migration_content_i18n_20261209.sql";
    private static final String NEW = "chengyinhub-admin/sql/migration_content_i18n_preset_tables_20261222.sql";

    private Path root;
    private DriverManagerDataSource source;
    private JdbcTemplate db;

    @BeforeAll
    void connect()
    {
        Path p = Path.of("").toAbsolutePath();
        while (p != null && !Files.isDirectory(p.resolve("chengyinhub-admin/sql"))) p = p.getParent();
        root = p;
        source = new DriverManagerDataSource(MybatisItDatabase.url("content_i18n_preset"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        db = new JdbcTemplate(source);
    }

    /** 从 base schema 快照取某张表的 CREATE TABLE 原文。 */
    private String baseDdl(String table) throws Exception
    {
        String base = Files.readString(root.resolve("sql/base_schema_20260818.sql"), StandardCharsets.UTF_8);
        Matcher m = Pattern.compile("CREATE TABLE `" + table + "` \\(.*?\\) ENGINE=[^;]*;", Pattern.DOTALL).matcher(base);
        if (!m.find()) throw new IllegalStateException("base schema 没有 " + table);
        return m.group();
    }

    private void freshTables() throws Exception
    {
        for (String t : TABLES)
        {
            db.execute("DROP TABLE IF EXISTS `" + t + "`");
            db.execute(baseDdl(t));
        }
    }

    private void run(String relative)
    {
        new ResourceDatabasePopulator(new FileSystemResource(root.resolve(relative).toFile())).execute(source);
    }

    private int i18nColumns()
    {
        return db.queryForObject("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()"
                + " AND column_name = 'i18n' AND data_type = 'json' AND is_nullable = 'YES'"
                + " AND table_name IN ('" + String.join("','", TABLES) + "')", Integer.class);
    }

    private void newMigrationTwiceGivesEight(String state)
    {
        run(NEW);
        assertEquals(8, i18nColumns(), state + ":第一遍后 8 列");
        run(NEW);
        assertEquals(8, i18nColumns(), state + ":第二遍不报错、仍 8 列");
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM information_schema.columns"
                + " WHERE table_schema = DATABASE() AND table_name = 'preset_route'"
                + " AND column_name = 'i18n' AND column_comment LIKE '内容多语言%'", Integer.class), state + ":注释同款");
    }

    @Test
    void neverRan() throws Exception
    {
        freshTables();
        assertEquals(0, i18nColumns());
        newMigrationTwiceGivesEight("① 旧文件没跑过");
    }

    @Test
    void stoppedEarly() throws Exception
    {
        freshTables();
        db.execute("ALTER TABLE cms_topic ADD COLUMN i18n JSON NULL COMMENT '内容多语言', ALGORITHM=INSTANT");
        db.execute("ALTER TABLE cms_topic_chapter ADD COLUMN i18n JSON NULL COMMENT '内容多语言', ALGORITHM=INSTANT");
        assertEquals(2, i18nColumns());
        newMigrationTwiceGivesEight("② 跑到一半");
    }

    @Test
    void oldFileStopsAtSixthAlterThenNewFileCompletes() throws Exception
    {
        freshTables();
        assertThrows(ScriptException.class, () -> run(OLD), "旧文件第 6 条 ALTER 必然报表不存在");
        assertEquals(5, i18nColumns(), "旧文件停下时前 5 列已加");
        assertThrows(ScriptException.class, () -> run(OLD), "旧文件再跑第 1 条就 duplicate column");
        newMigrationTwiceGivesEight("③ 前 5 列已在");
    }

    @Test
    void englishOfSuggestedRouteAndStopIsReadThroughService() throws Exception
    {
        freshTables();
        run(NEW);
        db.update("INSERT INTO preset_route (id, city, name, sort, status, del_flag, i18n)"
                + " VALUES (7, '上海', '外滩夜步', 0, '1', 0, '{\"en\":{\"name\":\"Bund Evening Walk\"}}')");
        db.update("INSERT INTO preset_route_node (id, route_id, name, sort, del_flag, i18n)"
                + " VALUES (71, 7, '外白渡桥', 0, 0, '{\"en\":{\"name\":\"Waibaidu Bridge\"}}')");

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/ContentI18nMapper.xml"));
        ContentI18nMapper mapper = new SqlSessionTemplate(factory.getObject()).getMapper(ContentI18nMapper.class);
        ContentI18nServiceImpl service = new ContentI18nServiceImpl(mapper);

        CmsPresetRoute route = new CmsPresetRoute();
        route.setId(7L);
        route.setName("外滩夜步");
        CmsPresetRouteNode stop = new CmsPresetRouteNode();
        stop.setId(71L);
        stop.setName("外白渡桥");
        route.setNodes(List.of(stop));
        service.localizeGraph(AjaxResult.success(route), "en");

        assertEquals("Bund Evening Walk", route.getName());
        assertEquals("Waibaidu Bridge", stop.getName());
    }
}
