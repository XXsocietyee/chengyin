package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.vo.CityNodeVO;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.RoamMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * migration_20261222_read_path_indexes.sql 与配套改写在真 MySQL 8 上的证明(表结构取 base_schema,数据全部合成):
 * 迁移可重跑、同名异形报错;对应查询确实选用新索引;没有 ORDER BY 的清单加索引前后行序不变;
 * 据点评价聚合、按章批量取站与旧 SQL 结果相同。
 */
class ReadPathIndexMyBatisTest {

    private static final String MIGRATION = "chengyinhub-admin/sql/migration_20261222_read_path_indexes.sql";
    private static final String[] TABLES = {"ums_member", "ums_comment", "ums_comment_like", "cms_registration_scan",
            "cms_registration_merchant", "cms_collaborators", "cms_registration", "sms_coupon_history", "cms_activity_like", "oms_order"};
    private static final String SEQ = " WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<900) SELECT ";

    /** { 查询, 应选用的索引 } —— where 与 mapper 一致。 */
    private static final String[][] QUERIES = {
            {"SELECT id FROM ums_member WHERE del_flag=0 AND phone='p7'", "idx_ums_member_phone"},
            {"SELECT id FROM ums_comment WHERE owner_type=4 AND owner_id=7 AND status=1 AND del_flag=0", "idx_ums_comment_owner"},
            {"SELECT id FROM ums_comment_like WHERE comment_id=7", "idx_ums_comment_like_comment"},
            {"SELECT id FROM cms_registration_scan WHERE registration_id=7 AND ifnull(status,0)<>2", "idx_registration_scan_registration"},
            {"SELECT id FROM cms_registration_scan WHERE member_id=7 AND ifnull(status,0)<>2", "idx_registration_scan_member"},
            {"SELECT id, node_id FROM cms_registration_merchant WHERE topic_id=7 AND status=1 AND del_flag=0 ORDER BY id DESC",
                    "idx_registration_merchant_topic"},
            {"SELECT id, member_id FROM cms_collaborators WHERE data_type=1 AND data_id=7", "idx_collaborators_data"},
            {"SELECT id FROM cms_registration WHERE ticket_id=7 AND registration_status=2", "idx_registration_ticket"},
            {"SELECT id FROM sms_coupon_history WHERE member_id=7 AND use_status=0", "idx_coupon_history_member"},
            {"SELECT id, data_id FROM cms_activity_like WHERE member_id=7", "idx_activity_like_member"},
            {"SELECT id FROM oms_order WHERE order_sn='sn7'", "idx_oms_order_sn"}};

    @Test
    void migrationIsRerunnableAndEveryQueryUsesItsIndexWithoutChangingRowOrder() throws Exception {
        try (SqlSession session = openSession("read_path_indexes")) {
            Connection c = session.getConnection();
            String base = read("sql/base_schema_20260818.sql");
            exec(c, "SET SESSION sql_mode=''"); // 合成行只填用得到的列
            for (String table : TABLES) exec(c, "DROP TABLE IF EXISTS " + table, ddl(base, table));
            // 每个键约 9 行且次级列与 id 反序:索引若带了多余的列,行序会立刻变
            exec(c, "INSERT INTO ums_member(phone,del_flag)" + SEQ + "CONCAT('p',i%100),0 FROM n",
                    "INSERT INTO ums_comment(owner_type,owner_id,status,del_flag,member_id)" + SEQ + "4,i%100,1,0,900-i FROM n",
                    "INSERT INTO ums_comment_like(comment_id,member_id)" + SEQ + "i%100,900-i FROM n",
                    "INSERT INTO cms_registration_scan(registration_id,member_id,registration_type,status)" + SEQ + "i%100,(900-i) DIV 9,i%2,0 FROM n",
                    "INSERT INTO cms_registration_merchant(topic_id,member_id,mode,status,del_flag,node_id)" + SEQ + "i%100,900-i,1,1,0,900-i FROM n",
                    "INSERT INTO cms_collaborators(data_type,data_id,member_id)" + SEQ + "1,i%100,900-i FROM n",
                    "INSERT INTO cms_registration(registration_no,owner_type,owner_id,ticket_id,member_id,registration_status)"
                            + SEQ + "CONCAT('r',i),1,1,i%100,900-i,2 FROM n",
                    "INSERT INTO sms_coupon_history(member_id,coupon_id,use_status)" + SEQ + "i%100,900-i,0 FROM n",
                    "INSERT INTO cms_activity_like(member_id,data_id)" + SEQ + "i%100,900-i FROM n",
                    "INSERT INTO oms_order(order_sn,member_id)" + SEQ + "CONCAT('sn',i),i FROM n");

            List<List<Long>> before = new ArrayList<>();
            for (String[] query : QUERIES) before.add(ids(c, query[0]));

            applyMigration(c);
            applyMigration(c);
            for (String table : TABLES) exec(c, "ANALYZE TABLE " + table);
            for (int i = 0; i < QUERIES.length; i++) {
                assertTrue(!before.get(i).isEmpty(), "用例没有数据: " + QUERIES[i][0]);
                assertEquals(QUERIES[i][1], planKey(c, QUERIES[i][0]), QUERIES[i][0]);
                assertEquals(before.get(i), ids(c, QUERIES[i][0]), "行与行序都不能变: " + QUERIES[i][0]);
            }

            exec(c, "ALTER TABLE ums_member DROP INDEX idx_ums_member_phone, ADD INDEX idx_ums_member_phone (nickname)");
            assertThrows(AssertionError.class, () -> applyMigration(c), "同名但形状不符必须报错,不能当成已完成");
        }
    }

    @Test
    void placeRatingsMatchTheOldPerPlaceSubqueries() throws Exception {
        try (SqlSession session = openSession("read_path_ratings", RoamMapper.class)) {
            Connection c = session.getConnection();
            String base = read("sql/base_schema_20260818.sql");
            exec(c, "SET SESSION sql_mode=''");
            for (String table : new String[]{"roam_poi", "ums_comment", "mms_merchant", "cms_member_template", "member_collectible",
                    "roam_poi_reward_log"}) {
                exec(c, "DROP TABLE IF EXISTS " + table, ddl(base, table));
            }
            for (String column : new String[]{"gallery_json TEXT", "quotes_json TEXT", "photo_credit TEXT", "photo_required INT",
                    "badge_code VARCHAR(80)"}) {
                if (!hasColumn(c, "roam_poi", column.split(" ")[0])) exec(c, "ALTER TABLE roam_poi ADD COLUMN " + column);
            }
            exec(c, "INSERT INTO mms_merchant(id,member_id,name,status,account_status,del_flag) VALUES (88,1,'shop',1,1,0)");
            for (int id = 1; id <= 6; id++) {
                exec(c, "INSERT INTO roam_poi(id,name,type,lat,lng,status,merchant_id) VALUES (" + id + ",'poi',2,0,0,1,88)",
                        "INSERT INTO member_collectible(member_id,ref_id,coll_type,create_time) VALUES (7," + id + ",3,'2026-01-01')");
            }
            // 1 无评论;2 一条;3 多条(均分要四舍五入);4 只有隐藏 / 已删 / 回复;5 含 0 分;6 评分为空
            exec(c, "INSERT INTO ums_comment(owner_type,owner_id,rating,reply_id,status,del_flag) VALUES"
                    + " (4,2,4,NULL,1,0),(4,3,5,NULL,1,0),(4,3,4,0,1,0),(4,3,4,NULL,1,0),(4,3,1,8,1,0),(1,3,1,NULL,1,0),"
                    + " (4,4,5,NULL,2,0),(4,4,5,NULL,1,2),(4,4,5,9,1,0),(4,5,0,NULL,1,0),(4,5,5,NULL,1,0),(4,6,NULL,NULL,1,0)");
            RoamMapper mapper = session.getMapper(RoamMapper.class);
            List<CityNodeVO> nodes = new ArrayList<>(mapper.selectMyNodes(88L));
            assertEquals(Arrays.asList(6L, 5L, 4L, 3L, 2L, 1L), nodes.stream().map(CityNodeVO::getPoiId).collect(Collectors.toList()));
            List<CityNodeVO> favorites = mapper.selectFavoriteMerchantNodes(7L);
            assertEquals(6, favorites.size());
            nodes.addAll(favorites);
            nodes.add(mapper.selectActiveMerchantNode(88L));
            for (long id = 1; id <= 6; id++) {
                nodes.add(mapper.selectMerchantNodeDetail(id));
                nodes.add(mapper.selectPlayerMerchantNodeDetail(id, 0L));
            }
            for (CityNodeVO node : nodes) {
                String visible = " FROM ums_comment c WHERE c.owner_type=4 AND c.owner_id=" + node.getPoiId()
                        + " AND c.status=1 AND c.del_flag=0 AND (c.reply_id IS NULL OR c.reply_id=0)";
                try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(
                        "SELECT (SELECT ROUND(AVG(c.rating),1)" + visible + "), (SELECT COUNT(*)" + visible + " AND c.rating BETWEEN 1 AND 5)")) {
                    rs.next();
                    double average = rs.getDouble(1);
                    assertEquals(rs.wasNull() ? null : (Double) average, node.getAverageRating(), "poi=" + node.getPoiId());
                    assertEquals(rs.getInt(2), node.getRatingCount(), "poi=" + node.getPoiId());
                }
            }
        }
    }

    @Test
    void nodesReadByChapterBatchEqualTheOldPerChapterLists() throws Exception {
        try (SqlSession session = openSession("read_path_nodes", CmsTopicNodeMapper.class)) {
            Connection c = session.getConnection();
            String base = read("sql/base_schema_20260818.sql");
            exec(c, "SET SESSION sql_mode=''");
            for (String table : new String[]{"cms_topic_node", "merchant_chapter_offer"}) {
                exec(c, "DROP TABLE IF EXISTS " + table, ddl(base, table));
            }
            if (!hasColumn(c, "merchant_chapter_offer", "withdraw_reason")) {
                exec(c, "ALTER TABLE merchant_chapter_offer ADD COLUMN withdraw_reason VARCHAR(255) NULL");
            }
            if (!hasColumn(c, "cms_topic_node", "unlock_after_node_id")) {
                exec(c, "ALTER TABLE cms_topic_node ADD COLUMN unlock_after_node_id BIGINT NULL");
            }
            // 并列 / 空 sort_id、隐藏站、待审商家站、已退出商家站、别的主题的章
            for (int chapter = 1; chapter <= 3; chapter++) {
                for (int n = 0; n < 8; n++) {
                    exec(c, "INSERT INTO cms_topic_node(id,topic_id,chapter_id,name,status,sort_id,merchant_member_id,node_audit_status) VALUES ("
                            + (chapter * 100 + n) + ",1," + chapter + ",'n'," + (n == 4 ? 0 : 1) + "," + (n == 7 ? "NULL" : String.valueOf(n / 2))
                            + "," + (n == 2 ? "51" : n == 5 ? "52" : n == 6 ? "53" : "NULL") + "," + (n == 5 ? "0" : n == 2 || n == 6 ? "1" : "NULL") + ")");
                }
            }
            exec(c, "INSERT INTO merchant_chapter_offer(topic_id,chapter_id,merchant_id,perk_id,status,withdraw_reason) VALUES (1,2,53,1,0,'退出')");
            CmsTopicNodeMapper mapper = session.getMapper(CmsTopicNodeMapper.class);
            List<Long> expected = new ArrayList<>();
            for (long chapter = 1; chapter <= 2; chapter++) {
                CmsTopicNode query = new CmsTopicNode();
                query.setChapterId(chapter);
                query.setStatus(1L);
                for (CmsTopicNode node : mapper.selectCmsTopicNodeList(query)) expected.add(node.getId());
            }
            List<Long> actual = mapper.selectPublicNodesByChapterIds(Arrays.asList(1L, 2L), 1L).stream()
                    .map(CmsTopicNode::getId).collect(Collectors.toList());
            assertEquals(11, actual.size(), String.valueOf(actual));
            assertEquals(expected, actual, "站点集合与顺序(含 sort_id 并列)必须与逐章查询一致");
        }
    }

    private static List<Long> ids(Connection c, String sql) throws Exception {
        List<Long> ids = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql.replaceFirst("SELECT id(, \\w+)? FROM", "SELECT * FROM"))) {
            while (rs.next()) ids.add(rs.getLong("id"));
        }
        return ids;
    }

    private static String planKey(Connection c, String sql) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("EXPLAIN " + sql)) {
            rs.next();
            return rs.getString("key");
        }
    }

    private static boolean hasColumn(Connection c, String table, String column) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM information_schema.columns"
                + " WHERE table_schema=DATABASE() AND table_name='" + table + "' AND column_name='" + column + "'")) {
            rs.next();
            return rs.getInt(1) == 1;
        }
    }

    /** 逐条执行迁移;SELECT 断言(前置与末尾回读)必须为 1。 */
    private static void applyMigration(Connection c) throws Exception {
        StringBuilder body = new StringBuilder();
        for (String line : read(MIGRATION).split("\n")) {
            if (!line.trim().startsWith("--")) body.append(line).append('\n');
        }
        try (Statement st = c.createStatement()) {
            for (String sql : ItSchema.splitStatements(body.toString())) {
                if (!sql.trim().startsWith("SELECT")) {
                    st.execute(sql);
                    continue;
                }
                boolean passed;
                try (ResultSet rs = st.executeQuery(sql)) {
                    passed = rs.next() && rs.getInt(1) == 1;
                } catch (java.sql.SQLException rejected) {
                    passed = false;
                }
                assertTrue(passed, "迁移断言未通过: " + sql);
            }
        }
    }

    private static SqlSession openSession(String suite, Class<?>... mappers) throws Exception {
        Configuration cfg = new Configuration(new Environment("it", new JdbcTransactionFactory(), new PooledDataSource(
                "com.mysql.cj.jdbc.Driver", MybatisItDatabase.url(suite), MybatisItDatabase.user(), MybatisItDatabase.password())));
        cfg.getTypeAliasRegistry().registerAliases("com.chengyinhub.business.domain");
        for (Class<?> mapper : mappers) {
            String resource = "mapper/business/" + mapper.getSimpleName() + ".xml";
            try (InputStream in = Thread.currentThread().getContextClassLoader().getResourceAsStream(resource)) {
                new XMLMapperBuilder(in, cfg, resource, cfg.getSqlFragments()).parse();
            }
        }
        return new SqlSessionFactoryBuilder().build(cfg).openSession(true);
    }

    /** 取到 ENGINE 那一行行尾:表注释里可能有分号。 */
    private static String ddl(String sql, String table) {
        Matcher m = Pattern.compile("CREATE TABLE `" + table + "` \\(.*?\\n\\) ENGINE=[^\\n]*;", Pattern.DOTALL).matcher(sql);
        if (!m.find()) throw new IllegalStateException("base_schema 里找不到 " + table);
        return m.group().replaceAll(";$", "");
    }

    private static String read(String relative) throws Exception {
        Path dir = Paths.get("").toAbsolutePath();
        while (dir != null && !Files.exists(dir.resolve("sql/base_schema_20260818.sql"))) dir = dir.getParent();
        if (dir == null) throw new IllegalStateException("找不到仓库根");
        return new String(Files.readAllBytes(dir.resolve(relative)), StandardCharsets.UTF_8);
    }

    private static void exec(Connection c, String... sql) throws Exception {
        try (Statement st = c.createStatement()) {
            for (String s : sql) st.execute(s);
        }
    }
}
