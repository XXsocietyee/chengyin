package com.chengyinhub.business.service.privacy;

import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.MemberDataCopyRequestMapper;
import com.chengyinhub.business.mapper.PersonalDataCopyMapper;
import com.chengyinhub.business.service.IPersonalDataCopyService;
import com.chengyinhub.business.service.impl.PersonalDataCopyServiceImpl;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterAll;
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

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 数据副本在真 MySQL 8 + 真 mapper XML 上：A 的副本里没有 B 的任何一行（B 发给 A 的私信、B 自己的帖/票/地址都不在），
 * 密码 / 哈希 / 第三方 id 原串不出现，分页跨过 500 行，下载只认本人编号、7 天、3 次。
 *
 * <p>表结构：白名单里每张表按仓库 DDL（基线快照 + 全部 migration 的 CREATE/ADD COLUMN）读出的列名与类型建表，
 * 即覆盖测试用的同一份列清单；申请表用本次 migration 原文。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PersonalDataCopyMySqlIT {
    private static final String SUITE = "personal_data_copy";
    private static final long A = 5201L;
    private static final long B = 5202L;
    private static final long C = 5203L;
    private static final Map<String, String> OWNER = Map.ofEntries(
            Map.entry("ums_member_address", "member_id"), Map.entry("consent_record", "member_id"),
            Map.entry("cms_registration", "member_id"), Map.entry("oms_order", "member_id"),
            Map.entry("ums_member_points_detail", "member_id"), Map.entry("roam_stamp", "member_id"),
            Map.entry("community_post", "author_id"), Map.entry("community_post_comment", "author_id"),
            Map.entry("club_post", "author_member_id"), Map.entry("club_post_comment", "member_id"),
            Map.entry("ums_comment", "member_id"), Map.entry("im_message", "sender_id"),
            Map.entry("club_member", "member_id"), Map.entry("community_report_case", "reporter_member_id"),
            Map.entry("roam_shop_visit", "member_id"), Map.entry("member_visited_poi", "member_id"));

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private PersonalDataCopyServiceImpl service;
    private MemberDataCopyRequestMapper requestMapper;
    private Map<String, Map<String, String>> tables;
    private long nextId = 100;

    @BeforeAll
    void start() throws Exception {
        assertEquals("127.0.0.1", MybatisItDatabase.host(), "只允许显式本机 scratch");
        dataSource = new DriverManagerDataSource(MybatisItDatabase.url(SUITE), MybatisItDatabase.user(),
                MybatisItDatabase.password());
        db = new JdbcTemplate(dataSource);
        String version = db.queryForObject("select version()", String.class);
        assertTrue(version != null && version.startsWith("8.0."), "必须使用 MySQL 8.0,实际 " + version);
        tables = PersonalDataCopyCatalogCoverageTest.listedTableColumns();
        for (Map.Entry<String, Map<String, String>> table : tables.entrySet()) {
            List<String> defs = new ArrayList<>();
            for (Map.Entry<String, String> column : table.getValue().entrySet()) {
                defs.add("`" + column.getKey() + "` " + column.getValue()
                        + ("id".equals(column.getKey()) ? " NOT NULL PRIMARY KEY" : " NULL"));
            }
            db.execute("CREATE TABLE `" + table.getKey() + "` (" + String.join(", ", defs) + ")");
        }
        ResourceDatabasePopulator migration = new ResourceDatabasePopulator(new FileSystemResource(
                RepoSchemaColumns.repoRoot().resolve("chengyinhub-admin/sql/migration_20261222_personal_data_copy.sql").toFile()));
        migration.execute(dataSource);
        migration.execute(dataSource); // 可重复执行

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setMapperLocations(new ClassPathResource("mapper/business/PersonalDataCopyMapper.xml"),
                new ClassPathResource("mapper/business/MemberDataCopyRequestMapper.xml"));
        SqlSessionTemplate sql = new SqlSessionTemplate(factory.getObject());
        requestMapper = sql.getMapper(MemberDataCopyRequestMapper.class);
        service = new PersonalDataCopyServiceImpl(requestMapper, sql.getMapper(PersonalDataCopyMapper.class));
        seed();
    }

    @AfterAll
    void stop() {
        db.execute("drop database `" + MybatisItDatabase.databaseName(SUITE) + "`");
    }

    private void seed() {
        for (long member : new long[] {A, B, C}) {
            insert("ums_member", Map.of("id", member, "phone", "1380000" + member, "nickname", tag(member) + "nickname",
                    "password", tag(member) + "password", "wx_open_id", tag(member) + "wx-openid-full",
                    "union_id", tag(member) + "union-full", "login_ip", tag(member) + "ip"));
        }
        for (long member : new long[] {A, B}) {
            for (Map.Entry<String, String> owner : OWNER.entrySet()) {
                insert(owner.getKey(), Map.of(owner.getValue(), member));
            }
        }
        // 别人写给 A 的私信：A 的副本里不能有。
        insert("im_message", Map.of("sender_id", B, "receiver_id", A, "content", "B-wrote-to-A"));
        // A 关注 B、B 关注 A、B 关注 C（与 A 无关）。
        insert("ums_member_follow", Map.of("member_id", A, "follow_member_id", B));
        insert("ums_member_follow", Map.of("member_id", B, "follow_member_id", A));
        insert("ums_member_follow", Map.of("member_id", B, "follow_member_id", C));
        // 分页：A 再发 1100 条，跨过两页边界。
        List<Object[]> batch = new ArrayList<>();
        for (int i = 0; i < 1100; i++) batch.add(new Object[] {nextId++, A, B, "A-bulk-" + i});
        db.batchUpdate("insert into im_message(id,sender_id,receiver_id,content) values (?,?,?,?)", batch);
    }

    /** 未给出的列按类型填上带「A-/B-」前缀的值，便于回读时认出是谁的数据。 */
    private void insert(String table, Map<String, Object> fixed) {
        long owner = ownerOf(table, fixed);
        List<String> names = new ArrayList<>();
        List<Object> values = new ArrayList<>();
        for (Map.Entry<String, String> column : tables.get(table).entrySet()) {
            String name = column.getKey();
            Object value = fixed.containsKey(name) ? fixed.get(name)
                    : "id".equals(name) ? Long.valueOf(nextId++) : sample(column.getValue(), tag(owner) + name);
            names.add("`" + name + "`");
            values.add(value);
        }
        db.update("insert into `" + table + "` (" + String.join(",", names) + ") values ("
                + String.join(",", java.util.Collections.nCopies(names.size(), "?")) + ")", values.toArray());
    }

    private long ownerOf(String table, Map<String, Object> fixed) {
        if ("ums_member".equals(table)) return (Long) fixed.get("id");
        if ("ums_member_follow".equals(table)) return (Long) fixed.get("member_id");
        return (Long) fixed.get(OWNER.get(table));
    }

    private static String tag(long member) {
        return member == A ? "A-" : member == B ? "B-" : "C-";
    }

    private static Object sample(String type, String text) {
        String t = type.toLowerCase(Locale.ROOT);
        if (t.startsWith("json")) return "[]";
        if (t.contains("int")) return 1;
        if (t.startsWith("decimal") || t.startsWith("double") || t.startsWith("float")) return 1;
        if (t.startsWith("datetime") || t.startsWith("timestamp")) return new java.sql.Timestamp(System.currentTimeMillis());
        if (t.startsWith("date")) return java.sql.Date.valueOf("2026-12-01");
        if (t.startsWith("time")) return "10:00:00";
        if (t.startsWith("bit")) return 1;
        Matcher len = Pattern.compile("\\((\\d+)").matcher(t);
        int max = len.find() ? Integer.parseInt(len.group(1)) : 200;
        return text.length() > max ? text.substring(0, max) : text;
    }

    private JsonNode copyOf(long member) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        service.writeCopy(member, out);
        return new ObjectMapper().readTree(out.toString(StandardCharsets.UTF_8));
    }

    @Test
    void copyHoldsOnlyTheMembersOwnRowsAndNeverAnotherPersonsData() throws Exception {
        JsonNode copy = copyOf(A);
        assertTrue(copy.get("complete").asBoolean());
        List<String> leaks = new ArrayList<>();
        collect(copy.get("sections"), "", leaks);
        assertEquals(List.of("following/rows/0/nickname=B-nickname", "followers/rows/0/nickname=B-nickname"), leaks,
                "A 的副本里出现了别人的数据(只允许关注段里对方的公开昵称)");

        for (PersonalDataCopyCatalog.Section section : PersonalDataCopyCatalog.sections()) {
            JsonNode rows = copy.at("/sections/" + section.key() + "/rows");
            int expected = switch (section.key()) {
                case "signInMethods" -> 5;
                case "messagesSent" -> 1101;
                default -> 1;
            };
            assertEquals(expected, rows.size(), "段 " + section.key() + " 行数");
        }
        assertEquals(B, copy.at("/sections/following/rows/0/follow_member_id").asLong());
        assertEquals(B, copy.at("/sections/followers/rows/0/member_id").asLong());
    }

    @Test
    void secretsHashesAndFullProviderIdsNeverAppear() throws Exception {
        String text = new ObjectMapper().writeValueAsString(copyOf(A));
        for (String forbidden : List.of("A-password", "A-wx-openid-full", "A-union-full", "A-ip", "A-verification_code",
                "A-qrcode_url", "A-phone_hash", "A-request_hash", "A-payload_hash", "A-claim_fingerprint",
                "A-request_fingerprint", "A-mark", "A-receiver_id")) {
            assertFalse(text.contains(forbidden), "副本里不得出现 " + forbidden);
        }
        JsonNode phone = copyOf(A).at("/sections/signInMethods/rows/0");
        assertEquals("phone", phone.get("method").asText());
        assertEquals("138****5201", phone.get("value").asText());
    }

    @Test
    void downloadIsOnlyForTheSameMemberSevenDaysAndThreeTimes() {
        IPersonalDataCopyService.Status mine = service.request(A, "it-request-a");
        IPersonalDataCopyService.Status theirs = service.request(B, "it-request-b");
        assertEquals(mine.requestNo(), service.request(A, "it-request-a").requestNo(), "同一幂等键回放同一申请");

        PersonalDataCopyException foreign = assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(A, theirs.requestNo()));
        assertEquals("DATA_COPY_NOT_FOUND", foreign.getErrorCode());
        for (int i = 0; i < 3; i++) service.openDownload(A, mine.requestNo());
        assertEquals("DATA_COPY_DOWNLOAD_LIMIT", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(A, mine.requestNo())).getErrorCode());
        assertEquals("USED_UP", service.status(A).state());
        assertEquals(0, db.queryForObject("select download_count from member_data_copy_request where request_no=?",
                Integer.class, theirs.requestNo()), "别人的申请次数不受影响");

        db.update("update member_data_copy_request set expires_at = now(3) - interval 1 second where request_no=?",
                theirs.requestNo());
        assertEquals("DATA_COPY_EXPIRED", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(B, theirs.requestNo())).getErrorCode());
        assertEquals(0, db.queryForObject("select count(*) from member_data_copy_request where member_id=? and "
                + "last_downloaded_at is not null", Integer.class, B));
    }

    /** 字符串叶子里凡以别人的前缀开头的都记下来（路径=值）。 */
    private static void collect(JsonNode node, String path, List<String> out) {
        if (node.isObject()) {
            Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> field = fields.next();
                collect(field.getValue(), path.isEmpty() ? field.getKey() : path + "/" + field.getKey(), out);
            }
        } else if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) collect(node.get(i), path + "/" + i, out);
        } else if (node.isTextual() && (node.asText().startsWith("B-") || node.asText().startsWith("C-"))) {
            out.add(path + "=" + node.asText());
        }
    }
}
