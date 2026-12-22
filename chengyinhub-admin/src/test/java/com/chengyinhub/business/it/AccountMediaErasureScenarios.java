package com.chengyinhub.business.it;

import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import com.chengyinhub.business.service.impl.AccountMediaErasureService.Source;
import com.chengyinhub.business.service.support.FileAddressColumns;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.sql.Connection;
import java.sql.ResultSet;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

import static com.chengyinhub.business.it.AccountFootprintErasureScenarios.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 注销照片文件删除的用例。同一套跑两遍:{@link AccountMediaErasureTest} 用 H2,{@link AccountMediaErasureMySqlIT} 用真 MySQL。
 * 库、注销服务、清理器和 mapper 都来自足迹用例的夹具;对象存储是内存替身,从不连真实存储。
 */
abstract class AccountMediaErasureScenarios {
    private static final String HOST = "https://bucket.oss-fixture.example.com/";
    AccountFootprintErasureScenarios f;
    volatile long now = 1_800_000_000_000L;

    abstract AccountFootprintErasureScenarios open() throws Exception;

    abstract void close();

    @BeforeEach
    void start() throws Exception {
        f = open();
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true");
        useClock(f.media);
    }

    @AfterEach
    void stop() {
        close();
    }

    // ==================== 排队 ====================

    @Test
    void everySourceOfPhotosEndsUpInTheQueueAndTheOtherMemberIsNotTouched() throws Exception {
        f.member(A);
        f.member(B);
        Map<String, String> expected = new TreeMap<>();
        for (Source source : AccountMediaErasureService.SOURCES) {
            expected.putAll(seedSource(source, A));
            seedSource(source, B);
        }
        String unusedUpload = upload(A); // 传了但没挂在任何地方,只有登记表知道
        expected.put(unusedUpload, "app_media_asset.object_key");
        upload(B);

        f.deregister(A);

        assertEquals(expected, queue(A));
        assertEquals(Map.of(), queue(B));
        assertTrue(f.storage.looked.isEmpty() && f.storage.deleted.isEmpty(), "注销事务里不得碰对象存储");
    }

    @Test
    void severalAddressesInOneValueAndEveryWrittenFormAreRecognised() throws Exception {
        String[] k = new String[7];
        for (int i = 0; i < k.length; i++) k[i] = key("jpg");
        long asset = register(A, k[5], "APPROVED");
        f.member(A);
        profile(A, "avatar", HOST + k[0] + "?Expires=1&Signature=a%2Fb&x-oss-process=image/resize,w_160");
        profile(A, "case_pics", k[1] + ";" + k[2] + "_160x160.jpg," + HOST + k[3] + "!thumb");
        profile(A, "hero_bg", "media-asset:" + asset);
        profile(A, "wechat", "https://api.fixture.example.com/profile/upload/2026/12/22/abc_1.png");
        f.insert("play_note", values("member_id", A, "content", "upload%2F" + k[4].substring(7)));
        f.insert("roam_share_snapshot", values("member_id", A, "snapshot_json", "{\"p\":\"https:\\/\\/x.example.com\\/upload\\/" + k[6].substring(7) + "\"}"));

        f.deregister(A);

        assertEquals(new TreeSet<>(List.of(k[0], k[1], k[2], k[3], k[4], k[5], k[6], "/profile/upload/2026/12/22/abc_1.png")),
                queue(A).keySet());
    }

    @Test
    void aWechatAvatarIsNeverQueuedOrLookedUp() throws Exception {
        f.member(A);
        profile(A, "avatar", "https://thirdwx.qlogo.cn/mmopen/vi_32/fixture/132");
        f.deregister(A);
        run(2);
        assertEquals(Map.of(), queue(A));
        assertTrue(f.storage.looked.isEmpty());
    }

    @Test
    void deletionStillCompletesWhenTheQueueTableDoesNotExistYet() throws Exception {
        f.member(A);
        profile(A, "avatar", upload(A));
        f.db.execute("alter table account_media_erasure rename to account_media_erasure_away");

        f.deregister(A);

        assertNull(f.db.queryForObject("select avatar from ums_member where id=?", String.class, A));
        assertEquals(0, f.media.runOnce());
        assertTrue(f.storage.deleted.isEmpty());
    }

    @Test
    void aRolledBackDeletionLeavesNoQueueRows() throws Exception {
        f.member(A);
        String avatar = upload(A);
        profile(A, "avatar", avatar);
        // 这张表不是照片来源:排队已经做完,后面的清理才失败
        f.db.execute("alter table play_arrive_guard_log rename column member_id to member_id_away");

        f.request(A);
        assertEquals(0, f.service.executeDue(new Date()));

        assertEquals("FAILED", f.db.queryForObject("select status from account_deregistration where member_id=?", String.class, A));
        assertEquals(avatar, f.db.queryForObject("select avatar from ums_member where id=?", String.class, A));
        assertEquals(Map.of(), queue(A));
    }

    @Test
    void collectingTwiceKeepsOneRowPerFile() throws Exception {
        f.member(A);
        profile(A, "avatar", upload(A));
        f.media.collect(A);
        f.media.collect(A);
        assertEquals(1, f.count("account_media_erasure", "member_id", A));
    }

    // ==================== 删除 ====================

    @Test
    void anUnusedFileOfTheDeletedMemberIsSealedFirstAndErasedOnlyAfterTheSecondCheck() throws Exception {
        String avatar = erasable();

        assertEquals(0, f.media.runOnce());
        assertEquals("SEALED", state(avatar));
        assertEquals("UNAVAILABLE", assetState(avatar), "封口后别人不能再引用");
        assertEquals(0, f.media.runOnce(), "没到复查时间");
        assertTrue(f.storage.deleted.isEmpty());

        pass(16);
        assertEquals(1, f.media.runOnce());
        assertEquals(List.of(avatar), f.storage.deleted);
        assertEquals("DONE", state(avatar));
        Map<String, Object> asset = f.db.queryForMap("select member_id,object_key,review_state from app_media_asset");
        assertEquals(0L, ((Number) asset.get("member_id")).longValue());
        assertTrue(String.valueOf(asset.get("object_key")).startsWith("deleted://"));

        run(3);
        assertEquals(1, f.storage.deleted.size(), "再跑多少次都只删一次");
        verifyNoInteractions(f.alarms);
    }

    @Test
    void aFileUploadedBeforeTheRegistryExistedIsErasedOnTheProofInStorage() throws Exception {
        f.member(A);
        String avatar = key("png");
        f.storage.objects.put(avatar, String.valueOf(A));
        profile(A, "avatar", HOST + avatar);
        f.deregister(A);

        f.media.runOnce();
        assertEquals("UNAVAILABLE", assetState(avatar), "没登记过的先补一行封口");
        run(1);

        assertEquals(List.of(avatar), f.storage.deleted);
    }

    @Test
    void whileTheSwitchIsOffTheQueueFillsButNothingIsTouched() throws Exception {
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("false");
        String avatar = erasable();
        run(3);
        assertEquals("PENDING", state(avatar));
        assertTrue(f.storage.looked.isEmpty() && f.storage.deleted.isEmpty());

        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn(null);
        run(1);
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenThrow(new IllegalStateException("fixture"));
        run(1);
        assertEquals("PENDING", state(avatar), "没配置、读不到都按关处理");
    }

    @Test
    void turningTheSwitchOffInTheMiddleOfARunStopsTheRemainingDeletes() throws Exception {
        String avatar = erasable();
        f.media.runOnce();
        pass(16);
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true", "false");
        assertEquals(0, f.media.runOnce());
        assertTrue(f.storage.deleted.isEmpty());

        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true");
        assertEquals(1, f.media.runOnce(), "重新打开后接着删");
        assertEquals(List.of(avatar), f.storage.deleted);
    }

    // ==================== 不能误删 ====================

    /** 把别人的地址填进自己的资料再注销,删不掉别人的文件。 */
    @Test
    void puttingSomebodyElsesAddressIntoYourOwnProfileCannotDeleteTheirFile() throws Exception {
        f.member(A);
        f.member(B);
        String registered = upload(B);                         // B 传的,登记过,当前没挂在任何地方
        long registeredId = assetId(registered);
        String onlyInStorage = key("jpg");                     // 登记表上线前 B 传的
        f.storage.objects.put(onlyInStorage, String.valueOf(B));
        String anonymous = key("jpg");                         // 没有任何归属证据
        f.storage.objects.put(anonymous, "");
        String conflicting = key("jpg");                       // 登记表说是 A,对象上写的是 B
        register(A, conflicting, "APPROVED");
        f.storage.objects.put(conflicting, String.valueOf(B));
        String backOffice = key("jpg");                        // 后台员工编号恰好等于 A 的会员号
        f.db.update("insert into app_media_asset(member_id,object_key,media_type,review_state,version,owner_type,storage_type,create_time,update_time)"
                + " values(?,?,'IMAGE','APPROVED',0,'SYSTEM','OSS',?,?)", A, backOffice, new Date(now), new Date(now));
        f.storage.objects.put(backOffice, String.valueOf(A));
        String refundEvidence = "upload/merchant-aftercare-evidence/" + key("jpg").substring(7);
        f.storage.objects.put(refundEvidence, String.valueOf(A));
        profile(A, "avatar", "media-asset:" + registeredId);
        profile(A, "hero_bg", HOST + registered + "?Signature=x");
        profile(A, "case_pics", String.join(";", onlyInStorage, anonymous, conflicting, backOffice, refundEvidence));
        profile(A, "wechat", "/profile/upload/2026/01/01/somebody.jpg");

        f.deregister(A);
        run(4);

        assertEquals(List.of(), f.storage.deleted);
        assertEquals("NOT_OWNER", reason(registered));
        assertEquals("NOT_OWNER", reason(onlyInStorage));
        assertEquals("OWNER_UNKNOWN", reason(anonymous));
        assertEquals("NOT_OWNER", reason(conflicting));
        assertEquals("NOT_OWNER", reason(backOffice));
        assertEquals("NOT_ERASABLE", reason(refundEvidence));
        assertEquals("NOT_ERASABLE", reason("/profile/upload/2026/01/01/somebody.jpg"));
        assertEquals("APPROVED", assetState(registered), "B 的登记行原样");
    }

    /** 清单登记的每一列各放一个 A 的文件(写法轮流换),当前库里有的列全部要能拦住删除。 */
    @Test
    void aFileMentionedInAnyRegisteredColumnIsKept() throws Exception {
        Map<String, List<String>> targets = searchableTables();
        f.member(A);
        Map<String, String> where = new LinkedHashMap<>();
        int form = 0;
        for (Map.Entry<String, List<String>> table : targets.entrySet()) {
            Map<String, int[]> live = columns(table.getKey());
            for (String column : table.getValue()) {
                int[] shape = live.get(column);
                if (shape == null) continue;
                String key = upload(A);
                long id = assetId(key);
                String value = FileAddressColumns.storesAssetId(table.getKey(), column) ? String.valueOf(id)
                        : mention(key, id, form++, shape[0]);
                Object stored = shape[1] == 1 ? "[\"" + value + "\"]" : value;
                if (FileAddressColumns.storesAssetId(table.getKey(), column) && shape[1] == 1) stored = "[7, " + id + "]";
                f.insert(table.getKey(), row(table.getKey(), column, stored));
                where.put(key, table.getKey() + "." + column);
            }
        }
        String control = upload(A);
        assertTrue(where.size() >= minimumColumns(), "只验证了 " + where.size() + " 列");
        f.media.collect(A);

        for (int i = 0; i < where.size() / 50 + 2; i++) f.media.runOnce();

        Set<String> missed = new TreeSet<>();
        where.forEach((key, column) -> { if (!"STILL_USED".equals(reason(key))) missed.add(column + "=" + state(key)); });
        assertEquals(Set.of(), missed, "这些列里的使用没有被发现");
        assertEquals("SEALED", state(control), "对照:没人用的文件照常进入封口");
        assertTrue(f.storage.deleted.isEmpty());
    }

    @Test
    void aFileStillUsedByAnotherMemberIsKeptAndCheckedAgainLater() throws Exception {
        f.member(B);
        String shared = erasable();
        long received = f.insert("roam_stamp", values("member_id", B, "pic_url", HOST + shared + "?Expires=9&Signature=z"));
        run(3);
        assertEquals("STILL_USED", reason(shared));
        assertEquals("APPROVED", assetState(shared), "别人还在用,必须照常显示");
        assertTrue(f.storage.deleted.isEmpty());

        f.db.update("delete from roam_stamp where id=?", received);
        run(1);
        assertEquals("KEPT", state(shared), "没到 30 天不重查");
        pass(31 * 24 * 60);
        run(2);
        assertEquals(List.of(shared), f.storage.deleted, "最后一个使用处消失后自动删掉");
    }

    @Test
    void aFilePickedUpByAnotherMemberBetweenTheTwoChecksIsKeptAndShownAgain() throws Exception {
        f.member(B);
        String registered = erasable();
        String old = key("jpg");
        f.storage.objects.put(old, String.valueOf(A));
        f.db.update("insert into account_media_erasure(member_id,object_key,source,state,next_attempt_at,create_time,update_time)"
                + " values(?,?,'fixture.fixture','PENDING',?,?,?)", A, old, new Date(now), new Date(now), new Date(now));
        f.media.runOnce();
        assertEquals("SEALED", state(registered));
        assertEquals("SEALED", state(old));
        profile(B, "avatar", registered);
        profile(B, "hero_bg", HOST + old);

        run(2);

        assertTrue(f.storage.deleted.isEmpty());
        assertEquals("STILL_USED", reason(registered));
        assertEquals("APPROVED", assetState(registered));
        assertEquals("STILL_USED", reason(old));
        assertNull(assetState(old), "临时占位行要撤掉");
    }

    @Test
    void mediaUnderReviewIsKeptUntilTheReviewEnds() throws Exception {
        f.member(A);
        String photo = key("jpg");
        register(A, photo, "HOLD");
        f.storage.objects.put(photo, String.valueOf(A));
        f.deregister(A);
        run(2);
        assertEquals("UNDER_REVIEW", reason(photo));
        assertEquals("HOLD", assetState(photo));

        f.db.update("update app_media_asset set review_state='APPROVED'");
        pass(31 * 24 * 60);
        run(2);
        assertEquals(List.of(photo), f.storage.deleted);
    }

    // ==================== 失败与并发 ====================

    @Test
    void aStorageFailureIsRetriedWithGrowingDelayAndEndsVisibly() throws Exception {
        String avatar = erasable();
        f.media.runOnce();
        pass(16);
        f.storage.deleteFailure = new IllegalStateException("fixture " + avatar);
        long previous = 0;
        for (int attempt = 1; attempt <= 7; attempt++) {
            f.media.runOnce();
            assertEquals("RETRY", state(avatar));
            long due = f.db.queryForObject("select next_attempt_at from account_media_erasure", Date.class).getTime();
            assertTrue(due - now > previous, "第 " + attempt + " 次的等待要比上一次长");
            previous = due - now;
            assertEquals(0, f.media.runOnce());
            assertEquals(attempt, f.db.queryForObject("select attempt_count from account_media_erasure", Integer.class), "没到点不重试");
            now = due + 1000;
        }
        verifyNoInteractions(f.alarms);
        f.media.runOnce();

        assertEquals("FAILED", state(avatar));
        org.mockito.ArgumentCaptor<String> detail = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(f.alarms).alarm(eq("注销照片文件删除最终失败"), detail.capture());
        assertFalse(detail.getValue().contains("upload") || detail.getValue().contains(String.valueOf(A)), "告警不带地址和会员号");
        f.storage.deleteFailure = null;
        pass(365 * 24 * 60);
        run(1);
        assertTrue(f.storage.deleted.isEmpty(), "最终失败后等人处理,不再自动删");
    }

    @Test
    void aDeleteWhoseAnswerWasLostIsFinishedNextTime() throws Exception {
        String avatar = erasable();
        f.media.runOnce();
        pass(16);
        f.storage.deleteFailure = new IllegalStateException("fixture");
        f.storage.failAfterDelete = true;
        f.media.runOnce();
        assertEquals("RETRY", state(avatar));
        run(1);
        assertEquals("DONE", state(avatar));
        assertEquals(1, f.storage.deleted.size());
    }

    @Test
    void aWorkerThatDiedIsReplacedAfterItsLeaseAndDoesNotLoopForever() throws Exception {
        String avatar = erasable();
        f.db.update("update account_media_erasure set state='PROCESSING',claim_token='dead',attempt_count=1,next_attempt_at=?",
                new Date(now + 60_000));
        f.media.runOnce();
        assertEquals("PROCESSING", state(avatar), "租约没到期不抢");
        pass(2);
        f.media.runOnce();
        assertEquals("SEALED", state(avatar));

        f.db.update("update account_media_erasure set state='PROCESSING',claim_token='dead',attempt_count=8,next_attempt_at=?", new Date(now));
        f.media.runOnce();
        assertEquals("FAILED", state(avatar));
        verify(f.alarms).alarm(eq("注销照片文件删除最终失败"), anyString());
    }

    @Test
    void twoServersAtOnceDeleteEveryFileExactlyOnce() throws Exception {
        f.member(A);
        Set<String> files = new TreeSet<>();
        for (int i = 0; i < 40; i++) files.add(upload(A));
        f.deregister(A);
        AccountMediaErasureService other = useClock(f.mediaErasure());
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 4; round++) {
                CountDownLatch go = new CountDownLatch(1);
                List<Future<Integer>> runs = new ArrayList<>();
                for (AccountMediaErasureService server : List.of(f.media, other)) {
                    runs.add(pool.submit(() -> { go.await(); return server.runOnce(); }));
                }
                go.countDown();
                for (Future<Integer> run : runs) run.get(60, TimeUnit.SECONDS);
                pass(16);
            }
        } finally {
            pool.shutdownNow();
        }
        assertEquals(files.size(), f.storage.deleted.size());
        assertEquals(files, new TreeSet<>(f.storage.deleted));
        assertEquals(40, f.db.queryForObject("select count(*) from account_media_erasure where state='DONE'", Integer.class));
    }

    // ==================== 夹具 ====================

    /** 「每一列都拦得住」要覆盖的表;子类负责让它们存在。 */
    abstract Map<String, List<String>> searchableTables() throws Exception;

    abstract int minimumColumns();

    /** 往一个来源的每一列各放一个新文件,返回 键 → 来源。 */
    Map<String, String> seedSource(Source source, long member) throws Exception {
        Map<String, String> files = new LinkedHashMap<>();
        Map<String, int[]> live = columns(source.table());
        Map<String, Object> row = new HashMap<>(VALUES.getOrDefault(source.table(), Map.of()));
        for (String column : source.columns()) {
            String key = key("jpg");
            files.put(key, source.table() + "." + column);
            row.put(column, live.get(column)[1] == 1 ? "{\"photos\":[\"" + key + "\"]}" : key);
        }
        if ("ums_member".equals(source.table())) {
            for (Map.Entry<String, Object> column : row.entrySet()) profile(member, column.getKey(), column.getValue());
            return files;
        }
        row.put(source.ownerColumn(), source.via() == null ? member : f.insert(source.via(), values("member_id", member)));
        f.insert(source.table(), row);
        return files;
    }

    /** 一个已注销账号留下的、没有别人在用的头像。 */
    private String erasable() throws Exception {
        f.member(A);
        String avatar = upload(A);
        profile(A, "avatar", HOST + avatar + "?Expires=1&Signature=fixture");
        f.deregister(A);
        assertEquals("PENDING", state(avatar));
        return avatar;
    }

    String upload(long member) {
        String key = key("jpg");
        register(member, key, "APPROVED");
        f.storage.objects.put(key, String.valueOf(member));
        return key;
    }

    long register(long member, String key, String state) {
        f.db.update("insert into app_media_asset(member_id,object_key,media_type,review_state,version,create_time,update_time)"
                + " values(?,?,'IMAGE',?,0,?,?)", member, key, state, new Date(now), new Date(now));
        return assetId(key);
    }

    static String key(String extension) {
        return "upload/" + UUID.randomUUID().toString().replace("-", "") + "." + extension;
    }

    private static String mention(String key, long id, int form, int size) {
        String shortest = "media-asset:" + id;
        String[] forms = {key, shortest, HOST + key + "?Expires=1&Signature=a", key + "_160x160.jpg", "x;" + shortest + ";y",
                "https://cdn.example.com/" + key.replace("upload/", "upload%2F") + "?x-oss-process=image/resize,w_160"};
        String chosen = forms[form % forms.length];
        return chosen.length() <= size ? chosen : key.length() <= size ? key : shortest;
    }

    Map<String, Object> row(String table, String column, Object value) {
        Map<String, Object> row = new HashMap<>(VALUES.getOrDefault(table, Map.of()));
        row.put(column, value);
        return row;
    }

    /** 列 → {长度, 是否 JSON}。 */
    Map<String, int[]> columns(String table) throws Exception {
        Map<String, int[]> found = new HashMap<>();
        try (Connection connection = f.source.getConnection();
             ResultSet columns = connection.getMetaData().getColumns(connection.getCatalog(), connection.getSchema(), table, null)) {
            while (columns.next()) {
                int size = columns.getInt("COLUMN_SIZE");
                found.put(columns.getString("COLUMN_NAME").toLowerCase(Locale.ROOT),
                        new int[] {size <= 0 ? Integer.MAX_VALUE : size, "JSON".equalsIgnoreCase(columns.getString("TYPE_NAME")) ? 1 : 0});
            }
        }
        return found;
    }

    void profile(long member, String column, Object value) {
        f.db.update("update ums_member set " + column + "=? where id=?", value, member);
    }

    Map<String, String> queue(long member) {
        Map<String, String> rows = new TreeMap<>();
        f.db.query("select object_key,source from account_media_erasure where member_id=?",
                (org.springframework.jdbc.core.RowCallbackHandler) row -> rows.put(row.getString(1), row.getString(2)), member);
        return rows;
    }

    String state(String key) {
        return f.db.queryForObject("select state from account_media_erasure where object_key=?", String.class, key);
    }

    private String reason(String key) {
        return f.db.queryForObject("select keep_reason from account_media_erasure where object_key=?", String.class, key);
    }

    private long assetId(String key) {
        return f.db.queryForObject("select id from app_media_asset where object_key=?", Long.class, key);
    }

    private String assetState(String key) {
        return f.db.queryForList("select review_state from app_media_asset where object_key=?", String.class, key).stream()
                .findFirst().orElse(null);
    }

    private void pass(long minutes) {
        now += minutes * 60_000L;
    }

    /** 每轮之间过 16 分钟,足够封口期满。 */
    void run(int times) {
        for (int i = 0; i < times; i++) {
            pass(16);
            f.media.runOnce();
        }
    }

    private AccountMediaErasureService useClock(AccountMediaErasureService media) {
        ReflectionTestUtils.setField(media, "clock", (Supplier<Date>) () -> new Date(now));
        return media;
    }
}
