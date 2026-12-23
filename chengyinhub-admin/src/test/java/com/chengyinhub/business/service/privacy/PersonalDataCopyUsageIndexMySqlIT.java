package com.chengyinhub.business.service.privacy;

import com.chengyinhub.business.it.MybatisItDatabase;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.ParameterMapping;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 数据副本「使用记录」与「客服工单」两段在真 MySQL 8 上的 EXPLAIN。建表用仓库 DDL 的列与仓库现有的全部索引
 * （不含本次 migration），每位会员几百行、时间乱序：先看现在按 id 翻页要读出该会员全部行再排序（filesort），
 * 再跑 migration_20261223_personal_data_copy_usage_indexes.sql（两次，幂等），看同一条 mapper SQL 走 (member_id, id)、不排序。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PersonalDataCopyUsageIndexMySqlIT {
    private static final String SUITE = "personal_data_copy_usage_indexes";
    private static final String MIGRATION = "migration_20261223_personal_data_copy_usage_indexes.sql";
    private static final String NS = "com.chengyinhub.business.mapper.PersonalDataCopyMapper.";
    /** 表 → {新索引名, select 语句 id, count 语句 id, 每会员行数} */
    private static final Map<String, Object[]> PATHS = new LinkedHashMap<>();

    static {
        PATHS.put("biz_event_log", new Object[] {"idx_biz_event_member_id", "selectUsageEvents", "countUsageEvents", 600L});
        PATHS.put("cms_support_ticket", new Object[] {"idx_support_ticket_member_id", "selectSupportTickets",
                "countSupportTickets", 150L});
    }

    private static final long MEMBERS = 40;
    private static final long PROBE = 17;
    private static final long BIG_ACCOUNT_EXTRA = 5000;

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
        for (String table : PATHS.keySet()) {
            List<String> defs = new ArrayList<>();
            for (Map.Entry<String, String> column : RepoSchemaColumns.columns(current, table).entrySet()) {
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
        long base = Timestamp.valueOf("2026-06-01 00:00:00").getTime();
        List<Object[]> events = new ArrayList<>();
        long n = 0;
        for (long round = 0; round < (Long) PATHS.get("biz_event_log")[3]; round++) {
            for (long m = 1; m <= MEMBERS; m++) {
                // 时间与 id 次序不一致(手机攒一批再发),所以 (member_id, occurred_at) 的顺序不是 id 的顺序。
                events.add(new Object[] {m, "content_view", "k-" + n, new Timestamp(base + ((n * 7919) % 200000) * 60000L)});
                n++;
            }
        }
        // 被查的会员是个大账号(另有 5000 条):副本最怕的正是这种,也是新索引要解决的情形。
        for (long extra = 0; extra < BIG_ACCOUNT_EXTRA; extra++) {
            events.add(new Object[] {PROBE, "content_view", "big-" + extra, new Timestamp(base + ((n++ * 7919) % 200000) * 60000L)});
        }
        db.batchUpdate("insert into biz_event_log(member_id, event_name, idempotency_key, occurred_at) values (?,?,?,?)", events);
        List<Object[]> tickets = new ArrayList<>();
        for (long round = 0; round < (Long) PATHS.get("cms_support_ticket")[3]; round++) {
            for (long m = 1; m <= MEMBERS; m++) {
                tickets.add(new Object[] {"T" + n, m, new Timestamp(base + ((n * 7919) % 200000) * 60000L)});
                n++;
            }
        }
        db.batchUpdate("insert into cms_support_ticket(ticket_no, member_id, create_time) values (?,?,?)", tickets);
        for (String table : PATHS.keySet()) db.execute("ANALYZE TABLE `" + table + "`");
    }

    @Test
    void pagingByIdSortsAllOfTheMembersRowsTodayAndUsesTheNewIndexAfterTheMigration() {
        for (Map.Entry<String, Object[]> path : PATHS.entrySet()) {
            String table = path.getKey();
            long perMember = (Long) path.getValue()[3];
            // 迁移前:mapper 语句指定的索引还不存在,同一条 SQL 会被 MySQL 拒绝(所以开关必须在迁移之后打开)。
            String missing = (String) path.getValue()[0];
            org.springframework.jdbc.BadSqlGrammarException refused = org.junit.jupiter.api.Assertions.assertThrows(
                    org.springframework.jdbc.BadSqlGrammarException.class,
                    () -> explain((String) path.getValue()[1], table));
            assertTrue(String.valueOf(refused.getMessage()).contains(missing), table + ":" + refused.getMessage());
            // 现在(去掉指定索引)MySQL 的选择:走 (member_id, 时间) 再把该会员剩下的行整段排序。
            long cursor = db.queryForObject("select id from `" + table + "` where member_id=? order by id limit 1 offset "
                    + (perMember / 3), Long.class, PROBE);
            Map<String, Object> page = explainWithoutHint((String) path.getValue()[1], table, cursor);
            Map<String, Object> count = explain((String) path.getValue()[2], table);
            print("BEFORE next page (no hint)", (String) path.getValue()[1], page);
            print("BEFORE", (String) path.getValue()[2], count);
            // 现在:要么走 (member_id, 时间) 再把该会员全部行排序,要么沿主键 id > ? 扫全表。两种都不止读 500 行。
            boolean sortsAll = String.valueOf(page.get("Extra")).contains("filesort");
            boolean scansTable = "PRIMARY".equals(page.get("key")) || page.get("key") == null;
            assertTrue(sortsAll || scansTable, table + " 现在按 id 翻页应排序或扫表:" + page);
        }

        ResourceDatabasePopulator migration = new ResourceDatabasePopulator(new FileSystemResource(
                RepoSchemaColumns.repoRoot().resolve("chengyinhub-admin/sql/" + MIGRATION).toFile()));
        migration.execute(dataSource);
        migration.execute(dataSource); // 可重复执行:第二次全部跳过
        for (String table : PATHS.keySet()) db.execute("ANALYZE TABLE `" + table + "`");

        for (Map.Entry<String, Object[]> path : PATHS.entrySet()) {
            String table = path.getKey();
            String index = (String) path.getValue()[0];
            long perMember = (Long) path.getValue()[3];
            assertEquals("member_id,id", db.queryForObject("select group_concat(column_name order by seq_in_index)"
                    + " from information_schema.statistics where table_schema=database() and table_name=? and index_name=?",
                    String.class, table, index), table + " 新索引列序");
            long probeRows = perMember + ("biz_event_log".equals(table) ? BIG_ACCOUNT_EXTRA : 0);
            Map<String, Object> first = explain((String) path.getValue()[1], table);
            long cursor = db.queryForObject("select id from `" + table + "` where member_id=? order by id limit 1 offset "
                    + (perMember / 3), Long.class, PROBE);
            Map<String, Object> page = explain((String) path.getValue()[1], table, cursor);
            Map<String, Object> count = explain((String) path.getValue()[2], table);
            print("AFTER first page", (String) path.getValue()[1], first);
            print("AFTER next page", (String) path.getValue()[1], page);
            print("AFTER", (String) path.getValue()[2], count);
            for (Map<String, Object> plan : List.of(first, page)) {
                assertEquals(index, plan.get("key"), table + " 每一页都走 (member_id, id):" + plan);
                assertEquals("range", plan.get("type"), table + ":" + plan);
                assertFalse(String.valueOf(plan.get("Extra")).contains("filesort"), table + " 按 id 有序,不应排序:" + plan);
                assertTrue(((Number) plan.get("rows")).longValue() <= probeRows * 2, table + ":" + plan);
            }
            assertTrue(List.of("ref", "range").contains(count.get("type")), table + " 计数只读该会员的索引项:" + count);
            assertTrue(((Number) count.get("rows")).longValue() <= probeRows * 2, table + ":" + count);
        }
        // 库里早有一条别名的同形索引时:迁移照样建点名的那一条(名字必须确定,分页查询点了它的名)。
        for (Map.Entry<String, Object[]> path : PATHS.entrySet()) {
            String table = path.getKey();
            db.execute("ALTER TABLE `" + table + "` DROP INDEX " + path.getValue()[0]);
            db.execute("ALTER TABLE `" + table + "` ADD INDEX idx_legacy_same_shape (member_id, id)");
        }
        migration.execute(dataSource);
        for (Map.Entry<String, Object[]> path : PATHS.entrySet()) {
            String table = path.getKey();
            assertEquals("member_id,id", db.queryForObject("select group_concat(column_name order by seq_in_index)"
                    + " from information_schema.statistics where table_schema=database() and table_name=? and index_name=?",
                    String.class, table, path.getValue()[0]), table + ":别名同形索引在时也建点名的索引");
            Map<String, Object> plan = explain((String) path.getValue()[1], table);
            assertEquals(path.getValue()[0], plan.get("key"), table + ":点名的索引在,查询不报错:" + plan);
        }
        // 真按新索引翻页:第一页 500 行、id 递增,且都是 PROBE 的。
        List<Long> first = db.queryForList("select id from biz_event_log where member_id=? and id>? order by id limit 500",
                Long.class, PROBE, 0L);
        assertEquals(500, first.size());
        for (int i = 1; i < first.size(); i++) assertTrue(first.get(i) > first.get(i - 1));
    }

    /** EXPLAIN mapper 里的真实语句:会员 PROBE、afterId 0、limit 500;返回 EXPLAIN 中该表那一行。 */
    private Map<String, Object> explain(String statement, String table) {
        return explain(statement, table, 0L);
    }

    private Map<String, Object> explainWithoutHint(String statement, String table, long afterId) {
        return run(statement, table, afterId, true);
    }

    private Map<String, Object> explain(String statement, String table, long afterId) {
        return run(statement, table, afterId, false);
    }

    private Map<String, Object> run(String statement, String table, long afterId, boolean dropHint) {
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("memberId", PROBE);
        params.put("afterId", afterId);
        params.put("limit", 500);
        BoundSql bound = mybatis.getMappedStatement(NS + statement).getBoundSql(params);
        List<Object> args = new ArrayList<>();
        for (ParameterMapping mapping : bound.getParameterMappings()) args.add(params.get(mapping.getProperty()));
        String sql = dropHint ? bound.getSql().replaceAll("(?i)\\s+force index \\(\\w+\\)", "") : bound.getSql();
        for (Map<String, Object> row : db.queryForList("EXPLAIN " + sql, args.toArray())) {
            if (table.equals(String.valueOf(row.get("table")))) return row;
        }
        throw new AssertionError(statement + " 的 EXPLAIN 里没有 " + table);
    }

    private static void print(String phase, String statement, Map<String, Object> row) {
        System.out.println("[data-copy-explain] " + phase + " " + statement + " type=" + row.get("type")
                + " possible_keys=" + row.get("possible_keys") + " key=" + row.get("key") + " rows=" + row.get("rows")
                + " Extra=" + row.get("Extra"));
    }
}
