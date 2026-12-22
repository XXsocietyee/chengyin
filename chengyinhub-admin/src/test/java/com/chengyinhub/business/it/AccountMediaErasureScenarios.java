package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.CommunityPostMapper;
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
 * 会员照片文件删除的用例(注销账号、已删广场帖)。同一套跑两遍:{@link AccountMediaErasureTest} 用 H2,{@link AccountMediaErasureMySqlIT} 用真 MySQL。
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
        assertEquals("KEPT", state(shared), "没到第二天夜里不重查");
        pass(24 * 60);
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

    // ==================== 没有挂在帖上的广场媒体 ====================

    @Test
    void postMediaWithoutAPostIsQueuedAnonymisedAndItsFileDeleted() throws Exception {
        f.member(A);
        f.member(B);
        String photo = key("jpg");
        String thumbnail = key("webp");
        f.storage.objects.put(photo, String.valueOf(A));
        f.storage.objects.put(thumbnail, String.valueOf(A));
        long mine = communityMedia(A, null, photo, thumbnail, "ACTIVE");
        String held = key("jpg");
        f.storage.objects.put(held, String.valueOf(A));
        long heldRow = communityMedia(A, null, held, held, "LEGAL_HOLD");
        String others = key("jpg");
        f.storage.objects.put(others, String.valueOf(B));
        long theirs = communityMedia(B, null, others, others, "ACTIVE");
        Map<String, Object> heldBefore = communityRow(heldRow);
        Map<String, Object> theirsBefore = communityRow(theirs);

        f.deregister(A);

        assertEquals(Map.of(photo, "community_post_media.object_key", thumbnail, "community_post_media.derived_object_key"), queue(A));
        assertAnonymised(mine);
        assertEquals(heldBefore, communityRow(heldRow), "法律保全的行不动");
        assertEquals(theirsBefore, communityRow(theirs), "别人的未挂帖媒体不动");
        run(2);
        assertEquals(Set.of(photo, thumbnail), Set.copyOf(f.storage.deleted));
        assertEquals(Set.of(held, others), f.storage.objects.keySet());
    }

    /** 行里写着别人的地址也只匿名化自己的行,别人的文件由归属证明保住。 */
    @Test
    void anUnattachedRowCarryingSomebodyElsesAddressDoesNotDeleteTheirFile() throws Exception {
        f.member(A);
        f.member(B);
        String registered = upload(B);
        String onlyInStorage = key("jpg");
        f.storage.objects.put(onlyInStorage, String.valueOf(B));
        long first = communityMedia(A, null, HOST + registered + "?Signature=x", null, "ACTIVE");
        long second = communityMedia(A, null, onlyInStorage, onlyInStorage, "ORPHANED");

        f.deregister(A);
        run(3);

        assertAnonymised(first);
        assertAnonymised(second);
        assertEquals("NOT_OWNER", reason(registered));
        assertEquals("NOT_OWNER", reason(onlyInStorage));
        assertEquals(List.of(), f.storage.deleted);
        assertEquals("APPROVED", assetState(registered));
    }

    @Test
    void withoutTheQueueTableUnattachedRowsKeepTheirAddress() throws Exception {
        f.member(A);
        String photo = key("jpg");
        long row = communityMedia(A, null, photo, photo, "ACTIVE");
        Map<String, Object> before = communityRow(row);
        f.db.execute("alter table account_media_erasure rename to account_media_erasure_away");

        f.deregister(A);

        assertEquals(before, communityRow(row), "没排上队就匿名化会永久丢地址");
        assertEquals("COMPLETED", f.db.queryForObject("select status from account_deregistration where member_id=?", String.class, A));
    }

    // ==================== 正常会员删帖后到期的广场媒体 ====================

    @Test
    void aDuePostPhotoWaitsWhileTheSwitchIsOffAndIsDeletedAfterItIsTurnedOn() throws Exception {
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("false");
        f.member(B);
        String photo = upload(B);
        long row = communityMedia(B, 7L, photo, photo, "ORPHANED");
        handOver(7L);
        assertAnonymised(row);
        assertEquals(Map.of(photo, "community_post_media.object_key"), queue(B), "队列行带的是上传者本人");
        run(3);
        assertEquals("PENDING", state(photo));
        assertTrue(f.storage.looked.isEmpty() && f.storage.deleted.isEmpty());

        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true");
        run(2);
        assertEquals(List.of(photo), f.storage.deleted);
    }

    /** 会员还在:照片继续正常显示、不告警;他日后注销时重新计时,当天就删,不等 30 天后的复查。 */
    @Test
    void aPhotoALivingMemberStillShowsStaysUsableWithoutAnAlarmUntilTheAccountIsDeleted() throws Exception {
        f.member(A);
        String avatar = upload(A);
        String stamp = upload(A);
        String shared = key("jpg");                             // 没登记过,B 的资料里也有
        f.storage.objects.put(shared, String.valueOf(A));
        profile(A, "avatar", HOST + avatar + "?Signature=x");
        f.insert("roam_stamp", values("member_id", A, "pic_url", stamp));
        f.member(B);
        profile(B, "hero_bg", shared);
        for (String photo : List.of(avatar, stamp, shared)) communityMedia(A, 7L, photo, photo, "ORPHANED");
        handOver(7L);
        for (int day = 0; day < 20; day++) {
            pass(24 * 60);
            f.media.runOnce();
            for (String photo : List.of(avatar, stamp, shared)) assertEquals("STILL_USED", reason(photo));
            assertEquals("APPROVED", assetState(avatar));
            assertEquals("APPROVED", assetState(stamp));
        }
        verifyNoInteractions(f.alarms);
        assertTrue(f.storage.deleted.isEmpty());

        f.deregister(A);
        run(3);
        assertEquals(Set.of(avatar, stamp), Set.copyOf(f.storage.deleted));
        assertEquals("STILL_USED", reason(shared));
        verifyNoInteractions(f.alarms);
        pass(15 * 24 * 60);
        f.media.runOnce();
        verify(f.alarms).alarmOncePerDay(eq("account.media.erasure.overdue"), any(), anyString(), eq("count=1"));
    }

    @Test
    void anUploadReceiptProvesOwnershipOnlyWhenTheStorageNamesNobody() throws Exception {
        f.member(A);
        f.member(B);
        String proven = key("jpg");
        String thumbnail = key("webp");                         // 回执只签了原图
        String noReceipt = key("jpg");
        String others = key("jpg");
        String registeredByOther = key("jpg");
        for (String key : List.of(proven, thumbnail, noReceipt, registeredByOther)) f.storage.objects.put(key, "");
        f.storage.objects.put(others, String.valueOf(A));
        register(A, registeredByOther, "APPROVED");
        communityMedia(B, 7L, proven, thumbnail, "ORPHANED");
        long legacy = communityMedia(B, 7L, noReceipt, noReceipt, "ORPHANED");
        f.db.update("update community_post_media set upload_receipt_hash=null where id=?", legacy);
        communityMedia(B, 7L, others, others, "ORPHANED");
        communityMedia(B, 7L, registeredByOther, registeredByOther, "ORPHANED");
        handOver(7L);
        run(3);

        assertEquals(List.of(proven), f.storage.deleted);
        assertEquals("OWNER_UNKNOWN", reason(thumbnail));
        assertEquals("OWNER_UNKNOWN", reason(noReceipt));
        assertEquals("NOT_OWNER", reason(others), "对象上写着别人,回执也不作数");
        assertEquals("NOT_OWNER", reason(registeredByOther));
        assertEquals("APPROVED", assetState(registeredByOther));
    }

    /**
     * 扫码收藏品归门店:上传模型和缩略图的店员注销后,两件文件仍被收藏品引用([asset-id] 登记),
     * 照片删除只记 STILL_USED、不封口不删;登记表行仍是 APPROVED、对象键不变,签名照常出地址(与上传者是否还在无关)。
     */
    @Test
    void aShopCollectiblesModelAndThumbnailOutliveTheUploaderAndCanStillBeSigned() throws Exception {
        f.member(A);
        String model = key("usdz");
        String thumbnail = key("png");
        f.db.update("insert into app_media_asset(member_id,object_key,media_type,review_state,version,create_time,update_time)"
                + " values(?,?,'MODEL3D','APPROVED',0,?,?)", A, model, new Date(now), new Date(now));
        long modelId = assetId(model);
        long thumbnailId = register(A, thumbnail, "APPROVED");
        f.storage.objects.put(model, String.valueOf(A));
        f.storage.objects.put(thumbnail, String.valueOf(A));
        long item = f.insert("merchant_collectible_item", values("merchant_id", MERCHANT, "created_by_member_id", A,
                "status", "LIVE", "model_asset_id", modelId, "model_format", "USDZ", "thumbnail_asset_id", thumbnailId));

        f.deregister(A);
        assertEquals(Set.of(model, thumbnail), queue(A).keySet(), "本人上传的文件照常排队");
        run(3);

        assertTrue(f.storage.deleted.isEmpty(), "收藏品还在用,一件都不能删");
        assertEquals("STILL_USED", reason(model));
        assertEquals("STILL_USED", reason(thumbnail));
        assertEquals("APPROVED", assetState(model), "不封口,玩家照常能看到");
        assertEquals("APPROVED", assetState(thumbnail));
        assertNull(f.db.queryForObject("select created_by_member_id from merchant_collectible_item where id=?", Long.class, item));

        // 真 mapper 读登记行;H2 会把列别名转成小写,这里按忽略大小写还原成生产代码读的键名(MySQL 原样通过)
        com.chengyinhub.business.mapper.AppMediaAssetMapper real = f.sql.getMapper(com.chengyinhub.business.mapper.AppMediaAssetMapper.class);
        com.chengyinhub.business.mapper.AppMediaAssetMapper rows = mock(com.chengyinhub.business.mapper.AppMediaAssetMapper.class);
        when(rows.select(anyLong())).thenAnswer(call -> {
            Map<String, Object> row = new HashMap<>();
            real.select(call.getArgument(0)).forEach((key, value) -> {
                for (String name : List.of("id", "memberId", "objectKey", "reviewState", "storageType")) {
                    if (name.equalsIgnoreCase(key)) row.put(name, value);
                }
            });
            return row;
        });
        com.chengyinhub.business.service.impl.AppMediaAssetService assets =
                new com.chengyinhub.business.service.impl.AppMediaAssetService(rows, null);
        try (org.mockito.MockedStatic<com.chengyinhub.common.utils.file.FileOssUploadUtils> oss =
                     mockStatic(com.chengyinhub.common.utils.file.FileOssUploadUtils.class)) {
            oss.when(() -> com.chengyinhub.common.utils.file.FileOssUploadUtils.generatePresignedUrl(anyString()))
                    .thenAnswer(call -> "https://signed.example/" + call.getArgument(0));
            assertEquals("https://signed.example/" + model, assets.approvedUrl(modelId), "签名只看登记行的审核态和对象键");
            assertEquals("https://signed.example/" + thumbnail, assets.approvedUrl(thumbnailId));
        }
    }

    /** 注销当天先从头像列排上队(没有证明),7 天后广场行才带着回执来。 */
    @Test
    void aReceiptThatArrivesLaterReopensAFileKeptForLackOfProof() throws Exception {
        f.member(A);
        String photo = key("jpg");
        f.storage.objects.put(photo, "");
        profile(A, "avatar", photo);
        communityMedia(A, 7L, photo, photo, "ORPHANED");
        f.deregister(A);
        run(2);
        assertEquals("OWNER_UNKNOWN", reason(photo));

        pass(7 * 24 * 60);
        handOver(7L);
        run(2);
        assertEquals(List.of(photo), f.storage.deleted);
    }

    /** 广场任务对一个到期帖文做的两步:先排队,再匿名化。 */
    private void handOver(long post) {
        f.db.update("update community_post_media set delete_after=? where post_id=?", new Date(now), post);
        CommunityPostMapper community = f.sql.getMapper(CommunityPostMapper.class);
        assertTrue(f.media.collectPostMedia(community.selectDueMediaForErasure(post, new Date(now))));
        community.eraseDueMedia(post, new Date(now));
    }

    // ==================== 并入的账号 ====================

    static final long C = 5103L;
    static final long D = 5104L;

    /** A 并入 B:A 的部分内容已转到 B,文件上写的仍是 A。注销 B,两个账号的资料、足迹和文件都要清掉。 */
    @Test
    void deletingTheKeptAccountAlsoErasesTheAccountJoinedIntoIt() throws Exception {
        linkTables();
        for (long id : new long[] {A, B, C}) f.seedEverything(id);
        Set<String> files = new TreeSet<>();
        for (long id : new long[] {A, B, C}) {
            personal(id);
            String avatar = upload(id);
            profile(id, "avatar", HOST + avatar);
            if (id != C) files.addAll(List.of(avatar, upload(id)));
        }
        String movedRegistered = upload(A);
        String movedOld = key("jpg");                           // 登记表上线前 A 传的,只有对象上写着 A
        f.storage.objects.put(movedOld, String.valueOf(A));
        f.insert("track_draft", values("member_id", B, "raw_oss_url", movedRegistered));
        f.insert("ums_creative_square", values("member_id", C, "address", "x"));
        profile(B, "case_pics", movedOld);
        files.addAll(List.of(movedRegistered, movedOld));
        join(A, B);
        Map<String, String> closed = f.snapshot(A);
        Map<String, String> other = f.snapshot(C);

        run(2);
        assertEquals(closed, f.snapshot(A), "保留账号还在,停用账号不动");
        f.deregister(B);

        for (long id : new long[] {A, B}) {
            f.assertCleared(id);
            assertErased(id);
        }
        assertEquals(other, f.snapshot(C));
        run(4);
        assertEquals(files, new TreeSet<>(f.storage.deleted));
        assertEquals(0, f.db.queryForObject("select count(*) from app_media_asset where member_id in (?,?)", Integer.class, A, B));
        assertEquals(1, f.count("account_link_audit", "retired_member_id", A), "审计行留着:删文件时要靠它认归属");
        verifyNoInteractions(f.alarms);

        f.deregister(B);                                        // 重跑不变
        assertErased(A);
        verifyNoInteractions(f.alarms);
    }

    @Test
    void aChainOfThreeJoinedAccountsIsErasedCompletely() throws Exception {
        linkTables();
        Set<String> files = new TreeSet<>();
        for (long id : new long[] {A, B, C}) {
            f.member(id);
            personal(id);
            files.add(upload(id));
        }
        String first = key("jpg");
        f.storage.objects.put(first, String.valueOf(A));
        profile(C, "hero_bg", first);
        files.add(first);
        join(A, B);
        join(B, C);

        f.deregister(C);
        run(4);

        for (long id : new long[] {A, B, C}) assertErased(id);
        assertEquals(files, new TreeSet<>(f.storage.deleted));
        verifyNoInteractions(f.alarms);
    }

    @Test
    void aCycleInTheAuditTableEndsAndIsReported() throws Exception {
        linkTables();
        for (long id : new long[] {A, B, C}) f.member(id);
        join(A, B);
        join(C, A);
        audit(B, C);                                            // B → C → A → B,B 其实还在用
        String photo = upload(C);
        assertTimeoutPreemptively(java.time.Duration.ofSeconds(30), () -> {
            f.deregister(B);
            run(3);                                             // 注销后 B 自己也是停用状态,认归属时更容易绕回来
        });
        for (long id : new long[] {A, B, C}) assertErased(id);
        assertEquals(List.of(photo), f.storage.deleted);
        assertContradictionReported(1);
    }

    /** 停用账号自己名下残留的注销申请,不能绕过「保留账号还在」去清它。 */
    @Test
    void aClosedAccountIsNeverTouchedWhileTheAccountItWasJoinedIntoExists() throws Exception {
        linkTables();
        for (long id : new long[] {A, B, C, D}) f.seedEverything(id);
        join(A, B);
        join(B, C);
        Map<String, String> first = f.snapshot(A);
        Map<String, String> second = f.snapshot(B);

        f.deregister(D);
        for (long closed : new long[] {A, B}) {
            f.request(closed);
            assertEquals(0, f.service.executeDue(new Date()));
            assertEquals("FAILED", f.db.queryForObject("select status from account_deregistration where member_id=?", String.class, closed));
        }

        assertEquals(first, f.snapshot(A));
        assertEquals(second, f.snapshot(B));
        assertEquals(Map.of(), queue(A));
        assertEquals("nick-" + A, nickname(A));
        assertEquals("nick-" + B, nickname(B));

        f.deregister(C);
        for (long id : new long[] {A, B, C}) assertErased(id);
    }

    @Test
    void anotherPersonsClosedAccountIsNotTouchedAndItsFilesAreNotOurs() throws Exception {
        linkTables();
        for (long id : new long[] {A, B, C, D}) f.seedEverything(id);
        join(A, B);
        join(C, D);
        String registered = upload(C);
        String old = key("jpg");
        f.storage.objects.put(old, String.valueOf(C));
        profile(B, "case_pics", registered + ";" + old);
        Map<String, String> before = f.snapshot(C);

        f.deregister(B);
        run(3);

        assertEquals(before, f.snapshot(C));
        assertEquals("nick-" + C, nickname(C));
        assertEquals("NOT_OWNER", reason(registered));
        assertEquals("NOT_OWNER", reason(old));
        assertEquals(List.of(), f.storage.deleted);
        assertEquals("APPROVED", assetState(registered));
    }

    /** 审计行说并入了,会员状态却不是「因合并停用」:连同并入它的账号一起跳过,文件也不算本人的。 */
    @Test
    void anAccountWhoseStateContradictsTheAuditIsSkippedAndReported() throws Exception {
        linkTables();
        for (String state : List.of("del_flag=0", "phone='still-here'", "wx_open_id='still-here'", "password='x'", "apple_id='x'",
                "app_open_id='x'", "union_id='x'", "deregister_status='PENDING'")) {
            f.db.update("delete from ums_member");
            f.db.update("delete from account_link_audit");
            f.db.update("delete from account_media_erasure");
            clearInvocations(f.alarms);
            for (long id : new long[] {A, B, C}) f.member(id);
            join(C, A);
            join(A, B);
            f.db.update("update ums_member set " + state + " where id=?", A);
            String photo = upload(A);
            profile(B, "hero_bg", photo);

            f.deregister(B);
            run(2);

            assertErased(B);
            for (long id : new long[] {A, C}) assertEquals("nick-" + id, nickname(id), state);
            assertEquals("NOT_OWNER", reason(photo), state);
            assertEquals("APPROVED", assetState(photo), state);
            assertContradictionReported(1);
        }
        assertEquals(List.of(), f.storage.deleted);
    }

    @Test
    void anAuditRowWithoutAMemberIsReportedAndTheDeletionStillCompletes() throws Exception {
        linkTables();
        f.member(B);
        audit(A, B);
        f.deregister(B);
        assertErased(B);
        assertContradictionReported(1);
    }

    /** 会员还在用 B:删帖交来的照片是 A 传的,照样算本人;封口与还原都落在 A 的登记行上。 */
    @Test
    void aLivingMembersPostPhotoUploadedByTheJoinedAccountIsHerOwn() throws Exception {
        linkTables();
        f.member(A);
        f.member(B);
        join(A, B);
        String unused = upload(A);
        String pickedUp = upload(A);
        String unregistered = key("jpg");
        f.storage.objects.put(unregistered, String.valueOf(A));
        for (String photo : List.of(unused, pickedUp, unregistered)) communityMedia(B, 7L, photo, photo, "ORPHANED");
        handOver(7L);
        f.media.runOnce();
        for (String photo : List.of(unused, pickedUp, unregistered)) {
            assertEquals("SEALED", state(photo));
            assertEquals("UNAVAILABLE", assetState(photo));
        }
        profile(B, "avatar", pickedUp);

        run(2);

        assertEquals(Set.of(unused, unregistered), Set.copyOf(f.storage.deleted));
        assertEquals("STILL_USED", reason(pickedUp));
        assertEquals("APPROVED", assetState(pickedUp), "还在用的必须照常显示");
        assertEquals(0, f.db.queryForObject("select count(*) from app_media_asset where object_key in (?,?)", Integer.class, unused, unregistered));
        verifyNoInteractions(f.alarms);
    }

    /** 封口之后合并被撤销,A 又能登录了:文件是 A 的,必须还原。 */
    @Test
    void aSealIsLiftedWhenTheJoinIsUndoneBeforeTheSecondCheck() throws Exception {
        linkTables();
        f.member(A);
        f.member(B);
        join(A, B);
        String photo = upload(A);
        communityMedia(B, 7L, photo, photo, "ORPHANED");
        handOver(7L);
        f.media.runOnce();
        assertEquals("UNAVAILABLE", assetState(photo));
        f.db.update("update ums_member set del_flag=0,phone='back' where id=?", A);

        run(2);

        assertEquals("NOT_OWNER", reason(photo));
        assertEquals("APPROVED", assetState(photo));
        assertTrue(f.storage.deleted.isEmpty());
    }

    /** 合并之后才入到停用账号的钱、以及停用账号的提现,与本人的同样阻断注销。 */
    @Test
    void moneyOnTheClosedAccountBlocksTheDeletionInsteadOfBeingErased() throws Exception {
        linkTables();
        f.member(A);
        f.member(B);
        join(A, B);
        f.db.update("update ums_member set balance=12.5 where id=?", A);
        Map<String, String> before = f.snapshot(A);

        assertEquals("BLOCKED", f.service.precheck(B).getStatus());
        assertEquals(List.of("账户余额未处理"), f.service.precheck(B).getBlockers());
        f.request(B);
        assertEquals(0, f.service.executeDue(new Date()));
        assertEquals("FAILED", f.db.queryForObject("select status from account_deregistration where member_id=?", String.class, B));
        assertEquals(before, f.snapshot(A));
        assertEquals("nick-" + A, nickname(A));
        assertEquals("nick-" + B, nickname(B));

        f.db.update("update ums_member set balance=0 where id=?", A);
        com.chengyinhub.business.service.ICashWithdrawService cash = (com.chengyinhub.business.service.ICashWithdrawService)
                ReflectionTestUtils.getField(f.service, "cashWithdrawService");
        when(cash.hasPendingWithdraw(A)).thenReturn(true);
        assertEquals("BLOCKED", f.service.precheck(B).getStatus());
        when(cash.hasPendingWithdraw(A)).thenReturn(false);
        assertEquals("ELIGIBLE", f.service.precheck(B).getStatus());
        f.deregister(B);
        assertErased(A);
    }

    @Test
    void joinRequestsAreClosedAndTheirPhoneHashNoLongerIdentifiesTheNumber() throws Exception {
        linkTables();
        for (long id : new long[] {A, B, C, D}) f.member(id);
        join(A, B);
        long requested = review(B, C, "OPEN", null);
        long received = review(C, B, "PREPARED", null);
        long joined = review(C, A, "OPEN", null);
        long completed = review(A, B, "COMPLETED", null);
        long rejected = review(D, A, "REJECTED", "原有原因");
        long others = review(C, D, "OPEN", null);
        Map<String, Object> othersBefore = f.db.queryForMap("select * from account_link_review where id=?", others);

        f.deregister(B);

        for (long id : new long[] {requested, received, joined}) {
            assertEquals(List.of("REJECTED", "system", "账号已注销"), reviewFacts(id));
        }
        assertEquals("COMPLETED", reviewFacts(completed).get(0));
        assertEquals(List.of("REJECTED", "fixture", "原有原因"), reviewFacts(rejected));
        assertEquals(List.of("0".repeat(64)), f.db.queryForList("select distinct phone_hash from account_link_review where id<>?", String.class, others));
        assertEquals(othersBefore, f.db.queryForMap("select * from account_link_review where id=?", others));
    }

    @Test
    void withoutTheJoinTablesTheDeletionBehavesAsBefore() throws Exception {
        f.member(A);
        f.member(B);
        closeLikeTheJoin(A);
        String theirs = upload(A);
        profile(B, "avatar", theirs);
        f.deregister(B);
        run(2);
        assertErased(B);
        assertEquals("nick-" + A, nickname(A));
        assertEquals("NOT_OWNER", reason(theirs));
        verifyNoInteractions(f.alarms);
    }

    /**
     * 账号合并的两张表。建表语句逐字抄自还没合并的两个 PR,本分支没有这些迁移:account_link_audit ← #455
     * migration_20261222_account_link.sql,account_link_review ← #468 migration_20261222_account_link_support.sql。
     * 两个 PR 都合并后,应改为直接执行那两份迁移。
     */
    private static final List<String> LINK_TABLES = List.of("""
            CREATE TABLE IF NOT EXISTS account_link_audit (
              id BIGINT NOT NULL AUTO_INCREMENT,
              survivor_member_id BIGINT NOT NULL COMMENT '保留的会员',
              retired_member_id BIGINT NOT NULL COMMENT '被合并停用的空会员',
              requested_by_member_id BIGINT NOT NULL COMMENT '发起确认时登录的会员',
              moved_identifiers VARCHAR(100) NOT NULL DEFAULT '' COMMENT '转移的标识类型,逗号分隔;只记类型,不记手机号或第三方标识',
              create_time DATETIME NOT NULL,
              PRIMARY KEY (id),
              UNIQUE KEY uk_account_link_audit_retired (retired_member_id),
              KEY idx_account_link_audit_survivor (survivor_member_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='账号合并审计'
            """, """
            CREATE TABLE IF NOT EXISTS account_link_review (
              id BIGINT NOT NULL AUTO_INCREMENT,
              requester_member_id BIGINT NOT NULL COMMENT '用短信验证了号码的会员',
              other_member_id BIGINT NOT NULL COMMENT '验证时持有该号码的会员',
              reason_type VARCHAR(32) NOT NULL COMMENT 'BOTH_HAVE_DATA=两边都有内容',
              phone_hash CHAR(64) NOT NULL COMMENT '已验证号码的 HMAC 盲索引,不存明文',
              status VARCHAR(16) NOT NULL DEFAULT 'OPEN' COMMENT 'OPEN/PREPARED/COMPLETED/REJECTED/EXPIRED',
              expires_at DATETIME NOT NULL,
              keep_side VARCHAR(16) NULL COMMENT '保留哪一方:REQUESTER/PHONE_HOLDER',
              fingerprint CHAR(64) NULL COMMENT '提交复核时的预览指纹',
              prepared_by VARCHAR(64) NULL,
              prepared_at DATETIME NULL,
              decided_by VARCHAR(64) NULL COMMENT '复核执行人或驳回人',
              decided_at DATETIME NULL,
              close_reason VARCHAR(200) NULL COMMENT '驳回原因',
              create_time DATETIME NOT NULL,
              update_time DATETIME NOT NULL,
              open_key VARCHAR(64) GENERATED ALWAYS AS (
                CASE WHEN status IN ('OPEN', 'PREPARED') THEN CONCAT(requester_member_id, ':', other_member_id) ELSE NULL END) STORED,
              PRIMARY KEY (id),
              UNIQUE KEY uk_account_link_review_open (open_key),
              KEY idx_account_link_review_requester (requester_member_id, status),
              KEY idx_account_link_review_status (status, id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='账号合并客服申请'
            """);

    void linkTables() {
        for (String ddl : LINK_TABLES) {
            f.db.execute(!(this instanceof AccountMediaErasureTest) ? ddl // H2 不认表选项,也跑不了那个生成列;MySQL 版按原文建
                    : ddl.replaceAll("\\) ENGINE.*", ")").replaceAll("(?s)  open_key.*?STORED,\n", "")
                            .replaceAll("  UNIQUE KEY uk_account_link_review_open .*\n", ""));
        }
    }

    /** 与 AccountLinkService.join 写的两处相同。 */
    void join(long closed, long survivor) {
        closeLikeTheJoin(closed);
        audit(closed, survivor);
    }

    /** 与 #455 UmsMemberMapper.retireJoinedMember 逐列相同:注销状态仍是 NORMAL,资料不动。 */
    private void closeLikeTheJoin(long member) {
        assertEquals(1, f.db.update("update ums_member set phone=null,password=null,wx_open_id=null,app_open_id=null,union_id=null,"
                + "apple_id=null,del_flag=2 where id=? and status=1 and del_flag=0", member));
    }

    private void audit(long closed, long survivor) {
        f.db.update("insert into account_link_audit(survivor_member_id,retired_member_id,requested_by_member_id,moved_identifiers,create_time)"
                + " values(?,?,?,'phone',?)", survivor, closed, survivor, new Date(now));
    }

    private long review(long requester, long other, String status, String reason) throws Exception {
        return f.insert("account_link_review", values("requester_member_id", requester, "other_member_id", other, "reason_type", "BOTH_HAVE_DATA",
                "phone_hash", "a".repeat(64), "status", status, "close_reason", reason,
                "decided_by", "REJECTED".equals(status) ? "fixture" : null));
    }

    private List<String> reviewFacts(long id) {
        Map<String, Object> row = f.db.queryForMap("select status,decided_by,close_reason from account_link_review where id=?", id);
        return Arrays.asList((String) row.get("status"), (String) row.get("decided_by"), (String) row.get("close_reason"));
    }

    private void personal(long member) {
        for (String column : List.of("name", "wechat", "introduction", "work_address", "mark")) profile(member, column, "fixture-" + column);
    }

    private String nickname(long member) {
        return f.db.queryForObject("select nickname from ums_member where id=?", String.class, member);
    }

    private void assertErased(long member) {
        Map<String, Object> row = f.db.queryForMap("select nickname,deregister_status,del_flag,phone,password,name,wechat,avatar,wx_open_id,app_open_id,"
                + "union_id,apple_id,login_ip,login_time,area_id,mark,case_pics,case_introducton,website,work_address,introduction,birthday,hero_bg"
                + " from ums_member where id=?", member);
        assertEquals("已注销用户", row.remove("nickname"));
        assertEquals("COMPLETED", row.remove("deregister_status"));
        assertEquals(2, ((Number) row.remove("del_flag")).intValue());
        assertTrue(row.values().stream().allMatch(Objects::isNull), member + " 仍有资料:" + row);
    }

    private void assertContradictionReported(int skipped) {
        org.mockito.ArgumentCaptor<String> detail = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(f.alarms).alarm(eq("注销执行异常"), detail.capture());
        assertTrue(detail.getValue().endsWith("skipped=" + skipped), detail.getValue());
        for (long id : new long[] {A, B, C, D}) assertFalse(detail.getValue().contains(String.valueOf(id)), "告警不带会员号");
    }

    // ==================== 复查时间与超期 ====================

    @Test
    void rechecksRunEveryNightForFifteenDaysAndThenEveryThirtyDays() throws Exception {
        f.member(B);
        now = shanghai("2027-01-15T10:00:00");
        String shared = erasable();
        f.insert("roam_stamp", values("member_id", B, "pic_url", shared));
        for (String[] step : new String[][] {
                {"2027-01-15T23:59:59", "2027-01-16T03:47:00"},
                {"2027-01-16T03:47:00", "2027-01-17T03:47:00"},
                {"2027-01-18T00:00:00", "2027-01-19T03:47:00"},
                {"2027-01-20T00:23:47", "2027-01-21T03:47:00"},
                {"2027-01-30T09:59:59", "2027-01-31T03:47:00"},
                {"2027-01-31T04:23:47", "2027-03-02T04:23:47"}}) {
            now = shanghai(step[0]);
            f.media.runOnce();
            assertEquals("STILL_USED", reason(shared));
            assertEquals(shanghai(step[1]), nextCheck(shared), "在 " + step[0] + " 查过之后");
        }
    }

    @Test
    void filesQueuedOnTheSameDayAreCheckedAgainInTheSameRoundAndReviewsFollowTheSameRule() throws Exception {
        f.member(A);
        f.member(B);
        String morning = upload(A);
        String evening = key("jpg");
        register(A, evening, "HOLD");
        f.storage.objects.put(evening, String.valueOf(A));
        f.insert("roam_stamp", values("member_id", B, "pic_url", morning));
        now = shanghai("2027-01-15T08:00:00");
        f.deregister(A);
        f.db.update("update account_media_erasure set next_attempt_at=? where object_key=?", new Date(shanghai("2027-01-15T22:00:00")), evening);
        f.media.runOnce();
        now = shanghai("2027-01-15T22:00:00");
        f.media.runOnce();

        assertEquals("STILL_USED", reason(morning));
        assertEquals("UNDER_REVIEW", reason(evening));
        assertEquals(shanghai("2027-01-16T03:47:00"), nextCheck(morning));
        assertEquals(nextCheck(morning), nextCheck(evening));
    }

    @Test
    void filesWithoutAConclusionAfterFourteenDaysRaiseTheAlarmOnlyWhileTheSwitchIsOn() throws Exception {
        f.member(A);
        f.member(B);
        String shared = upload(A);
        f.insert("roam_stamp", values("member_id", B, "pic_url", shared));
        profile(A, "avatar", upload(B));                    // NOT_OWNER:有结论
        String gone = key("jpg");
        register(A, gone, "APPROVED");                      // FILE_MISSING:有结论
        upload(A);                                          // 正常删掉
        f.deregister(A);
        run(3);
        pass(13 * 24 * 60);
        run(1);
        verifyNoInteractions(f.alarms);

        pass(24 * 60);
        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("false");
        f.media.runOnce();
        verifyNoInteractions(f.alarms);

        when(f.config.selectConfigByKey(AccountMediaErasureService.SWITCH)).thenReturn("true");
        f.media.runOnce();
        java.time.LocalDate today = new Date(now).toInstant().atZone(SHANGHAI).toLocalDate();
        verify(f.alarms).alarmOncePerDay("account.media.erasure.overdue", today, "注销照片文件超过14天未了结", "count=1");
        verifyNoMoreInteractions(f.alarms);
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
        verify(f.alarms).alarm(eq("照片文件删除最终失败"), detail.capture());
        assertFalse(detail.getValue().contains("upload") || detail.getValue().contains(String.valueOf(A)), "告警不带地址和会员号");
        f.storage.deleteFailure = null;
        pass(365 * 24 * 60);
        run(1);
        assertTrue(f.storage.deleted.isEmpty(), "最终失败后等人处理,不再自动删");
    }

    /** 删帖后对象存储坏了一天多,文件停在最终失败。本人后来注销时要重新删、次数重新计;别人的失败行不动。 */
    @Test
    void aFileThatFailedForGoodIsTriedAgainWhenTheAccountIsDeleted() throws Exception {
        f.member(A);
        f.member(B);
        String mine = upload(A);
        String others = upload(B);
        communityMedia(A, 7L, mine, mine, "ORPHANED");
        communityMedia(B, 7L, others, others, "ORPHANED");
        handOver(7L);
        f.storage.deleteFailure = new IllegalStateException("fixture");
        for (int round = 0; round < 10; round++) {
            pass(3 * 24 * 60);
            f.media.runOnce();
        }
        assertEquals("FAILED", state(mine));
        assertEquals("FAILED", state(others));
        f.storage.deleteFailure = null;
        run(2);
        assertTrue(f.storage.deleted.isEmpty(), "没有人注销时仍然等人处理");

        f.deregister(A);
        Map<String, Object> row = f.db.queryForMap(
                "select state,attempt_count,last_error_code from account_media_erasure where object_key=?", mine);
        assertEquals("PENDING", row.get("state"));
        assertEquals(0, ((Number) row.get("attempt_count")).intValue());
        assertNull(row.get("last_error_code"));
        run(2);
        assertEquals(List.of(mine), f.storage.deleted);
        assertEquals("DONE", state(mine));
        assertEquals("FAILED", state(others));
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
        verify(f.alarms).alarm(eq("照片文件删除最终失败"), anyString());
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

    static final java.time.ZoneId SHANGHAI = java.time.ZoneId.of("Asia/Shanghai");

    static long shanghai(String local) {
        return java.time.LocalDateTime.parse(local).atZone(SHANGHAI).toInstant().toEpochMilli();
    }

    long nextCheck(String key) {
        return f.db.queryForObject("select next_attempt_at from account_media_erasure where object_key=?", java.sql.Timestamp.class, key).getTime();
    }

    long communityMedia(long owner, Long post, String key, String derived, String retention) throws Exception {
        return f.insert("community_post_media", values("owner_member_id", owner, "post_id", post, "media_type", "IMAGE",
                "object_key", key, "derived_object_key", derived, "alt_text", "fixture-alt", "content_hash", "c".repeat(64),
                "upload_receipt_hash", (UUID.randomUUID().toString() + UUID.randomUUID()).replace("-", ""),
                "upload_state", post == null ? "COMMITTED" : "ATTACHED", "review_state", "PASS", "retention_state", retention));
    }

    Map<String, Object> communityRow(long id) {
        return f.db.queryForMap("select * from community_post_media where id=?", id);
    }

    void assertAnonymised(long id) {
        Map<String, Object> row = communityRow(id);
        assertEquals("deleted://" + id, row.get("object_key"));
        assertEquals("erased-media-" + id, row.get("upload_request_id"));
        assertEquals("DELETED", row.get("retention_state"));
        assertEquals(0L, ((Number) row.get("owner_member_id")).longValue());
        assertNotEquals("c".repeat(64), row.get("content_hash"));
        for (String column : List.of("derived_object_key", "alt_text", "upload_receipt_hash")) assertNull(row.get(column), column);
    }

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

    String reason(String key) {
        return f.db.queryForObject("select keep_reason from account_media_erasure where object_key=?", String.class, key);
    }

    private long assetId(String key) {
        return f.db.queryForObject("select id from app_media_asset where object_key=?", Long.class, key);
    }

    private String assetState(String key) {
        return f.db.queryForList("select review_state from app_media_asset where object_key=?", String.class, key).stream()
                .findFirst().orElse(null);
    }

    void pass(long minutes) {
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
