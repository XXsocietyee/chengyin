package com.chengyinhub.business.service.privacy;

import com.chengyinhub.business.it.MybatisItDatabase;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.ParameterMapping;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 数据副本的 5 条会员列读路径在真 MySQL 8 上的 EXPLAIN：建表用仓库 DDL 的列与<b>仓库现有的全部索引</b>
 * （base_schema_20260818.sql + 之后的 migration，不含本次新增的索引 migration），先看「现在」是全表扫，
 * 再跑 migration_20261222_personal_data_copy_indexes.sql（两次，幂等），看同一条 mapper SQL 走新索引、不排序。
 * 被 EXPLAIN 的是 PersonalDataCopyMapper.xml 里真实的 select / count 语句（经 MyBatis 绑定参数）。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PersonalDataCopyIndexMySqlIT {
    private static final String SUITE = "personal_data_copy_indexes";
    private static final String MIGRATION = "migration_20261222_personal_data_copy_indexes.sql";
    private static final String NS = "com.chengyinhub.business.mapper.PersonalDataCopyMapper.";
    /** 表 → {会员列, 新索引名, select 语句 id, count 语句 id} */
    private static final Map<String, String[]> PATHS = new LinkedHashMap<>();

    static {
        PATHS.put("club_post", new String[] {"author_member_id", "idx_club_post_author", "selectClubPosts", "countClubPosts"});
        PATHS.put("club_post_comment", new String[] {"member_id", "idx_club_post_comment_member",
                "selectClubPostComments", "countClubPostComments"});
        PATHS.put("ums_comment", new String[] {"member_id", "idx_ums_comment_member", "selectReviews", "countReviews"});
        PATHS.put("im_message", new String[] {"sender_id", "idx_im_message_sender", "selectMessagesSent", "countMessagesSent"});
        PATHS.put("ums_member_follow", new String[] {"follow_member_id", "idx_member_follow_target",
                "selectFollowers", "countFollowers"});
    }

    private static final long MEMBERS = 40;
    private static final long ROWS_PER_MEMBER = 150;
    private static final long PROBE = 17;

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private Configuration mybatis;

    @BeforeAll
    void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = new DriverManagerDataSource(MybatisItDatabase.url(SUITE), MybatisItDatabase.user(),
                MybatisItDatabase.password());
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8.0."), "必须使用 MySQL 8.0,实际 " + version);

        List<RepoSchemaColumns.Source> current = RepoSchemaColumns.repoSources().stream()
                .filter(source -> !MIGRATION.equals(source.name())).collect(Collectors.toList());
        List<String> tables = new ArrayList<>(PATHS.keySet());
        tables.add("ums_member"); // followers 关联取公开昵称
        for (String table : tables) {
            Map<String, String> columns = RepoSchemaColumns.columns(current, table);
            List<String> defs = new ArrayList<>();
            for (Map.Entry<String, String> column : columns.entrySet()) {
                defs.add("`" + column.getKey() + "` " + column.getValue()
                        + ("id".equals(column.getKey()) ? " NOT NULL AUTO_INCREMENT PRIMARY KEY" : " NULL"));
            }
            defs.addAll(RepoSchemaColumns.indexes(current, table).values());
            db.execute("CREATE TABLE `" + table + "` (" + String.join(", ", defs) + ") ENGINE=InnoDB");
        }
        seed();

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setMapperLocations(new ClassPathResource("mapper/business/PersonalDataCopyMapper.xml"));
        mybatis = factory.getObject().getConfiguration();
    }

    @AfterAll
    void stop() {
        db.execute("drop database `" + MybatisItDatabase.databaseName(SUITE) + "`");
    }

    private void seed() {
        List<Object[]> members = new ArrayList<>();
        for (long m = 1; m <= MEMBERS; m++) members.add(new Object[] {m, "nick-" + m});
        db.batchUpdate("insert into ums_member(id, nickname) values (?, ?)", members);
        for (Map.Entry<String, String[]> path : PATHS.entrySet()) {
            String table = path.getKey();
            String memberColumn = path.getValue()[0];
            List<Object[]> rows = new ArrayList<>();
            long follower = 1000;
            for (long round = 0; round < ROWS_PER_MEMBER; round++) {
                for (long m = 1; m <= MEMBERS; m++) {
                    rows.add("ums_member_follow".equals(table) ? new Object[] {follower++, m} : new Object[] {m});
                }
            }
            // im_message 带上真实分布的 conversation_id(很多个会话):否则 uk_im_message_client 的前导列只有一个值,
            // 优化器会对它做 skip scan,那是这份假数据才有的捷径。
            if ("im_message".equals(table)) {
                List<Object[]> withConversation = new ArrayList<>();
                long n = 0;
                for (Object[] row : rows) withConversation.add(new Object[] {row[0], n++ % 1500});
                rows = withConversation;
            }
            String sql = "ums_member_follow".equals(table)
                    ? "insert into ums_member_follow(member_id, follow_member_id) values (?, ?)"
                    : "im_message".equals(table)
                    ? "insert into im_message(sender_id, conversation_id) values (?, ?)"
                    : "insert into `" + table + "`(`" + memberColumn + "`) values (?)";
            db.batchUpdate(sql, rows);
            db.execute("ANALYZE TABLE `" + table + "`");
        }
    }

    @Test
    @Order(1)
    void theFiveMemberReadsScanTheWholeTableTodayAndUseTheNewIndexAfterTheMigration() {
        Map<String, List<Map<String, Object>>> before = new LinkedHashMap<>();
        for (Map.Entry<String, String[]> path : PATHS.entrySet()) {
            String table = path.getKey();
            Map<String, Object> page = explain(path.getValue()[2], table);
            Map<String, Object> count = explain(path.getValue()[3], table);
            before.put(table, List.of(page, count));
            print("BEFORE", path.getValue()[2], page);
            print("BEFORE", path.getValue()[3], count);
            // 现在:没有以会员列打头的索引。分页要么全表扫(ALL),要么沿主键 id > ? 顺扫再逐行过滤会员(range on PRIMARY),
            // 两者都要读过表里大部分行;计数只能全表扫。
            assertTrue(page.get("key") == null || "PRIMARY".equals(page.get("key")), table + " 分页现在不应有会员列索引:" + page);
            assertTrue(((Number) page.get("rows")).longValue() >= MEMBERS * ROWS_PER_MEMBER / 3, table + ":" + page);
            assertFalse(memberLed(table, path.getValue()[0]), table + " 现在不应有以会员列打头的索引");
            // 计数:全表扫(ALL),或整棵覆盖索引扫(index,例如 im_message 的 uk_im_message_client),都读全部行。
            assertTrue(List.of("ALL", "index").contains(count.get("type")), table + " 计数现在应是全扫:" + count);
            assertTrue(((Number) count.get("rows")).longValue() >= MEMBERS * ROWS_PER_MEMBER / 3, table + ":" + count);
        }

        ResourceDatabasePopulator migration = new ResourceDatabasePopulator(new FileSystemResource(
                RepoSchemaColumns.repoRoot().resolve("chengyinhub-admin/sql/" + MIGRATION).toFile()));
        migration.execute(dataSource);
        migration.execute(dataSource); // 可重复执行:第二次全部跳过
        for (String table : PATHS.keySet()) db.execute("ANALYZE TABLE `" + table + "`");

        for (Map.Entry<String, String[]> path : PATHS.entrySet()) {
            String table = path.getKey();
            String index = path.getValue()[1];
            assertEquals(path.getValue()[0] + ",id", db.queryForObject("select group_concat(column_name order by seq_in_index)"
                    + " from information_schema.statistics where table_schema=database() and table_name=? and index_name=?",
                    String.class, table, index), table + " 新索引列序");
            Map<String, Object> page = explain(path.getValue()[2], table);
            Map<String, Object> count = explain(path.getValue()[3], table);
            print("AFTER", path.getValue()[2], page);
            print("AFTER", path.getValue()[3], count);
            assertEquals(index, page.get("key"), table + " 分页应走新索引:" + page);
            assertTrue(List.of("ref", "range").contains(page.get("type")), table + ":" + page);
            assertFalse(String.valueOf(page.get("Extra")).contains("filesort"), table + " 按 id 有序,不应排序:" + page);
            assertTrue(((Number) page.get("rows")).longValue() <= ROWS_PER_MEMBER * 2, table + ":" + page);
            assertEquals(index, count.get("key"), table + " 计数应走新索引:" + count);
            assertTrue(((Number) count.get("rows")).longValue() <= ROWS_PER_MEMBER * 2, table + ":" + count);
        }
    }

    @Test
    @Order(2)
    void anExistingIndexOfTheSameShapeIsNotAddedTwice() {
        // 生产库若已有一条 (member_id) 索引(名字不同),migration 应跳过,回读断言仍通过。
        db.execute("ALTER TABLE ums_comment ADD INDEX idx_preexisting_member (member_id)");
        try {
            ResourceDatabasePopulator migration = new ResourceDatabasePopulator(new FileSystemResource(
                    RepoSchemaColumns.repoRoot().resolve("chengyinhub-admin/sql/" + MIGRATION).toFile()));
            if (db.queryForObject("select count(*) from information_schema.statistics where table_schema=database()"
                    + " and table_name='ums_comment' and index_name='idx_ums_comment_member'", Integer.class) > 0) {
                db.execute("ALTER TABLE ums_comment DROP INDEX idx_ums_comment_member");
            }
            migration.execute(dataSource);
            assertEquals(0, db.queryForObject("select count(*) from information_schema.statistics where table_schema="
                    + "database() and table_name='ums_comment' and index_name='idx_ums_comment_member'", Integer.class));
        } finally {
            db.execute("ALTER TABLE ums_comment DROP INDEX idx_preexisting_member");
            new ResourceDatabasePopulator(new FileSystemResource(RepoSchemaColumns.repoRoot()
                    .resolve("chengyinhub-admin/sql/" + MIGRATION).toFile())).execute(dataSource);
        }
    }

    private boolean memberLed(String table, String column) {
        return db.queryForObject("select count(*) from information_schema.statistics where table_schema=database()"
                + " and table_name=? and seq_in_index=1 and column_name=?", Integer.class, table, column) > 0;
    }

    /** EXPLAIN mapper 里的真实语句:会员 PROBE、afterId 0、limit 500;返回 EXPLAIN 中该表那一行。 */
    private Map<String, Object> explain(String statement, String table) {
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("memberId", PROBE);
        params.put("afterId", 0L);
        params.put("limit", 500);
        BoundSql bound = mybatis.getMappedStatement(NS + statement).getBoundSql(params);
        List<Object> args = new ArrayList<>();
        for (ParameterMapping mapping : bound.getParameterMappings()) args.add(params.get(mapping.getProperty()));
        List<Map<String, Object>> plan = db.queryForList("EXPLAIN " + bound.getSql(), args.toArray());
        for (Map<String, Object> row : plan) {
            String name = String.valueOf(row.get("table"));
            if (name.equals(table) || ("ums_member_follow".equals(table) && "f".equals(name))) return row;
        }
        throw new AssertionError(statement + " 的 EXPLAIN 里没有 " + table + ":" + plan);
    }

    private static void print(String phase, String statement, Map<String, Object> row) {
        System.out.println("[data-copy-explain] " + phase + " " + statement + " type=" + row.get("type")
                + " possible_keys=" + row.get("possible_keys") + " key=" + row.get("key") + " rows=" + row.get("rows")
                + " Extra=" + row.get("Extra"));
    }
}
