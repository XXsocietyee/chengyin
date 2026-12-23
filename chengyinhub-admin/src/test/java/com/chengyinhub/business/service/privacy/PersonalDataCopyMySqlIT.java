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
    private static final String SESSION_A = "a-session-token";
    private static final String SESSION_B = "b-session-token";
    private static final Map<String, String> OWNER = Map.ofEntries(
            Map.entry("ums_member_address", "member_id"), Map.entry("consent_record", "member_id"),
            Map.entry("cms_registration", "member_id"), Map.entry("oms_order", "member_id"),
            Map.entry("ums_member_points_detail", "member_id"), Map.entry("roam_stamp", "member_id"),
            Map.entry("community_post", "author_id"), Map.entry("community_post_comment", "author_id"),
            Map.entry("club_post", "author_member_id"), Map.entry("club_post_comment", "member_id"),
            Map.entry("ums_comment", "member_id"), Map.entry("im_message", "sender_id"),
            Map.entry("club_member", "member_id"), Map.entry("community_report_case", "reporter_member_id"),
            Map.entry("roam_shop_visit", "member_id"), Map.entry("member_visited_poi", "member_id"),
            Map.entry("biz_event_log", "member_id"), Map.entry("tms_browse_record", "member_id"),
            Map.entry("member_interest_profile", "member_id"), Map.entry("cms_support_ticket", "member_id"),
            Map.entry("roam_session", "member_id"), Map.entry("track_draft", "member_id"),
            Map.entry("member_time_capsule", "member_id"), Map.entry("ums_member_withdrawal", "member_id"),
            Map.entry("member_cash_withdraw", "member_id"), Map.entry("ums_member_balance_detail", "member_id"),
            Map.entry("refund_application", "member_id"), Map.entry("platform_pass_order", "member_id"),
            Map.entry("platform_pass_membership", "member_id"), Map.entry("workshop_order", "buyer_id"),
            Map.entry("explore_bundle_order", "holder_member_id"), Map.entry("marketing_product_order", "member_id"));
    /** 会话名查询要读的表(不在副本白名单里,只用来给群聊写群名)。 */
    private static final List<String> LOOKUP_TABLES = List.of("im_conversation", "play_team", "roam_hangout", "club");
    private static final String PII_KEY = java.util.Base64.getEncoder().encodeToString(new byte[32]);
    private final com.chengyinhub.business.security.WithdrawalPiiProtector pii =
            new com.chengyinhub.business.security.WithdrawalPiiProtector(PII_KEY);

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private PersonalDataCopyServiceImpl service;
    private MemberDataCopyRequestMapper requestMapper;
    private SqlSessionTemplate sql;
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
        tables = new java.util.LinkedHashMap<>(PersonalDataCopyCatalogCoverageTest.listedTableColumns());
        List<RepoSchemaColumns.Source> sources = RepoSchemaColumns.repoSources();
        for (String lookup : LOOKUP_TABLES) tables.put(lookup, RepoSchemaColumns.columns(sources, lookup));
        for (Map.Entry<String, Map<String, String>> table : tables.entrySet()) {
            List<String> defs = new ArrayList<>();
            for (Map.Entry<String, String> column : table.getValue().entrySet()) {
                defs.add("`" + column.getKey() + "` " + column.getValue()
                        + ("id".equals(column.getKey()) ? " NOT NULL PRIMARY KEY" : " NULL"));
            }
            // 仓库里的二级索引照建(select 里 force index 点名的索引必须在);唯一索引建成普通索引,种子值可以重复。
            for (String index : RepoSchemaColumns.indexes(sources, table.getKey()).values()) {
                defs.add(index.replaceFirst("^UNIQUE ", ""));
            }
            db.execute("CREATE TABLE `" + table.getKey() + "` (" + String.join(", ", defs) + ")");
        }
        ResourceDatabasePopulator migration = new ResourceDatabasePopulator(new FileSystemResource(
                RepoSchemaColumns.repoRoot().resolve("chengyinhub-admin/sql/migration_20261222_personal_data_copy.sql").toFile()));
        migration.execute(dataSource);
        migration.execute(dataSource); // 可重复执行
        // 读路径索引(使用记录与客服工单两段的 select 指定了索引,没有就会被 MySQL 拒绝)。
        for (String indexes : new String[] {"migration_20261222_personal_data_copy_indexes.sql",
                "migration_20261223_personal_data_copy_usage_indexes.sql",
                "migration_20261224_personal_data_copy_refund_index.sql"}) {
            new ResourceDatabasePopulator(new FileSystemResource(
                    RepoSchemaColumns.repoRoot().resolve("chengyinhub-admin/sql/" + indexes).toFile())).execute(dataSource);
        }

        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setMapperLocations(new ClassPathResource("mapper/business/PersonalDataCopyMapper.xml"),
                new ClassPathResource("mapper/business/MemberDataCopyRequestMapper.xml"));
        sql = new SqlSessionTemplate(factory.getObject());
        requestMapper = sql.getMapper(MemberDataCopyRequestMapper.class);
        service = new PersonalDataCopyServiceImpl(requestMapper, sql.getMapper(PersonalDataCopyMapper.class),
                new org.springframework.jdbc.datasource.DataSourceTransactionManager(dataSource));
        org.springframework.test.util.ReflectionTestUtils.setField(service, "withdrawalPii", pii);
        seed();
    }

    private <T> T sqlMapper(Class<T> type) {
        return sql.getMapper(type);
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
        // 门票权益没有 member_id:挂在各自的报名行上。
        for (long member : new long[] {A, B}) {
            Long registration = db.queryForObject("select id from cms_registration where member_id=?", Long.class, member);
            insert("registration_entitlement", Map.of("registration_id", registration));
        }
        // 提现资料:迁移后的行只有密文(明文列为空),副本里解密给本人;卡号只给末 4 位。
        for (long member : new long[] {A, B}) {
            db.update("update ums_member_withdrawal set realname=null, bank_name=null, mobilephone=null, bank_account=null,"
                            + " realname_enc=?, bank_name_enc=?, mobilephone_enc=?, bank_account_enc=? where member_id=?",
                    pii.encrypt(tag(member) + "real-name"), pii.encrypt(tag(member) + "bank"),
                    pii.encrypt("1390000" + member), pii.encrypt("622200001111" + member), member);
        }
        // JSON 列:写入方以后多加的键(或别人的 id、业务方的结算数据)不得带进副本;副本只放列出的键。
        for (long member : new long[] {A, B}) {
            db.update("update roam_session set finish_result_json=? where member_id=?", "{\"totalXp\":7,\"zone\":\"" + tag(member)
                    + "zone\",\"badgeDelivery\":{\"memberId\":\"B-badge-owner\"},\"shopMedal\":{\"shop\":\"B-shop-medal\"}}", member);
            db.update("update track_draft set waypoint_json=? where member_id=?", "[{\"name\":\"" + tag(member)
                    + "stop\",\"lng\":121.4,\"lat\":31.2,\"friend\":\"B-friend-in-waypoint\"}]", member);
            db.update("update marketing_product_order set product_snapshot_json=? where member_id=?", "{\"productName\":\""
                    + tag(member) + "product\",\"costPrice\":\"B-cost-price\",\"items\":[{\"topicId\":3,"
                    + "\"topicTitle\":\"" + tag(member) + "topic\",\"settlementShare\":\"B-settlement-share\"}]}", member);
        }
        // 会话:默认种子里私信的 conversation_id 都是 1(单聊);A 再在俱乐部群里发一条。
        db.update("insert into im_conversation(id,type,biz_key) values (1,1,'single_x'),(2,4,'club_77')");
        db.update("insert into club(id,name) values (77,'Running club')");
        db.update("insert into im_message(id,sender_id,conversation_id,content) values (?,?,?,?)", nextId++, A, 2L, "A-in-group");
        // 别人写给 A 的私信：A 的副本里不能有。
        insert("im_message", Map.of("sender_id", B, "receiver_id", A, "content", "B-wrote-to-A"));
        // A 关注 B、B 关注 A、B 关注 C（与 A 无关）。
        insert("ums_member_follow", Map.of("member_id", A, "follow_member_id", B));
        insert("ums_member_follow", Map.of("member_id", B, "follow_member_id", A));
        insert("ums_member_follow", Map.of("member_id", B, "follow_member_id", C));
        // 游客提交的工单 member_id = 0:无法对上本人,谁的副本里都不能有。
        insert("cms_support_ticket", Map.of("member_id", 0L, "content", "C-guest-ticket", "contact", "C-guest-contact"));
        // 使用记录:A 再有 1200 条事件,跨过两页边界(按 (member_id, id) 索引翻页)。
        List<Object[]> events = new ArrayList<>();
        for (int i = 0; i < 1200; i++) events.add(new Object[] {nextId++, A, "content_view", "A-event-" + i});
        db.batchUpdate("insert into biz_event_log(id,member_id,event_name,idempotency_key,occurred_at) values (?,?,?,?,now())", events);
        // 路径查询串里的邀请码 / 分享令牌 / 别人的 id:副本只给 ? 与 # 之前的部分。
        db.update("insert into biz_event_log(id,member_id,event_name,page_path,properties_json,occurred_at) values (?,?,?,?,?,now())",
                nextId++, A, "content_share", "/pages/topic/detail?inviteCode=INV-SECRET&fromMember=" + B + "#SHARE-TOKEN",
                "{\"target\":\"/pages/club/join?code=JOIN-SECRET\"}");
        db.update("insert into im_message(id,sender_id,receiver_id,content,extra_json) values (?,?,?,?,?)",
                nextId++, A, B, "A-card", "{\"path\":\"/pages/activity/detail?id=9&invite=CARD-SECRET\"}");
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
        if ("registration_entitlement".equals(table)) {
            return db.queryForObject("select member_id from cms_registration where id=?", Long.class, fixed.get("registration_id"));
        }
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
        String text = new ObjectMapper().writeValueAsString(copy);
        for (String foreign : List.of("B-real-name", "B-bank", "1390000" + B, "622200001111" + B)) {
            assertFalse(text.contains(foreign), "B 的提现资料不得出现:" + foreign);
        }

        for (PersonalDataCopyCatalog.Section section : PersonalDataCopyCatalog.sections()) {
            JsonNode rows = copy.at("/sections/" + section.key() + "/rows");
            int expected = switch (section.key()) {
                case "signInMethods" -> 5;
                case "messagesSent" -> 1103;
                case "usageEvents" -> 1202;
                default -> 1;
            };
            assertEquals(expected, rows.size(), "段 " + section.key() + " 行数");
        }
        // 别人:关注只给公开昵称与日期,举报不给被举报的是谁,私信不给会话 id。
        for (String key : List.of("following", "followers")) {
            JsonNode follow = copy.at("/sections/" + key + "/rows/0");
            assertEquals(List.of("create_time", "nickname"), fieldNames(follow), key);
        }
        assertFalse(copy.at("/sections/reportsMade/rows/0").has("target_id"));
        assertFalse(copy.at("/sections/reportsMade/rows/0").has("decision_summary"));
        JsonNode messages = copy.at("/sections/messagesSent/rows");
        assertFalse(messages.get(0).has("conversation_id"));
        assertEquals("其他用户 / another member", messages.get(0).get("conversation").asText());
        boolean group = false;
        for (JsonNode message : messages) {
            if ("A-in-group".equals(message.get("content").asText())) {
                assertEquals("Running club", message.get("conversation").asText());
                group = true;
            }
        }
        assertTrue(group, "群里的消息写群名");
        // 本人的提现资料:解密后给本人,卡号只给末 4 位;门票权益经报名行联查。
        JsonNode withdrawal = copy.at("/sections/withdrawals/rows/0");
        assertEquals("A-real-name", withdrawal.get("realname").asText());
        assertEquals("A-bank", withdrawal.get("bank_name").asText());
        assertEquals("1390000" + A, withdrawal.get("mobilephone").asText());
        assertEquals("****" + (A % 10000), withdrawal.get("bank_account").asText());
        assertFalse(text.contains("622200001111" + A) || text.contains("\"v1:"), "卡号全号与密文都不写");
        assertEquals(db.queryForObject("select r.id from cms_registration r where r.member_id=?", Long.class, A),
                copy.at("/sections/ticketEntitlements/rows/0/registration_id").asLong());
        assertTrue(copy.get("maskedValues").asText().contains("如需完整信息，请联系客服"));
        // JSON 列只放列出的键;退款不给主理人的会员号。
        assertEquals("{\"zone\":\"A-zone\",\"totalXp\":7}", copy.at("/sections/walks/rows/0/finish_result_json").asText());
        assertEquals("[{\"name\":\"A-stop\",\"lng\":121.4,\"lat\":31.2}]", copy.at("/sections/tracks/rows/0/waypoint_json").asText());
        assertEquals("{\"productName\":\"A-product\",\"items\":[{\"topicId\":3,\"topicTitle\":\"A-topic\"}]}",
                copy.at("/sections/productOrders/rows/0/product_snapshot_json").asText());
        assertFalse(copy.at("/sections/refunds/rows/0").has("owner_id") || copy.at("/sections/refunds/rows/0").has("merchant_id"));
        assertTrue(copy.get("notice").asText().contains("文件包含个人信息，请妥善保管"));
    }

    /** 退款段不点名索引:迁移建的索引在时能读,库里早有别名的同形索引(迁移因此跳过)时也能读,且都走会员索引。 */
    @Test
    void refundsReadWithTheMigrationIndexAndWithAnOlderIndexOfTheSameShapeUnderAnotherName() throws Exception {
        assertEquals("idx_refund_application_member_id", refundPlanKey());
        assertEquals(1, copyOf(A).at("/sections/refunds/rows").size());
        db.execute("ALTER TABLE refund_application DROP INDEX idx_refund_application_member_id");
        db.execute("ALTER TABLE refund_application ADD INDEX idx_refund_member_legacy (member_id)");
        new ResourceDatabasePopulator(new FileSystemResource(RepoSchemaColumns.repoRoot()
                .resolve("chengyinhub-admin/sql/migration_20261224_personal_data_copy_refund_index.sql").toFile())).execute(dataSource);
        assertEquals(0, db.queryForObject("select count(*) from information_schema.statistics where table_schema=database()"
                + " and table_name='refund_application' and index_name='idx_refund_application_member_id'", Integer.class),
                "已有同形索引:迁移跳过");
        assertEquals("idx_refund_member_legacy", refundPlanKey());
        JsonNode copy = copyOf(A);
        assertTrue(copy.get("complete").asBoolean());
        assertEquals(1, copy.at("/sections/refunds/rows").size());
    }

    private String refundPlanKey() {
        return String.valueOf(db.queryForList("EXPLAIN select id from refund_application where member_id = ? and id > ? order by id limit 500",
                A, 0L).get(0).get("key"));
    }

    private static List<String> fieldNames(JsonNode node) {
        List<String> names = new ArrayList<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }

    @Test
    void secretsHashesAndFullProviderIdsNeverAppear() throws Exception {
        String text = new ObjectMapper().writeValueAsString(copyOf(A));
        for (String forbidden : List.of("A-password", "A-wx-openid-full", "A-union-full", "A-verification_code",
                "A-qrcode_url", "A-phone_hash", "A-request_hash", "A-payload_hash", "A-claim_fingerprint",
                "A-request_fingerprint", "A-mark", "A-receiver_id",
                // 使用记录与工单:设备/网络、他人 id、技术列
                "A-creator_weights_json", "A-anonymous_id",
                "A-session_id", "A-event-0", "A-actor_scope",
                // 本人行里的风控 / 审核 / 后台字段(与本人 IP 同一行):不放
                "A-check_trace", "A-review_reason", "A-priority_snapshot", "A-author_approval_state", "A-hide_lane",
                "A-policy_version", "A-anonymity_policy",
                // 页面路径与 JSON 里路径的查询串
                "INV-SECRET", "fromMember", "SHARE-TOKEN", "JOIN-SECRET", "CARD-SECRET")) {
            assertFalse(text.contains(forbidden), "副本里不得出现 " + forbidden);
        }
        // 本人自己的 IP 与设备文字:登录 IP、同意时的 IP、浏览详情页的 IP 与设备、提交工单时的 IP 都在副本里。
        JsonNode own = copyOf(A);
        assertEquals("A-ip", own.at("/sections/profile/rows/0/login_ip").asText());
        assertEquals("A-ip_address", own.at("/sections/consents/rows/0/ip_address").asText());
        assertEquals("A-ip_address", own.at("/sections/pageViews/rows/0/ip_address").asText());
        assertEquals("A-user_agent", own.at("/sections/pageViews/rows/0/user_agent").asText());
        assertEquals("A-source_ip", own.at("/sections/supportTickets/rows/0/source_ip").asText());
        // 同一行里的风控 / 审核 / 后台 / 他人字段:按目录里 INTERNAL_RISK、STAFF、OTHER_PERSON 逐列检查,
        // 种子把每个文字列写成 "A-<列名>",出现即说明某一列被放进了副本。
        for (PersonalDataCopyCatalog.Section section : PersonalDataCopyCatalog.sections()) {
            for (PersonalDataCopyCatalog.Column column : section.columns()) {
                if (column.included()) continue;
                PersonalDataCopyCatalog.Reason reason = column.reason();
                if (reason != PersonalDataCopyCatalog.Reason.INTERNAL_RISK && reason != PersonalDataCopyCatalog.Reason.STAFF
                        && reason != PersonalDataCopyCatalog.Reason.OTHER_PERSON) continue;
                String seeded = "A-" + column.name();
                assertFalse(text.matches("(?s).*\"" + java.util.regex.Pattern.quote(seeded) + "\".*"),
                        section.key() + "." + column.name() + "(" + reason + ")不得出现在副本里");
            }
        }
        // 别人的地址:B 的同名列值("B-ip_address" 等)由 copyHoldsOnlyTheMembersOwnRows… 的「凡 B-/C- 开头都算泄露」检查兜住;
        // 这里再点名一次,防止那条检查以后被改窄。
        String all = new ObjectMapper().writeValueAsString(own);
        for (String foreign : List.of("B-ip_address", "B-user_agent", "B-source_ip", "B-ip", "C-guest-contact")) {
            assertFalse(all.contains(foreign), "别人的地址或设备文字不得出现:" + foreign);
        }
        JsonNode phone = copyOf(A).at("/sections/signInMethods/rows/0");
        assertEquals("phone", phone.get("method").asText());
        assertEquals("13800005201", phone.get("value").asText(), "本人手机号完整给出");
    }

    @Test
    void downloadIsOnlyForTheSameMemberSevenDaysAndThreeTimes() {
        IPersonalDataCopyService.Status mine = service.request(A, "it-request-a", SESSION_A, "SMS");
        IPersonalDataCopyService.Status theirs = service.request(B, "it-request-b", SESSION_B, "SMS");
        assertEquals(mine.requestNo(), service.request(A, "it-request-a", SESSION_A, "SMS").requestNo(), "同一幂等键回放同一申请");

        PersonalDataCopyException foreign = assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(A, theirs.requestNo(), SESSION_A));
        assertEquals("DATA_COPY_NOT_FOUND", foreign.getErrorCode());
        // B 的会话拿 A 的编号：仍是「没有这次申请」（不是 OTHER_SESSION，不泄露编号存在）。
        assertEquals("DATA_COPY_NOT_FOUND", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(B, mine.requestNo(), SESSION_A)).getErrorCode());
        for (int i = 0; i < 3; i++) service.openDownload(A, mine.requestNo(), SESSION_A);
        assertEquals("DATA_COPY_DOWNLOAD_LIMIT", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(A, mine.requestNo(), SESSION_A)).getErrorCode());
        assertEquals("USED_UP", service.status(A, SESSION_A).state());
        assertEquals(0, db.queryForObject("select download_count from member_data_copy_request where request_no=?",
                Integer.class, theirs.requestNo()), "别人的申请次数不受影响");

        db.update("update member_data_copy_request set expires_at = now(3) - interval 1 second where request_no=?",
                theirs.requestNo());
        assertEquals("DATA_COPY_EXPIRED", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(B, theirs.requestNo(), SESSION_B)).getErrorCode());
        assertEquals(0, db.queryForObject("select count(*) from member_data_copy_request where member_id=? and "
                + "last_downloaded_at is not null", Integer.class, B));
    }

    @Test
    void onlyTheSessionThatGaveTheProofDownloadsAndADroppedDownloadIsGivenBack() {
        db.update("delete from member_data_copy_request where member_id=?", C);
        IPersonalDataCopyService.Status mine = service.request(C, "it-request-c", "c-phone-session", "SMS");
        assertEquals(64, db.queryForObject("select length(proof_session_hash) from member_data_copy_request where request_no=?",
                Integer.class, mine.requestNo()));
        assertEquals(0, db.queryForObject("select count(*) from member_data_copy_request where proof_session_hash like ?",
                Integer.class, "%c-phone-session%"), "库里只有哈希，没有会话令牌");

        // 同一会员的另一个会话（另一台设备 / 被盗的旧会话）：看得到申请，但下载不了，也不占次数。
        assertFalse(service.status(C, "c-other-session").downloadableHere());
        assertEquals("DATA_COPY_OTHER_SESSION", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(C, mine.requestNo(), "c-other-session")).getErrorCode());
        assertEquals(0, downloads(mine.requestNo()));

        // 做确认的会话：下载、断线退回、再下载。
        assertTrue(service.status(C, "c-phone-session").downloadableHere());
        long id = service.openDownload(C, mine.requestNo(), "c-phone-session");
        assertEquals(1, downloads(mine.requestNo()));
        service.refundDownload(C, id);
        service.refundDownload(B, id); // 别人的 id 退不动
        assertEquals(0, downloads(mine.requestNo()));
        service.refundDownload(C, id); // 不会减成负数
        assertEquals(0, downloads(mine.requestNo()));
        service.openDownload(C, mine.requestNo(), "c-phone-session");
        assertEquals(1, downloads(mine.requestNo()));

        // 重装 / 重新登录后的新会话：可以重新申请（受 30 天 3 次限制），新申请只给新会话。
        IPersonalDataCopyService.Status again = service.request(C, "it-request-c-reinstall", "c-new-session", "SMS");
        assertTrue(again.downloadableHere());
        assertFalse(again.requestNo().equals(mine.requestNo()));
        service.openDownload(C, again.requestNo(), "c-new-session");
    }

    @Test
    void onlyDownloadedRequestsCountAndAnUnusedOneIsGivenAgainForTheNewSession() {
        long member = 5298L;
        insert("ums_member", Map.of("id", member, "nickname", "A-limits"));
        // 两份下载过的 + 一份过期没下载过的:后者不算,还能再申请一份。
        seedRequest(member, "used-1", 1, 5);
        seedRequest(member, "used-2", 1, 5);
        seedRequest(member, "expired-unused", 0, -1);
        IPersonalDataCopyService.Status third = service.request(member, "it-limit-3", "limit-session-1", "SMS");
        assertEquals("READY", third.state());
        // 第三份还没下载:再申请(新会话,确认照样做过)回的是同一份,改绑到新会话,不新建。
        IPersonalDataCopyService.Status again = service.request(member, "it-limit-4", "limit-session-2", "SMS");
        assertEquals(third.requestNo(), again.requestNo());
        assertTrue(again.downloadableHere());
        assertEquals("DATA_COPY_OTHER_SESSION", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(member, third.requestNo(), "limit-session-1")).getErrorCode(), "旧会话不再能下");
        assertEquals(4, db.queryForObject("select count(*) from member_data_copy_request where member_id=?", Integer.class, member));
        // 第三份下载过之后就是 3 份:再申请被拒。
        service.openDownload(member, third.requestNo(), "limit-session-2");
        assertEquals("DATA_COPY_REQUEST_LIMIT", assertThrows(PersonalDataCopyException.class,
                () -> service.request(member, "it-limit-5", "limit-session-2", "SMS")).getErrorCode());
        // 下载断了退回次数:又变成没下载过的那一份,再申请拿回它。
        long id = db.queryForObject("select id from member_data_copy_request where request_no=?", Long.class, third.requestNo());
        service.refundDownload(member, id);
        assertEquals(third.requestNo(), service.request(member, "it-limit-6", "limit-session-3", "SMS").requestNo());
    }

    private void seedRequest(long member, String clientRequestId, int downloads, int expiresInDays) {
        db.update("insert into member_data_copy_request(member_id,request_no,client_request_id,proof_session_hash,requested_at,"
                        + "expires_at,max_downloads,download_count) values (?,?,?,?,now(3) - interval 1 day,"
                        + "now(3) + interval ? day,3,?)", member, String.format("%032d", nextId++), clientRequestId,
                "0".repeat(64), expiresInDays, downloads);
    }

    /**
     * 同一会员的 N 个申请同时到达(已有两份下载过的):每个都先找「没下载过的那一份」再计数、插入。没有 ums_member
     * 行锁时它们会一起找不到、一起读到「不到 3」,各插一份;有锁时排队:第一个插入第三份,其余拿回这同一份。
     * 用栅栏把它们卡在「查找之后、插入之前」:有锁时后到的根本到不了查找,栅栏等满 2 秒后放行。
     */
    @Test
    void concurrentRequestsCannotPassTheThirtyDayLimitTogether() throws Exception {
        long member = 5299L;
        insert("ums_member", Map.of("id", member, "nickname", "A-race"));
        seedRequest(member, "race-used-1", 1, 5);
        seedRequest(member, "race-used-2", 1, 5);
        int parallel = 6;
        java.util.concurrent.CyclicBarrier afterCount = new java.util.concurrent.CyclicBarrier(parallel);
        MemberDataCopyRequestMapper paused = (MemberDataCopyRequestMapper) java.lang.reflect.Proxy.newProxyInstance(
                MemberDataCopyRequestMapper.class.getClassLoader(), new Class<?>[] {MemberDataCopyRequestMapper.class},
                (proxy, method, args) -> {
                    Object result;
                    try {
                        result = method.invoke(requestMapper, args);
                    } catch (java.lang.reflect.InvocationTargetException e) {
                        throw e.getCause();
                    }
                    if ("selectUnusedValid".equals(method.getName())) {
                        try {
                            afterCount.await(2, java.util.concurrent.TimeUnit.SECONDS);
                        } catch (java.util.concurrent.TimeoutException | java.util.concurrent.BrokenBarrierException e) {
                            // 有锁时凑不齐，超时后继续。
                        }
                    }
                    return result;
                });
        PersonalDataCopyServiceImpl racing = new PersonalDataCopyServiceImpl(paused,
                sqlMapper(PersonalDataCopyMapper.class),
                new org.springframework.jdbc.datasource.DataSourceTransactionManager(dataSource));
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(parallel);
        List<java.util.concurrent.Future<String>> outcomes = new ArrayList<>();
        for (int i = 0; i < parallel; i++) {
            String requestId = "it-race-" + i;
            outcomes.add(pool.submit(() -> {
                try {
                    racing.request(member, requestId, "race-session", "SMS");
                    return "OK";
                } catch (PersonalDataCopyException e) {
                    return e.getErrorCode();
                }
            }));
        }
        List<String> results = new ArrayList<>();
        for (java.util.concurrent.Future<String> outcome : outcomes) results.add(outcome.get(60, java.util.concurrent.TimeUnit.SECONDS));
        pool.shutdown();
        assertEquals(3, db.queryForObject("select count(*) from member_data_copy_request where member_id=?",
                Integer.class, member), "同时到达也只多出一份申请：" + results);
        assertEquals(1, db.queryForObject("select count(*) from member_data_copy_request where member_id=? and download_count=0",
                Integer.class, member), "没下载过的只有一份");
        assertEquals(parallel, results.stream().filter("OK"::equals).count(), String.valueOf(results));
    }

    private int downloads(String requestNo) {
        return db.queryForObject("select download_count from member_data_copy_request where request_no=?",
                Integer.class, requestNo);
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
