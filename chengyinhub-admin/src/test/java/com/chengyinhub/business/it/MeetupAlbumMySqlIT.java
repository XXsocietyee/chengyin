package com.chengyinhub.business.it;

import com.chengyinhub.business.domain.ImBlock;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import com.chengyinhub.business.service.album.MeetupAlbumErasure;
import com.chengyinhub.business.service.album.MeetupAlbumException;
import com.chengyinhub.business.service.album.MeetupAlbumFilePurger;
import com.chengyinhub.business.service.album.MeetupAlbumFiles;
import com.chengyinhub.business.service.album.MeetupAlbumRetention;
import com.chengyinhub.business.service.album.MeetupAlbumService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 活动相册真库 IT:真实 MySQL + 真实 MeetupAlbumMapper.xml + 本仓库迁移里的建表语句 + Spring 事务。
 * 参与者口径、拉黑、下架即时隐藏、并发、额度、分享链接与注销清除都在这里对真 SQL 断言。
 * 只有存储(OSS)换成内存替身。
 */
class MeetupAlbumMySqlIT {
    private static final String MIGRATION = "sql/migration_20261222_meetup_album.sql";

    // 会员号取不易与其他数字撞上的值,便于断言「回包/审计/日志里不出现请求人」
    static final long HOST = 7_710_001L;
    static final long ALICE = 7_710_011L;      // 已核销的付费参与者(拍摄者)
    static final long BOB = 7_710_022L;        // 免费报名、打过卡的参与者
    static final long CAROL = 7_710_033L;      // 已核销参与者(请求下架的人)
    static final long DAVE = 7_710_044L;       // 已核销参与者
    static final long REFUNDED = 7_710_055L;   // 核销过但已退款
    static final long REFUND_APPROVED = 7_710_066L; // 退款申请已通过
    static final long NO_SHOW = 7_710_077L;    // 付了钱没到场
    static final long STRANGER = 7_710_088L;
    static final long BLOCKED = 7_710_099L;    // 参与者,但与 ALICE 互相拉黑
    static final long ACT = 9_100L;
    static final long OTHER_ACT = 9_200L;

    private JdbcTemplate jdbc;
    private MeetupAlbumService album;
    private MeetupAlbumErasure erasure;
    private FakeFiles files;
    private DataSourceTransactionManager tx;
    private MeetupAlbumFilePurger purger;
    private MeetupAlbumMapper mapper;

    static final class FakeFiles implements MeetupAlbumFiles {
        final List<String> deleted = Collections.synchronizedList(new ArrayList<>());
        volatile boolean failDeletes;
        @Override public String previewUrl(String key) { return "https://files.test/preview/" + key + "?sig=p"; }
        @Override public String originalUrl(String key) { return "https://files.test/original/" + key + "?sig=o"; }
        @Override public void delete(String key) {
            if (failDeletes) throw new IllegalStateException("storage down");
            deleted.add(key);
        }
    }

    @BeforeEach
    void setUp() throws Exception {
        DriverManagerDataSource ds = new DriverManagerDataSource(MybatisItDatabase.url("meetup_album"),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        jdbc = new JdbcTemplate(ds);
        tx = new DataSourceTransactionManager(ds);
        schema();
        fixtures();

        Configuration config = new Configuration(new Environment("meetup-album-it", new SpringManagedTransactionFactory(), ds));
        config.getTypeAliasRegistry().registerAlias("ImBlock", ImBlock.class);
        for (String xml : new String[] { "mapper/business/MeetupAlbumMapper.xml", "mapper/business/ImBlockMapper.xml",
                "mapper/business/BusinessAuditEventMapper.xml" }) {
            try (InputStream input = Resources.getResourceAsStream(xml)) {
                new XMLMapperBuilder(input, config, xml, config.getSqlFragments()).parse();
            }
        }
        SqlSessionTemplate sql = new SqlSessionTemplate(new SqlSessionFactoryBuilder().build(config));
        mapper = sql.getMapper(MeetupAlbumMapper.class);
        files = new FakeFiles();
        purger = new MeetupAlbumFilePurger(mapper, files, tx);
        MeetupAlbumService target = new MeetupAlbumService(mapper, sql.getMapper(ImBlockMapper.class),
                sql.getMapper(BusinessAuditEventMapper.class), files, purger);
        album = transactional(target, MeetupAlbumService.class);
        erasure = new MeetupAlbumErasure(mapper, purger);
    }

    @SuppressWarnings("unchecked")
    private <T> T transactional(T target, Class<T> type) {
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.setProxyTargetClass(true);
        proxy.addAdvice(new TransactionInterceptor(tx, new AnnotationTransactionAttributeSource()));
        return (T) proxy.getProxy();
    }

    private void schema() throws Exception {
        for (String t : new String[] { "meetup_album_photo", "meetup_album_takedown", "meetup_album_takedown_quota",
                "meetup_album_appeal", "meetup_album_share", "meetup_album_file_purge", "meetup_album_retention", "cms_activity",
                "cms_registration", "refund_application", "player_node_progress", "cms_topic_node", "ums_member",
                "im_block", "business_audit_event" }) {
            jdbc.execute("DROP TABLE IF EXISTS " + t);
        }
        // 相册表直接取仓库迁移里的 CREATE TABLE 原文(迁移里的 sys_config / sys_menu 段不在本 IT 范围)
        String text = new String(Files.readAllBytes(Paths.get(MIGRATION)), StandardCharsets.UTF_8);
        StringBuilder noComments = new StringBuilder();
        for (String line : text.split("\n")) {
            if (!line.trim().startsWith("--")) noComments.append(line).append('\n');
        }
        int creates = 0;
        for (String statement : ItSchema.splitStatements(noComments.toString())) {
            if (statement.toUpperCase().startsWith("CREATE TABLE")) {
                jdbc.execute(statement);
                creates++;
            }
        }
        assertEquals(7, creates, "迁移应建 7 张相册表");
        jdbc.execute("CREATE TABLE cms_activity (id BIGINT PRIMARY KEY, member_id BIGINT, topic_id BIGINT, "
                + "title VARCHAR(100), del_flag INT DEFAULT 0, cancel_time DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
        jdbc.execute("CREATE TABLE cms_registration (id BIGINT PRIMARY KEY AUTO_INCREMENT, owner_type INT, owner_id BIGINT, "
                + "member_id BIGINT, registration_status INT, payment_status INT, verification_status INT DEFAULT 0, "
                + "total_amount DECIMAL(10,2)) ENGINE=InnoDB");
        jdbc.execute("CREATE TABLE refund_application (id BIGINT PRIMARY KEY AUTO_INCREMENT, source_type VARCHAR(32), "
                + "source_id BIGINT, status TINYINT, del_flag TINYINT DEFAULT 0) ENGINE=InnoDB");
        jdbc.execute("CREATE TABLE player_node_progress (id BIGINT PRIMARY KEY AUTO_INCREMENT, member_id BIGINT, "
                + "activity_id BIGINT, node_id BIGINT, status TINYINT DEFAULT 1, del_flag INT DEFAULT 0) ENGINE=InnoDB");
        jdbc.execute("CREATE TABLE cms_topic_node (id BIGINT PRIMARY KEY, topic_id BIGINT, name VARCHAR(255), "
                + "longitude VARCHAR(32), latitude VARCHAR(32)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
        jdbc.execute("CREATE TABLE ums_member (id BIGINT PRIMARY KEY, nickname VARCHAR(50), avatar VARCHAR(255)) "
                + "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
        jdbc.execute("CREATE TABLE im_block (id BIGINT PRIMARY KEY AUTO_INCREMENT, member_id BIGINT, blocked_member_id BIGINT, "
                + "create_time DATETIME, UNIQUE KEY uk (member_id, blocked_member_id)) ENGINE=InnoDB");
        jdbc.execute("CREATE TABLE business_audit_event (id BIGINT PRIMARY KEY AUTO_INCREMENT, domain_type VARCHAR(32), "
                + "domain_id BIGINT, owner_member_id BIGINT, actor_type VARCHAR(16), actor_member_id BIGINT, "
                + "actor_role_code VARCHAR(32), action VARCHAR(64), target_type VARCHAR(32), target_id BIGINT, "
                + "relation_id BIGINT, before_json TEXT, after_json TEXT, reason VARCHAR(500), request_id VARCHAR(128), "
                + "create_time DATETIME, UNIQUE KEY uk_req (domain_type, domain_id, action, request_id)) "
                + "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    }

    private void fixtures() {
        jdbc.update("INSERT INTO cms_activity (id, member_id, topic_id, title, del_flag) VALUES (?, ?, 501, '城市夜跑', 0)", ACT, HOST);
        jdbc.update("INSERT INTO cms_activity (id, member_id, topic_id, title, del_flag) VALUES (?, ?, 502, '别的场次', 0)", OTHER_ACT, HOST);
        jdbc.update("INSERT INTO cms_topic_node VALUES (61, 501, '第一站', '121.4', '31.2'), (62, 502, '别处', '0', '0')");
        for (long m : new long[] { HOST, ALICE, BOB, CAROL, DAVE, REFUNDED, REFUND_APPROVED, NO_SHOW, STRANGER, BLOCKED }) {
            jdbc.update("INSERT INTO ums_member VALUES (?, ?, '')", m, "n" + m);
        }
        registration(ALICE, 2, 2, 1);
        registration(BOB, 2, 2, 0);                  // 免费:零元单同样落 payment_status=2
        jdbc.update("INSERT INTO player_node_progress (member_id, activity_id, node_id, status) VALUES (?, ?, 61, 1)", BOB, ACT);
        registration(CAROL, 2, 2, 1);
        registration(DAVE, 2, 2, 1);
        registration(REFUNDED, 3, 4, 1);             // 核销过,后来退款(取消 + 已退款)
        long approved = registration(REFUND_APPROVED, 2, 2, 1);
        jdbc.update("INSERT INTO refund_application (source_type, source_id, status) VALUES ('registration', ?, 1)", approved);
        registration(NO_SHOW, 2, 2, 0);
        registration(BLOCKED, 2, 2, 1);
        jdbc.update("INSERT INTO im_block (member_id, blocked_member_id, create_time) VALUES (?, ?, now())", BLOCKED, ALICE);
        // 另一场的有效参与者,不该看得到本场
        jdbc.update("INSERT INTO cms_registration (owner_type, owner_id, member_id, registration_status, payment_status, verification_status) "
                + "VALUES (2, ?, ?, 2, 2, 1)", OTHER_ACT, STRANGER);
    }

    private long registration(long member, int registrationStatus, int paymentStatus, int verified) {
        jdbc.update("INSERT INTO cms_registration (owner_type, owner_id, member_id, registration_status, payment_status, verification_status) "
                + "VALUES (2, ?, ?, ?, ?, ?)", ACT, member, registrationStatus, paymentStatus, verified);
        // DriverManagerDataSource 每次调用换一条连接,LAST_INSERT_ID() 会读到别的连接的 0;按业务键回查。
        return jdbc.queryForObject("SELECT MAX(id) FROM cms_registration WHERE owner_id=? AND member_id=?",
                Long.class, ACT, member);
    }

    private long upload(long member) {
        return upload(member, null);
    }

    private long upload(long member, Long node) {
        String key = "upload/" + java.util.UUID.randomUUID().toString().replace("-", "") + ".jpg";
        Map<String, Object> view = album.createPhoto(member, ACT, node, key, "image/jpeg", 1000, 640, 480);
        return Long.parseLong((String) view.get("photoId"));
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> rows(long viewer) {
        return (List<Map<String, Object>>) album.list(viewer, ACT, 1, 50).get("rows");
    }

    private static String json(Object value) throws Exception {
        return new ObjectMapper().writeValueAsString(value);
    }

    private static String err(Runnable action) {
        return assertThrows(MeetupAlbumException.class, action::run).getErr();
    }

    @Test
    void participantRuleLetsInOnlyPeopleWhoTookPartAndTheHost() {
        assertEquals(MeetupAlbumService.Access.HOST, album.access(HOST, ACT));
        assertEquals(MeetupAlbumService.Access.PARTICIPANT, album.access(ALICE, ACT), "付费且已核销");
        assertEquals(MeetupAlbumService.Access.PARTICIPANT, album.access(BOB, ACT), "免费报名、打过卡");
        assertEquals(MeetupAlbumService.Access.NONE, album.access(REFUNDED, ACT), "核销过但已退款的不算");
        assertEquals(MeetupAlbumService.Access.NONE, album.access(REFUND_APPROVED, ACT), "退款申请已通过的不算");
        assertEquals(MeetupAlbumService.Access.NONE, album.access(NO_SHOW, ACT), "付了钱没到场的不算");
        assertEquals(MeetupAlbumService.Access.NONE, album.access(STRANGER, ACT), "别的场次的参与者不算");
        assertEquals(MeetupAlbumService.Access.NONE, album.access(ALICE, 999_999L), "不存在的场次");
    }

    @Test
    void strangerRefundedAndBlockedPeopleSeeNothing() throws Exception {
        long photo = upload(ALICE, 61L);
        upload(BOB);
        for (long outsider : new long[] { STRANGER, REFUNDED, REFUND_APPROVED, NO_SHOW }) {
            assertEquals("ALBUM_NOT_ALLOWED", err(() -> album.list(outsider, ACT, 1, 20)));
            assertEquals("PHOTO_NOT_FOUND", err(() -> album.takedown(outsider, photo)));
            assertEquals("PHOTO_NOT_FOUND", err(() -> album.delete(outsider, photo)));
        }
        assertEquals("ALBUM_NOT_ALLOWED", err(() -> album.list(STRANGER, 999_999L, 1, 20)),
                "不存在的场次与无权限回同一个错误");

        // 拉黑是双向的:BLOCKED 拉黑了 ALICE,两人都看不到对方的照片
        List<Map<String, Object>> blockedView = rows(BLOCKED);
        assertEquals(1, blockedView.size(), "BLOCKED 只看得到 BOB 的照片");
        assertFalse(json(blockedView).contains(String.valueOf(ALICE)));
        assertEquals("PHOTO_NOT_FOUND", err(() -> album.takedown(BLOCKED, photo)));
        long blockedPhoto = upload(BLOCKED);
        assertTrue(rows(ALICE).stream().noneMatch(r -> String.valueOf(blockedPhoto).equals(r.get("photoId"))),
                "反方向:ALICE 也看不到 BLOCKED 的照片");
        assertTrue(rows(CAROL).stream().anyMatch(r -> String.valueOf(blockedPhoto).equals(r.get("photoId"))));

        Map<String, Object> carolSees = rows(CAROL).stream()
                .filter(r -> String.valueOf(photo).equals(r.get("photoId"))).findFirst().orElseThrow();
        assertFalse(carolSees.containsKey("originalUrl"), "别人只拿缩小版");
        assertTrue(((String) carolSees.get("previewUrl")).contains("/preview/"));
        assertEquals("第一站", ((Map<?, ?>) carolSees.get("stop")).get("name"));
        assertFalse(json(carolSees).contains("121.4"), "站点不带坐标");
        Map<String, Object> aliceSees = rows(ALICE).stream()
                .filter(r -> String.valueOf(photo).equals(r.get("photoId"))).findFirst().orElseThrow();
        assertTrue(((String) aliceSees.get("originalUrl")).contains("/original/"), "拍摄者本人拿原文件");
    }

    @Test
    void stopMustBeOnThisMeetupsRoute() {
        assertEquals("STOP_INVALID", err(() -> album.checkUpload(ALICE, ACT, 62L)));
        assertEquals(MeetupAlbumService.Access.PARTICIPANT, album.checkUpload(ALICE, ACT, 61L));
    }

    @Test
    void takedownHidesAtOnceAndNothingNamesTheRequester() throws Exception {
        long photo = upload(ALICE);
        Map<String, Object> answer = album.takedown(CAROL, photo);
        assertEquals(Map.of("photoId", String.valueOf(photo), "accepted", true), answer);
        assertFalse(json(answer).contains(String.valueOf(CAROL)));

        for (long viewer : new long[] { HOST, BOB, DAVE, CAROL }) {
            assertTrue(rows(viewer).isEmpty(), "隐藏立即对所有人生效: " + viewer);
        }
        List<Map<String, Object>> photographer = rows(ALICE);
        assertEquals("HIDDEN", photographer.get(0).get("state"));
        String mine = json(album.mine(ALICE, 1, 20));
        assertTrue(mine.contains("\"status\":\"PENDING\""));
        assertFalse(json(photographer).contains(String.valueOf(CAROL)));
        assertFalse(mine.contains(String.valueOf(CAROL)), "拍摄者看不到是谁请求的");
        assertEquals("HIDDEN", jdbc.queryForObject("SELECT state FROM meetup_album_photo WHERE id=?", String.class, photo));
        assertEquals("PHOTO_NOT_FOUND", err(() -> album.delete(HOST, photo)), "主办方也看不到被隐藏的照片");

        // 申诉一次,第二次 409
        album.appeal(ALICE, photo, "这是我们自己的合影");
        assertEquals("APPEAL_EXISTS", err(() -> album.appeal(ALICE, photo, "再申诉")));
        assertEquals("APPEAL_NOT_ALLOWED", err(() -> album.appeal(BOB, photo, "不是我的")));

        // 客服裁决写审计,审计不含请求人
        album.decide(photo, "KEEP_HIDDEN", "含他人清晰正脸", 1L, "support");
        String audit = String.valueOf(jdbc.queryForList("SELECT * FROM business_audit_event WHERE target_id=?", photo));
        assertTrue(audit.contains("ALBUM_PHOTO_KEEP_HIDDEN"));
        assertFalse(audit.contains(String.valueOf(CAROL)), "审计行不记请求人");
        String result = json(album.mine(ALICE, 1, 20));
        assertTrue(result.contains("KEPT_HIDDEN") && result.contains("含他人清晰正脸"), "拍摄者能读到结果和理由");
    }

    @Test
    void hostCannotRestoreOnlySupportCan() throws Exception {
        long photo = upload(ALICE);
        album.takedown(CAROL, photo);
        // 主办方能做的所有 App 动作都不会让照片回来(对待审照片的下架请求照常受理、只多记一条,不改变隐藏)
        assertEquals(true, album.takedown(HOST, photo).get("accepted"));
        assertEquals("PHOTO_NOT_FOUND", err(() -> album.delete(HOST, photo)));
        album.list(HOST, ACT, 1, 20);
        album.createShare(HOST, ACT, 1);
        assertEquals("HIDDEN", jdbc.queryForObject("SELECT state FROM meetup_album_photo WHERE id=?", String.class, photo));
        album.decide(photo, "RESTORE", "经核实无问题", 1L, "support");
        assertEquals(1, rows(DAVE).size());
        assertEquals("PHOTO_NOT_HIDDEN", err(() -> album.decide(photo, "RESTORE", "再来", 1L, "support")));

        // 客服恢复后:同一人再请求不再隐藏;另一位参与者的首次请求会再次隐藏
        assertEquals(true, album.takedown(CAROL, photo).get("accepted"));
        assertEquals("VISIBLE", jdbc.queryForObject("SELECT state FROM meetup_album_photo WHERE id=?", String.class, photo));
        album.takedown(DAVE, photo);
        assertEquals("HIDDEN", jdbc.queryForObject("SELECT state FROM meetup_album_photo WHERE id=?", String.class, photo));
    }

    @Test
    void twoSimultaneousRequestsBothCountAndHideOnce() throws Exception {
        long photo = upload(ALICE);
        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Map<String, Object>>> results = new ArrayList<>();
            for (long member : new long[] { CAROL, DAVE, CAROL, DAVE }) {
                results.add(pool.submit(() -> { start.await(); return album.takedown(member, photo); }));
            }
            start.countDown();
            for (Future<Map<String, Object>> r : results) assertEquals(true, r.get().get("accepted"));
        } finally {
            pool.shutdownNow();
        }
        assertEquals("HIDDEN", jdbc.queryForObject("SELECT state FROM meetup_album_photo WHERE id=?", String.class, photo));
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_takedown WHERE photo_id=?", Integer.class, photo),
                "同一人同一张的重复请求只记一次");
        assertEquals(1, jdbc.queryForObject("SELECT used FROM meetup_album_takedown_quota WHERE member_id=? AND activity_id=?",
                Integer.class, CAROL, ACT));
        assertEquals(1, jdbc.queryForObject("SELECT used FROM meetup_album_takedown_quota WHERE member_id=? AND activity_id=?",
                Integer.class, DAVE, ACT));
    }

    @Test
    void perPersonLimitStopsEmptyingTheAlbum() {
        List<Long> photos = new ArrayList<>();
        for (int i = 0; i < MeetupAlbumService.TAKEDOWN_LIMIT + 2; i++) photos.add(upload(ALICE));
        for (int i = 0; i < MeetupAlbumService.TAKEDOWN_LIMIT; i++) {
            album.takedown(CAROL, photos.get(i));
            album.takedown(CAROL, photos.get(i)); // 同一张重复请求不计数
        }
        assertEquals("TAKEDOWN_LIMIT", err(() -> album.takedown(CAROL, photos.get(MeetupAlbumService.TAKEDOWN_LIMIT))));
        assertEquals(2, rows(BOB).size(), "超出额度的照片仍然可见");
    }

    @Test
    void shareLinkExpiredOrRevokedOrStrangerLearnsNothing() throws Exception {
        assertEquals("SHARE_NOT_ALLOWED", err(() -> album.createShare(ALICE, ACT, 24)), "只有主办方能建");
        Map<String, Object> share = album.createShare(HOST, ACT, 24);
        String token = (String) share.get("token");
        assertEquals(String.valueOf(ACT), album.openShare(BOB, token).get("activityId"));
        assertFalse(jdbc.queryForList("SELECT token_sha256 FROM meetup_album_share").toString().contains(token),
                "库里只存令牌哈希");

        MeetupAlbumException stranger = assertThrows(MeetupAlbumException.class, () -> album.openShare(STRANGER, token));
        MeetupAlbumException refunded = assertThrows(MeetupAlbumException.class, () -> album.openShare(REFUNDED, token));
        MeetupAlbumException unknown = assertThrows(MeetupAlbumException.class,
                () -> album.openShare(STRANGER, "A".repeat(43)));
        for (MeetupAlbumException e : new MeetupAlbumException[] { stranger, refunded, unknown }) {
            assertEquals("SHARE_UNAVAILABLE", e.getErr());
            assertEquals(stranger.getMessage(), e.getMessage(), "无论原因,陌生人收到的回答完全一样");
        }

        jdbc.update("UPDATE meetup_album_share SET expires_at = now() - interval 1 second WHERE id=?",
                Long.parseLong((String) share.get("shareId")));
        assertEquals("SHARE_UNAVAILABLE", err(() -> album.openShare(BOB, token)), "过期");

        Map<String, Object> second = album.createShare(HOST, ACT, 24);
        assertEquals("SHARE_NOT_ALLOWED", err(() -> album.revokeShare(ALICE, Long.parseLong((String) second.get("shareId")))));
        album.revokeShare(HOST, Long.parseLong((String) second.get("shareId")));
        assertEquals("SHARE_UNAVAILABLE", err(() -> album.openShare(BOB, (String) second.get("token"))), "撤回");
    }

    @Test
    void deleteRemovesTheFileAndQueuesWhenStorageFails() {
        long mine = upload(ALICE);
        long other = upload(BOB);
        assertEquals("DELETE_NOT_ALLOWED", err(() -> album.delete(CAROL, mine)));
        String key = jdbc.queryForObject("SELECT object_key FROM meetup_album_photo WHERE id=?", String.class, mine);
        album.delete(ALICE, mine);
        assertTrue(files.deleted.contains(key), "提交后立即删存储对象");
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_photo WHERE id=?", Integer.class, mine));

        files.failDeletes = true;
        String otherKey = jdbc.queryForObject("SELECT object_key FROM meetup_album_photo WHERE id=?", String.class, other);
        album.delete(HOST, other); // 主办方可删
        assertEquals("PENDING", jdbc.queryForObject("SELECT state FROM meetup_album_file_purge WHERE object_key=?", String.class, otherKey),
                "存储失败时留在队列里");
        files.failDeletes = false;
        jdbc.update("UPDATE meetup_album_file_purge SET next_attempt_at = now() - interval 1 second WHERE object_key=?", otherKey);
        new TransactionTemplate(tx).executeWithoutResult(s -> upload(DAVE)); // 下一次相册写操作顺带重试
        assertTrue(files.deleted.contains(otherKey));
        assertEquals("DONE", jdbc.queryForObject("SELECT state FROM meetup_album_file_purge WHERE object_key=?", String.class, otherKey));
    }

    @Test
    void accountDeletionRemovesPhotosRequestsAppealsAndShares() {
        long alicePhoto = upload(ALICE);
        long bobPhoto = upload(BOB);
        album.takedown(CAROL, alicePhoto);
        album.appeal(ALICE, alicePhoto, "申诉");
        album.takedown(ALICE, bobPhoto);     // ALICE 发出的请求让 BOB 的照片隐藏
        String aliceKey = jdbc.queryForObject("SELECT object_key FROM meetup_album_photo WHERE id=?", String.class, alicePhoto);

        new TransactionTemplate(tx).executeWithoutResult(s -> erasure.eraseMember(ALICE, new Date()));

        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_photo WHERE photographer_member_id=?", Integer.class, ALICE));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_takedown WHERE requester_member_id=? OR photo_id=?",
                Integer.class, ALICE, alicePhoto));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_appeal WHERE photographer_member_id=?", Integer.class, ALICE));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_takedown_quota WHERE member_id=?", Integer.class, ALICE));
        assertTrue(files.deleted.contains(aliceKey), "照片文件提交后删除");
        assertEquals("HIDDEN", jdbc.queryForObject("SELECT state FROM meetup_album_photo WHERE id=?", String.class, bobPhoto),
                "被此人请求隐藏的照片保持隐藏,直到客服裁决");

        Map<String, Object> share = album.createShare(HOST, ACT, 24);
        assertNotNull(share.get("token"));
        new TransactionTemplate(tx).executeWithoutResult(s -> erasure.eraseMember(HOST, new Date()));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_share WHERE created_by_member_id=?", Integer.class, HOST));
    }

    /** 没人再写的相册:定时任务的那一轮也能删掉排队的文件;两个 worker 同时跑,每个对象只删一次。 */
    @Test
    void twoParallelPurgeWorkersDeleteEachQueuedFileExactlyOnce() throws Exception {
        List<String> keys = new ArrayList<>();
        for (int i = 0; i < 30; i++) {
            String key = "upload/" + String.format("%032x", 0xA1B000L + i) + ".jpg";
            keys.add(key);
            jdbc.update("INSERT INTO meetup_album_file_purge (object_key, state, attempt_count, next_attempt_at) "
                    + "VALUES (?, 'PENDING', 0, now() - interval 1 minute)", key);
        }
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Integer>> runs = new ArrayList<>();
            for (int w = 0; w < 2; w++) {
                runs.add(pool.submit(() -> { start.await(); return purger.drain(new Date(), 50); }));
            }
            start.countDown();
            int total = 0;
            for (Future<Integer> r : runs) total += r.get();
            assertEquals(30, total, "两个 worker 合计正好删 30 个");
        } finally {
            pool.shutdownNow();
        }
        assertEquals(30, files.deleted.size(), "没有对象被删两次: " + files.deleted);
        assertEquals(new java.util.TreeSet<>(keys), new java.util.TreeSet<>(files.deleted));
        assertEquals(30, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_file_purge WHERE state='DONE'", Integer.class));
    }

    @Test
    void purgeRoundRespectsTheBatchLimit() {
        for (int i = 0; i < 7; i++) {
            jdbc.update("INSERT INTO meetup_album_file_purge (object_key, state, attempt_count, next_attempt_at) "
                    + "VALUES (?, 'PENDING', 0, now() - interval 1 minute)", "upload/" + String.format("%032x", 0xB2C000L + i) + ".jpg");
        }
        assertEquals(3, purger.drain(new Date(), 3));
        assertEquals(4, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_file_purge WHERE state='PENDING'", Integer.class));
    }

    private int photosOf(long activity) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_photo WHERE activity_id=?", Integer.class, activity);
    }

    private void photoIn(long activity, int n) {
        for (int i = 0; i < n; i++) {
            jdbc.update("INSERT INTO meetup_album_photo (activity_id, photographer_member_id, object_key, content_type, "
                    + "byte_size, width, height) VALUES (?, ?, ?, 'image/jpeg', 1, 1, 1)", activity, ALICE,
                    "upload/" + java.util.UUID.randomUUID().toString().replace("-", "") + ".jpg");
        }
    }

    /** 已取消/已删除场次:保留 30 天,之后照片交给同一个删除队列;恢复的场次不删。 */
    @Test
    void photosOfDeletedOrCancelledMeetupsAreKept30DaysThenQueued() {
        MeetupAlbumRetention retention = new MeetupAlbumRetention(mapper, tx);
        long longCancelled = 9_301L, recentCancelled = 9_302L, deleted = 9_303L, vanished = 9_304L, restored = 9_305L;
        jdbc.update("INSERT INTO cms_activity (id, member_id, topic_id, title, del_flag, cancel_time) VALUES "
                + "(?, ?, 501, 'a', 0, now() - interval 31 day), (?, ?, 501, 'b', 0, now() - interval 10 day), "
                + "(?, ?, 501, 'c', 2, NULL), (?, ?, 501, 'e', 0, now() - interval 40 day)",
                longCancelled, HOST, recentCancelled, HOST, deleted, HOST, restored, HOST);
        for (long a : new long[] { longCancelled, recentCancelled, deleted, vanished, restored }) photoIn(a, 2);
        String gone = jdbc.queryForObject("SELECT MIN(object_key) FROM meetup_album_photo WHERE activity_id=?", String.class, longCancelled);
        // 恢复:取消被撤销
        jdbc.update("UPDATE cms_activity SET cancel_time = NULL WHERE id=?", restored);

        assertEquals(2, retention.sweep(new Date(), 50).moved(), "只有取消满 30 天的那场");
        assertEquals(0, photosOf(longCancelled));
        assertEquals(2, photosOf(recentCancelled), "取消 10 天:还在保留期");
        assertEquals(2, photosOf(deleted), "刚看到删除:从现在起算 30 天");
        assertEquals(2, photosOf(vanished), "物理删除的场次同样从首次看到起算");
        assertEquals(2, photosOf(restored), "恢复的场次不删");
        assertEquals("PENDING", jdbc.queryForObject("SELECT state FROM meetup_album_file_purge WHERE object_key=?", String.class, gone));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_retention WHERE activity_id=?", Integer.class, restored));
        assertEquals("DELETED", jdbc.queryForObject("SELECT reason FROM meetup_album_retention WHERE activity_id=?", String.class, vanished));

        // 30 天后
        jdbc.update("UPDATE meetup_album_retention SET ended_at = now() - interval 31 day WHERE activity_id IN (?, ?)", deleted, vanished);
        assertEquals(4, retention.sweep(new Date(), 50).moved());
        assertEquals(0, photosOf(deleted));
        assertEquals(0, photosOf(vanished));
        assertEquals(2, photosOf(recentCancelled));
        purger.drain(new Date(), 50);
        assertTrue(files.deleted.contains(gone), "文件经删除队列删掉");
    }

    @Test
    void twoParallelRetentionSweepsMoveEachPhotoOnce() throws Exception {
        long cancelled = 9_401L;
        jdbc.update("INSERT INTO cms_activity (id, member_id, topic_id, title, del_flag, cancel_time) "
                + "VALUES (?, ?, 501, 'x', 0, now() - interval 31 day)", cancelled, HOST);
        photoIn(cancelled, 20);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Integer>> runs = new ArrayList<>();
            for (int w = 0; w < 2; w++) {
                MeetupAlbumRetention worker = new MeetupAlbumRetention(mapper, tx);
                runs.add(pool.submit(() -> { start.await(); return worker.sweep(new Date(), 50).moved(); }));
            }
            start.countDown();
            int total = 0;
            for (Future<Integer> r : runs) total += r.get();
            assertEquals(20, total, "两边合计正好 20 张,没有一张算两次");
        } finally {
            pool.shutdownNow();
        }
        assertEquals(0, photosOf(cancelled));
        assertEquals(20, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_file_purge", Integer.class));
    }

    /** 两次同时上传、各自看到 99 张:场次行锁让第二次等第一次提交再数,只有一张能进,总数停在 100。 */
    @Test
    void twoSimultaneousUploadsCannotPassThePerPersonLimit() throws Exception {
        photoIn(ACT, MeetupAlbumService.UPLOAD_LIMIT - 1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        int ok = 0, limited = 0;
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<String>> runs = new ArrayList<>();
            for (int w = 0; w < 2; w++) {
                runs.add(pool.submit(() -> {
                    start.await();
                    try {
                        upload(ALICE);
                        return "OK";
                    } catch (MeetupAlbumException e) {
                        return e.getErr();
                    }
                }));
            }
            start.countDown();
            for (Future<String> r : runs) {
                String result = r.get();
                if ("OK".equals(result)) ok++;
                else if ("UPLOAD_LIMIT".equals(result)) limited++;
            }
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, ok);
        assertEquals(1, limited);
        assertEquals(MeetupAlbumService.UPLOAD_LIMIT, jdbc.queryForObject(
                "SELECT COUNT(*) FROM meetup_album_photo WHERE activity_id=? AND photographer_member_id=?", Integer.class, ACT, ALICE));
    }

    /** 一张坏照片不能挡住清理:第一张每次都失败,后两张照样入队;下一轮仍跳过它继续处理新到期的。 */
    @Test
    void oneFailingPhotoDoesNotBlockTheRetentionSweep() {
        long cancelled = 9_501L;
        jdbc.update("INSERT INTO cms_activity (id, member_id, topic_id, title, del_flag, cancel_time) "
                + "VALUES (?, ?, 501, 'x', 0, now() - interval 31 day)", cancelled, HOST);
        photoIn(cancelled, 3);
        String badKey = jdbc.queryForObject("SELECT object_key FROM meetup_album_photo WHERE activity_id=? ORDER BY id LIMIT 1",
                String.class, cancelled);
        MeetupAlbumMapper flaky = org.mockito.Mockito.mock(MeetupAlbumMapper.class, org.mockito.AdditionalAnswers.delegatesTo(mapper));
        org.mockito.Mockito.doThrow(new IllegalStateException("broken row")).when(flaky)
                .enqueuePurge(org.mockito.ArgumentMatchers.eq(badKey), org.mockito.ArgumentMatchers.any());
        MeetupAlbumRetention retention = new MeetupAlbumRetention(flaky, tx);

        MeetupAlbumRetention.Result first = retention.sweep(new Date(), 50);
        assertEquals(2, first.moved());
        assertEquals(1, first.failed());
        assertEquals(1, photosOf(cancelled), "只剩那张坏的;它的事务已回滚,没有半删");
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM meetup_album_file_purge", Integer.class));

        photoIn(cancelled, 2);
        MeetupAlbumRetention.Result second = retention.sweep(new Date(), 50);
        assertEquals(2, second.moved(), "下一轮照样越过坏的那张");
        assertEquals(1, second.failed());
        assertEquals(1, photosOf(cancelled));
    }
}
